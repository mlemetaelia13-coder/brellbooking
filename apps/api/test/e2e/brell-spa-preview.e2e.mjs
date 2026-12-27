import { describe, expect, test } from "@jest/globals";
import { randomUUID } from "node:crypto";

const apiBase = process.env.BRELLBOOK_E2E_URL?.replace(/\/$/, "");
const enabled = Boolean(apiBase);

describe("Brell Spa Preview booking concurrency", () => {
  (enabled ? test : test.skip)("allows exactly one of 50 simultaneous holds for the same therapist and slot", async () => {
    const base = apiBase.endsWith("/api") ? apiBase : apiBase + "/api";
    const businessResponse = await fetch(base + "/public/businesses/brell-spa");
    expect(businessResponse.status).toBe(200);
    const business = await businessResponse.json();
    expect(business.locations.length).toBeGreaterThan(0);
    expect(business.services.length).toBeGreaterThan(0);
    expect(business.staff.length).toBeGreaterThan(0);

    const locationId = business.locations[0].id;
    const serviceItemId = business.services[0].id;
    const staffProfileId = business.staff[0].id;

    let selected = null;
    for (let offset = 1; offset <= 14 && !selected; offset += 1) {
      const date = new Date(Date.now() + offset * 86_400_000);
      const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Africa/Dar_es_Salaam",
        year: "numeric", month: "2-digit", day: "2-digit",
      }).formatToParts(date);
      const get = (type) => parts.find((item) => item.type === type)?.value ?? "";
      const day = get("year") + "-" + get("month") + "-" + get("day");
      const query = new URLSearchParams({ locationId, serviceItemId, staffProfileId, date: day });
      const response = await fetch(base + "/public/businesses/brell-spa/availability?" + query.toString());
      if (!response.ok) continue;
      const data = await response.json();
      if (data.slots.length) selected = { date: day, startAt: data.slots[0].startAt };
    }
    expect(selected).not.toBeNull();
    if (!selected) throw new Error("No free slot was found in the next 14 days.");

    const attempts = await Promise.all(Array.from({ length: 50 }, (_, index) =>
      fetch(base + "/public/businesses/brell-spa/bookings/hold", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": "stress-" + Date.now() + "-" + index + "-" + randomUUID() },
        body: JSON.stringify({ locationId, serviceItemId, staffProfileId, startAt: selected.startAt }),
      }),
    ));
    const results = await Promise.all(attempts.map(async (response) => ({
      status: response.status,
      body: await response.json().catch(() => ({})),
    })));
    const success = results.filter((response) => response.status === 201);
    const conflicts = results.filter((response) => response.status === 409);
    expect(success).toHaveLength(1);
    expect(conflicts).toHaveLength(49);

    // Optional proof against the same Preview database used by the API.
    // Set BOOKING_STRESS_DATABASE_URL to that Preview connection in a protected CI secret.
    if (process.env.BOOKING_STRESS_DATABASE_URL) {
      const { PrismaClient } = await import("@prisma/client");
      const prisma = new PrismaClient({ datasources: { db: { url: process.env.BOOKING_STRESS_DATABASE_URL } } });
      try {
        const service = business.services.find((item) => item.id === serviceItemId);
        const start = new Date(selected.startAt);
        const end = new Date(start.getTime() + Number(service.durationMinutes) * 60_000);
        const activeAllocations = await prisma.bookingAllocation.count({
          where: {
            locationId,
            staffProfileId,
            startsAt: { lt: end },
            endsAt: { gt: start },
            OR: [
              { status: { in: ["PENDING_APPROVAL", "CONFIRMED", "RESCHEDULED"] } },
              { status: { in: ["HELD", "PENDING_PAYMENT"] }, expiresAt: { gt: new Date() } },
            ],
          },
        });
        expect(activeAllocations).toBe(1);
      } finally {
        await prisma.$disconnect();
      }
    }
  });
});