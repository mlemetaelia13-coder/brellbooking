export type TimeRange = { start: Date; end: Date };

export type SlotGeneratorInput = {
  date: string; timezone: string; opensAt: string; closesAt: string;
  durationMinutes: number; bufferBeforeMinutes?: number; bufferAfterMinutes?: number;
  minLeadTimeMinutes?: number; maxAdvanceDays?: number; now?: Date;
  breaks?: TimeRange[]; busy?: TimeRange[]; stepMinutes?: number;
};

function minutes(value: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) throw new Error("Time must use HH:mm.");
  return Number(match[1]) * 60 + Number(match[2]);
}

function zonedDateTimeToUtc(date: string, time: string, timezone: string): Date {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const [hour, minute] = time.split(":").map(Number);
  const wallTime = Date.UTC(year, month - 1, day, hour, minute, 0);
  let candidate = wallTime;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    }).formatToParts(new Date(candidate));
    const part = (type: string) => Number(parts.find((item) => item.type === type)?.value ?? 0);
    const localAsUtc = Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute"));
    candidate = wallTime - (localAsUtc - candidate);
  }
  return new Date(candidate);
}

function overlaps(start: number, end: number, ranges: TimeRange[]): boolean {
  return ranges.some((range) => start < range.end.getTime() && end > range.start.getTime());
}

export function generateAvailabilitySlots(input: SlotGeneratorInput) {
  const now = input.now ?? new Date();
  const dayStart = minutes(input.opensAt);
  const dayEnd = minutes(input.closesAt);
  const step = Math.max(5, input.stepMinutes ?? 15);
  const duration = input.durationMinutes;
  const before = input.bufferBeforeMinutes ?? 0;
  const after = input.bufferAfterMinutes ?? 0;
  const earliest = now.getTime() + (input.minLeadTimeMinutes ?? 60) * 60_000;
  const latest = now.getTime() + (input.maxAdvanceDays ?? 60) * 86_400_000;
  const slots: Array<{ startAt: string; endAt: string; available: boolean }> = [];

  for (let minute = dayStart + before; minute + duration + after <= dayEnd; minute += step) {
    const startLabel = String(Math.floor(minute / 60)).padStart(2, "0") + ":" + String(minute % 60).padStart(2, "0");
    const endMinute = minute + duration;
    const endLabel = String(Math.floor(endMinute / 60)).padStart(2, "0") + ":" + String(endMinute % 60).padStart(2, "0");
    const start = zonedDateTimeToUtc(input.date, startLabel, input.timezone);
    const end = zonedDateTimeToUtc(input.date, endLabel, input.timezone);
    const blockedStart = start.getTime() - before * 60_000;
    const blockedEnd = end.getTime() + after * 60_000;
    const available = start.getTime() >= earliest && start.getTime() <= latest &&
      !overlaps(blockedStart, blockedEnd, input.breaks ?? []) &&
      !overlaps(blockedStart, blockedEnd, input.busy ?? []);
    slots.push({ startAt: start.toISOString(), endAt: end.toISOString(), available });
  }
  return slots;
}

export function localDateOf(value: Date, timezone: string): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
  }).formatToParts(value);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return part("year") + "-" + part("month") + "-" + part("day");
}