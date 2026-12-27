import "reflect-metadata";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, test } from "@jest/globals";
import { PrismaClient } from "@prisma/client";
import { ConfigService } from "@nestjs/config";
import { NotificationQueuesService } from "../../dist/notifications/notification-queues.service.js";
import { NotificationDispatcherService } from "../../dist/notifications/notification-dispatcher.service.js";
import { NotificationProcessor } from "../../dist/notifications/notification-processor.service.js";

const databaseUrl = process.env.TEST_DATABASE_URL;
const redisUrl = process.env.REDIS_URL;
const enabled = Boolean(databaseUrl && redisUrl);
const prisma = new PrismaClient({
  datasources: { db: { url: databaseUrl || "postgresql://disabled:disabled@localhost:5432/disabled" } },
});
const skipped = enabled ? test : test.skip;
const testConfig = new ConfigService({
  REDIS_URL: redisUrl,
  NOTIFICATION_WORKER_ENABLED: true,
}, { skipProcessEnv: true });

const fakeAdapter = {
  send: async (log) => ({ providerName: "E2E_FAKE", providerMessageId: "e2e-" + log.id }),
};
let queues;
let dispatcher;
let processor;
let smsFailureMode = "none";
const smsAttempts = new Map();

const smsAdapter = {
  send: async (log) => {
    const attempts = (smsAttempts.get(log.id) || 0) + 1;
    smsAttempts.set(log.id, attempts);
    if (smsFailureMode === "once" && attempts === 1) throw new Error("Simulated transient SMS provider timeout");
    if (smsFailureMode === "always") throw new Error("Simulated permanent SMS provider outage");
    return { providerName: "E2E_FAKE", providerMessageId: "e2e-sms-" + log.id };
  },
};

const fixtures = [];

beforeAll(async () => {
  if (!enabled) return;
  await prisma.$connect();
  queues = new NotificationQueuesService(testConfig);
  dispatcher = new NotificationDispatcherService(prisma, queues);
  processor = new NotificationProcessor(prisma, queues, testConfig, dispatcher, fakeAdapter, smsAdapter, fakeAdapter, fakeAdapter);
  processor.onModuleInit();
  dispatcher.onModuleInit();
});

afterAll(async () => {
  if (dispatcher) dispatcher.onModuleDestroy();
  if (processor) await processor.onModuleDestroy();
  if (queues) await queues.close();
  for (const fixture of fixtures) {
    await prisma.organization.deleteMany({ where: { id: fixture.organizationId } });
    await prisma.user.deleteMany({ where: { id: { in: [fixture.ownerId, fixture.customerId] } } });
  }
  if (enabled) await prisma.$disconnect();
});

async function createFixture() {
  const suffix = randomUUID().replaceAll("-", "").slice(0, 16);
  const owner = await prisma.user.create({
    data: {
      email: "phase06-owner-" + suffix + "@brellbook.test",
      phone: "+2557" + suffix.slice(0, 8),
      fullName: "Phase 06 Merchant",
      accountType: "BUSINESS_OPERATOR",
      emailVerifiedAt: new Date(),
    },
  });
  const customer = await prisma.user.create({
    data: {
      email: "phase06-customer-" + suffix + "@brellbook.test",
      phone: "+2556" + suffix.slice(0, 8),
      fullName: "Phase 06 Customer",
    },
  });
  const organization = await prisma.organization.create({
    data: {
      name: "Phase 06 Test Business",
      slug: "phase06-" + suffix,
      type: "BUSINESS",
      ownerId: owner.id,
      members: { create: { userId: owner.id, role: "OWNER", status: "ACTIVE" } },
    },
  });
  const location = await prisma.businessLocation.create({
    data: { organizationId: organization.id, name: "Test Branch", slug: "main-" + suffix },
  });
  const service = await prisma.serviceItem.create({
    data: {
      organizationId: organization.id, locationId: location.id, name: "Test Appointment",
      durationMinutes: 30, price: "25000.00", currency: "TZS",
    },
  });
  const startsAt = new Date(Date.now() + 48 * 60 * 60 * 1000);
  const booking = await prisma.booking.create({
    data: {
      organizationId: organization.id, locationId: location.id, serviceItemId: service.id,
      customerUserId: customer.id, bookingReference: "BRL-" + suffix.toUpperCase(),
      customerName: customer.fullName, customerEmail: customer.email, customerPhone: customer.phone,
      startsAt, endsAt: new Date(startsAt.getTime() + 30 * 60 * 1000),
      status: "CONFIRMED", amount: "25000.00", currency: "TZS",
    },
  });
  await prisma.devicePushToken.createMany({
    data: [
      { userId: owner.id, platform: "ANDROID", expoPushToken: "e2e-owner-token-" + suffix },
      { userId: customer.id, platform: "IOS", expoPushToken: "e2e-customer-token-" + suffix },
    ],
  });
  const fixture = { ownerId: owner.id, customerId: customer.id, organizationId: organization.id, bookingId: booking.id };
  fixtures.push(fixture);
  return fixture;
}

async function waitFor(predicate, timeoutMs = 45_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const result = await predicate();
    if (result) return result;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Timed out while waiting for the notification worker.");
}

describe("Phase 06 notification reliability", () => {
  skipped("deduplicates a repeated booking event across all recipient channels", async () => {
    const fixture = await createFixture();
    await dispatcher.enqueueBookingEvent(fixture.bookingId, "BOOKING_CONFIRMED");
    await dispatcher.enqueueBookingEvent(fixture.bookingId, "BOOKING_CONFIRMED");

    const rows = await waitFor(async () => {
      const current = await prisma.notificationLog.findMany({ where: { bookingId: fixture.bookingId, eventType: "BOOKING_CONFIRMED" } });
      return current.length === 8 && current.every((row) => row.status === "DELIVERED") ? current : null;
    });
    expect(rows).toHaveLength(8);
    expect(new Set(rows.map((row) => row.idempotencyKey)).size).toBe(8);
    expect(rows.every((row) => row.attempts === 1)).toBe(true);
  }, 60_000);

  skipped("retries a transient SMS provider error and records successful delivery", async () => {
    const fixture = await createFixture();
    await prisma.notificationPreference.create({
      data: { userId: fixture.customerId, emailEnabled: false, smsEnabled: true, whatsappEnabled: false, pushEnabled: false },
    });
    await prisma.notificationPreference.create({
      data: { userId: fixture.ownerId, emailEnabled: false, smsEnabled: false, whatsappEnabled: false, pushEnabled: false },
    });
    smsFailureMode = "once";
    await dispatcher.enqueueBookingEvent(fixture.bookingId, "BOOKING_CONFIRMED");
    const delivered = await waitFor(async () => {
      const row = await prisma.notificationLog.findFirst({ where: { bookingId: fixture.bookingId, recipientUserId: fixture.customerId, channel: "SMS", eventType: "BOOKING_CONFIRMED" } });
      return row?.status === "DELIVERED" ? row : null;
    }, 60_000);
    expect(delivered.attempts).toBe(2);
    expect(delivered.providerName).toBe("E2E_FAKE");
    expect(delivered.lastError).toBeNull();
    smsFailureMode = "none";
  }, 70_000);

  skipped("marks an exhausted provider failure FAILED after three attempts", async () => {
    const fixture = await createFixture();
    await prisma.notificationPreference.create({
      data: { userId: fixture.customerId, emailEnabled: false, smsEnabled: true, whatsappEnabled: false, pushEnabled: false },
    });
    await prisma.notificationPreference.create({
      data: { userId: fixture.ownerId, emailEnabled: false, smsEnabled: false, whatsappEnabled: false, pushEnabled: false },
    });
    smsFailureMode = "always";
    await dispatcher.enqueueBookingEvent(fixture.bookingId, "BOOKING_CONFIRMED");
    const failed = await waitFor(async () => {
      const row = await prisma.notificationLog.findFirst({ where: { bookingId: fixture.bookingId, channel: "SMS" } });
      return row?.status === "FAILED" ? row : null;
    }, 90_000);
    expect(failed.attempts).toBe(3);
    expect(failed.lastError).toContain("Simulated permanent SMS provider outage");
    smsFailureMode = "none";
  }, 100_000);

  skipped("replaces both deterministic reminder jobs after a booking reschedule", async () => {
    const fixture = await createFixture();
    await dispatcher.scheduleBookingReminders(fixture.bookingId);
    const reminderQueue = queues.remindersQueue;
    const first = await reminderQueue.getJob("reminder-24h-" + fixture.bookingId);
    const second = await reminderQueue.getJob("reminder-2h-" + fixture.bookingId);
    expect(first).not.toBeNull();
    expect(second).not.toBeNull();

    const rescheduledStart = new Date(Date.now() + 72 * 60 * 60 * 1000);
    await prisma.booking.update({
      where: { id: fixture.bookingId },
      data: {
        startsAt: rescheduledStart,
        endsAt: new Date(rescheduledStart.getTime() + 30 * 60 * 1000),
      },
    });
    await dispatcher.scheduleBookingReminders(fixture.bookingId);

    const updatedFirst = await reminderQueue.getJob("reminder-24h-" + fixture.bookingId);
    const updatedSecond = await reminderQueue.getJob("reminder-2h-" + fixture.bookingId);
    expect(updatedFirst?.data.expectedStartAt).toBe(rescheduledStart.toISOString());
    expect(updatedSecond?.data.expectedStartAt).toBe(rescheduledStart.toISOString());
  }, 30_000);

  skipped("removes both pending reminder jobs after cancellation", async () => {
    const fixture = await createFixture();
    await dispatcher.scheduleBookingReminders(fixture.bookingId);
    const reminderQueue = queues.remindersQueue;
    expect(await reminderQueue.getJob("reminder-24h-" + fixture.bookingId)).not.toBeNull();
    expect(await reminderQueue.getJob("reminder-2h-" + fixture.bookingId)).not.toBeNull();

    await prisma.booking.update({ where: { id: fixture.bookingId }, data: { status: "CANCELLED" } });
    await dispatcher.cancelBookingReminders(fixture.bookingId);
    expect(await reminderQueue.getJob("reminder-24h-" + fixture.bookingId)).toBeNull();
    expect(await reminderQueue.getJob("reminder-2h-" + fixture.bookingId)).toBeNull();
  }, 30_000);
});

