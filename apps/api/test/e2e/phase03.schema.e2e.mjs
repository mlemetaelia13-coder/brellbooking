import "reflect-metadata";
import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import { PrismaClient } from "@prisma/client";

const testDatabaseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
const describeWithDatabase = testDatabaseUrl ? describe : describe.skip;
const prisma = new PrismaClient(
  testDatabaseUrl ? { datasources: { db: { url: testDatabaseUrl } } } : {},
);

describeWithDatabase("BrellBook Phase 03 PostgreSQL migration integration", () => {
  let ownerId;
  const organizationIds = [];
  let inviteId;

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    if (inviteId) {
      await prisma.organizationInvite.deleteMany({ where: { id: inviteId } });
    }
    if (organizationIds.length > 0) {
      await prisma.agencyClientAccess.deleteMany({
        where: {
          OR: [
            { agencyOrgId: { in: organizationIds } },
            { clientOrgId: { in: organizationIds } },
          ],
        },
      });
      await prisma.organization.deleteMany({ where: { id: { in: organizationIds } } });
    }
    if (ownerId) {
      await prisma.user.deleteMany({ where: { id: ownerId } });
    }
    await prisma.$disconnect();
  });

  test("persists invite branch scope and enforces AGENCY-to-BUSINESS relationships", async () => {
    const unique = randomUUID();
    const owner = await prisma.user.create({
      data: {
        email: `phase03-${unique}@brellbook.test`,
        fullName: "Phase 03 PostgreSQL Test",
        accountType: "BUSINESS_OPERATOR",
        emailVerifiedAt: new Date(),
      },
    });
    ownerId = owner.id;

    const agency = await prisma.organization.create({
      data: {
        name: "Phase 03 Agency",
        slug: `phase03-agency-${unique.slice(0, 8)}`,
        type: "AGENCY",
        ownerId,
      },
    });
    organizationIds.push(agency.id);

    const business = await prisma.organization.create({
      data: {
        name: "Phase 03 Business",
        slug: `phase03-business-${unique.slice(0, 8)}`,
        type: "BUSINESS",
        ownerId,
      },
    });
    organizationIds.push(business.id);

    const invite = await prisma.organizationInvite.create({
      data: {
        organizationId: business.id,
        invitedEmail: `staff-${unique}@brellbook.test`,
        role: "STAFF",
        branchScope: ["branch-east", "branch-lodge"],
        tokenHash: randomBytes(32).toString("hex"),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        createdById: ownerId,
      },
    });
    inviteId = invite.id;
    expect(invite.branchScope).toEqual(["branch-east", "branch-lodge"]);

    const validLink = await prisma.agencyClientAccess.create({
      data: {
        agencyOrgId: agency.id,
        clientOrgId: business.id,
        delegatedPermissions: ["MANAGE_BOOKINGS"],
        status: "ACTIVE",
      },
    });
    expect(validLink.status).toBe("ACTIVE");

    await expect(
      prisma.agencyClientAccess.create({
        data: {
          agencyOrgId: business.id,
          clientOrgId: agency.id,
          delegatedPermissions: ["VIEW_FINANCE"],
          status: "ACTIVE",
        },
      }),
    ).rejects.toThrow();
  });
});
