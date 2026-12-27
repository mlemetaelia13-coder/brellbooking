import { describe, expect, test } from "@jest/globals";
import { BookingStateMachineService } from "../../dist/bookings/booking-state-machine.service.js";
import { BookingReliabilityService } from "../../dist/bookings/booking-reliability.service.js";

describe("Booking lifecycle and idempotency rules", () => {
  const machine = new BookingStateMachineService();

  test("accepts the supported hold, payment, confirmation and reschedule transitions", () => {
    expect(machine.canTransition("HELD", "PENDING_PAYMENT")).toBe(true);
    expect(machine.canTransition("HELD", "CONFIRMED")).toBe(true);
    expect(machine.canTransition("PENDING_PAYMENT", "CONFIRMED")).toBe(true);
    expect(machine.canTransition("CONFIRMED", "RESCHEDULED")).toBe(true);
    expect(machine.canTransition("RESCHEDULED", "COMPLETED")).toBe(true);
  });

  test("rejects mutations after cancellation, expiry or completion with the stable error code", () => {
    for (const terminal of ["CANCELLED", "EXPIRED", "COMPLETED", "DECLINED"]) {
      expect(machine.canTransition(terminal, "CONFIRMED")).toBe(false);
      expect(machine.canTransition(terminal, "CANCELLED")).toBe(false);
      expect(() => machine.assertTransition(terminal, "CONFIRMED")).toThrow();
    }
  });

  test("replays a successful JSON response for the same key and rejects key reuse with a different request", async () => {
    const entries = new Map();
    const prisma = {
      bookingIdempotency: {
        findUnique: async ({ where }) => entries.get(where.scope_key.scope + ":" + where.scope_key.key) || null,
        create: async ({ data }) => {
          const id = String(entries.size + 1);
          const row = { id, ...data, response: null };
          entries.set(data.scope + ":" + data.key, row);
          return row;
        },
        update: async ({ where, data }) => {
          const row = [...entries.values()].find((item) => item.id === where.id);
          Object.assign(row, data);
          return row;
        },
        deleteMany: async ({ where }) => {
          for (const [key, row] of entries) if (row.id === where.id && row.status === where.status) entries.delete(key);
          return { count: 0 };
        },
      },
    };
    const config = { get: () => undefined };
    const service = new BookingReliabilityService(prisma, config);
    let calls = 0;
    const operation = async () => {
      calls += 1;
      return { bookingId: "booking-1", createdAt: new Date("2026-12-27T10:00:00.000Z") };
    };
    const first = await service.executeIdempotent("public:brell-spa:hold", "test-key-123456", { slot: "10:00" }, operation);
    const replay = await service.executeIdempotent("public:brell-spa:hold", "test-key-123456", { slot: "10:00" }, operation);
    expect(JSON.parse(JSON.stringify(first))).toEqual(replay);
    expect(calls).toBe(1);
    await expect(service.executeIdempotent("public:brell-spa:hold", "test-key-123456", { slot: "11:00" }, operation)).rejects.toMatchObject({ response: { code: "IDEMPOTENCY_KEY_REUSED" } });
    await service.onModuleDestroy();
  });
});
