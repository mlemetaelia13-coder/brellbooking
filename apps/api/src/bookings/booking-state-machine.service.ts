import { Injectable, UnprocessableEntityException } from "@nestjs/common";

const transitions: Record<string, readonly string[]> = {
  HELD: ["PENDING_PAYMENT", "PENDING_APPROVAL", "CONFIRMED", "EXPIRED", "CANCELLED", "DECLINED"],
  PENDING_PAYMENT: ["CONFIRMED", "PENDING_APPROVAL", "EXPIRED", "CANCELLED", "DECLINED", "NEEDS_MANUAL_RESOLUTION"],
  PENDING_APPROVAL: ["CONFIRMED", "DECLINED", "CANCELLED", "EXPIRED"],
  CONFIRMED: ["RESCHEDULED", "CANCELLED", "COMPLETED"],
  RESCHEDULED: ["RESCHEDULED", "CANCELLED", "COMPLETED"],
  NEEDS_MANUAL_RESOLUTION: ["CANCELLED"],
  CANCELLED: [],
  EXPIRED: [],
  COMPLETED: [],
  DECLINED: [],
};

@Injectable()
export class BookingStateMachineService {
  canTransition(from: string, to: string): boolean {
    return transitions[from]?.includes(to) ?? false;
  }

  assertTransition(from: string, to: string): void {
    if (this.canTransition(from, to)) return;
    throw new UnprocessableEntityException({
      code: "INVALID_BOOKING_TRANSITION",
      message: `Booking cannot transition from ${from} to ${to}.`,
      from,
      to,
    });
  }
}
