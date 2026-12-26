import {
  Body, Controller, Get, Inject, Param, Post, Query, Req, UseGuards,
} from "@nestjs/common";
import type { Request } from "express";
import { AccessTokenGuard } from "../auth/access-token.guard.js";
import { CurrentUser } from "../auth/current-user.decorator.js";
import type { AccessTokenPayload } from "../auth/auth.types.js";
import { CurrentTenant } from "../organizations/current-tenant.decorator.js";
import type { TenantContext } from "../organizations/organization.types.js";
import { TenantIsolationGuard } from "../organizations/tenant-isolation.guard.js";
import { PermissionsGuard } from "../organizations/permissions.guard.js";
import { RequirePermissions } from "../organizations/require-permissions.decorator.js";
// Keep DTO classes as runtime imports for Nest ValidationPipe reflection metadata.
// eslint-disable-next-line @typescript-eslint/consistent-type-imports
import {
  BusinessPolicyDto, BusinessProfileDto, ConfirmUploadDto, CreateLocationDto, CreateResourceDto, CreateServiceDto,
  CreateStaffDto, PresignUploadDto, SetWorkingHoursDto,
} from "./business.dto.js";
import { BusinessService } from "./business.service.js";

@Controller("business")
@UseGuards(AccessTokenGuard, TenantIsolationGuard, PermissionsGuard)
export class BusinessController {
  constructor(@Inject(BusinessService) private readonly business: BusinessService) {}

  @Get("profile")
  @RequirePermissions("ORG_READ")
  profile(@CurrentTenant() tenant: TenantContext) {
    return this.business.getProfile(tenant);
  }

  @Post("profile")
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  saveProfile(
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: BusinessProfileDto,
    @Req() request: Request,
  ) {
    return this.business.saveProfile(tenant, { userId: user.sub, ipAddress: request.ip ?? null }, body);
  }

  @Get("locations")
  @RequirePermissions("ORG_READ")
  locations(@CurrentTenant() tenant: TenantContext) {
    return this.business.listLocations(tenant);
  }

  @Post("locations")
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  createLocation(
    @CurrentTenant() tenant: TenantContext, @CurrentUser() user: AccessTokenPayload,
    @Body() body: CreateLocationDto, @Req() request: Request,
  ) {
    return this.business.createLocation(tenant, { userId: user.sub, ipAddress: request.ip ?? null }, body);
  }

  @Post("locations/:id")
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  updateLocation(
    @CurrentTenant() tenant: TenantContext, @CurrentUser() user: AccessTokenPayload,
    @Param("id") id: string, @Body() body: CreateLocationDto, @Req() request: Request,
  ) {
    return this.business.updateLocation(tenant, { userId: user.sub, ipAddress: request.ip ?? null }, id, body);
  }

  @Get("services")
  @RequirePermissions("ORG_READ")
  services(@CurrentTenant() tenant: TenantContext, @Query("locationId") locationId?: string) {
    return this.business.listServices(tenant, locationId);
  }

  @Post("services")
  @RequirePermissions("EDIT_SERVICES")
  createService(
    @CurrentTenant() tenant: TenantContext, @CurrentUser() user: AccessTokenPayload,
    @Body() body: CreateServiceDto, @Req() request: Request,
  ) {
    return this.business.createService(tenant, { userId: user.sub, ipAddress: request.ip ?? null }, body);
  }

  @Get("staff")
  @RequirePermissions("TEAM_READ")
  staff(@CurrentTenant() tenant: TenantContext, @Query("locationId") locationId?: string) {
    return this.business.listStaff(tenant, locationId);
  }

  @Post("staff")
  @RequirePermissions("TEAM_MANAGE")
  createStaff(
    @CurrentTenant() tenant: TenantContext, @CurrentUser() user: AccessTokenPayload,
    @Body() body: CreateStaffDto, @Req() request: Request,
  ) {
    return this.business.createStaff(tenant, { userId: user.sub, ipAddress: request.ip ?? null }, body);
  }

  @Get("working-hours/:locationId")
  @RequirePermissions("ORG_READ")
  workingHours(@CurrentTenant() tenant: TenantContext, @Param("locationId") locationId: string) {
    return this.business.getWorkingHours(tenant, locationId);
  }

  @Post("working-hours")
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  setWorkingHours(
    @CurrentTenant() tenant: TenantContext, @CurrentUser() user: AccessTokenPayload,
    @Body() body: SetWorkingHoursDto, @Req() request: Request,
  ) {
    return this.business.setWorkingHours(
      tenant, { userId: user.sub, ipAddress: request.ip ?? null }, body.locationId, body.hours,
    );
  }

  @Get("resources")
  @RequirePermissions("ORG_READ")
  resources(@CurrentTenant() tenant: TenantContext, @Query("locationId") locationId?: string) {
    return this.business.listResources(tenant, locationId);
  }

  @Post("resources")
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  createResource(
    @CurrentTenant() tenant: TenantContext, @CurrentUser() user: AccessTokenPayload,
    @Body() body: CreateResourceDto, @Req() request: Request,
  ) {
    return this.business.createResource(tenant, { userId: user.sub, ipAddress: request.ip ?? null }, body);
  }

  @Get("policy")
  @RequirePermissions("ORG_READ")
  policy(@CurrentTenant() tenant: TenantContext) {
    return this.business.getPolicy(tenant);
  }

  @Post("policy")
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  savePolicy(
    @CurrentTenant() tenant: TenantContext, @CurrentUser() user: AccessTokenPayload,
    @Body() body: BusinessPolicyDto, @Req() request: Request,
  ) {
    return this.business.savePolicy(tenant, { userId: user.sub, ipAddress: request.ip ?? null }, body);
  }

  @Post("uploads/presign")
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  presignUpload(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: PresignUploadDto,
  ) {
    return this.business.createUpload(tenant, body);
  }

  @Post("uploads/confirm")
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  confirmUpload(
    @CurrentTenant() tenant: TenantContext,
    @Body() body: ConfirmUploadDto,
  ) {
    return this.business.confirmUpload(tenant, body.objectKey);
  }
}
