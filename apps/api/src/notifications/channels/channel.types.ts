import type { NotificationLog } from "@prisma/client";

export type NotificationDeliveryResult = {
  providerName: string;
  providerMessageId: string | null;
  skipped?: boolean;
  note?: string;
};

export interface NotificationChannelAdapter {
  send(log: NotificationLog): Promise<NotificationDeliveryResult>;
}

export function notificationPayload(log: NotificationLog): Record<string, unknown> {
  return log.payload && typeof log.payload === "object" && !Array.isArray(log.payload)
    ? log.payload as Record<string, unknown>
    : {};
}

export function bookingReference(log: NotificationLog): string {
  const payload = notificationPayload(log);
  return String(payload.referenceCode || payload.bookingReference || "BrellBook");
}

export function displayStartAt(log: NotificationLog): string {
  const payload = notificationPayload(log);
  const value = payload.startAt;
  if (typeof value !== "string") return "the scheduled time";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-TZ", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Dar_es_Salaam",
  }).format(date);
}

export function eventLabel(log: NotificationLog): string {
  const payload = notificationPayload(log);
  const service = String(payload.serviceName || "your booking");
  switch (log.eventType) {
    case "BOOKING_CONFIRMED": return service + " is confirmed.";
    case "BOOKING_CANCELLED": return service + " was cancelled.";
    case "BOOKING_RESCHEDULED": return service + " has a new appointment time.";
    case "BOOKING_MANUAL_RESOLUTION": return "Payment was received after the booking hold expired. Our team will contact you about a refund or resolution.";
    case "PAYMENT_CONFIRMED": return "Payment for " + service + " was confirmed.";
    case "REMINDER_24H": return "Your booking is tomorrow.";
    case "REMINDER_2H": return "Your booking starts in about two hours.";
    case "NEW_MERCHANT_BOOKING": return "A new customer booking was received.";
  }
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] || character);
}
