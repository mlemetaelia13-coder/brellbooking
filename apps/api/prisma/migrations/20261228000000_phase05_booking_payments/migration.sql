-- BrellBook Phase 05: public booking, availability, payment and notification foundation.
CREATE TYPE "BookingStatus" AS ENUM ('HELD','PENDING_PAYMENT','PENDING_APPROVAL','CONFIRMED','DECLINED','CANCELLED','EXPIRED');
CREATE TYPE "PaymentTransactionStatus" AS ENUM ('INITIATED','PENDING','COMPLETED','FAILED','REFUNDED');
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL','PUSH','SMS','WHATSAPP');
CREATE TYPE "NotificationStatus" AS ENUM ('QUEUED','SENT','FAILED');

ALTER TABLE "business_profiles" ADD COLUMN "is_published" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "is_verified" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "service_items" ADD COLUMN "buffer_before_minutes" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "buffer_after_minutes" INTEGER NOT NULL DEFAULT 15, ADD COLUMN "min_lead_time_minutes" INTEGER NOT NULL DEFAULT 60, ADD COLUMN "max_advance_days" INTEGER NOT NULL DEFAULT 60, ADD COLUMN "usd_price" DECIMAL(12,2);
ALTER TABLE "business_policies" ADD COLUMN "buffer_before_minutes" INTEGER NOT NULL DEFAULT 0, ADD COLUMN "buffer_after_minutes" INTEGER NOT NULL DEFAULT 15, ADD COLUMN "min_lead_time_minutes" INTEGER NOT NULL DEFAULT 60, ADD COLUMN "max_advance_days" INTEGER NOT NULL DEFAULT 60;

CREATE TABLE "break_periods" (
"id" UUID NOT NULL DEFAULT gen_random_uuid(), "organization_id" UUID NOT NULL, "location_id" UUID, "staff_profile_id" UUID,
"day_of_week" INTEGER NOT NULL, "start_time" VARCHAR(5) NOT NULL, "end_time" VARCHAR(5) NOT NULL, "label" VARCHAR(120) NOT NULL,
"created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
CONSTRAINT "break_periods_pkey" PRIMARY KEY ("id"),
CONSTRAINT "break_periods_day_check" CHECK ("day_of_week" BETWEEN 0 AND 6),
CONSTRAINT "break_periods_time_check" CHECK ("start_time" < "end_time"),
CONSTRAINT "break_periods_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
CONSTRAINT "break_periods_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "business_locations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
CONSTRAINT "break_periods_staff_profile_id_fkey" FOREIGN KEY ("staff_profile_id") REFERENCES "staff_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE INDEX "break_periods_org_day_idx" ON "break_periods"("organization_id","day_of_week");
CREATE INDEX "break_periods_location_day_idx" ON "break_periods"("location_id","day_of_week");
CREATE INDEX "break_periods_staff_day_idx" ON "break_periods"("staff_profile_id","day_of_week");

CREATE TABLE "bookings" (
"id" UUID NOT NULL DEFAULT gen_random_uuid(), "organization_id" UUID NOT NULL, "location_id" UUID NOT NULL, "service_item_id" UUID NOT NULL,
"staff_profile_id" UUID, "customer_user_id" UUID, "booking_reference" VARCHAR(32) NOT NULL, "customer_name" VARCHAR(160),
"customer_email" VARCHAR(320), "customer_phone" VARCHAR(32), "starts_at" TIMESTAMPTZ(6) NOT NULL, "ends_at" TIMESTAMPTZ(6) NOT NULL,
"status" "BookingStatus" NOT NULL DEFAULT 'HELD', "hold_expires_at" TIMESTAMPTZ(6), "amount" DECIMAL(12,2) NOT NULL,
"currency" CHAR(3) NOT NULL DEFAULT 'TZS', "payment_required" BOOLEAN NOT NULL DEFAULT false, "pass_code" VARCHAR(32), "notes" VARCHAR(1200),
"created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
CONSTRAINT "bookings_pkey" PRIMARY KEY ("id"), CONSTRAINT "bookings_booking_reference_key" UNIQUE ("booking_reference"),
CONSTRAINT "bookings_pass_code_key" UNIQUE ("pass_code"),
CONSTRAINT "bookings_org_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
CONSTRAINT "bookings_location_fkey" FOREIGN KEY ("location_id") REFERENCES "business_locations"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
CONSTRAINT "bookings_service_fkey" FOREIGN KEY ("service_item_id") REFERENCES "service_items"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
CONSTRAINT "bookings_staff_fkey" FOREIGN KEY ("staff_profile_id") REFERENCES "staff_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
CONSTRAINT "bookings_customer_fkey" FOREIGN KEY ("customer_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE);
CREATE INDEX "bookings_org_start_status_idx" ON "bookings"("organization_id","starts_at","status");
CREATE INDEX "bookings_location_start_status_idx" ON "bookings"("location_id","starts_at","status");
CREATE INDEX "bookings_staff_start_status_idx" ON "bookings"("staff_profile_id","starts_at","status");
CREATE INDEX "bookings_customer_email_idx" ON "bookings"("customer_email","created_at");

CREATE TABLE "booking_allocations" (
"id" UUID NOT NULL DEFAULT gen_random_uuid(), "booking_id" UUID NOT NULL, "organization_id" UUID NOT NULL, "location_id" UUID NOT NULL,
"staff_profile_id" UUID, "resource_id" UUID, "starts_at" TIMESTAMPTZ(6) NOT NULL, "ends_at" TIMESTAMPTZ(6) NOT NULL,
"status" "BookingStatus" NOT NULL, "expires_at" TIMESTAMPTZ(6), "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
CONSTRAINT "booking_allocations_pkey" PRIMARY KEY ("id"),
CONSTRAINT "booking_allocations_time_check" CHECK ("ends_at" > "starts_at"),
CONSTRAINT "booking_allocations_booking_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE,
CONSTRAINT "booking_allocations_org_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
CONSTRAINT "booking_allocations_location_fkey" FOREIGN KEY ("location_id") REFERENCES "business_locations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
CONSTRAINT "booking_allocations_staff_fkey" FOREIGN KEY ("staff_profile_id") REFERENCES "staff_profiles"("id") ON DELETE SET NULL ON UPDATE CASCADE,
CONSTRAINT "booking_allocations_resource_fkey" FOREIGN KEY ("resource_id") REFERENCES "resource_items"("id") ON DELETE SET NULL ON UPDATE CASCADE);
CREATE INDEX "booking_allocations_org_times_idx" ON "booking_allocations"("organization_id","location_id","starts_at","ends_at","status");
CREATE INDEX "booking_allocations_staff_times_idx" ON "booking_allocations"("staff_profile_id","starts_at","ends_at","status");
CREATE INDEX "booking_allocations_expiry_idx" ON "booking_allocations"("expires_at");

CREATE TABLE "booking_status_logs" (
"id" UUID NOT NULL DEFAULT gen_random_uuid(), "booking_id" UUID NOT NULL, "from_status" "BookingStatus", "to_status" "BookingStatus" NOT NULL,
"actor_user_id" UUID, "actor_type" VARCHAR(20) NOT NULL DEFAULT 'SYSTEM', "reason" VARCHAR(1200), "metadata" JSONB NOT NULL DEFAULT '{}',
"created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "booking_status_logs_pkey" PRIMARY KEY ("id"),
CONSTRAINT "booking_status_logs_booking_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE INDEX "booking_status_logs_booking_created_idx" ON "booking_status_logs"("booking_id","created_at");

CREATE TABLE "payment_transactions" (
"id" UUID NOT NULL DEFAULT gen_random_uuid(), "booking_id" UUID NOT NULL, "merchant_reference" VARCHAR(50) NOT NULL,
"pesapal_tracking_id" VARCHAR(80), "amount" DECIMAL(12,2) NOT NULL, "currency" CHAR(3) NOT NULL,
"status" "PaymentTransactionStatus" NOT NULL DEFAULT 'INITIATED', "payment_method" VARCHAR(80), "confirmation_code" VARCHAR(120),
"payment_account" VARCHAR(120), "raw_status" JSONB, "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
"updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "completed_at" TIMESTAMPTZ(6),
CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id"), CONSTRAINT "payment_transactions_merchant_ref_key" UNIQUE ("merchant_reference"),
CONSTRAINT "payment_transactions_tracking_key" UNIQUE ("pesapal_tracking_id"),
CONSTRAINT "payment_transactions_booking_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE INDEX "payment_transactions_booking_status_idx" ON "payment_transactions"("booking_id","status");

CREATE TABLE "notification_logs" (
"id" UUID NOT NULL DEFAULT gen_random_uuid(), "booking_id" UUID, "channel" "NotificationChannel" NOT NULL,
"status" "NotificationStatus" NOT NULL DEFAULT 'QUEUED', "recipient" VARCHAR(320) NOT NULL, "event" VARCHAR(80) NOT NULL,
"payload" JSONB NOT NULL DEFAULT '{}', "provider_id" VARCHAR(160), "attempts" INTEGER NOT NULL DEFAULT 0,
"last_error" VARCHAR(1200), "sent_at" TIMESTAMPTZ(6), "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
CONSTRAINT "notification_logs_pkey" PRIMARY KEY ("id"),
CONSTRAINT "notification_logs_booking_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE SET NULL ON UPDATE CASCADE);
CREATE INDEX "notification_logs_status_created_idx" ON "notification_logs"("status","created_at");
CREATE INDEX "notification_logs_booking_event_idx" ON "notification_logs"("booking_id","event");

CREATE TABLE "business_photos" (
"id" UUID NOT NULL DEFAULT gen_random_uuid(), "organization_id" UUID NOT NULL, "location_id" UUID, "url" TEXT NOT NULL,
"alt_text" VARCHAR(240), "sort_order" INTEGER NOT NULL DEFAULT 0, "is_active" BOOLEAN NOT NULL DEFAULT true,
"created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "business_photos_pkey" PRIMARY KEY ("id"),
CONSTRAINT "business_photos_org_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
CONSTRAINT "business_photos_location_fkey" FOREIGN KEY ("location_id") REFERENCES "business_locations"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE INDEX "business_photos_org_active_order_idx" ON "business_photos"("organization_id","is_active","sort_order");

CREATE TABLE "customer_reviews" (
"id" UUID NOT NULL DEFAULT gen_random_uuid(), "organization_id" UUID NOT NULL, "customer_name" VARCHAR(160) NOT NULL,
"rating" SMALLINT NOT NULL, "body" VARCHAR(1200), "is_verified" BOOLEAN NOT NULL DEFAULT false, "is_published" BOOLEAN NOT NULL DEFAULT false,
"created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, CONSTRAINT "customer_reviews_pkey" PRIMARY KEY ("id"),
CONSTRAINT "customer_reviews_rating_check" CHECK ("rating" BETWEEN 1 AND 5),
CONSTRAINT "customer_reviews_org_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE);
CREATE INDEX "customer_reviews_org_verified_idx" ON "customer_reviews"("organization_id","is_verified","is_published","created_at");