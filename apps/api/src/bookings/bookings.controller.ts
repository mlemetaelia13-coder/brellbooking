import { Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { AccessTokenGuard } from "../auth/access-token.guard.js";
import { CurrentUser } from "../auth/current-user.decorator.js";
import type { AccessTokenPayload } from "../auth/auth.types.js";
import { CurrentTenant } from "../organizations/current-tenant.decorator.js";
import type { TenantContext } from "../organizations/organization.types.js";
import { TenantIsolationGuard } from "../organizations/tenant-isolation.guard.js";
import { PermissionsGuard } from "../organizations/permissions.guard.js";
import { RequirePermissions } from "../organizations/require-permissions.decorator.js";
import { BookingsService } from "./bookings.service.js";
// These DTO classes must stay runtime imports so Nest ValidationPipe can read design:paramtypes.
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { AvailabilityQueryDto, BookingDeclineDto, BookingRescheduleDto, BreakPeriodDto, CheckoutBookingDto, HoldBookingDto, PesapalInitiateDto } from "./booking.dto.js";
import { PesapalService } from "../payments/pesapal.service.js";