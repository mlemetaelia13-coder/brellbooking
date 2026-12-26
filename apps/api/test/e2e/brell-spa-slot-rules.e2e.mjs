import { describe, expect, test } from "@jest/globals";
import { generateAvailabilitySlots } from "../../dist/availability/slot-generator.js";

describe("Brell Spa slot generation", () => {
  const now = new Date("2026-12-27T04:00:00.000Z");

  test("applies local opening, buffer, lunch break and lead-time rules in Arusha time", () => {
    const slots = generateAvailabilitySlots({
      date: "2026-12-29",
      timezone: "Africa/Dar_es_Salaam",
      opensAt: "08:30",
      closesAt: "20:00",
      durationMinutes: 60,
      bufferBeforeMinutes: 15,
      bufferAfterMinutes: 15,
      minLeadTimeMinutes: 60,
      maxAdvanceDays: 60,
      now,
      breaks: [{ start: new Date("2026-12-29T10:00:00.000Z"), end: new Date("2026-12-29T11:00:00.000Z") }],
    });

    expect(slots.some((slot) => slot.startAt === "2026-12-29T05:30:00.000Z")).toBe(false);
    expect(slots.some((slot) => slot.startAt === "2026-12-29T05:45:00.000Z" && slot.available)).toBe(true);
    expect(slots.some((slot) => slot.startAt === "2026-12-29T09:00:00.000Z" && slot.available)).toBe(false);
    expect(slots.some((slot) => slot.startAt === "2026-12-29T11:15:00.000Z" && slot.available)).toBe(true);
  });

  test("rejects dates beyond the maximum booking window", () => {
    const slots = generateAvailabilitySlots({
      date: "2027-03-15",
      timezone: "Africa/Dar_es_Salaam",
      opensAt: "08:30",
      closesAt: "20:00",
      durationMinutes: 60,
      minLeadTimeMinutes: 60,
      maxAdvanceDays: 60,
      now,
    });
    expect(slots.every((slot) => !slot.available)).toBe(true);
  });
});