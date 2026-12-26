-- BrellBook Phase 04: multi-location business workspace and catalog.
CREATE TABLE "business_profiles" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "display_name" VARCHAR(160) NOT NULL,
  "legal_name" VARCHAR(160),
  "description" VARCHAR(1200),
  "category" VARCHAR(80),
  "email" VARCHAR(320),
  "phone" VARCHAR(32),
  "website" VARCHAR(255),
  "logo_url" TEXT,
  "cover_image_url" TEXT,
  "country_code" CHAR(2) NOT NULL DEFAULT 'TZ',
  "default_currency" CHAR(3) NOT NULL DEFAULT 'TZS',
  "timezone" VARCHAR(80) NOT NULL DEFAULT 'Africa/Dar_es_Salaam',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "business_profiles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "business_profiles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "business_profiles_organization_id_key" ON "business_profiles"("organization_id");

CREATE TABLE "business_locations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "name" VARCHAR(160) NOT NULL,
  "slug" VARCHAR(100) NOT NULL,
  "address_line_1" VARCHAR(200),
  "address_line_2" VARCHAR(200),
  "city" VARCHAR(100),
  "region" VARCHAR(100),
  "postal_code" VARCHAR(24),
  "country_code" CHAR(2) NOT NULL DEFAULT 'TZ',
  "phone" VARCHAR(32),
  "email" VARCHAR(320),
  "timezone" VARCHAR(80) NOT NULL DEFAULT 'Africa/Dar_es_Salaam',
  "currency" CHAR(3) NOT NULL DEFAULT 'TZS',
  "is_primary" BOOLEAN NOT NULL DEFAULT false,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "business_locations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "business_locations_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "business_locations_organization_id_slug_key" ON "business_locations"("organization_id", "slug");
CREATE INDEX "business_locations_organization_id_is_active_is_primary_idx" ON "business_locations"("organization_id", "is_active", "is_primary");

CREATE TABLE "service_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "location_id" UUID,
  "name" VARCHAR(160) NOT NULL,
  "description" VARCHAR(1200),
  "category" VARCHAR(80),
  "duration_minutes" INTEGER NOT NULL,
  "buffer_minutes" INTEGER NOT NULL DEFAULT 0,
  "price" DECIMAL(12,2) NOT NULL,
  "currency" CHAR(3) NOT NULL DEFAULT 'TZS',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "service_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "service_items_duration_minutes_check" CHECK ("duration_minutes" BETWEEN 5 AND 1440),
  CONSTRAINT "service_items_buffer_minutes_check" CHECK ("buffer_minutes" BETWEEN 0 AND 240),
  CONSTRAINT "service_items_price_check" CHECK ("price" >= 0),
  CONSTRAINT "service_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "service_items_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "business_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "service_items_organization_id_is_active_name_idx" ON "service_items"("organization_id", "is_active", "name");
CREATE INDEX "service_items_location_id_is_active_idx" ON "service_items"("location_id", "is_active");

CREATE TABLE "staff_profiles" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "location_id" UUID,
  "name" VARCHAR(120) NOT NULL,
  "title" VARCHAR(100),
  "email" VARCHAR(320),
  "phone" VARCHAR(32),
  "bio" VARCHAR(800),
  "avatar_url" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "staff_profiles_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_profiles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "staff_profiles_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "business_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "staff_profiles_organization_id_is_active_name_idx" ON "staff_profiles"("organization_id", "is_active", "name");
CREATE INDEX "staff_profiles_location_id_is_active_idx" ON "staff_profiles"("location_id", "is_active");

CREATE TABLE "working_hours" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "location_id" UUID NOT NULL,
  "staff_profile_id" UUID,
  "day_of_week" INTEGER NOT NULL,
  "opens_at" VARCHAR(5) NOT NULL DEFAULT '09:00',
  "closes_at" VARCHAR(5) NOT NULL DEFAULT '17:00',
  "is_closed" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "working_hours_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "working_hours_day_of_week_check" CHECK ("day_of_week" BETWEEN 0 AND 6),
  CONSTRAINT "working_hours_time_check" CHECK ("is_closed" OR "opens_at" < "closes_at"),
  CONSTRAINT "working_hours_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "working_hours_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "business_locations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "working_hours_staff_profile_id_fkey" FOREIGN KEY ("staff_profile_id") REFERENCES "staff_profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "working_hours_location_id_staff_profile_id_day_of_week_key" ON "working_hours"("location_id", "staff_profile_id", "day_of_week");
CREATE INDEX "working_hours_organization_id_location_id_day_of_week_idx" ON "working_hours"("organization_id", "location_id", "day_of_week");

CREATE TABLE "resource_items" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "location_id" UUID,
  "name" VARCHAR(120) NOT NULL,
  "type" VARCHAR(40) NOT NULL DEFAULT 'GENERAL',
  "capacity" INTEGER NOT NULL DEFAULT 1,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "resource_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "resource_items_capacity_check" CHECK ("capacity" > 0),
  CONSTRAINT "resource_items_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "resource_items_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "business_locations"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "resource_items_organization_id_is_active_name_idx" ON "resource_items"("organization_id", "is_active", "name");
CREATE INDEX "resource_items_location_id_is_active_idx" ON "resource_items"("location_id", "is_active");

CREATE TABLE "business_policies" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "cancellation_window_hours" INTEGER NOT NULL DEFAULT 24,
  "minimum_advance_hours" INTEGER NOT NULL DEFAULT 1,
  "maximum_advance_days" INTEGER NOT NULL DEFAULT 90,
  "allow_reschedule" BOOLEAN NOT NULL DEFAULT true,
  "require_approval" BOOLEAN NOT NULL DEFAULT false,
  "deposit_required" BOOLEAN NOT NULL DEFAULT false,
  "deposit_percentage" INTEGER NOT NULL DEFAULT 0,
  "cancellation_terms" VARCHAR(1200),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "business_policies_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "business_policies_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "business_policies_cancellation_window_hours_check" CHECK ("cancellation_window_hours" BETWEEN 0 AND 720),
  CONSTRAINT "business_policies_minimum_advance_hours_check" CHECK ("minimum_advance_hours" BETWEEN 0 AND 8760),
  CONSTRAINT "business_policies_maximum_advance_days_check" CHECK ("maximum_advance_days" BETWEEN 1 AND 730),
  CONSTRAINT "business_policies_deposit_percentage_check" CHECK ("deposit_percentage" BETWEEN 0 AND 100)
);
CREATE UNIQUE INDEX "business_policies_organization_id_key" ON "business_policies"("organization_id");
