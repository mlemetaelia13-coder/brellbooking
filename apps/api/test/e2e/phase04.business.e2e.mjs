import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import { PrismaClient } from "@prisma/client";

const databaseUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
const describeWithDatabase = databaseUrl ? describe : describe.skip;
const prisma = new PrismaClient(databaseUrl ? { datasources: { db: { url: databaseUrl } } } : {});

describeWithDatabase("BrellBook Phase 04 business workspace schema", () => {
  let ownerId;
  let organizationId;

  beforeAll(async () => { await prisma.$connect(); });

  afterAll(async () => {
    if (organizationId) await prisma.organization.deleteMany({ where: { id: organizationId } });
    if (ownerId) await prisma.user.deleteMany({ where: { id: ownerId } });
    await prisma.$disconnect();
  });

  test("stores business profile, branches, multi-currency services, staff, hours, resources and policy", async () => {
    const id = randomUUID();
    const user = await prisma.user.create({
      data: {
        email: "phase04-" + id + "@brellbook.test",
        fullName: "Phase 04 Business Test",
        accountType: "BUSINESS_OPERATOR",
        emailVerifiedAt: new Date(),
      },
    });
    ownerId = user.id;

    const organization = await prisma.organization.create({
      data: {
        name: "Phase 04 Business",
        slug: "phase04-" + id.slice(0, 12),
        type: "BUSINESS",
        ownerId: user.id,
        members: { create: { userId: user.id, role: "OWNER", status: "ACTIVE" } },
      },
    });
    organizationId = organization.id;

    const profile = await prisma.businessProfile.create({
      data: {
        organizationId,
        displayName: "Phase Four Studio",
        category: "WELLNESS",
        defaultCurrency: "TZS",
      },
    });
    expect(profile.defaultCurrency).toBe("TZS");

    const dar = await prisma.businessLocation.create({
      data: {
        organizationId,
        name: "Dar Branch",
        slug: "dar-" + id.slice(0, 8),
        city: "Dar es Salaam",
        currency: "TZS",
        isPrimary: true,
      },
    });
    const arusha = await prisma.businessLocation.create({
      data: {
        organizationId,
        name: "Arusha Branch",
        slug: "aru-" + id.slice(0, 8),
        city: "Arusha",
        currency: "USD",
      },
    });

    const localService = await prisma.serviceItem.create({
      data: {
        organizationId,
        locationId: dar.id,
        name: "Consultation",
        durationMinutes: 45,
        price: "25000.00",
        currency: "TZS",
      },
    });
    const globalService = await prisma.serviceItem.create({
      data: {
        organizationId,
        name: "Online consultation",
        durationMinutes: 30,
        price: "15.00",
        currency: "USD",
      },
    });
    expect(localService.currency).toBe("TZS");
    expect(globalService.currency).toBe("USD");

    const staff = await prisma.staffProfile.create({
      data: { organizationId, locationId: dar.id, name: "Amani", title: "Consultant" },
    });
    const hourRows = await prisma.workingHours.createMany({
      data: Array.from({ length: 7 }, (_, dayOfWeek) => ({
        organizationId,
        locationId: dar.id,
        dayOfWeek,
        opensAt: "09:00",
        closesAt: "17:00",
        isClosed: dayOfWeek === 0,
      })),
    });
    const resource = await prisma.resourceItem.create({
      data: { organizationId, locationId: arusha.id, name: "Treatment Room 1", capacity: 2 },
    });
    const policy = await prisma.businessPolicy.create({
      data: { organizationId, cancellationWindowHours: 24, allowReschedule: true },
    });

    expect(staff.locationId).toBe(dar.id);
    expect(hourRows.count).toBe(7);
    expect(resource.locationId).toBe(arusha.id);
    expect(policy.allowReschedule).toBe(true);

    const darServices = await prisma.serviceItem.findMany({
      where: { organizationId, OR: [{ locationId: dar.id }, { locationId: null }] },
    });
    expect(darServices.map((item) => item.id)).toContain(localService.id);
    expect(darServices.map((item) => item.id)).toContain(globalService.id);
    expect(darServices.map((item) => item.id)).not.toContain(
      (await prisma.serviceItem.create({
        data: {
          organizationId,
          locationId: arusha.id,
          name: "Arusha only",
          durationMinutes: 60,
          price: "50.00",
          currency: "USD",
        },
      })).id,
    );
  });
});
