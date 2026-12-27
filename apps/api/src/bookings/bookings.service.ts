import {
  BadRequestException, ConflictException, ForbiddenException, Inject, Injectable, NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";
import type { TenantContext } from "../organizations/organization.types.js";
import { NotificationOutboxService } from "../notifications/notification-outbox.service.js";
import { NotificationQueuesService } from "../notifications/notification-queues.service.js";
import { BookingReliabilityService } from "./booking-reliability.service.js";
import { BookingStateMachineService } from "./booking-state-machine.service.js";
import { generateAvailabilitySlots, localDateOf } from "../availability/slot-generator.js";
import { canReserveSeats, reservedSeatsForWindow, type SeatAllocation } from "./resource-capacity.js";
import type { AvailabilityQueryDto, BookingRescheduleDto, BookingReviewDto, BreakPeriodDto, CheckoutBookingDto, HoldBookingDto } from "./booking.dto.js";

const ACTIVE_ALLOCATION_STATUSES = ["PENDING_APPROVAL", "CONFIRMED", "RESCHEDULED"] as const;
const HOLD_DURATION_MS = 10 * 60_000;

@Injectable()
export class BookingsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(NotificationOutboxService) private readonly notifications: NotificationOutboxService,
    @Inject(NotificationQueuesService) private readonly queues: NotificationQueuesService,
    @Inject(BookingReliabilityService) private readonly reliability: BookingReliabilityService,
    @Inject(BookingStateMachineService) private readonly stateMachine: BookingStateMachineService,
  ) {}

  private async publishedOrganization(slug: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { slug },
      include: {
        businessProfile: true, policy: true,
        locations: { where: { isActive: true }, orderBy: [{ isPrimary: "desc" }, { name: "asc" }], include: { workingHours: { where: { staffProfileId: null }, orderBy: { dayOfWeek: "asc" } } } },
        services: { where: { isActive: true }, include: { location: { select: { id: true, name: true } } }, orderBy: { name: "asc" } },
        staffProfiles: { where: { isActive: true }, include: { location: { select: { id: true, name: true } } }, orderBy: { name: "asc" } },
        photos: { where: { isActive: true }, orderBy: { sortOrder: "asc" } },
        reviews: { where: { isVerified: true, isPublished: true }, orderBy: { createdAt: "desc" }, take: 20 },
      },
    });
    if (!organization?.businessProfile?.isPublished) throw new NotFoundException("This business page is not available.");
    return organization;
  }

  async getPublicBusiness(slug: string) {
    const organization = await this.publishedOrganization(slug);
    const reviews = organization.reviews;
    const rating = reviews.length
      ? Number((reviews.reduce((total, review) => total + review.rating, 0) / reviews.length).toFixed(2))
      : null;
    const profile = organization.businessProfile!;
    return {
      slug: organization.slug,
      name: profile.displayName,
      profile: {
        displayName: profile.displayName, description: profile.description, category: profile.category,
        email: profile.email, phone: profile.phone, website: profile.website, logoUrl: profile.logoUrl,
        coverImageUrl: profile.coverImageUrl, countryCode: profile.countryCode,
        defaultCurrency: profile.defaultCurrency, timezone: profile.timezone, isVerified: profile.isVerified,
      },
      locations: organization.locations.map(({ id, name, slug: branchSlug, addressLine1, addressLine2, city, region, countryCode, timezone, currency, isPrimary }) => ({ id, name, slug: branchSlug, addressLine1, addressLine2, city, region, countryCode, timezone, currency, isPrimary })),
      services: organization.services,
      staff: organization.staffProfiles.map(({ id, name, title, bio, avatarUrl, locationId }) => ({ id, name, title, bio, avatarUrl, locationId })),
      workingHours: organization.locations.flatMap((location) => location.workingHours),
      policy: organization.policy, photos: organization.photos,
      rating: { average: rating, count: reviews.length }, reviews,
    };
  }

  async getAvailability(slug: string, query: AvailabilityQueryDto) {
    const organization = await this.publishedOrganization(slug);
    const dateProbe = new Date(query.date + "T00:00:00.000Z");
    if (Number.isNaN(dateProbe.getTime()) || dateProbe.toISOString().slice(0, 10) !== query.date) throw new BadRequestException("date must be a valid YYYY-MM-DD calendar date.");
    const location = organization.locations.find((item) => item.id === query.locationId);
    if (!location) throw new NotFoundException("Branch is unavailable for public booking.");
    const service = organization.services.find((item) => item.id === query.serviceItemId && (!item.locationId || item.locationId === location.id));
    if (!service) throw new NotFoundException("Service is unavailable at this branch.");
    const requestedSeats = query.requestedSeats ?? 1;
    if (requestedSeats > 1 && !service.resourceType) throw new BadRequestException("This service does not support group-seat reservations.");
    const resources = service.resourceType
      ? await this.prisma.resourceItem.findMany({
          where: { organizationId: organization.id, OR: [{ locationId: location.id }, { locationId: null }], type: service.resourceType, isActive: true },
          select: { id: true, capacity: true },
          orderBy: { name: "asc" },
        })
      : [];
    if (service.resourceType && !resources.length) return { date: query.date, timezone: location.timezone, slots: [] };
    if (query.staffProfileId && !organization.staffProfiles.some((item) => item.id === query.staffProfileId && (!item.locationId || item.locationId === location.id))) {
      throw new NotFoundException("Specialist is unavailable at this branch.");
    }
    if (!query.staffProfileId) {
      const eligibleStaff = organization.staffProfiles.filter((item) => !item.locationId || item.locationId === location.id);
      if (eligibleStaff.length) {
        const results = await Promise.all(eligibleStaff.map((person) => this.getAvailability(slug, { ...query, staffProfileId: person.id })));
        const unique = new Map<string, { startAt: string; endAt: string }>();
        for (const result of results) for (const slot of result.slots) unique.set(slot.startAt, slot);
        return { date: query.date, timezone: location.timezone || organization.businessProfile!.timezone, slots: [...unique.values()].sort((a, b) => a.startAt.localeCompare(b.startAt)) };
      }
    }

    const dayOfWeek = dateProbe.getUTCDay();
    let hours = query.staffProfileId
      ? await this.prisma.workingHours.findMany({ where: { organizationId: organization.id, locationId: location.id, staffProfileId: query.staffProfileId, dayOfWeek } })
      : [];
    if (!hours.length) hours = await this.prisma.workingHours.findMany({
      where: { organizationId: organization.id, locationId: location.id, staffProfileId: null, dayOfWeek },
    });
    const working = hours[0];
    if (!working || working.isClosed) return { date: query.date, timezone: location.timezone, slots: [] };

    const breaks = await this.prisma.breakPeriod.findMany({
      where: {
        organizationId: organization.id, dayOfWeek,
        AND: [
          { OR: [{ locationId: null }, { locationId: location.id }] },
          { OR: [{ staffProfileId: null }, ...(query.staffProfileId ? [{ staffProfileId: query.staffProfileId }] : [])] },
        ],
      },
    });
    const timezone = location.timezone || organization.businessProfile!.timezone;
    const dayFrom = localTimeToUtc(query.date, "00:00", timezone);
    const nextDateProbe = new Date(dateProbe.getTime() + 86_400_000);
    const nextDate = nextDateProbe.toISOString().slice(0, 10);
    const dayTo = localTimeToUtc(nextDate, "00:00", timezone);
    const busy = await this.prisma.bookingAllocation.findMany({
      where: {
        organizationId: organization.id, locationId: location.id,
        staffProfileId: query.staffProfileId ?? null,
        startsAt: { lt: dayTo }, endsAt: { gt: dayFrom },
        OR: [
          { status: { in: ["PENDING_APPROVAL", "CONFIRMED", "RESCHEDULED"] } },
          { status: { in: ["HELD", "PENDING_PAYMENT"] }, expiresAt: { gt: new Date() } },
        ],
      },
      select: { startsAt: true, endsAt: true },
    });

    const policy = organization.policy;
    const bufferBefore = Math.max(service.bufferBeforeMinutes, policy?.bufferBeforeMinutes ?? 0);
    const bufferAfter = Math.max(service.bufferAfterMinutes, policy?.bufferAfterMinutes ?? 15);
    const slots = generateAvailabilitySlots({
      date: query.date, timezone, opensAt: working.opensAt, closesAt: working.closesAt,
      durationMinutes: service.durationMinutes,
      bufferBeforeMinutes: bufferBefore,
      bufferAfterMinutes: bufferAfter,
      minLeadTimeMinutes: Math.max(service.minLeadTimeMinutes, policy?.minLeadTimeMinutes ?? 60),
      maxAdvanceDays: Math.min(service.maxAdvanceDays, policy?.maxAdvanceDays ?? 60),
      breaks: breaks.map((item) => ({ start: localTimeToUtc(query.date, item.startTime, timezone), end: localTimeToUtc(query.date, item.endTime, timezone) })),
      busy: busy.map((item) => ({ start: item.startsAt, end: item.endsAt })),
    });
    let availableSlots = slots.filter((slot) => slot.available);
    if (service.resourceType) {
      const resourceAllocations = await this.prisma.bookingAllocation.findMany({
        where: {
          resourceId: { in: resources.map((resource) => resource.id) },
          startsAt: { lt: dayTo }, endsAt: { gt: dayFrom },
          OR: [
            { status: { in: [...ACTIVE_ALLOCATION_STATUSES] } },
            { status: { in: ["HELD", "PENDING_PAYMENT"] }, expiresAt: { gt: new Date() } },
          ],
        },
        select: { resourceId: true, startsAt: true, endsAt: true, seatsReserved: true, status: true, expiresAt: true },
      });
      availableSlots = availableSlots.filter((slot) => {
        const blockedStart = new Date(new Date(slot.startAt).getTime() - bufferBefore * 60_000);
        const blockedEnd = new Date(new Date(slot.endAt).getTime() + bufferAfter * 60_000);
        return resources.some((resource) => {
          const use = resourceAllocations.filter((allocation) => allocation.resourceId === resource.id) as SeatAllocation[];
          const reserved = reservedSeatsForWindow(use, blockedStart, blockedEnd);
          return canReserveSeats(resource.capacity, reserved, requestedSeats);
        });
      });
    }
    return { date: query.date, timezone, slots: availableSlots };
  }

  async createHold(slug: string, input: HoldBookingDto) {
    const organization = await this.publishedOrganization(slug);
    const [location, service] = await Promise.all([
      this.prisma.businessLocation.findFirst({ where: { id: input.locationId, organizationId: organization.id, isActive: true } }),
      this.prisma.serviceItem.findFirst({ where: { id: input.serviceItemId, organizationId: organization.id, isActive: true, OR: [{ locationId: input.locationId }, { locationId: null }] } }),
    ]);
    if (!location || !service) throw new NotFoundException("The selected branch or service is not available.");
    const startAt = new Date(input.startAt);
    if (Number.isNaN(startAt.getTime())) throw new BadRequestException("Choose a valid start time.");
    const requestedSeats = input.requestedSeats ?? 1;
    if (requestedSeats > 1 && !service.resourceType) throw new BadRequestException("This service does not support group-seat reservations.");
    const resourceCandidates = service.resourceType
      ? await this.prisma.resourceItem.findMany({
          where: { organizationId: organization.id, OR: [{ locationId: input.locationId }, { locationId: null }], type: service.resourceType, isActive: true },
          select: { id: true, capacity: true },
          orderBy: { name: "asc" },
        })
      : [];
    if (service.resourceType && !resourceCandidates.length) {
      throw new ConflictException({ code: "RESOURCE_CAPACITY_EXCEEDED", message: "No active resource is configured for this service at the selected branch." });
    }
    const date = localDateOf(startAt, location.timezone);
    let candidateStaffIds: Array<string | null> = [];
    if (input.staffProfileId) {
      candidateStaffIds = [input.staffProfileId];
    } else {
      const candidates = await this.prisma.staffProfile.findMany({
        where: { organizationId: organization.id, isActive: true, OR: [{ locationId: input.locationId }, { locationId: null }] },
        orderBy: { name: "asc" }, select: { id: true },
      });
      candidateStaffIds = candidates.length ? candidates.map((item) => item.id) : [null];
    }
    const allowedCandidates: Array<string | null> = [];
    for (const candidateId of candidateStaffIds) {
      const availability = await this.getAvailability(slug, { locationId: input.locationId, serviceItemId: input.serviceItemId, ...(candidateId ? { staffProfileId: candidateId } : {}), date, requestedSeats });
      if (availability.slots.some((slot) => new Date(slot.startAt).getTime() === startAt.getTime())) allowedCandidates.push(candidateId);
    }
    if (!allowedCandidates.length) throw await this.slotAlreadyTaken(slug, input.locationId, input.serviceItemId, input.staffProfileId, date, startAt, requestedSeats);
    const endAt = new Date(startAt.getTime() + service.durationMinutes * 60_000);
    const blockStart = new Date(startAt.getTime() - Math.max(service.bufferBeforeMinutes, organization.policy?.bufferBeforeMinutes ?? 0) * 60_000);
    const blockEnd = new Date(endAt.getTime() + Math.max(service.bufferAfterMinutes, organization.policy?.bufferAfterMinutes ?? 15) * 60_000);
    const holdExpiresAt = new Date(Date.now() + HOLD_DURATION_MS);
    const bookingReference = "BRL-" + randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase();

    let booking;
    try {
      booking = await this.reliability.withAvailabilityLocks(
        [
          ...allowedCandidates.map((candidateId) => organization.id + ":" + input.locationId + ":staff:" + (candidateId || "unassigned") + ":" + date),
          ...resourceCandidates.map((resource) => organization.id + ":" + input.locationId + ":resource:" + resource.id + ":" + date),
        ],
        () => this.prisma.$transaction(async (tx) => {
          const lockKey = input.locationId + ":" + date;
          await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))", organization.id, lockKey);
          let chosen: { staffId: string | null; resourceId: string | null } | null = null;
          for (const candidateId of allowedCandidates) {
            if (candidateId) {
              await tx.$queryRawUnsafe('SELECT id FROM "staff_profiles" WHERE id = $1::uuid FOR UPDATE', candidateId);
            } else {
              await tx.$queryRawUnsafe('SELECT id FROM "business_locations" WHERE id = $1::uuid FOR UPDATE', input.locationId);
            }
            const staffOverlap = await tx.bookingAllocation.findFirst({
              where: {
                organizationId: organization.id, locationId: input.locationId, staffProfileId: candidateId,
                startsAt: { lt: blockEnd }, endsAt: { gt: blockStart },
                OR: [
                  { status: { in: [...ACTIVE_ALLOCATION_STATUSES] } },
                  { status: { in: ["HELD", "PENDING_PAYMENT"] }, expiresAt: { gt: new Date() } },
                ],
              },
              select: { id: true },
            });
            if (staffOverlap) continue;

            let chosenResourceId: string | null = null;
            if (service.resourceType) {
              for (const resource of resourceCandidates) {
                await tx.$queryRawUnsafe('SELECT id FROM "resource_items" WHERE id = $1::uuid FOR UPDATE', resource.id);
                const allocationTotals = await tx.bookingAllocation.aggregate({
                  where: {
                    resourceId: resource.id,
                    startsAt: { lt: blockEnd },
                    endsAt: { gt: blockStart },
                    OR: [
                      { status: { in: [...ACTIVE_ALLOCATION_STATUSES] } },
                      { status: { in: ["HELD", "PENDING_PAYMENT"] }, expiresAt: { gt: new Date() } },
                    ],
                  },
                  _sum: { seatsReserved: true },
                });
                const alreadyReserved = allocationTotals._sum.seatsReserved ?? 0;
                if (canReserveSeats(resource.capacity, alreadyReserved, requestedSeats)) {
                  chosenResourceId = resource.id;
                  break;
                }
              }
              if (!chosenResourceId) continue;
            }
            chosen = { staffId: candidateId, resourceId: chosenResourceId };
            break;
          }
          if (!chosen) {
            throw new ConflictException({
              code: "SLOT_ALREADY_TAKEN",
              message: service.resourceType ? "There are not enough group seats or resources available for this time." : "All specialists are already booked for this time.",
            });
          }
          return tx.booking.create({
            data: {
              organizationId: organization.id, locationId: input.locationId, serviceItemId: input.serviceItemId,
              staffProfileId: chosen.staffId, bookingReference, startsAt: startAt, endsAt: endAt, status: "HELD",
              holdExpiresAt, amount: service.price, currency: service.currency, requestedSeats,
              allocations: { create: {
                organizationId: organization.id, locationId: input.locationId, staffProfileId: chosen.staffId,
                resourceId: chosen.resourceId, seatsReserved: requestedSeats,
                startsAt: blockStart, endsAt: blockEnd, status: "HELD", expiresAt: holdExpiresAt,
              } },
              statusLogs: { create: { fromStatus: null, toStatus: "HELD", actorType: "CUSTOMER" } },
            },
          });
        }, { isolationLevel: "Serializable" }),
      );
    } catch (error) {
      if (error instanceof ConflictException || isSerializationFailure(error)) {
        throw await this.slotAlreadyTaken(slug, input.locationId, input.serviceItemId, input.staffProfileId, date, startAt, requestedSeats);
      }
      throw error;
    }
    await this.queues.scheduleHoldExpiration(booking.id, holdExpiresAt).catch(() => undefined);
    return { bookingId: booking.id, bookingReference: booking.bookingReference, holdExpiresAt: holdExpiresAt.toISOString(), status: booking.status };
  }

  async checkout(slug: string, bookingId: string, input: CheckoutBookingDto) {
    const organization = await this.publishedOrganization(slug);
    const booking = await this.prisma.booking.findFirst({ where: { id: bookingId, organizationId: organization.id } });
    if (!booking) throw new NotFoundException("Booking hold was not found.");
    if (booking.status !== "HELD" || !booking.holdExpiresAt || booking.holdExpiresAt <= new Date()) throw new ConflictException("The booking hold has expired. Please choose another time.");
    const policy = organization.policy;
    const matchedCustomer = await this.prisma.user.findFirst({
      where: { email: input.customerEmail.toLowerCase(), emailVerifiedAt: { not: null } },
      select: { id: true },
    });
    const paymentRequired = Boolean(policy?.depositRequired && (policy.depositPercentage ?? 0) > 0);
    const nextStatus = paymentRequired ? "PENDING_PAYMENT" : (policy?.requireApproval ? "PENDING_APPROVAL" : "CONFIRMED");
    const updated = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.booking.updateMany({
        where: { id: booking.id, organizationId: organization.id, status: "HELD", holdExpiresAt: { gt: new Date() } },
        data: {
          customerName: input.customerName, customerEmail: input.customerEmail.toLowerCase(),
          customerPhone: input.customerPhone, ...(matchedCustomer ? { customerUserId: matchedCustomer.id } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}), paymentRequired, status: nextStatus,
          passCode: nextStatus === "CONFIRMED" ? booking.bookingReference : null,
          holdExpiresAt: paymentRequired ? new Date(Date.now() + HOLD_DURATION_MS) : null,
        },
      });
      if (changed.count !== 1) throw new ConflictException("This booking hold has already been checked out or expired.");
      const result = await tx.booking.findUniqueOrThrow({ where: { id: booking.id } });
      await tx.bookingAllocation.updateMany({ where: { bookingId: booking.id }, data: { status: nextStatus, expiresAt: paymentRequired ? result.holdExpiresAt : null } });
      await tx.bookingStatusLog.create({ data: { bookingId: booking.id, fromStatus: "HELD", toStatus: nextStatus, actorType: "CUSTOMER" } });
      return result;
    });
    await this.notifications.enqueueBookingEvent(updated, "NEW_MERCHANT_BOOKING");
    if (updated.status === "PENDING_PAYMENT") {
      await this.queues.scheduleHoldExpiration(updated.id, updated.holdExpiresAt).catch(() => undefined);
    } else {
      await this.queues.cancelHoldExpiration(updated.id).catch(() => undefined);
    }
    if (updated.status === "CONFIRMED") {
      await this.notifications.enqueueBookingEvent(updated, "BOOKING_CONFIRMED");
      await this.notifications.scheduleBookingReminders(updated.id);
    }
    return { bookingId: updated.id, bookingReference: updated.bookingReference, status: updated.status, paymentRequired, amount: updated.amount.toString(), currency: updated.currency };
  }

  async releasePublicHold(slug: string, bookingId: string) {
    const organization = await this.publishedOrganization(slug);
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, organizationId: organization.id },
      select: { id: true, status: true, bookingReference: true },
    });
    if (!booking) throw new NotFoundException("Booking hold was not found.");
    if (!["HELD", "PENDING_PAYMENT"].includes(booking.status)) {
      throw new ForbiddenException("Only an unconfirmed booking hold can be released through this public endpoint.");
    }
    this.stateMachine.assertTransition(booking.status, "CANCELLED");

    const result = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.booking.updateMany({
        where: { id: booking.id, organizationId: organization.id, status: booking.status },
        data: {
          status: "CANCELLED",
          cancelledAt: new Date(),
          cancelReason: "Cancelled by customer before the appointment was confirmed.",
          refundStatus: "NOT_APPLICABLE",
          holdExpiresAt: null,
        },
      });
      if (changed.count !== 1) {
        const current = await tx.booking.findUnique({ where: { id: booking.id }, select: { status: true } });
        if (!current) throw new NotFoundException("Booking hold was not found.");
        this.stateMachine.assertTransition(current.status, "CANCELLED");
        throw new ConflictException({ code: "BOOKING_STATE_CHANGED", message: "The booking changed while the hold was being cancelled. Refresh and try again." });
      }
      await tx.bookingAllocation.updateMany({
        where: { bookingId: booking.id, status: { in: ["HELD", "PENDING_PAYMENT"] } },
        data: { status: "CANCELLED", expiresAt: null },
      });
      await tx.bookingStatusLog.create({
        data: { bookingId: booking.id, fromStatus: booking.status, toStatus: "CANCELLED", actorType: "CUSTOMER", reason: "Customer released the booking hold." },
      });
      return tx.booking.findUniqueOrThrow({ where: { id: booking.id } });
    }, { isolationLevel: "Serializable" });

    await this.queues.cancelHoldExpiration(booking.id).catch(() => undefined);
    await this.notifications.cancelBookingReminders(booking.id);
    return { bookingId: result.id, bookingReference: result.bookingReference, status: result.status };
  }

  async markPaymentCompleted(bookingId: string, transactionId: string, providerData: Record<string, unknown>) {
    const outcome = await this.prisma.$transaction(async (tx) => {
      const transaction = await tx.paymentTransaction.findUnique({ where: { id: transactionId } });
      if (!transaction || transaction.bookingId !== bookingId) throw new NotFoundException("Payment transaction was not found for this booking.");
      if (transaction.status === "COMPLETED" || transaction.status === "REFUND_DUE") {
        return { completedNow: false, needsManualResolution: transaction.status === "REFUND_DUE" };
      }
      const booking = await tx.booking.findUnique({ where: { id: bookingId } });
      if (!booking) throw new NotFoundException("Booking associated with this payment was not found.");

      const now = new Date();
      const closed = ["EXPIRED", "CANCELLED", "DECLINED", "COMPLETED", "NEEDS_MANUAL_RESOLUTION"].includes(booking.status);
      const unpaidHoldExpired = ["HELD", "PENDING_PAYMENT"].includes(booking.status)
        && (!booking.holdExpiresAt || booking.holdExpiresAt <= now);

      if (closed || unpaidHoldExpired) {
        await tx.paymentTransaction.update({
          where: { id: transactionId },
          data: {
            status: "REFUND_DUE", completedAt: now,
            paymentMethod: typeof providerData.payment_method === "string" ? providerData.payment_method : null,
            confirmationCode: typeof providerData.confirmation_code === "string" ? providerData.confirmation_code : null,
            paymentAccount: typeof providerData.payment_account === "string" ? providerData.payment_account : null,
            rawStatus: providerData as never,
          },
        });
        if (booking.status !== "NEEDS_MANUAL_RESOLUTION") {
          await tx.booking.update({
            where: { id: bookingId },
            data: { status: "NEEDS_MANUAL_RESOLUTION", holdExpiresAt: null, refundStatus: "REFUND_DUE" },
          });
          await tx.bookingAllocation.updateMany({
            where: { bookingId },
            data: { status: "EXPIRED", expiresAt: null },
          });
          await tx.bookingStatusLog.create({
            data: {
              bookingId, fromStatus: booking.status, toStatus: "NEEDS_MANUAL_RESOLUTION",
              actorType: "PAYMENT", reason: "Payment arrived after the booking hold expired or the booking was closed.",
              metadata: { paymentTransactionId: transactionId, refundStatus: "REFUND_DUE" },
            },
          });
        }
        return { completedNow: true, needsManualResolution: true };
      }

      const claimed = await tx.paymentTransaction.updateMany({
        where: { id: transactionId, status: { notIn: ["COMPLETED", "REFUND_DUE"] } },
        data: {
          status: "COMPLETED", completedAt: now,
          paymentMethod: typeof providerData.payment_method === "string" ? providerData.payment_method : null,
          confirmationCode: typeof providerData.confirmation_code === "string" ? providerData.confirmation_code : null,
          paymentAccount: typeof providerData.payment_account === "string" ? providerData.payment_account : null,
          rawStatus: providerData as never,
        },
      });
      if (claimed.count !== 1) return { completedNow: false, needsManualResolution: false };

      if (booking.status === "PENDING_PAYMENT" || booking.status === "HELD") {
        const policy = await tx.businessPolicy.findUnique({ where: { organizationId: booking.organizationId } });
        const target = policy?.requireApproval ? "PENDING_APPROVAL" : "CONFIRMED";
        this.stateMachine.assertTransition(booking.status, target);
        await tx.booking.update({
          where: { id: bookingId },
          data: { status: target, holdExpiresAt: null, passCode: target === "CONFIRMED" ? booking.bookingReference : null },
        });
        await tx.bookingAllocation.updateMany({ where: { bookingId }, data: { status: target, expiresAt: null } });
        await tx.bookingStatusLog.create({ data: { bookingId, fromStatus: booking.status, toStatus: target, actorType: "PAYMENT" } });
      }
      return { completedNow: true, needsManualResolution: false };
    }, { isolationLevel: "Serializable" });

    if (!outcome.completedNow) {
      const current = await this.prisma.booking.findUnique({
        where: { id: bookingId },
        select: { status: true, bookingReference: true },
      });
      return {
        needsManualResolution: current?.status === "NEEDS_MANUAL_RESOLUTION",
        bookingStatus: current?.status ?? "UNKNOWN",
        bookingReference: current?.bookingReference ?? null,
      };
    }
    await this.queues.cancelHoldExpiration(bookingId).catch(() => undefined);
    const [booking, payment] = await Promise.all([
      this.prisma.booking.findUnique({ where: { id: bookingId } }),
      this.prisma.paymentTransaction.findUnique({
        where: { id: transactionId },
        select: { paymentMethod: true, confirmationCode: true, paymentAccount: true, merchantReference: true, amount: true, currency: true },
      }),
    ]);
    if (!booking) return { needsManualResolution: false, bookingStatus: "UNKNOWN", bookingReference: null };
    if (outcome.needsManualResolution) {
      await this.notifications.enqueueBookingEvent(booking, "BOOKING_MANUAL_RESOLUTION", {
        refundStatus: "REFUND_DUE",
        merchantReference: payment?.merchantReference,
        paidAmount: payment?.amount?.toString(),
        paidCurrency: payment?.currency,
      });
      return { needsManualResolution: true, bookingStatus: booking.status, bookingReference: booking.bookingReference };
    }
    await this.notifications.enqueueBookingEvent(booking, "PAYMENT_CONFIRMED", {
      passCode: booking.passCode,
      paymentMethod: payment?.paymentMethod,
      confirmationCode: payment?.confirmationCode,
      paymentAccount: payment?.paymentAccount,
      merchantReference: payment?.merchantReference,
      paidAmount: payment?.amount?.toString(),
      paidCurrency: payment?.currency,
    });
    if (booking.status === "CONFIRMED") await this.notifications.scheduleBookingReminders(booking.id);
    return {
      needsManualResolution: false,
      bookingStatus: booking.status,
      bookingReference: booking.bookingReference,
    };
  }

  async listCustomerBookings(user: { sub: string; email: string }) {
    return this.prisma.booking.findMany({
      where: { OR: [{ customerUserId: user.sub }, { customerEmail: user.email.toLowerCase() }] },
      include: {
        location: { select: { id: true, name: true, city: true } },
        serviceItem: { select: { id: true, name: true, durationMinutes: true } },
        organization: {
          select: {
            slug: true,
            policy: { select: { cancellationTerms: true, cancellationWindowHours: true, allowReschedule: true } },
            businessProfile: { select: { displayName: true } },
          },
        },
        paymentTransactions: {
          select: { id: true, status: true, amount: true, currency: true, createdAt: true, merchantReference: true },
          orderBy: { createdAt: "desc" },
        },
        customerReview: { select: { id: true, rating: true, body: true, isVerified: true, createdAt: true } },
      },
      orderBy: [{ startsAt: "desc" }, { createdAt: "desc" }],
      take: 100,
    });
  }

  async createVerifiedCustomerReview(user: { sub: string; email: string }, bookingId: string, input: BookingReviewDto) {
    const ownership = { OR: [{ customerUserId: user.sub }, { customerEmail: user.email.toLowerCase() }] };
    const booking = await this.prisma.booking.findFirst({
      where: { id: bookingId, ...ownership },
      select: {
        id: true, organizationId: true, customerUserId: true, customerName: true,
        status: true, organization: { select: { type: true } },
      },
    });
    if (!booking || booking.organization.type !== "BUSINESS") {
      throw new NotFoundException("Booking was not found in your customer account.");
    }
    if (booking.status !== "COMPLETED") {
      throw new ConflictException({
        code: "REVIEW_REQUIRES_COMPLETED_BOOKING",
        message: "A verified review can only be submitted after the booking is completed.",
      });
    }
    try {
      return await this.prisma.customerReview.create({
        data: {
          organizationId: booking.organizationId,
          bookingId: booking.id,
          customerUserId: user.sub,
          customerName: booking.customerName || user.email,
          rating: input.rating,
          body: input.body?.trim() || null,
          isVerified: true,
          isPublished: true,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException({
          code: "BOOKING_ALREADY_REVIEWED",
          message: "A verified review has already been submitted for this booking.",
        });
      }
      throw error;
    }
  }

  async cancelCustomerBooking(user: { sub: string; email: string }, id: string, reason?: string) {
    const ownership = { OR: [{ customerUserId: user.sub }, { customerEmail: user.email.toLowerCase() }] };
    const booking = await this.prisma.booking.findFirst({ where: { id, ...ownership } });
    if (!booking) throw new NotFoundException("Booking was not found in your customer account.");
    this.stateMachine.assertTransition(booking.status, "CANCELLED");
    const policy = await this.prisma.businessPolicy.findUnique({ where: { organizationId: booking.organizationId } });
    const refundEligible = booking.startsAt.getTime() - Date.now() >= (policy?.cancellationWindowHours ?? 24) * 3_600_000;
    const result = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.booking.updateMany({
        where: { id, status: booking.status, ...ownership },
        data: {
          status: "CANCELLED", cancelledAt: new Date(),
          cancelReason: reason || "Cancelled by customer.",
          refundStatus: refundEligible ? "ELIGIBLE_FOR_REVIEW" : "NOT_ELIGIBLE",
          holdExpiresAt: null,
        },
      });
      if (changed.count !== 1) {
        const current = await tx.booking.findUnique({ where: { id }, select: { status: true } });
        if (!current) throw new NotFoundException("Booking was not found in your customer account.");
        this.stateMachine.assertTransition(current.status, "CANCELLED");
        throw new ConflictException({ code: "BOOKING_STATE_CHANGED", message: "The booking changed before cancellation. Refresh and try again." });
      }
      const updated = await tx.booking.findUniqueOrThrow({ where: { id } });
      await tx.bookingAllocation.updateMany({
        where: { bookingId: id, status: { in: ["HELD", "PENDING_PAYMENT", "PENDING_APPROVAL", "CONFIRMED", "RESCHEDULED"] } },
        data: { status: "CANCELLED", expiresAt: null },
      });
      await tx.bookingStatusLog.create({
        data: {
          bookingId: id, fromStatus: booking.status, toStatus: "CANCELLED",
          actorUserId: user.sub, actorType: "CUSTOMER", reason: reason || "Cancelled by customer.",
          metadata: { refundEligible },
        },
      });
      return updated;
    }, { isolationLevel: "Serializable" });
    await this.queues.cancelHoldExpiration(id).catch(() => undefined);
    await this.notifications.cancelBookingReminders(id);
    await this.notifications.enqueueBookingEvent(result, "BOOKING_CANCELLED", { reason, refundEligible });
    return result;
  }

  async rescheduleCustomerBooking(user: { sub: string; email: string }, id: string, input: BookingRescheduleDto) {
    const booking = await this.prisma.booking.findFirst({
      where: { id, OR: [{ customerUserId: user.sub }, { customerEmail: user.email.toLowerCase() }] },
      select: { id: true, organizationId: true, organization: { select: { name: true, type: true } } },
    });
    if (!booking || booking.organization.type !== "BUSINESS") {
      throw new NotFoundException("Booking was not found in your customer account.");
    }
    return this.rescheduleBooking({
      id: booking.organizationId,
      name: booking.organization.name,
      type: "BUSINESS",
      accessMode: "DIRECT",
      role: "MANAGER",
      branchScope: [],
      permissions: ["BOOKINGS_MANAGE"],
    }, id, user.sub, input.startAt, input.staffProfileId, input.reason || "Rescheduled by customer.");
  }

  async listBusinessBookings(tenant: TenantContext, filters: { status?: string; locationId?: string; staffProfileId?: string; from?: string; to?: string }) {
    this.assertTenant(tenant);
    if (filters.locationId && tenant.branchScope.length && !tenant.branchScope.includes(filters.locationId)) throw new ForbiddenException("You do not have access to this branch.");
    const allowedStatuses = ["HELD", "PENDING_PAYMENT", "PENDING_APPROVAL", "CONFIRMED", "RESCHEDULED", "COMPLETED", "NEEDS_MANUAL_RESOLUTION", "DECLINED", "CANCELLED", "EXPIRED"];
    if (filters.status && !allowedStatuses.includes(filters.status)) throw new BadRequestException("Unknown booking status filter.");
    if (filters.from && Number.isNaN(new Date(filters.from).getTime())) throw new BadRequestException("Invalid start date filter.");
    if (filters.to && Number.isNaN(new Date(filters.to).getTime())) throw new BadRequestException("Invalid end date filter.");
    if (filters.from && filters.to && new Date(filters.from) > new Date(filters.to)) throw new BadRequestException("Start date must be before end date.");
    return this.prisma.booking.findMany({
      where: {
        organizationId: tenant.id,
        ...(filters.status ? { status: filters.status as never } : {}),
        ...(filters.locationId ? { locationId: filters.locationId } : tenant.branchScope.length ? { locationId: { in: tenant.branchScope } } : {}),
        ...(filters.staffProfileId ? { staffProfileId: filters.staffProfileId } : {}),
        ...(filters.from || filters.to ? { startsAt: { ...(filters.from ? { gte: new Date(filters.from) } : {}), ...(filters.to ? { lte: new Date(filters.to) } : {}) } } : {}),
      },
      include: {
        location: { select: { id: true, name: true } },
        serviceItem: { select: { id: true, name: true, durationMinutes: true } },
        organization: { select: { policy: { select: { cancellationTerms: true, cancellationWindowHours: true } } } },
        staffProfile: { select: { id: true, name: true } },
        paymentTransactions: { orderBy: { createdAt: "desc" }, take: 1 },
      },
      orderBy: { startsAt: "asc" },
    });
  }

  async confirmBooking(tenant: TenantContext, id: string, userId: string) {
    this.assertTenant(tenant);
    const booking = await this.getTenantBooking(tenant, id);
    this.stateMachine.assertTransition(booking.status, "CONFIRMED");
    if (booking.status !== "PENDING_APPROVAL") {
      throw new ConflictException("Only bookings awaiting merchant approval can be confirmed here. Complete the required payment first.");
    }
    const result = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.booking.updateMany({ where: { id, status: booking.status }, data: { status: "CONFIRMED", holdExpiresAt: null, passCode: booking.bookingReference } });
      if (changed.count !== 1) {
        const current = await tx.booking.findUnique({ where: { id }, select: { status: true } });
        if (!current) throw new NotFoundException("Booking was not found.");
        this.stateMachine.assertTransition(current.status, "CONFIRMED");
        throw new ConflictException({ code: "BOOKING_STATE_CHANGED", message: "The booking changed before confirmation. Refresh and try again." });
      }
      const updated = await tx.booking.findUniqueOrThrow({ where: { id } });
      await tx.bookingAllocation.updateMany({ where: { bookingId: id }, data: { status: "CONFIRMED", expiresAt: null } });
      await tx.bookingStatusLog.create({ data: { bookingId: id, fromStatus: booking.status, toStatus: "CONFIRMED", actorUserId: userId, actorType: "MERCHANT" } });
      return updated;
    }, { isolationLevel: "Serializable" });
    await this.queues.cancelHoldExpiration(result.id).catch(() => undefined);
    await this.notifications.enqueueBookingEvent(result, "BOOKING_CONFIRMED", { passCode: result.passCode });
    await this.notifications.scheduleBookingReminders(result.id);
    return result;
  }

  async declineBooking(tenant: TenantContext, id: string, userId: string, reason: string) {
    this.assertTenant(tenant);
    const booking = await this.getTenantBooking(tenant, id);
    this.stateMachine.assertTransition(booking.status, "DECLINED");
    const result = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.booking.updateMany({
        where: { id, organizationId: tenant.id, status: booking.status },
        data: { status: "DECLINED", holdExpiresAt: null },
      });
      if (changed.count !== 1) {
        const current = await tx.booking.findUnique({ where: { id }, select: { status: true } });
        if (!current) throw new NotFoundException("Booking was not found.");
        this.stateMachine.assertTransition(current.status, "DECLINED");
        throw new ConflictException({ code: "BOOKING_STATE_CHANGED", message: "The booking changed while it was being declined. Refresh and try again." });
      }
      const updated = await tx.booking.findUniqueOrThrow({ where: { id } });
      await tx.bookingAllocation.updateMany({
        where: { bookingId: id, status: { in: ["HELD", "PENDING_PAYMENT", "PENDING_APPROVAL", "CONFIRMED", "RESCHEDULED"] } },
        data: { status: "DECLINED", expiresAt: null },
      });
      await tx.bookingStatusLog.create({
        data: { bookingId: id, fromStatus: booking.status, toStatus: "DECLINED", actorUserId: userId, actorType: "MERCHANT", reason },
      });
      return updated;
    }, { isolationLevel: "Serializable" });
    await this.queues.cancelHoldExpiration(result.id).catch(() => undefined);
    await this.notifications.cancelBookingReminders(result.id);
    await this.notifications.enqueueBookingEvent(result, "BOOKING_CANCELLED", { reason, declined: true });
    return result;
  }

  async rescheduleBooking(tenant: TenantContext, id: string, userId: string, startAtValue: string, staffProfileId?: string, reason?: string) {
    this.assertTenant(tenant);
    const booking = await this.getTenantBooking(tenant, id);
    const startAt = new Date(startAtValue);
    if (Number.isNaN(startAt.getTime()) || startAt <= new Date()) throw new BadRequestException("Choose a future date and time.");
    const [service, location, policy, organization] = await Promise.all([
      this.prisma.serviceItem.findUnique({ where: { id: booking.serviceItemId } }),
      this.prisma.businessLocation.findUnique({ where: { id: booking.locationId } }),
      this.prisma.businessPolicy.findUnique({ where: { organizationId: tenant.id } }),
      this.prisma.organization.findUnique({ where: { id: tenant.id }, select: { slug: true } }),
    ]);
    if (!service || !location || !organization) throw new NotFoundException("Booking service or branch was not found.");
    if (policy && !policy.allowReschedule) throw new ForbiddenException("Rescheduling is disabled by business policy.");
    this.stateMachine.assertTransition(booking.status, "RESCHEDULED");

    const staffId = staffProfileId ?? booking.staffProfileId;
    const resourceCandidates = service.resourceType
      ? await this.prisma.resourceItem.findMany({
          where: { organizationId: tenant.id, OR: [{ locationId: booking.locationId }, { locationId: null }], type: service.resourceType, isActive: true },
          select: { id: true, capacity: true },
          orderBy: { name: "asc" },
        })
      : [];
    if (service.resourceType && !resourceCandidates.length) {
      throw new ConflictException({ code: "RESOURCE_CAPACITY_EXCEEDED", message: "No active resource is configured for this service." });
    }
    const requestedSeats = booking.requestedSeats || 1;
    const endAt = new Date(startAt.getTime() + service.durationMinutes * 60_000);
    const blockStart = new Date(startAt.getTime() - Math.max(service.bufferBeforeMinutes, policy?.bufferBeforeMinutes ?? 0) * 60_000);
    const blockEnd = new Date(endAt.getTime() + Math.max(service.bufferAfterMinutes, policy?.bufferAfterMinutes ?? 15) * 60_000);
    const date = localDateOf(startAt, location.timezone);
    const available = await this.getAvailability(organization.slug, {
      locationId: booking.locationId,
      serviceItemId: booking.serviceItemId,
      ...(staffId ? { staffProfileId: staffId } : {}),
      date,
      requestedSeats,
    });
    if (!available.slots.some((slot) => new Date(slot.startAt).getTime() === startAt.getTime())) {
      throw new ConflictException({ code: "SLOT_ALREADY_TAKEN", message: "The new time is not available within business hours or breaks.", alternatives: available.slots.slice(0, 3) });
    }

    let result;
    try {
      result = await this.reliability.withAvailabilityLocks(
        [
          tenant.id + ":" + booking.locationId + ":staff:" + (staffId || "unassigned") + ":" + date,
          ...resourceCandidates.map((resource) => tenant.id + ":" + booking.locationId + ":resource:" + resource.id + ":" + date),
        ],
        () => this.prisma.$transaction(async (tx) => {
          const lockKey = booking.locationId + ":" + date;
          await tx.$executeRawUnsafe("SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))", tenant.id, lockKey);
          if (staffId) {
            await tx.$queryRawUnsafe('SELECT id FROM "staff_profiles" WHERE id = $1::uuid FOR UPDATE', staffId);
          } else {
            await tx.$queryRawUnsafe('SELECT id FROM "business_locations" WHERE id = $1::uuid FOR UPDATE', booking.locationId);
          }
          const overlap = await tx.bookingAllocation.findFirst({
            where: {
              organizationId: tenant.id,
              locationId: booking.locationId,
              staffProfileId: staffId ?? null,
              bookingId: { not: id },
              startsAt: { lt: blockEnd },
              endsAt: { gt: blockStart },
              OR: [
                { status: { in: [...ACTIVE_ALLOCATION_STATUSES] } },
                { status: { in: ["HELD", "PENDING_PAYMENT"] }, expiresAt: { gt: new Date() } },
              ],
            },
            select: { id: true },
          });
          if (overlap) {
            throw new ConflictException({ code: "SLOT_ALREADY_TAKEN", message: "The new time is already allocated.", alternatives: available.slots.slice(0, 3) });
          }
          let resourceId: string | null = null;
          if (service.resourceType) {
            let chosenResource = false;
            for (const resource of resourceCandidates) {
              await tx.$queryRawUnsafe('SELECT id FROM "resource_items" WHERE id = $1::uuid FOR UPDATE', resource.id);
              const totals = await tx.bookingAllocation.aggregate({
                where: {
                  resourceId: resource.id,
                  bookingId: { not: id },
                  startsAt: { lt: blockEnd },
                  endsAt: { gt: blockStart },
                  OR: [
                    { status: { in: [...ACTIVE_ALLOCATION_STATUSES] } },
                    { status: { in: ["HELD", "PENDING_PAYMENT"] }, expiresAt: { gt: new Date() } },
                  ],
                },
                _sum: { seatsReserved: true },
              });
              if (canReserveSeats(resource.capacity, totals._sum.seatsReserved ?? 0, requestedSeats)) {
                resourceId = resource.id;
                chosenResource = true;
                break;
              }
            }
            if (!chosenResource) {
              throw new ConflictException({ code: "SLOT_ALREADY_TAKEN", message: "There are not enough group seats or resources available at the new time.", alternatives: available.slots.slice(0, 3) });
            }
          }
          const changed = await tx.booking.updateMany({
            where: { id, organizationId: tenant.id, status: booking.status },
            data: { startsAt: startAt, endsAt: endAt, staffProfileId: staffId, status: "RESCHEDULED" },
          });
          if (changed.count !== 1) {
            const current = await tx.booking.findUnique({ where: { id }, select: { status: true } });
            if (!current) throw new NotFoundException("Booking was not found.");
            this.stateMachine.assertTransition(current.status, "RESCHEDULED");
            throw new ConflictException({ code: "BOOKING_STATE_CHANGED", message: "The booking changed while it was being rescheduled. Refresh and try again." });
          }
          const updated = await tx.booking.findUniqueOrThrow({ where: { id } });
          await tx.bookingAllocation.updateMany({
            where: { bookingId: id, status: { in: ["HELD", "PENDING_PAYMENT", "PENDING_APPROVAL", "CONFIRMED", "RESCHEDULED"] } },
            data: { status: "CANCELLED", expiresAt: null },
          });
          await tx.bookingAllocation.create({
            data: {
              bookingId: id, organizationId: tenant.id, locationId: booking.locationId,
              staffProfileId: staffId, resourceId, seatsReserved: requestedSeats,
              startsAt: blockStart, endsAt: blockEnd, status: "RESCHEDULED",
            },
          });
          await tx.bookingStatusLog.create({
            data: {
              bookingId: id, fromStatus: booking.status, toStatus: "RESCHEDULED",
              actorUserId: userId, actorType: "MERCHANT", reason: reason ?? null,
              metadata: { rescheduledTo: startAt.toISOString() },
            },
          });
          return updated;
        }, { isolationLevel: "Serializable" }),
      );
    } catch (error) {
      if (isSerializationFailure(error)) {
        throw new ConflictException({ code: "SLOT_ALREADY_TAKEN", message: "The booking changed during rescheduling. Refresh availability and try again.", alternatives: available.slots.slice(0, 3) });
      }
      throw error;
    }

    await this.notifications.cancelBookingReminders(result.id);
    await this.notifications.enqueueBookingEvent(result, "BOOKING_RESCHEDULED", { startAt: startAt.toISOString(), reason });
    await this.notifications.scheduleBookingReminders(result.id);
    return result;
  }

  async cancelBooking(tenant: TenantContext, id: string, userId: string, reason?: string) {
    this.assertTenant(tenant);
    const booking = await this.getTenantBooking(tenant, id);
    this.stateMachine.assertTransition(booking.status, "CANCELLED");
    const policy = await this.prisma.businessPolicy.findUnique({ where: { organizationId: tenant.id } });
    const refundEligible = booking.startsAt.getTime() - Date.now() >= (policy?.cancellationWindowHours ?? 24) * 3_600_000;
    const result = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.booking.updateMany({
        where: { id, status: booking.status },
        data: { status: "CANCELLED", holdExpiresAt: null, cancelledAt: new Date(), cancelReason: reason ?? null, refundStatus: refundEligible ? "ELIGIBLE_FOR_REVIEW" : "NOT_ELIGIBLE" },
      });
      if (changed.count !== 1) this.stateMachine.assertTransition("CANCELLED", "CANCELLED");
      const updated = await tx.booking.findUniqueOrThrow({ where: { id } });
      await tx.bookingAllocation.updateMany({
        where: { bookingId: id, status: { in: ["HELD", "PENDING_PAYMENT", "PENDING_APPROVAL", "CONFIRMED", "RESCHEDULED"] } },
        data: { status: "CANCELLED", expiresAt: null },
      });
      await tx.bookingStatusLog.create({ data: { bookingId: id, fromStatus: booking.status, toStatus: "CANCELLED", actorUserId: userId, actorType: "MERCHANT", reason: reason ?? null, metadata: { refundEligible } } });
      return updated;
    }, { isolationLevel: "Serializable" });
    await this.queues.cancelHoldExpiration(result.id).catch(() => undefined);
    await this.notifications.cancelBookingReminders(result.id);
    await this.notifications.enqueueBookingEvent(result, "BOOKING_CANCELLED", { reason, refundEligible });
    return { ...result, refundEligible, refundStatus: result.refundStatus };
  }

  async listBreakPeriods(tenant: TenantContext, locationId?: string) {
    this.assertTenant(tenant);
    if (locationId && tenant.branchScope.length && !tenant.branchScope.includes(locationId)) throw new ForbiddenException("You do not have access to this branch.");
    return this.prisma.breakPeriod.findMany({
      where: { organizationId: tenant.id, ...(locationId ? { locationId } : tenant.branchScope.length ? { locationId: { in: tenant.branchScope } } : {}) },
      orderBy: [{ dayOfWeek: "asc" }, { startTime: "asc" }],
    });
  }

  async createBreakPeriod(tenant: TenantContext, input: BreakPeriodDto) {
    this.assertTenant(tenant);
    if (tenant.branchScope.length && !tenant.branchScope.includes(input.locationId)) throw new ForbiddenException("You do not have access to this branch.");
    if (input.startTime >= input.endTime) throw new BadRequestException("Break end time must be later than start time.");
    const location = await this.prisma.businessLocation.findFirst({ where: { id: input.locationId, organizationId: tenant.id } });
    if (!location) throw new NotFoundException("Branch was not found.");
    return this.prisma.breakPeriod.create({ data: { organizationId: tenant.id, ...input } });
  }

  async deleteBreakPeriod(tenant: TenantContext, id: string) {
    this.assertTenant(tenant);
    const where = { id, organizationId: tenant.id, ...(tenant.branchScope.length ? { locationId: { in: tenant.branchScope } } : {}) };
    const deleted = await this.prisma.breakPeriod.deleteMany({ where });
    if (!deleted.count) throw new NotFoundException("Break period was not found.");
    return { success: true };
  }

  private async slotAlreadyTaken(slug: string, locationId: string, serviceItemId: string, staffProfileId: string | undefined, startDate: string, requestedStart: Date, requestedSeats = 1): Promise<ConflictException> {
    const alternatives: Array<{ startAt: string; endAt: string }> = [];
    const base = new Date(startDate + "T00:00:00.000Z");
    for (let offset = 0; offset < 14 && alternatives.length < 3; offset += 1) {
      const date = new Date(base.getTime() + offset * 86_400_000).toISOString().slice(0, 10);
      const availability = await this.getAvailability(slug, {
        locationId, serviceItemId, ...(staffProfileId ? { staffProfileId } : {}), date, requestedSeats,
      });
      for (const slot of availability.slots) {
        if (new Date(slot.startAt) <= requestedStart) continue;
        alternatives.push({ startAt: slot.startAt, endAt: slot.endAt });
        if (alternatives.length === 3) break;
      }
    }
    return new ConflictException({
      code: "SLOT_ALREADY_TAKEN",
      message: "That time slot is no longer available. Choose one of these alternatives.",
      alternatives,
    });
  }

  private assertTenant(tenant: TenantContext) {
    if (tenant.type !== "BUSINESS") throw new ForbiddenException("Bookings are only available in a BUSINESS workspace.");
    this.prisma.assertConfigured();
  }

  private async getTenantBooking(tenant: TenantContext, id: string) {
    const booking = await this.prisma.booking.findFirst({ where: { id, organizationId: tenant.id } });
    if (!booking) throw new NotFoundException("Booking was not found in this workspace.");
    if (tenant.branchScope.length && !tenant.branchScope.includes(booking.locationId)) throw new ForbiddenException("You do not have access to this branch.");
    return booking;
  }
}

function localTimeToUtc(date: string, time: string, timezone: string): Date {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  const [hour, minute] = time.split(":").map(Number);
  const wallTime = Date.UTC(year, month - 1, day, hour, minute);
  let candidate = wallTime;
  for (let i = 0; i < 3; i += 1) {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(candidate));
    const part = (type: string) => Number(parts.find((entry) => entry.type === type)?.value ?? 0);
    candidate = wallTime - (Date.UTC(part("year"), part("month") - 1, part("day"), part("hour"), part("minute")) - candidate);
  }
  return new Date(candidate);
}

function isSerializationFailure(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && (error as { code?: string }).code === "P2034");
}
