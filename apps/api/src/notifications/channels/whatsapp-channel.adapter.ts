import { Inject, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { NotificationLog } from "@prisma/client";
import type { NotificationChannelAdapter, NotificationDeliveryResult } from "./channel.types.js";
import { bookingReference, displayStartAt, eventLabel, notificationPayload } from "./channel.types.js";

@Injectable()
export class WhatsAppChannelAdapter implements NotificationChannelAdapter {
  private readonly logger = new Logger(WhatsAppChannelAdapter.name);
  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  async send(log: NotificationLog): Promise<NotificationDeliveryResult> {
    const accessToken = this.config.get<string>("WHATSAPP_ACCESS_TOKEN");
    const phoneNumberId = this.config.get<string>("WHATSAPP_PHONE_NUMBER_ID");
    const templateName = this.config.get<string>("WHATSAPP_TEMPLATE_NAME");
    if (accessToken && phoneNumberId && templateName) {
      const payload = notificationPayload(log);
      const reference = bookingReference(log);
      const businessName = String(payload.businessName || "BrellBook");
      const serviceName = String(payload.serviceName || "Booking");
      const version = this.config.get<string>("WHATSAPP_GRAPH_API_VERSION") || "v23.0";
      const response = await fetch("https://graph.facebook.com/" + version + "/" + phoneNumberId + "/messages", {
        method: "POST",
        headers: { Authorization: "Bearer " + accessToken, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: log.recipientAddress.replace(/^\+/, ""),
          type: "template",
          template: {
            name: templateName,
            language: { code: this.config.get<string>("WHATSAPP_TEMPLATE_LANGUAGE") || "en" },
            components: [{
              type: "body",
              parameters: [
                { type: "text", text: businessName },
                { type: "text", text: serviceName },
                { type: "text", text: reference },
                { type: "text", text: displayStartAt(log) },
                { type: "text", text: eventLabel(log) },
              ],
            }],
          },
        }),
      });
      const result = await response.json().catch(() => ({})) as { messages?: Array<{ id?: string }>; error?: { message?: string } };
      const messageId = result.messages?.[0]?.id;
      if (!response.ok || !messageId) throw new Error("Meta WhatsApp delivery failed (" + response.status + "): " + (result.error?.message || "provider rejected the template"));
      return { providerName: "META_WHATSAPP", providerMessageId: messageId };
    }

    const sid = this.config.get<string>("TWILIO_ACCOUNT_SID");
    const token = this.config.get<string>("TWILIO_AUTH_TOKEN");
    const from = this.config.get<string>("TWILIO_WHATSAPP_FROM");
    if (sid && token && from) {
      const form = new URLSearchParams({
        To: "whatsapp:" + log.recipientAddress,
        From: from.startsWith("whatsapp:") ? from : "whatsapp:" + from,
        Body: eventLabel(log) + " " + bookingReference(log) + " · " + displayStartAt(log),
      });
      const response = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + sid + "/Messages.json", {
        method: "POST",
        headers: {
          Authorization: "Basic " + Buffer.from(sid + ":" + token).toString("base64"),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form,
      });
      const result = await response.json().catch(() => ({})) as { sid?: string };
      if (!response.ok || !result.sid) throw new Error("Twilio WhatsApp delivery failed (" + response.status + ").");
      return { providerName: "TWILIO_WHATSAPP", providerMessageId: result.sid };
    }

    this.logger.log("Preview WhatsApp message simulated for notification " + log.id + " (no external delivery).");
    return { providerName: "PREVIEW_MOCK", providerMessageId: "preview-whatsapp-" + log.id };
  }
}
