import { Inject, Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { NotificationLog } from "@prisma/client";
import type { NotificationChannelAdapter, NotificationDeliveryResult } from "./channel.types.js";
import { bookingReference, displayStartAt, escapeHtml, eventLabel, notificationPayload } from "./channel.types.js";

@Injectable()
export class EmailChannelAdapter implements NotificationChannelAdapter {
  private readonly logger = new Logger(EmailChannelAdapter.name);
  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  async send(log: NotificationLog): Promise<NotificationDeliveryResult> {
    const payload = notificationPayload(log);
    const reference = bookingReference(log);
    const business = String(payload.businessName || "BrellBook");
    const service = String(payload.serviceName || "Booking");
    const paidAmount = payload.paidAmount ?? payload.amount;
    const paidCurrency = payload.paidCurrency ?? payload.currency;
    const amount = paidAmount === undefined ? "" : String(paidCurrency || "") + " " + String(paidAmount);
    const confirmationCode = payload.confirmationCode ? String(payload.confirmationCode) : "";
    const paymentMethod = payload.paymentMethod ? String(payload.paymentMethod) : "";
    const merchantReference = payload.merchantReference ? String(payload.merchantReference) : "";
    const subject = reference + " · " + eventLabel(log);
    const receiptLines = [
      amount ? "Amount: " + amount : "",
      confirmationCode ? "Receipt: " + confirmationCode : "",
      paymentMethod ? "Payment method: " + paymentMethod : "",
      merchantReference ? "Merchant reference: " + merchantReference : "",
    ].filter(Boolean);
    const text = [
      "BrellBook — " + business,
      eventLabel(log),
      "Reference: " + reference,
      "Service: " + service,
      "Appointment: " + displayStartAt(log),
      ...receiptLines,
    ].join("\n");

    const receiptHtml = [
      amount ? '<p style="margin:14px 0 4px;font-size:13px;color:#64748b">Amount</p><strong>' + escapeHtml(amount) + "</strong>" : "",
      confirmationCode ? '<p style="margin:14px 0 4px;font-size:13px;color:#64748b">Payment receipt</p><strong>' + escapeHtml(confirmationCode) + "</strong>" : "",
      paymentMethod ? '<p style="margin:14px 0 4px;font-size:13px;color:#64748b">Payment method</p><strong>' + escapeHtml(paymentMethod) + "</strong>" : "",
      merchantReference ? '<p style="margin:14px 0 4px;font-size:13px;color:#64748b">Merchant reference</p><strong>' + escapeHtml(merchantReference) + "</strong>" : "",
    ].join("");

    const html = [
      '<!doctype html><html><body style="margin:0;background:#f8fafc;padding:32px;font-family:Manrope,Arial,sans-serif;color:#101820">',
      '<table role="presentation" style="max-width:560px;margin:auto;background:#fff;border:1px solid #e2e8f0;border-radius:20px;padding:28px;width:100%">',
      '<tr><td><div style="color:#0d9488;font-size:12px;font-weight:800;letter-spacing:2px">BRELLBOOK</div>',
      '<h1 style="font-size:22px;line-height:1.3;margin:18px 0 8px">' + escapeHtml(eventLabel(log)) + "</h1>",
      '<p style="margin:0;color:#64748b">' + escapeHtml(business) + "</p>",
      '<div style="margin:24px 0;padding:18px;border-radius:14px;background:#f1f5f9">',
      '<p style="margin:0 0 10px;font-size:12px;color:#64748b">BOOKING REFERENCE</p><strong style="font-size:20px;color:#0d9488">' + escapeHtml(reference) + "</strong>",
      '<p style="margin:18px 0 4px;font-size:13px;color:#64748b">Service</p><strong>' + escapeHtml(service) + "</strong>",
      '<p style="margin:14px 0 4px;font-size:13px;color:#64748b">Appointment</p><strong>' + escapeHtml(displayStartAt(log)) + "</strong>",
      receiptHtml,
      '</div><p style="font-size:12px;color:#64748b">Keep this reference for your booking pass and future updates.</p>',
      '<p style="font-size:11px;color:#94a3b8">Built by Brell · Connect. Book. Discover.</p></td></tr></table></body></html>',
    ].join("");

    const apiKey = this.config.get<string>("RESEND_API_KEY");
    const from = this.config.get<string>("MAIL_FROM");

    if (!apiKey || !from) {
      this.logger.log("Preview email simulated for notification " + log.id + " (no external delivery).");
      return { providerName: "PREVIEW_MOCK", providerMessageId: "preview-email-" + log.id };
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: "Bearer " + apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ from, to: [log.recipientAddress], subject, text, html }),
    });
    const result = await response.json().catch(() => ({})) as { id?: string; message?: string };
    if (!response.ok || !result.id) {
      throw new Error("Resend delivery failed (" + response.status + "): " + (result.message || "provider rejected the message"));
    }
    return { providerName: "RESEND", providerMessageId: result.id };
  }
}
