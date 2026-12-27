-- Phase 06: reliable, idempotent multi-channel notifications.
-- This migration preserves historical notification rows and converts legacy status/event fields.

BEGIN;

CREATE TYPE "NotificationRecipientType" AS ENUM ('CUSTOMER', 'MERCHANT');
CREATE TYPE "NotificationEventType" AS ENUM (
  'BOOKING_CONFIRMED',
  'BOOKING_CANCELLED',
  'BOOKING_RESCHEDULED',
  'PAYMENT_CONFIRMED',
  'REMINDER_24H',
  'REMINDER_2H',
  'NEW_MERCHANT_BOOKING'
);
CREATE TYPE "DevicePlatform" AS ENUM ('IOS', 'ANDROID');

ALTER TYPE "NotificationStatus" RENAME TO "NotificationStatus_legacy";
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'QUEUED', 'DELIVERED', 'FAILED', 'SKIPPED_PREFERENCE');

ALTER TABLE "notification_logs"
  ADD COLUMN "idempotency_key" VARCHAR(512),
  ADD COLUMN "organization_id" UUID,
  ADD COLUMN "recipient_type" "NotificationRecipientType" NOT NULL DEFAULT 'CUSTOMER',
  ADD COLUMN "recipient_address" VARCHAR(512),
  ADD COLUMN "recipient_user_id" UUID,
  ADD COLUMN "event_type" "NotificationEventType",
  ADD COLUMN "template_key" VARCHAR(120),
  ADD COLUMN "provider_name" VARCHAR(80),
  ADD COLUMN "provider_message_id" VARCHAR(200),
  ADD COLUMN "scheduled_for" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "notification_logs" AS log
SET
  "organization_id" = booking."organization_id",
  "recipient_address" = log."recipient",
  "idempotency_key" = 'legacy:' || log."id"::text,
  "event_type" = CASE log."event"
    WHEN 'BOOKING_CONFIRMED' THEN 'BOOKING_CONFIRMED'::"NotificationEventType"
    WHEN 'BOOKING_CANCELLED' THEN 'BOOKING_CANCELLED'::"NotificationEventType"
    WHEN 'BOOKING_RESCHEDULED' THEN 'BOOKING_RESCHEDULED'::"NotificationEventType"
    WHEN 'PAYMENT_CONFIRMED' THEN 'PAYMENT_CONFIRMED'::"NotificationEventType"
    WHEN 'REMINDER_24H' THEN 'REMINDER_24H'::"NotificationEventType"
    WHEN 'REMINDER_2H' THEN 'REMINDER_2H'::"NotificationEventType"
    WHEN 'NEW_MERCHANT_BOOKING' THEN 'NEW_MERCHANT_BOOKING'::"NotificationEventType"
    WHEN 'BOOKING_AWAITING_PAYMENT' THEN 'NEW_MERCHANT_BOOKING'::"NotificationEventType"
    WHEN 'BOOKING_DECLINED' THEN 'BOOKING_CANCELLED'::"NotificationEventType"
    ELSE 'BOOKING_CONFIRMED'::"NotificationEventType"
  END,
  "template_key" = lower(replace(log."event", '_', '.')),
  "provider_name" = CASE WHEN log."provider_id" IS NULL THEN NULL ELSE 'LEGACY_PROVIDER' END,
  "provider_message_id" = log."provider_id",
  "scheduled_for" = log."created_at",
  "updated_at" = log."created_at"
FROM "bookings" AS booking
WHERE booking."id" = log."booking_id";

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM "notification_logs"
    WHERE "organization_id" IS NULL OR "recipient_address" IS NULL OR "idempotency_key" IS NULL OR "event_type" IS NULL
  ) THEN
    RAISE EXCEPTION 'Phase 06 migration stopped: a legacy notification has no linked booking or recipient. Resolve the orphan record before retrying.';
  END IF;
END $$;

ALTER TABLE "notification_logs"
  ALTER COLUMN "idempotency_key" SET NOT NULL,
  ALTER COLUMN "organization_id" SET NOT NULL,
  ALTER COLUMN "recipient_address" SET NOT NULL,
  ALTER COLUMN "event_type" SET NOT NULL,
  ALTER COLUMN "template_key" SET NOT NULL,
  ALTER COLUMN "status" DROP DEFAULT,
  ALTER COLUMN "status" TYPE "NotificationStatus"
    USING (
      CASE "status"::text
        WHEN 'SENT' THEN 'DELIVERED'
        ELSE "status"::text
      END
    )::"NotificationStatus",
  ALTER COLUMN "status" SET DEFAULT 'PENDING';

ALTER TABLE "notification_logs"
  ALTER COLUMN "last_error" TYPE TEXT,
  DROP COLUMN "recipient",
  DROP COLUMN "event",
  DROP COLUMN "provider_id";

DROP TYPE "NotificationStatus_legacy";

ALTER TABLE "notification_logs"
  ADD CONSTRAINT "notification_logs_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "notification_logs_recipient_user_id_fkey"
    FOREIGN KEY ("recipient_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "notification_logs_idempotency_key_key" ON "notification_logs"("idempotency_key");
CREATE INDEX "notification_logs_organization_id_created_at_idx" ON "notification_logs"("organization_id", "created_at");
CREATE INDEX "notification_logs_organization_id_channel_status_created_at_idx" ON "notification_logs"("organization_id", "channel", "status", "created_at");
CREATE INDEX "notification_logs_recipient_user_id_created_at_idx" ON "notification_logs"("recipient_user_id", "created_at");
CREATE INDEX "notification_logs_status_scheduled_for_idx" ON "notification_logs"("status", "scheduled_for");
DROP INDEX IF EXISTS "notification_logs_booking_id_event_idx";
CREATE INDEX "notification_logs_booking_id_event_type_idx" ON "notification_logs"("booking_id", "event_type");

CREATE TABLE "notification_preferences" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "email_enabled" BOOLEAN NOT NULL DEFAULT true,
  "sms_enabled" BOOLEAN NOT NULL DEFAULT true,
  "whatsapp_enabled" BOOLEAN NOT NULL DEFAULT true,
  "push_enabled" BOOLEAN NOT NULL DEFAULT true,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "notification_preferences_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_preferences_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "notification_preferences_user_id_key" ON "notification_preferences"("user_id");

CREATE TABLE "device_push_tokens" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "platform" "DevicePlatform" NOT NULL,
  "expo_push_token" VARCHAR(255) NOT NULL,
  "device_name" VARCHAR(160),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "device_push_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "device_push_tokens_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "device_push_tokens_expo_push_token_key" ON "device_push_tokens"("expo_push_token");
CREATE INDEX "device_push_tokens_user_id_is_active_idx" ON "device_push_tokens"("user_id", "is_active");

COMMIT;
