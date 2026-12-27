export type SeatAllocation = {
  startsAt: Date;
  endsAt: Date;
  seatsReserved: number;
  status: string;
  expiresAt?: Date | null;
};

const ACTIVE_STATES = new Set(["PENDING_APPROVAL", "CONFIRMED", "RESCHEDULED"]);

export function reservedSeatsForWindow(
  allocations: SeatAllocation[],
  start: Date,
  end: Date,
  now: Date = new Date(),
): number {
  const from = start.getTime();
  const to = end.getTime();
  return allocations.reduce((total, allocation) => {
    const active = ACTIVE_STATES.has(allocation.status) ||
      (["HELD", "PENDING_PAYMENT"].includes(allocation.status) &&
        Boolean(allocation.expiresAt && allocation.expiresAt.getTime() > now.getTime()));
    const overlaps = allocation.startsAt.getTime() < to && allocation.endsAt.getTime() > from;
    return active && overlaps ? total + Math.max(0, allocation.seatsReserved || 1) : total;
  }, 0);
}

export function canReserveSeats(capacity: number, alreadyReserved: number, requestedSeats: number): boolean {
  return Number.isInteger(capacity) && capacity > 0 &&
    Number.isInteger(alreadyReserved) && alreadyReserved >= 0 &&
    Number.isInteger(requestedSeats) && requestedSeats > 0 &&
    alreadyReserved + requestedSeats <= capacity;
}
