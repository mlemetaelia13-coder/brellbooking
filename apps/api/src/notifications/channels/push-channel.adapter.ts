import { Inject, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Expo } from "expo-server-sdk";
import type { NotificationLog } from "@prisma/client";
import { PrismaService } from "../../prisma/prisma.service.js";
import type { NotificationChannelAdapter, NotificationDeliveryResult } from "./channel.types.js";
import { bookingReference, eventLabel, notificationPayload } from "./channel.types.js";

@Injectable()
export class PushChannelAdapter implements NotificationChannelAdapter {
  private readonly logger = new Logger(PushChannelAdapter.name);
  private readonly expo: Expo;

  constructor(@Inject(ConfigService) config: ConfigService, @Inject(PrismaService) private readonly prisma: PrismaService) {
    const accessToken = config.get<string>("EXPO_ACCESS_TOKEN");
    this.expo = new Expo(accessToken ? { accessToken } : {});
  }

  async send(log: NotificationLog): Promise<NotificationDeliveryResult> {
    const token = log.recipientAddress;
    if (!Expo.isExpoPushToken(token)) {
      await this.deactivateToken(token);
      return { providerName: "EXPO_PUSH", providerMessageId: null, skipped: true, note: "Invalid Expo push token was deactivated." };
    }

    const payload = notificationPayload(log);
    const reference = bookingReference(log);
    const message = {
      to: token,
      sound: "default" as const,
      title: "BrellBook · " + String(payload.businessName || "Booking update"),
      body: eventLabel(log),
      data: {
        eventType: log.eventType,
        bookingReference: reference,
        deepLink: "/booking-pass/" + encodeURIComponent(reference),
      },
    };
    const chunks = this.expo.chunkPushNotifications([message]);
    const tickets = (await Promise.all(chunks.map((chunk) => this.expo.sendPushNotificationsAsync(chunk)))).flat();
    const ticket = tickets[0];
    if (!ticket) throw new Error("Expo Push did not return a delivery ticket.");
    if (ticket.status === "error") {
      if (ticket.details?.error === "DeviceNotRegistered") {
        await this.deactivateToken(token);
        return { providerName: "EXPO_PUSH", providerMessageId: null, skipped: true, note: "Expo reported DeviceNotRegistered; token deactivated." };
      }
      throw new Error("Expo Push delivery failed: " + ticket.message);
    }
    return { providerName: "EXPO_PUSH", providerMessageId: ticket.id };
  }

  private async deactivateToken(expoPushToken: string): Promise<void> {
    await this.prisma.devicePushToken.updateMany({
      where: { expoPushToken },
      data: { isActive: false },
    });
    this.logger.warn("Deactivated an invalid Expo push token.");
  }
}
