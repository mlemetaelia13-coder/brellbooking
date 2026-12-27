import { describe, expect, test } from "@jest/globals";
import { canReserveSeats, reservedSeatsForWindow } from "../../dist/bookings/resource-capacity.js";

describe("Group resource capacity", () => {
  const now = new Date("2026-12-27T10:00:00.000Z");
  const start = new Date("2026-12-27T11:00:00.000Z");
  const end = new Date("2026-12-27T12:00:00.000Z");

  test("allows concurrent group reservations while aggregate seats remain within capacity", () => {
    expect(canReserveSeats(8, 0, 4)).toBe(true);
    expect(canReserveSeats(8, 4, 4)).toBe(true);
    expect(canReserveSeats(8, 5, 4)).toBe(false);
  });

  test("counts overlapping live allocations and ignores expired holds", () => {
    const rows = [
      { startsAt: new Date("2026-12-27T10:30:00.000Z"), endsAt: new Date("2026-12-27T11:30:00.000Z"), seatsReserved: 3, status: "CONFIRMED", expiresAt: null },
      { startsAt: new Date("2026-12-27T11:15:00.000Z"), endsAt: new Date("2026-12-27T12:15:00.000Z"), seatsReserved: 2, status: "HELD", expiresAt: new Date("2026-12-27T10:09:00.000Z") },
      { startsAt: new Date("2026-12-27T11:00:00.000Z"), endsAt: new Date("2026-12-27T12:00:00.000Z"), seatsReserved: 2, status: "PENDING_PAYMENT", expiresAt: new Date("2026-12-27T10:30:00.000Z") },
      { startsAt: new Date("2026-12-27T12:00:00.000Z"), endsAt: new Date("2026-12-27T13:00:00.000Z"), seatsReserved: 5, status: "CONFIRMED", expiresAt: null },
    ];
    const reserved = reservedSeatsForWindow(rows, start, end, now);
    expect(reserved).toBe(5);
    expect(canReserveSeats(8, reserved, 3)).toBe(true);
    expect(canReserveSeats(8, reserved, 4)).toBe(false);
  });

  test("enforces half-open intervals at the exact end boundary", () => {
    const rows = [{ startsAt: new Date("2026-12-27T10:00:00.000Z"), endsAt: start, seatsReserved: 8, status: "CONFIRMED", expiresAt: null }];
    expect(reservedSeatsForWindow(rows, start, end, now)).toBe(0);
  });
});
