import { describe, expect, test } from "@jest/globals";
import { generateAvailabilitySlots } from "../../dist/availability/slot-generator.js";

describe("Brell Spa availability rules", () => {
  test("excludes the daily lunch break", () => {
    const slots = generateAvailabilitySlots({
      date: "2026-12-29", timezone: "Africa/Dar_es_Salaam", opensAt: "08:30", closesAt: "20:00",
      durationMinutes: 60, bufferAfterMinutes: 15, minLeadTimeMinutes: 60, maxAdvanceDays: 60,
      now: new Date("2026-12-27T04:00:00.000Z"),
      breaks: [{ start: new Date("2026-12-29T10:00:00.000Z"), end: new Date("2026-12-29T11:00:00.000Z") }],
    });
    expect(slots.some((slot) => slot.startAt === "2026-12-29T07:15:00.000Z")).toBe(true);
    expect(slots.some((slot) => slot.startAt === "2026-12-29T09:15:00.000Z" && slot.available)).toBe(false);
    expect(slots.some((slot) => slot.startAt === "2026-12-29T11:00:00.000Z")).toBe(true);
  });
});