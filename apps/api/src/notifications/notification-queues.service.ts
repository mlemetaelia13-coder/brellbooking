import { Injectable, Logger, OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import type { NotificationEventType } from "@prisma/client";

export const NOTIFICATIONS_DISPATCH_QUEUE = "notifications-dispatch";
export const SCHEDULED_REMINDERS_QUEUE = "scheduled-reminders";

export type ReminderJobData = {
  bookingId: string;
  eventType: Extract<NotificationEventType, "REMINDER_24H" | "REMINDER_2H">;
  expectedStartAt: string;
};

const dispatchJobOptions = {
  attempts: 3,
  backoff: { type: "exponential" as const, delay: 5_000 },
  removeOnComplete: 500,
  removeOnFail: false,
};

@Injectable()
export class NotificationQueuesService implements OnModuleDestroy {
  private readonly logger = new Logger(NotificationQueuesService.name);
  private readonly redis: IORedis | null;
  private readonly dispatchQueue: Queue | null;
  private readonly remindersQueue: Queue | null;

  constructor(config: ConfigService) {
    const redisUrl = config.get<string>("REDIS_URL");
    if (!redisUrl) {
      this.redis = null;
      this.dispatchQueue = null;
      this.remindersQueue = null;
      this.logger.warn("REDIS_URL is not configured; notification outbox rows will remain PENDING.");
      return;
    }

    this.redis = new IORedis(redisUrl, {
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
        backoff: { type: "exponential", delay: 5_000 },
        removeOnComplete: 500,
        removeOnFail: false,
      },
    });
  }

  get enabled(): boolean {
    return Boolean(this.redis && this.dispatchQueue && this.remindersQueue);
  }

  createWorkerConnection(): IORedis | null {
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

  async scheduleBookingReminders(bookingId: string, startsAt: Date): Promise<void> {
    if (!this.remindersQueue) return;
    await this.cancelBookingReminders(bookingId);

    const now = Date.now();
    const start = startsAt.getTime();
    const twentyFourHourDelay = start - 24 * 60 * 60 * 1_000 - now;
    const twoHourDelay = start - 2 * 60 * 60 * 1_000 - now;

    // BullMQ reserves ":" in custom job IDs, so stable IDs use the equivalent hyphen form.
    if (start - now > 24 * 60 * 60 * 1_000) {
      await this.remindersQueue.add(
        "booking-reminder",
        { bookingId, eventType: "REMINDER_24H", expectedStartAt: startsAt.toISOString() } satisfies ReminderJobData,
        { jobId: "reminder-24h-" + bookingId, delay: Math.max(0, twentyFourHourDelay) },
      );
    }
    if (start - now > 2 * 60 * 60 * 1_000) {
      await this.remindersQueue.add(
        "booking-reminder",
        { bookingId, eventType: "REMINDER_2H", expectedStartAt: startsAt.toISOString() } satisfies ReminderJobData,
        { jobId: "reminder-2h-" + bookingId, delay: Math.max(0, twoHourDelay) },
      );
    }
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
