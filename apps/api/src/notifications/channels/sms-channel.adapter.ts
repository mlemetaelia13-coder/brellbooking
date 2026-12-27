import { Inject, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { NotificationLog } from "@prisma/client";
import type { NotificationChannelAdapter, NotificationDeliveryResult } from "./channel.types.js";
import { bookingReference, displayStartAt, eventLabel } from "./channel.types.js";

@Injectable()
export class SmsChannelAdapter implements NotificationChannelAdapter {
  private readonly logger = new Logger(SmsChannelAdapter.name);
  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  async send(log: NotificationLog): Promise<NotificationDeliveryResult> {
    const message = "BrellBook: " + eventLabel(log) + " " + bookingReference(log) + ". " + displayStartAt(log) + ".";
    const atUsername = this.config.get<string>("AFRICASTALKING_USERNAME");
    const atKey = this.config.get<string>("AFRICASTALKING_API_KEY");
    if (atUsername && atKey) {
      const body = new URLSearchParams({ username: atUsername, to: log.recipientAddress, message });
      const sender = this.config.get<string>("AFRICASTALKING_SENDER_ID");
      if (sender) body.set("from", sender);
      const response = await fetch("https://api.africastalking.com/version1/messaging", {
        method: "POST",
        headers: { apiKey: atKey, Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      const result = await response.json().catch(() => ({})) as {
        SMSMessageData?: { Recipients?: Array<{ status?: string; messageId?: string; statusCode?: number }> };
      };
      const recipient = result.SMSMessageData?.Recipients?.[0];
      if (!response.ok || !recipient || (recipient.statusCode !== undefined && recipient.statusCode !== 101)) {
        throw new Error("Africa's Talking SMS delivery failed (" + response.status + ").");
      }
      return { providerName: "AFRICASTALKING_SMS", providerMessageId: recipient.messageId || null };
    }

    const sid = this.config.get<string>("TWILIO_ACCOUNT_SID");
    const token = this.config.get<string>("TWILIO_AUTH_TOKEN");
    const from = this.config.get<string>("TWILIO_SMS_FROM");
    if (sid && token && from) {
      const form = new URLSearchParams({ To: log.recipientAddress, From: from, Body: message });
      const response = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + sid + "/Messages.json", {
        method: "POST",
        headers: {
          Authorization: "Basic " + Buffer.from(sid + ":" + token).toString("base64"),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form,
      });
      const result = await response.json().catch(() => ({})) as { sid?: string; message?: string };
      if (!response.ok || !result.sid) throw new Error("Twilio SMS delivery failed (" + response.status + ").");
      return { providerName: "TWILIO_SMS", providerMessageId: result.sid };
    }

    this.logger.log("Preview SMS simulated for notification " + log.id + " (no external delivery).");
    return { providerName: "PREVIEW_MOCK", providerMessageId: "preview-sms-" + log.id };
  }
}
