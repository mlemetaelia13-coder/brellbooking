-- Phase 07: booking reliability, state recovery and request idempotency.
BEGIN;
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'RESCHEDULED';
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'COMPLETED';
ALTER TYPE "BookingStatus" ADD VALUE IF NOT EXISTS 'NEEDS_MANUAL_RESOLUTION';
ALTER TYPE "PaymentTransactionStatus" ADD VALUE IF NOT EXISTS 'REFUND_DUE';
ALTER TYPE "NotificationEventType" ADD VALUE IF NOT EXISTS 'BOOKING_MANUAL_RESOLUTION';

ALTER TABLE "bookings"
  ADD COLUMN "cancelled_at" TIMESTAMPTZ(6),
  ADD COLUMN "cancel_reason" VARCHAR(1200),
  ADD COLUMN "completed_at" TIMESTAMPTZ(6),
  ADD COLUMN "refund_status" VARCHAR(40) NOT NULL DEFAULT 'NOT_APPLICABLE';

CREATE TABLE "booking_idempotency" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "scope" VARCHAR(240) NOT NULL,
  "key" VARCHAR(240) NOT NULL,
  "request_hash" CHAR(64) NOT NULL,
  "status" VARCHAR(20) NOT NULL DEFAULT 'PROCESSING',
  "response" JSONB,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "booking_idempotency_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "booking_idempotency_scope_key_key" UNIQUE ("scope", "key")
);
CREATE INDEX "booking_idempotency_expires_at_idx" ON "booking_idempotency"("expires_at");
CREATE INDEX "bookings_status_hold_expiry_idx" ON "bookings"("status", "hold_expires_at");
CREATE INDEX "bookings_status_end_time_idx" ON "bookings"("status", "ends_at");
COMMIT;
