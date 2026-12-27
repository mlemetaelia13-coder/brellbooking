import {
  BadRequestException, Body, Controller, Get, Inject, NotFoundException, Param, Patch, Post,
  Query, UseGuards,
} from "@nestjs/common";
import { NotificationChannel, NotificationStatus } from "@prisma/client";
import { Expo } from "expo-server-sdk";
import { AccessTokenGuard } from "../auth/access-token.guard.js";
import { CurrentUser } from "../auth/current-user.decorator.js";
import type { AccessTokenPayload } from "../auth/auth.types.js";
import { CurrentTenant } from "../organizations/current-tenant.decorator.js";
import type { TenantContext } from "../organizations/organization.types.js";
import { TenantIsolationGuard } from "../organizations/tenant-isolation.guard.js";
import { PermissionsGuard } from "../organizations/permissions.guard.js";
import { RequirePermissions } from "../organizations/require-permissions.decorator.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { NotificationDispatcherService } from "./notification-dispatcher.service.js";
// These DTO imports must remain runtime values so NestJS emits design:paramtypes metadata for ValidationPipe.
 // eslint-disable-next-line @typescript-eslint/consistent-type-imports
import { RegisterPushTokenDto, UpdateNotificationPreferencesDto } from "./notifications.dto.js";

@Controller("notifications")
@UseGuards(AccessTokenGuard)
export class NotificationsController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get("preferences")
  async preferences(@CurrentUser() user: AccessTokenPayload) {
    return this.prisma.notificationPreference.upsert({
      where: { userId: user.sub },
      create: { userId: user.sub },
      update: {},
    });
  }

  @Patch("preferences")
  async updatePreferences(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: UpdateNotificationPreferencesDto,
  ) {
    return this.prisma.notificationPreference.upsert({
      where: { userId: user.sub },
      create: { userId: user.sub, ...body },
      update: body,
    });
  }

  @Post("push-tokens")
  async registerPushToken(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: RegisterPushTokenDto,
  ) {
    if (!Expo.isExpoPushToken(body.expoPushToken)) {
      throw new BadRequestException("expoPushToken must be a valid Expo push token.");
    }
    return this.prisma.devicePushToken.upsert({
      where: { expoPushToken: body.expoPushToken },
      create: {
        userId: user.sub,
        platform: body.platform,
        expoPushToken: body.expoPushToken,
        ...(body.deviceName !== undefined ? { deviceName: body.deviceName } : {}),
        isActive: true,
        lastSeenAt: new Date(),
      },
      update: {
        userId: user.sub,
        platform: body.platform,
        ...(body.deviceName !== undefined ? { deviceName: body.deviceName } : {}),
        isActive: true,
        lastSeenAt: new Date(),
      },
    });
  }
}

@Controller("business/notifications/logs")
@UseGuards(AccessTokenGuard, TenantIsolationGuard, PermissionsGuard)
export class BusinessNotificationLogsController {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(NotificationDispatcherService) private readonly dispatcher: NotificationDispatcherService,
  ) {}

  @Get()
  @RequirePermissions("BOOKINGS_READ")
  async list(
    @CurrentTenant() tenant: TenantContext,
    @Query("channel") channel?: string,
    @Query("status") status?: string,
    @Query("bookingId") bookingId?: string,
  ) {
    if (channel && !Object.values(NotificationChannel).includes(channel as NotificationChannel)) {
      throw new BadRequestException("Unknown notification channel.");
    }
    if (status && !Object.values(NotificationStatus).includes(status as NotificationStatus)) {
      throw new BadRequestException("Unknown notification status.");
    }
    if (tenant.branchScope.length && bookingId) {
      const booking = await this.prisma.booking.findFirst({
        where: { id: bookingId, organizationId: tenant.id, locationId: { in: tenant.branchScope } },
        select: { id: true },
      });
      if (!booking) throw new NotFoundException("Booking was not found in this workspace scope.");
    }
    return this.prisma.notificationLog.findMany({
      where: {
        organizationId: tenant.id,
        ...(channel ? { channel: channel as NotificationChannel } : {}),
        ...(status ? { status: status as NotificationStatus } : {}),
        ...(bookingId ? { bookingId } : {}),
        ...(tenant.branchScope.length ? { OR: [{ bookingId: null }, { booking: { is: { locationId: { in: tenant.branchScope } } } }] } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: {
        id: true, bookingId: true, recipientType: true, recipientAddress: true, channel: true,
        eventType: true, templateKey: true, status: true, attempts: true, providerName: true,
        providerMessageId: true, lastError: true, scheduledFor: true, sentAt: true, createdAt: true,
      },
    });
  }

  @Post(":id/retry")
  @RequirePermissions("BOOKINGS_MANAGE")
  async retry(@CurrentTenant() tenant: TenantContext, @Param("id") id: string) {
    if (tenant.type !== "BUSINESS") throw new BadRequestException("Notification retries require a business workspace.");
    const result = await this.dispatcher.retryFailedLog(id, tenant.id, tenant.branchScope);
    if (!result) throw new NotFoundException("Notification log was not found in this workspace.");
    return result;
  }
}
