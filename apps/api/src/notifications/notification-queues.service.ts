import { Inject, Injectable, Logger } from "@nestjs/common";
import type { OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Queue } from "bullmq";
import { Redis } from "ioredis";
import type { NotificationEventType } from "@prisma/client";

export const NOTIFICATIONS_DISPATCH_QUEUE = "notifications-dispatch";
export const SCHEDULED_REMINDERS_QUEUE = "scheduled-reminders";
export const BOOKING_LIFECYCLE_QUEUE = "booking-lifecycle";

export type ReminderJobData = {
  bookingId: string;
  eventType: Extract<NotificationEventType, "REMINDER_24H" | "REMINDER_2H">;
  expectedStartAt: string;
};

const dispatchJobOptions = {
  attempts: 3,
  backoff: { type: "fivefold-exponential", delay: 5_000 },
  removeOnComplete: 500,
  removeOnFail: false,
};

@Injectable()
export class NotificationQueuesService implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationQueuesService.name);
  private readonly redis: Redis | null;
  private readonly dispatchQueue: Queue | null;
  private readonly remindersQueue: Queue | null;
  private readonly lifecycleQueue: Queue | null;

  constructor(@Inject(ConfigService) config: ConfigService) {
    const redisUrl = config.get<string>("REDIS_URL");
    if (!redisUrl) {
      this.redis = null;
      this.dispatchQueue = null;
      this.remindersQueue = null;
      this.lifecycleQueue = null;
      this.logger.warn("REDIS_URL is not configured; notification outbox rows will remain PENDING.");
      return;
    }

    this.redis = new Redis(redisUrl, {
      maxRetriesPerRequest: null,
      enableReadyCheck: true,
      lazyConnect: false,
    });
    this.dispatchQueue = new Queue(NOTIFICATIONS_DISPATCH_QUEUE, {
      connection: this.redis.duplicate({ maxRetriesPerRequest: null }),
      defaultJobOptions: dispatchJobOptions,
    });
    this.remindersQueue = new Queue(SCHEDULED_REMINDERS_QUEUE, {
      connection: this.redis.duplicate({ maxRetriesPerRequest: null }),
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: "fivefold-exponential", delay: 5_000 },
        removeOnComplete: 500,
        removeOnFail: false,
      },
    });
    this.lifecycleQueue = new Queue(BOOKING_LIFECYCLE_QUEUE, {
      connection: this.redis.duplicate({ maxRetriesPerRequest: null }),
      defaultJobOptions: {
        attempts: 5,
        backoff: { type: "fivefold-exponential", delay: 5_000 },
        removeOnComplete: 500,
        removeOnFail: false,
      },
    });
  }

  get enabled(): boolean {
    return Boolean(this.redis && this.dispatchQueue && this.remindersQueue && this.lifecycleQueue);
  }

  createWorkerConnection(): Redis | null {
    return this.redis?.duplicate({ maxRetriesPerRequest: null }) ?? null;
  }

  async enqueueNotification(notificationLogId: string, manualRetry = false): Promise<boolean> {
    if (!this.dispatchQueue) return false;
    const jobId = manualRetry
      ? "notification-" + notificationLogId + "-retry-" + Date.now()
      : "notification-" + notificationLogId;
    await this.dispatchQueue.add(
      "dispatch-notification",
      { notificationLogId },
      { ...dispatchJobOptions, jobId },
    );
    return true;
  }

  async scheduleHoldExpiration(bookingId: string, expiresAt: Date | null): Promise<void> {
    if (!this.lifecycleQueue || !expiresAt || !this.redis) return;
    const mappingKey = "booking:hold-job:" + bookingId;
    const previousId = await this.redis.get(mappingKey).catch(() => null);
    if (previousId) {
      const previous = await this.lifecycleQueue.getJob(previousId);
      if (previous && await previous.getState() !== "active") {
        await previous.remove().catch(() => undefined);
      }
    }
    // Include the expiry timestamp: a checkout can extend a hold while its earlier
    // delayed job is already active. The stale job then safely no-ops in the worker.
    const jobId = "release-expired-hold-" + bookingId + "-" + expiresAt.getTime();
    await this.lifecycleQueue.add(
      "release-expired-hold",
      { bookingId, expectedExpiresAt: expiresAt.toISOString() },
      { jobId, delay: Math.max(0, expiresAt.getTime() - Date.now()) },
    );
    await this.redis.set(mappingKey, jobId, "EX", 7 * 24 * 60 * 60);
  }

  async cancelHoldExpiration(bookingId: string): Promise<void> {
    if (!this.lifecycleQueue || !this.redis) return;
    const mappingKey = "booking:hold-job:" + bookingId;
    const jobId = await this.redis.get(mappingKey).catch(() => null);
    if (jobId) {
      const job = await this.lifecycleQueue.getJob(jobId);
      if (job && await job.getState() !== "active") await job.remove().catch(() => undefined);
      await this.redis.del(mappingKey).catch(() => undefined);
    }
  }

  async scheduleAutoCompletion(): Promise<void> {
    if (!this.lifecycleQueue) return;
    await this.lifecycleQueue.add("auto-complete-confirmed-bookings", {}, {
      jobId: "auto-complete-confirmed-bookings",
      repeat: { pattern: "*/15 * * * *" },
      removeOnComplete: 100,
    });
  }

  async scheduleBookingReminders(bookingId: string, startsAt: Date): Promise<void> {
    if (!this.remindersQueue) return;

    const now = Date.now();
    const start = startsAt.getTime();
    const twentyFourHourDelay = start - 24 * 60 * 60 * 1_000 - now;
    const twoHourDelay = start - 2 * 60 * 60 * 1_000 - now;
    const expectedStartAt = startsAt.toISOString();

    await this.ensureReminder(
      "reminder-24h-" + bookingId,
      { bookingId, eventType: "REMINDER_24H", expectedStartAt },
      start - now > 24 * 60 * 60 * 1_000 ? Math.max(0, twentyFourHourDelay) : null,
    );
    await this.ensureReminder(
      "reminder-2h-" + bookingId,
      { bookingId, eventType: "REMINDER_2H", expectedStartAt },
      start - now > 2 * 60 * 60 * 1_000 ? Math.max(0, twoHourDelay) : null,
    );
  }

  private async ensureReminder(jobId: string, data: ReminderJobData, delay: number | null): Promise<void> {
    if (!this.remindersQueue) return;
    const existing = await this.remindersQueue.getJob(jobId);
    if (existing) {
      const state = await existing.getState();
      if (
        delay !== null &&
        existing.data.expectedStartAt === data.expectedStartAt &&
        ["delayed", "waiting", "waiting-children"].includes(state)
      ) return;

      // Active reminder handlers re-check booking status and startAt before dispatch.
      if (state !== "active") await existing.remove();
      else return;
    }
    if (delay === null) return;
    await this.remindersQueue.add("booking-reminder", data, { jobId, delay });
  }

  async cancelBookingReminders(bookingId: string): Promise<void> {
    if (!this.remindersQueue) return;
    for (const jobId of ["reminder-24h-" + bookingId, "reminder-2h-" + bookingId]) {
      const job = await this.remindersQueue.getJob(jobId);
      if (!job) continue;
      try {
        await job.remove();
      } catch (error) {
        this.logger.warn("Could not remove reminder " + jobId + ": " + errorMessage(error));
      }
    }
  }

  async close(): Promise<void> {
    await Promise.allSettled([
      this.dispatchQueue?.close(),
      this.remindersQueue?.close(),
      this.lifecycleQueue?.close(),
    ].filter((value): value is Promise<void> => Boolean(value)));
    if (this.redis) await this.redis.quit().catch(() => undefined);
  }

  async onModuleDestroy(): Promise<void> {
    await this.close();
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
