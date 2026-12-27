import { Body, Controller, Delete, Get, Headers, Inject, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { AccessTokenGuard } from "../auth/access-token.guard.js";
import { CurrentUser } from "../auth/current-user.decorator.js";
import type { AccessTokenPayload } from "../auth/auth.types.js";
import { CurrentTenant } from "../organizations/current-tenant.decorator.js";
import type { TenantContext } from "../organizations/organization.types.js";
import { TenantIsolationGuard } from "../organizations/tenant-isolation.guard.js";
import { PermissionsGuard } from "../organizations/permissions.guard.js";
import { RequirePermissions } from "../organizations/require-permissions.decorator.js";
import { BookingsService } from "./bookings.service.js";
import { BookingReliabilityService } from "./booking-reliability.service.js";
// These DTO classes must stay runtime imports so Nest ValidationPipe can read design:paramtypes.
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { AvailabilityQueryDto, BookingDeclineDto, BookingRescheduleDto, BookingReviewDto, BreakPeriodDto, CheckoutBookingDto, HoldBookingDto, PesapalInitiateDto } from "./booking.dto.js";
import { PesapalService } from "../payments/pesapal.service.js";

@Controller("public/businesses")
export class PublicBookingsController {
  constructor(
    @Inject(BookingsService) private readonly bookings: BookingsService,
    @Inject(BookingReliabilityService) private readonly reliability: BookingReliabilityService,
  ) {}
  @Get(":slug")
  business(@Param("slug") slug: string) { return this.bookings.getPublicBusiness(slug); }
  @Get(":slug/availability")
  availability(@Param("slug") slug: string, @Query() query: AvailabilityQueryDto) { return this.bookings.getAvailability(slug, query); }
  @Post(":slug/bookings/hold")
  hold(@Param("slug") slug: string, @Body() body: HoldBookingDto, @Headers("idempotency-key") key?: string) {
    return this.reliability.executeIdempotent("public:" + slug + ":hold", key, body, () => this.bookings.createHold(slug, body));
  }
  @Post(":slug/bookings/:id/checkout")
  checkout(@Param("slug") slug: string, @Param("id") id: string, @Body() body: CheckoutBookingDto, @Headers("idempotency-key") key?: string) {
    return this.reliability.executeIdempotent("public:" + slug + ":checkout:" + id, key, body, () => this.bookings.checkout(slug, id, body));
  }
  @Delete(":slug/bookings/:id/hold")
  cancelHold(@Param("slug") slug: string, @Param("id") id: string) {
    return this.bookings.releasePublicHold(slug, id);
  }
}

@Controller("customer/bookings")
@UseGuards(AccessTokenGuard)
export class CustomerBookingsController {
  constructor(@Inject(BookingsService) private readonly bookings: BookingsService) {}

  @Get()
  list(@CurrentUser() user: AccessTokenPayload) {
    return this.bookings.listCustomerBookings(user);
  }

  @Patch(":id/cancel")
  cancel(@CurrentUser() user: AccessTokenPayload, @Param("id") id: string, @Body() body: BookingDeclineDto) {
    return this.bookings.cancelCustomerBooking(user, id, body.reason);
  }

  @Patch(":id/reschedule")
  reschedule(@CurrentUser() user: AccessTokenPayload, @Param("id") id: string, @Body() body: BookingRescheduleDto) {
    return this.bookings.rescheduleCustomerBooking(user, id, body);
  }

  @Post(":id/review")
  review(@CurrentUser() user: AccessTokenPayload, @Param("id") id: string, @Body() body: BookingReviewDto) {
    return this.bookings.createVerifiedCustomerReview(user, id, body);
  }
}

@Controller("business/bookings")
@UseGuards(AccessTokenGuard, TenantIsolationGuard, PermissionsGuard)
export class BusinessBookingsController {
  constructor(
    @Inject(BookingsService) private readonly bookings: BookingsService,
    @Inject(BookingReliabilityService) private readonly reliability: BookingReliabilityService,
  ) {}
  @Get()
  @RequirePermissions("BOOKINGS_READ")
  list(@CurrentTenant() tenant: TenantContext, @Query("status") status?: string, @Query("locationId") locationId?: string,
    @Query("staffProfileId") staffProfileId?: string, @Query("from") from?: string, @Query("to") to?: string) {
    return this.bookings.listBusinessBookings(tenant, {
      ...(status ? { status } : {}),
      ...(locationId ? { locationId } : {}),
      ...(staffProfileId ? { staffProfileId } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    });
  }
  @Patch(":id/confirm")
  @RequirePermissions("BOOKINGS_MANAGE")
  confirm(@CurrentTenant() tenant: TenantContext, @CurrentUser() user: AccessTokenPayload, @Param("id") id: string, @Headers("idempotency-key") key?: string) {
    return this.reliability.executeIdempotent("business:" + tenant.id + ":confirm:" + id, key, { bookingId: id }, () => this.bookings.confirmBooking(tenant, id, user.sub));
  }

  @Post(":id/confirm")
  @RequirePermissions("BOOKINGS_MANAGE")
  confirmPost(@CurrentTenant() tenant: TenantContext, @CurrentUser() user: AccessTokenPayload, @Param("id") id: string, @Headers("idempotency-key") key?: string) {
    return this.reliability.executeIdempotent("business:" + tenant.id + ":confirm:" + id, key, { bookingId: id }, () => this.bookings.confirmBooking(tenant, id, user.sub));
  }
  @Patch(":id/decline")
  @RequirePermissions("BOOKINGS_MANAGE")
  decline(@CurrentTenant() tenant: TenantContext, @CurrentUser() user: AccessTokenPayload, @Param("id") id: string, @Body() body: BookingDeclineDto) {
    return this.bookings.declineBooking(tenant, id, user.sub, body.reason);
  }
  @Patch(":id/reschedule")
  @RequirePermissions("BOOKINGS_MANAGE")
  reschedule(@CurrentTenant() tenant: TenantContext, @CurrentUser() user: AccessTokenPayload, @Param("id") id: string, @Body() body: BookingRescheduleDto) {
    return this.bookings.rescheduleBooking(tenant, id, user.sub, body.startAt, body.staffProfileId, body.reason);
  }
  @Patch(":id/cancel")
  @RequirePermissions("BOOKINGS_MANAGE")
  cancel(@CurrentTenant() tenant: TenantContext, @CurrentUser() user: AccessTokenPayload, @Param("id") id: string, @Body() body: BookingDeclineDto) {
    return this.bookings.cancelBooking(tenant, id, user.sub, body.reason);
  }
}

@Controller("business/break-periods")
@UseGuards(AccessTokenGuard, TenantIsolationGuard, PermissionsGuard)
export class BreakPeriodsController {
  constructor(@Inject(BookingsService) private readonly bookings: BookingsService) {}
  @Get()
  @RequirePermissions("ORG_READ")
  list(@CurrentTenant() tenant: TenantContext, @Query("locationId") locationId?: string) { return this.bookings.listBreakPeriods(tenant, locationId); }
  @Post()
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  create(@CurrentTenant() tenant: TenantContext, @Body() body: BreakPeriodDto) { return this.bookings.createBreakPeriod(tenant, body); }
  @Delete(":id")
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  remove(@CurrentTenant() tenant: TenantContext, @Param("id") id: string) { return this.bookings.deleteBreakPeriod(tenant, id); }
}

@Controller("payments/pesapal")
export class PesapalController {
  constructor(@Inject(PesapalService) private readonly pesapal: PesapalService) {}
  @Post("register-ipn")
  @UseGuards(AccessTokenGuard, TenantIsolationGuard, PermissionsGuard)
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  registerIpn() { return this.pesapal.registerIpn(); }
  @Post("initiate")
  initiate(@Body() body: PesapalInitiateDto) { return this.pesapal.initiate(body.bookingId, body.callbackUrl); }
  @Get("ipn")
  ipnGet(@Query("OrderTrackingId") trackingId: string, @Query("OrderMerchantReference") merchantReference: string) {
    return this.pesapal.handleIpn(trackingId, merchantReference);
  }
  @Post("ipn")
  ipnPost(@Body() body: { OrderTrackingId: string; OrderMerchantReference: string }) {
    return this.pesapal.handleIpn(body.OrderTrackingId, body.OrderMerchantReference);
  }
  @Get("status")
  status(@Query("trackingId") trackingId: string) { return this.pesapal.getTransactionStatus(trackingId); }
}