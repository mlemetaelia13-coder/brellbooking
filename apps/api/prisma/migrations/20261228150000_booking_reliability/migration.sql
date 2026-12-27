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
  ADD COLUMN "refund_status" VARCHAR(40) NOT NULL DEFAULT 'NOT_APPLICABLE',
  ADD COLUMN "requested_seats" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_requested_seats_check" CHECK ("requested_seats" > 0);

ALTER TABLE "service_items" ADD COLUMN "resource_type" VARCHAR(40);
ALTER TABLE "booking_allocations" ADD COLUMN "seats_reserved" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "booking_allocations" ADD CONSTRAINT "booking_allocations_seats_reserved_check" CHECK ("seats_reserved" > 0);
CREATE INDEX "booking_allocations_resource_times_idx" ON "booking_allocations"("resource_id","starts_at","ends_at","status");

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
