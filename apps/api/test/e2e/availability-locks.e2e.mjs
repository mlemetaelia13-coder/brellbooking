import { describe, expect, test } from "@jest/globals";
import { generateAvailabilitySlots } from "../../dist/availability/slot-generator.js";

describe("Availability buffer and break integration rules", () => {
  test("applies turnaround buffers to busy ranges and excludes lunch breaks", () => {
    const slots = generateAvailabilitySlots({
      date: "2027-01-05",
      timezone: "Africa/Dar_es_Salaam",
      opensAt: "08:00",
      closesAt: "17:00",
      durationMinutes: 60,
      bufferBeforeMinutes: 0,
      bufferAfterMinutes: 30,
      minLeadTimeMinutes: 0,
      maxAdvanceDays: 365,
      now: new Date("2026-12-27T00:00:00.000Z"),
      breaks: [{ start: new Date("2027-01-05T10:00:00.000Z"), end: new Date("2027-01-05T11:00:00.000Z") }],
      busy: [{ start: new Date("2027-01-05T12:30:00.000Z"), end: new Date("2027-01-05T13:00:00.000Z") }],
    });
    const byTime = new Map(slots.map((slot) => [slot.startAt, slot.available]));
    expect(byTime.get("2027-01-05T05:00:00.000Z")).toBe(true); // 08:00 EAT
    expect(byTime.get("2027-01-05T06:15:00.000Z")).toBe(false); // 09:15 EAT + buffer reaches lunch
    expect(byTime.get("2027-01-05T08:00:00.000Z")).toBe(true); // 11:00 EAT, after lunch
    expect(byTime.get("2027-01-05T09:15:00.000Z")).toBe(false); // 12:15 EAT + buffer overlaps busy period
  });
});
