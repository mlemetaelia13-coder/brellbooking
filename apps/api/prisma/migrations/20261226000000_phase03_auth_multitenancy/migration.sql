-- BrellBook Phase 03: authentication, sessions and multi-tenant workspaces.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TYPE "AccountType" AS ENUM ('CUSTOMER', 'BUSINESS_OPERATOR');
CREATE TYPE "OAuthProvider" AS ENUM ('GOOGLE');
CREATE TYPE "VerificationType" AS ENUM ('EMAIL_VERIFY', 'PASSWORD_RESET');
CREATE TYPE "OrganizationType" AS ENUM ('BUSINESS', 'AGENCY');
CREATE TYPE "OrganizationRole" AS ENUM ('OWNER', 'ADMIN', 'MANAGER', 'STAFF');
CREATE TYPE "MembershipStatus" AS ENUM ('ACTIVE', 'INVITED', 'SUSPENDED');
CREATE TYPE "AgencyAccessStatus" AS ENUM ('PENDING', 'ACTIVE', 'REVOKED');

CREATE TABLE "users" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "email" VARCHAR(320) NOT NULL,
  "phone" VARCHAR(32),
  "password_hash" VARCHAR(255),
  "google_id" VARCHAR(255),
  "avatar_url" TEXT,
  "full_name" VARCHAR(120) NOT NULL,
  "account_type" "AccountType" NOT NULL DEFAULT 'CUSTOMER',
  "email_verified_at" TIMESTAMPTZ(6),
  "phone_verified_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE UNIQUE INDEX "users_phone_key" ON "users"("phone");
CREATE UNIQUE INDEX "users_google_id_key" ON "users"("google_id");
CREATE INDEX "users_created_at_idx" ON "users"("created_at");

CREATE TABLE "oauth_accounts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "provider" "OAuthProvider" NOT NULL,
  "provider_account_id" VARCHAR(255) NOT NULL,
  "access_token" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "oauth_accounts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "oauth_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "oauth_accounts_provider_provider_account_id_key" ON "oauth_accounts"("provider", "provider_account_id");
CREATE INDEX "oauth_accounts_user_id_idx" ON "oauth_accounts"("user_id");

CREATE TABLE "verification_tokens" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "type" "VerificationType" NOT NULL,
  "code_hash" CHAR(64) NOT NULL,
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "used_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "verification_tokens_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "verification_tokens_attempt_count_check" CHECK ("attempt_count" >= 0),
  CONSTRAINT "verification_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "verification_tokens_user_id_type_created_at_idx" ON "verification_tokens"("user_id", "type", "created_at");
CREATE INDEX "verification_tokens_expires_at_idx" ON "verification_tokens"("expires_at");

CREATE TABLE "organizations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "name" VARCHAR(160) NOT NULL,
  "slug" VARCHAR(80) NOT NULL,
  "type" "OrganizationType" NOT NULL,
  "owner_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organizations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "organizations_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");
CREATE INDEX "organizations_owner_id_idx" ON "organizations"("owner_id");

CREATE TABLE "sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "refresh_token_hash" CHAR(64) NOT NULL,
  "token_family_id" UUID NOT NULL,
  "user_agent" VARCHAR(512),
  "ip_address" VARCHAR(64),
  "active_organization_id" UUID,
  "replaced_by_session_id" UUID,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "revoked_at" TIMESTAMPTZ(6),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "sessions_active_organization_id_fkey" FOREIGN KEY ("active_organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "sessions_user_id_revoked_at_idx" ON "sessions"("user_id", "revoked_at");
CREATE INDEX "sessions_token_family_id_revoked_at_idx" ON "sessions"("token_family_id", "revoked_at");
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

CREATE TABLE "organization_members" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "organization_id" UUID NOT NULL,
  "role" "OrganizationRole" NOT NULL DEFAULT 'STAFF',
  "branch_scope" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" "MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organization_members_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "organization_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "organization_members_user_id_organization_id_key" ON "organization_members"("user_id", "organization_id");
CREATE INDEX "organization_members_organization_id_status_role_idx" ON "organization_members"("organization_id", "status", "role");
CREATE INDEX "organization_members_user_id_status_idx" ON "organization_members"("user_id", "status");

CREATE TABLE "agency_client_access" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "agency_org_id" UUID NOT NULL,
  "client_org_id" UUID NOT NULL,
  "delegated_permissions" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "status" "AgencyAccessStatus" NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agency_client_access_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "agency_client_access_distinct_orgs_check" CHECK ("agency_org_id" <> "client_org_id"),
  CONSTRAINT "agency_client_access_agency_org_id_fkey" FOREIGN KEY ("agency_org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "agency_client_access_client_org_id_fkey" FOREIGN KEY ("client_org_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "agency_client_access_agency_org_id_client_org_id_key" ON "agency_client_access"("agency_org_id", "client_org_id");
CREATE INDEX "agency_client_access_client_org_id_status_idx" ON "agency_client_access"("client_org_id", "status");

CREATE TABLE "security_audit_logs" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "actor_user_id" UUID,
  "organization_id" UUID,
  "action" VARCHAR(100) NOT NULL,
  "metadata" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "ip_address" VARCHAR(64),
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "security_audit_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "security_audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "security_audit_logs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "security_audit_logs_actor_user_id_created_at_idx" ON "security_audit_logs"("actor_user_id", "created_at");
CREATE INDEX "security_audit_logs_organization_id_created_at_idx" ON "security_audit_logs"("organization_id", "created_at");
CREATE INDEX "security_audit_logs_action_created_at_idx" ON "security_audit_logs"("action", "created_at");

CREATE TABLE "organization_invites" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organization_id" UUID NOT NULL,
  "invited_email" VARCHAR(320) NOT NULL,
  "role" "OrganizationRole" NOT NULL,
  "branch_scope" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "token_hash" CHAR(64) NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  "accepted_at" TIMESTAMPTZ(6),
  "created_by_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organization_invites_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "organization_invites_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "organization_invites_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "organization_invites_token_hash_key" ON "organization_invites"("token_hash");
CREATE INDEX "organization_invites_organization_id_invited_email_idx" ON "organization_invites"("organization_id", "invited_email");
CREATE INDEX "organization_invites_expires_at_idx" ON "organization_invites"("expires_at");

-- Keep agency/client direction constraints in the database as well as application validation.
CREATE OR REPLACE FUNCTION enforce_agency_client_org_types() RETURNS trigger AS $$
DECLARE
  agency_type "OrganizationType";
  client_type "OrganizationType";
BEGIN
  SELECT "type" INTO agency_type FROM "organizations" WHERE "id" = NEW."agency_org_id";
  SELECT "type" INTO client_type FROM "organizations" WHERE "id" = NEW."client_org_id";
  IF agency_type IS DISTINCT FROM 'AGENCY'::"OrganizationType" THEN
    RAISE EXCEPTION 'agency_org_id must reference an AGENCY organization' USING ERRCODE = '23514';
  END IF;
  IF client_type IS DISTINCT FROM 'BUSINESS'::"OrganizationType" THEN
    RAISE EXCEPTION 'client_org_id must reference a BUSINESS organization' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "agency_client_access_org_types_trigger"
BEFORE INSERT OR UPDATE OF "agency_org_id", "client_org_id"
ON "agency_client_access"
FOR EACH ROW EXECUTE FUNCTION enforce_agency_client_org_types();

-- Prevent downgrading organizations while they participate in agency delegation.
CREATE OR REPLACE FUNCTION prevent_invalid_org_type_change() RETURNS trigger AS $$
BEGIN
  IF OLD."type" IS DISTINCT FROM NEW."type" THEN
    IF EXISTS (
      SELECT 1 FROM "agency_client_access" a
      WHERE (a."agency_org_id" = NEW."id" AND NEW."type" <> 'AGENCY'::"OrganizationType")
         OR (a."client_org_id" = NEW."id" AND NEW."type" <> 'BUSINESS'::"OrganizationType")
    ) THEN
      RAISE EXCEPTION 'organization type cannot change while agency access relationships exist' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "organizations_type_guard_trigger"
BEFORE UPDATE OF "type" ON "organizations"
FOR EACH ROW EXECUTE FUNCTION prevent_invalid_org_type_change();

CREATE TABLE "auth_rate_limit_buckets" (
  "key" VARCHAR(64) NOT NULL,
  "count" INTEGER NOT NULL DEFAULT 0,
  "reset_at" TIMESTAMPTZ(6) NOT NULL,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "auth_rate_limit_buckets_pkey" PRIMARY KEY ("key"),
  CONSTRAINT "auth_rate_limit_buckets_count_check" CHECK ("count" >= 0)
);
CREATE INDEX "auth_rate_limit_buckets_reset_at_idx" ON "auth_rate_limit_buckets"("reset_at");
