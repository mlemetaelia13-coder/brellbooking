import { Inject, Injectable, Logger } from "@nestjs/common";
import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Worker, type Job } from "bullmq";
import type { NotificationLog } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";
import { NotificationQueuesService, NOTIFICATIONS_DISPATCH_QUEUE, SCHEDULED_REMINDERS_QUEUE, type ReminderJobData } from "./notification-queues.service.js";
import { NotificationDispatcherService } from "./notification-dispatcher.service.js";
import { EmailChannelAdapter } from "./channels/email-channel.adapter.js";
import { SmsChannelAdapter } from "./channels/sms-channel.adapter.js";
import { WhatsAppChannelAdapter } from "./channels/whatsapp-channel.adapter.js";
import { PushChannelAdapter } from "./channels/push-channel.adapter.js";
import type { NotificationDeliveryResult } from "./channels/channel.types.js";

type DispatchJobData = { notificationLogId: string };

@Injectable()
export class NotificationProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationProcessor.name);
  private dispatchWorker: Worker | null = null;
  private remindersWorker: Worker | null = null;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(NotificationQueuesService) private readonly queues: NotificationQueuesService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(NotificationDispatcherService) private readonly dispatcher: NotificationDispatcherService,
    @Inject(EmailChannelAdapter) private readonly email: EmailChannelAdapter,
    @Inject(SmsChannelAdapter) private readonly sms: SmsChannelAdapter,
    @Inject(WhatsAppChannelAdapter) private readonly whatsapp: WhatsAppChannelAdapter,
    @Inject(PushChannelAdapter) private readonly push: PushChannelAdapter,
  ) {}

  onModuleInit(): void {
    if (!this.config.get<boolean>("NOTIFICATION_WORKER_ENABLED")) {
      this.logger.log("Notification worker is disabled in this process; set NOTIFICATION_WORKER_ENABLED=true on the dedicated worker runtime.");
      return;
    }
    const dispatchConnection = this.queues.createWorkerConnection();
    const reminderConnection = this.queues.createWorkerConnection();
    if (!dispatchConnection || !reminderConnection) {
      this.logger.warn("Notification workers are dormant until REDIS_URL is configured.");
      return;
    }

    const backoffStrategy = (attemptsMade: number, type?: string): number => {
      if (type !== "fivefold-exponential") return -1;
      // Three total attempts mean two waits: 5s, then 25s. 125s is the
      // next theoretical interval and is only used if attempts is raised to 4.
      return 5_000 * 5 ** Math.max(0, attemptsMade - 1);
    };

    this.dispatchWorker = new Worker<DispatchJobData>(
      NOTIFICATIONS_DISPATCH_QUEUE,
      (job) => this.processDispatch(job),
      { connection: dispatchConnection, concurrency: 10, settings: { backoffStrategy } },
    );
    this.remindersWorker = new Worker<ReminderJobData>(
      SCHEDULED_REMINDERS_QUEUE,
      (job) => this.processReminder(job),
      { connection: reminderConnection, concurrency: 5, settings: { backoffStrategy } },
    );

    this.dispatchWorker.on("failed", (job, error) => {
      this.logger.error("Notification job " + (job?.id || "unknown") + " failed: " + error.message);
    });
    this.remindersWorker.on("failed", (job, error) => {
      this.logger.error("Reminder job " + (job?.id || "unknown") + " failed: " + error.message);
    });
    this.dispatchWorker.on("error", (error) => this.logger.error("Notification worker error: " + error.message));
    this.remindersWorker.on("error", (error) => this.logger.error("Reminder worker error: " + error.message));
  }

  private async processDispatch(job: Job<DispatchJobData>): Promise<void> {
    const log = await this.prisma.notificationLog.findUnique({
      where: { id: job.data.notificationLogId },
    });
    if (!log || log.status === "DELIVERED" || log.status === "SKIPPED_PREFERENCE") return;

    await this.prisma.notificationLog.update({
      where: { id: log.id },
      data: { attempts: { increment: 1 }, status: "QUEUED", lastError: null },
    });

    try {
      const result = await this.send(log);
      await this.prisma.notificationLog.update({
        where: { id: log.id },
        data: {
          status: result.skipped ? "SKIPPED_PREFERENCE" : "DELIVERED",
          providerName: result.providerName,
          providerMessageId: result.providerMessageId,
          lastError: result.note || null,
          sentAt: result.skipped ? null : new Date(),
        },
      });
    } catch (error) {
      const message = errorMessage(error).slice(0, 4_000);
      const maxAttempts = Number(job.opts.attempts || 3);
      const isFinalAttempt = job.attemptsMade + 1 >= maxAttempts;
      await this.prisma.notificationLog.update({
        where: { id: log.id },
        data: {
          status: isFinalAttempt ? "FAILED" : "QUEUED",
          lastError: message,
        },
      });
      throw error;
    }
  }

  private async processReminder(job: Job<ReminderJobData>): Promise<void> {
    const data = job.data;
    await this.dispatcher.dispatchReminder(data.bookingId, data.eventType, data.expectedStartAt);
  }

  private async send(log: NotificationLog): Promise<NotificationDeliveryResult> {
    switch (log.channel) {
      case "EMAIL": return this.email.send(log);
      case "SMS": return this.sms.send(log);
      case "WHATSAPP": return this.whatsapp.send(log);
      case "PUSH": return this.push.send(log);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([
      this.dispatchWorker?.close(),
      this.remindersWorker?.close(),
    ].filter((value): value is Promise<void> => Boolean(value)));
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
