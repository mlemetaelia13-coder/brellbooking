import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";

@Injectable()
export class NotificationOutboxService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async enqueueBookingEvent(
    booking: { id: string; customerEmail?: string | null; customerPhone?: string | null; bookingReference: string },
    event: string,
    payload: Record<string, unknown> = {},
  ): Promise<void> {
    const rows: Prisma.NotificationLogCreateManyInput[] = [];
    const details = { ...payload, bookingReference: booking.bookingReference } as Prisma.InputJsonValue;
    if (booking.customerEmail) rows.push({ bookingId: booking.id, channel: "EMAIL", status: "QUEUED", recipient: booking.customerEmail, event, payload: details });
    if (booking.customerPhone) {
      rows.push({ bookingId: booking.id, channel: "SMS", status: "QUEUED", recipient: booking.customerPhone, event, payload: details });
      rows.push({ bookingId: booking.id, channel: "WHATSAPP", status: "QUEUED", recipient: booking.customerPhone, event, payload: details });
    }
    if (rows.length) await this.prisma.notificationLog.createMany({ data: rows });
  }
}