import { Inject, Injectable, Logger } from "@nestjs/common";
import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { NotificationEventType, NotificationChannel } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";
import { NotificationQueuesService } from "./notification-queues.service.js";

type Recipient = {
  type: "CUSTOMER" | "MERCHANT";
  userId: string | null;
  email: string | null;
  phone: string | null;
};

@Injectable()
export class NotificationDispatcherService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationDispatcherService.name);
  private pendingPoll: ReturnType<typeof setInterval> | null = null;
  private flushing = false;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(NotificationQueuesService) private readonly queues: NotificationQueuesService,
  ) {}

  onModuleInit(): void {
    this.pendingPoll = setInterval(() => void this.flushPending(), 15_000);
    this.pendingPoll.unref?.();
    void this.flushPending();
  }

  onModuleDestroy(): void {
    if (this.pendingPoll) clearInterval(this.pendingPoll);
  }

  async enqueueBookingEvent(
    bookingInput: { id: string } | string,
    eventType: NotificationEventType,
    extraPayload: Record<string, unknown> = {},
  ): Promise<void> {
    const bookingId = typeof bookingInput === "string" ? bookingInput : bookingInput.id;
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        serviceItem: { select: { name: true } },
        organization: {
          include: {
            businessProfile: { select: { displayName: true } },
            owner: { select: { id: true, email: true, phone: true } },
          },
        },
      },
    });
    if (!booking) {
      this.logger.warn("Notification event ignored because booking " + bookingId + " no longer exists.");
      return;
    }

    const payload: Prisma.InputJsonObject = {
      referenceCode: booking.bookingReference,
      bookingReference: booking.bookingReference,
      businessName: booking.organization.businessProfile?.displayName || booking.organization.name,
      serviceName: booking.serviceItem.name,
      startAt: booking.startsAt.toISOString(),
      amount: booking.amount.toString(),
      currency: booking.currency.trim(),
      ...toJsonObject(extraPayload),
    };

    let matchedCustomer: { id: string } | null = null;
    if (!booking.customerUserId) {
      // When both contacts exist, require them to identify the same account.
      // This avoids attaching push tokens/preferences from two different users.
      if (booking.customerEmail && booking.customerPhone) {
        matchedCustomer = await this.prisma.user.findFirst({
          where: {
            email: booking.customerEmail.toLowerCase(),
            phone: booking.customerPhone,
          },
          select: { id: true },
        });
      } else if (booking.customerEmail) {
        matchedCustomer = await this.prisma.user.findUnique({
          where: { email: booking.customerEmail.toLowerCase() },
          select: { id: true },
        });
      } else if (booking.customerPhone) {
        matchedCustomer = await this.prisma.user.findFirst({
          where: { phone: booking.customerPhone },
          select: { id: true },
        });
      }
    }
    const customer: Recipient = {
      type: "CUSTOMER",
      userId: booking.customerUserId || matchedCustomer?.id || null,
      email: booking.customerEmail,
      phone: booking.customerPhone,
    };
    const merchant: Recipient = {
      type: "MERCHANT",
      userId: booking.organization.owner.id,
      email: booking.organization.owner.email,
      phone: booking.organization.owner.phone,
    };

    const recipients = eventType === "NEW_MERCHANT_BOOKING"
      ? [merchant]
      : eventType === "REMINDER_24H" || eventType === "REMINDER_2H"
        ? [customer]
        : [customer, merchant];

    for (const recipient of recipients) {
      const preference = recipient.userId
        ? await this.prisma.notificationPreference.findUnique({ where: { userId: recipient.userId } })
        : null;

      if (recipient.email) {
        await this.persistAndQueue({
          bookingId, organizationId: booking.organizationId, recipient, channel: "EMAIL",
          address: recipient.email, enabled: preference?.emailEnabled ?? true,
          eventType, payload,
        });
      }
      if (recipient.phone) {
        await this.persistAndQueue({
          bookingId, organizationId: booking.organizationId, recipient, channel: "SMS",
          address: recipient.phone, enabled: preference?.smsEnabled ?? true,
          eventType, payload,
        });
        await this.persistAndQueue({
          bookingId, organizationId: booking.organizationId, recipient, channel: "WHATSAPP",
          address: recipient.phone, enabled: preference?.whatsappEnabled ?? true,
          eventType, payload,
        });
      }
      if (recipient.userId) {
        const tokens = await this.prisma.devicePushToken.findMany({
          where: { userId: recipient.userId, isActive: true },
          select: { expoPushToken: true },
        });
        for (const token of tokens) {
          await this.persistAndQueue({
            bookingId, organizationId: booking.organizationId, recipient, channel: "PUSH",
            address: token.expoPushToken, enabled: preference?.pushEnabled ?? true,
            eventType, payload,
          });
        }
      }
    }
  }

  async scheduleBookingReminders(bookingId: string): Promise<void> {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { id: true, status: true, startsAt: true },
    });
    if (!booking || !["CONFIRMED", "RESCHEDULED"].includes(booking.status)) return;
    try {
      await this.queues.scheduleBookingReminders(booking.id, booking.startsAt);
    } catch (error) {
      this.logger.warn("Booking reminder scheduling deferred for " + bookingId + ": " + errorMessage(error));
    }
  }

  async cancelBookingReminders(bookingId: string): Promise<void> {
    try {
      await this.queues.cancelBookingReminders(bookingId);
    } catch (error) {
      this.logger.warn("Booking reminder cleanup deferred for " + bookingId + ": " + errorMessage(error));
    }
  }

  async dispatchReminder(
    bookingId: string,
    eventType: Extract<NotificationEventType, "REMINDER_24H" | "REMINDER_2H">,
    expectedStartAt: string,
  ): Promise<void> {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { id: true, status: true, startsAt: true },
    });
    if (
      !booking ||
      !["CONFIRMED", "RESCHEDULED"].includes(booking.status) ||
      booking.startsAt.toISOString() !== expectedStartAt
    ) return;

    await this.enqueueBookingEvent(bookingId, eventType, { reminder: true });
  }

  async retryFailedLog(id: string, organizationId: string, branchScope: string[] = []) {
    const log = await this.prisma.notificationLog.findFirst({
      where: {
        id,
        organizationId,
        ...(branchScope.length ? { booking: { is: { locationId: { in: branchScope } } } } : {}),
      },
    });
    if (!log) return null;
    if (log.status !== "FAILED") {
      return { id: log.id, status: log.status, queued: false, message: "Only failed notifications can be retried." };
    }

    await this.prisma.notificationLog.update({
      where: { id: log.id },
      data: { status: "PENDING", lastError: null, scheduledFor: new Date() },
    });
    const queued = await this.queues.enqueueNotification(log.id);
    if (queued) {
      await this.prisma.notificationLog.update({ where: { id: log.id }, data: { status: "QUEUED" } });
    }
    return {
      id: log.id,
      status: queued ? "QUEUED" : "PENDING",
      queued,
      message: queued ? "Notification retry added to the queue." : "Redis is unavailable; retry remains in the outbox.",
    };
  }

  private async persistAndQueue(input: {
    bookingId: string;
    organizationId: string;
    recipient: Recipient;
    channel: NotificationChannel;
    address: string;
    enabled: boolean;
    eventType: NotificationEventType;
    payload: Prisma.InputJsonObject;
  }): Promise<void> {
    const idempotencyKey = [
      "booking", input.bookingId, input.eventType, input.recipient.type, input.channel,
      input.address.trim().toLowerCase(),
    ].join(":");
    const data = {
      organizationId: input.organizationId,
      bookingId: input.bookingId,
      recipientType: input.recipient.type,
      recipientAddress: input.address,
      recipientUserId: input.recipient.userId,
      channel: input.channel,
      eventType: input.eventType,
      templateKey: input.eventType.toLowerCase() + "." + input.channel.toLowerCase(),
      payload: input.payload,
      status: input.enabled ? "PENDING" as const : "SKIPPED_PREFERENCE" as const,
      scheduledFor: new Date(),
    };

    let log;
    try {
      log = await this.prisma.notificationLog.upsert({
        where: { idempotencyKey },
        create: { idempotencyKey, ...data },
        update: {},
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") throw error;
      log = await this.prisma.notificationLog.findUnique({ where: { idempotencyKey } });
      if (!log) throw error;
    }

    if (!input.enabled || log.status !== "PENDING") return;
    const queued = await this.queues.enqueueNotification(log.id);
    if (queued) {
      await this.prisma.notificationLog.updateMany({
        where: { id: log.id, status: "PENDING" },
        data: { status: "QUEUED", lastError: null },
      });
    }
  }

  private async flushPending(): Promise<void> {
    if (this.flushing || !this.queues.enabled) return;
    this.flushing = true;
    try {
      const pending = await this.prisma.notificationLog.findMany({
        where: { status: "PENDING", scheduledFor: { lte: new Date() } },
        orderBy: { createdAt: "asc" },
        take: 50,
        select: { id: true },
      });
      for (const item of pending) {
        const queued = await this.queues.enqueueNotification(item.id);
        if (queued) {
          await this.prisma.notificationLog.updateMany({
            where: { id: item.id, status: "PENDING" },
            data: { status: "QUEUED" },
          });
        }
      }
    } catch (error) {
      this.logger.error("Could not flush pending notifications: " + errorMessage(error));
    } finally {
      this.flushing = false;
    }
  }
}

function toJsonObject(value: Record<string, unknown>): Prisma.InputJsonObject {
  const output: Record<string, Prisma.InputJsonValue | null> = {};
  for (const [key, item] of Object.entries(value)) {
    if (item === null || typeof item === "string" || typeof item === "number" || typeof item === "boolean") {
      if (item === null) output[key] = null;
      else output[key] = item;
    } else if (item instanceof Date) {
      output[key] = item.toISOString();
    } else if (Array.isArray(item)) {
      output[key] = item.filter((entry) =>
        entry === null || ["string", "number", "boolean"].includes(typeof entry),
      ) as Prisma.InputJsonArray;
    } else if (item && typeof item === "object") {
      output[key] = toJsonObject(item as Record<string, unknown>);
    }
  }
  return output as Prisma.InputJsonObject;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
