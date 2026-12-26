ALTER TABLE "organization_invites"
ADD COLUMN IF NOT EXISTS "branch_scope" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
