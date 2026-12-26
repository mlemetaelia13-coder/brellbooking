import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { Request } from "express";
import { AccessTokenGuard } from "../auth/access-token.guard.js";
import { CurrentUser } from "../auth/current-user.decorator.js";
import type { AccessTokenPayload } from "../auth/auth.types.js";
import { OrganizationsService } from "./organizations.service.js";
import { AcceptInvitationDto, CreateOrganizationDto, InviteMemberDto, LinkAgencyClientDto, SetActiveOrganizationDto } from "./organizations.dto.js";
void [AcceptInvitationDto, CreateOrganizationDto, InviteMemberDto, LinkAgencyClientDto, SetActiveOrganizationDto];
import { CurrentTenant } from "./current-tenant.decorator.js";
import { TenantIsolationGuard } from "./tenant-isolation.guard.js";
import { PermissionsGuard } from "./permissions.guard.js";
import { RequirePermissions } from "./require-permissions.decorator.js";
import type { TenantContext } from "./organization.types.js";

@Controller("organizations")
@UseGuards(AccessTokenGuard)
export class OrganizationsController {
  constructor(@Inject(OrganizationsService) private readonly organizations: OrganizationsService) {}

  @Post()
  create(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: CreateOrganizationDto,
    @Req() request: Request,
  ) {
    return this.organizations.create(user.sub, body, request.ip);
  }

  @Get("mine")
  mine(@CurrentUser() user: AccessTokenPayload) {
    return this.organizations.mine(user.sub);
  }

  @Post("active")
  setActiveOrganization(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: SetActiveOrganizationDto,
  ) {
    return this.organizations.setActiveOrganization(user.sub, user.sid, body.organizationId ?? null);
  }

  @Post("invites/accept")
  acceptInvite(
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: AcceptInvitationDto,
    @Req() request: Request,
  ) {
    return this.organizations.acceptInvite(user.sub, body.token, request.ip);
  }

  @Post(":orgId/members/invite")
  @UseGuards(TenantIsolationGuard, PermissionsGuard)
  @RequirePermissions("ORG_MEMBERS_INVITE")
  invite(
    @Param("orgId") orgId: string,
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: InviteMemberDto,
    @Req() request: Request,
  ) {
    return this.organizations.inviteMember(tenant, user.sub, orgId, body, request.ip);
  }

  @Post(":agencyId/clients/link")
  @UseGuards(TenantIsolationGuard, PermissionsGuard)
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  linkClient(
    @Param("agencyId") agencyId: string,
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AccessTokenPayload,
    @Body() body: LinkAgencyClientDto,
    @Req() request: Request,
  ) {
    return this.organizations.requestAgencyClientLink(
      tenant,
      user.sub,
      agencyId,
      body.clientOrgId,
      body.delegatedPermissions,
      request.ip,
    );
  }

  @Post(":clientOrgId/agencies/:agencyOrgId/approve")
  @UseGuards(TenantIsolationGuard, PermissionsGuard)
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  approveAgencyLink(
    @Param("clientOrgId") clientOrgId: string,
    @Param("agencyOrgId") agencyOrgId: string,
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AccessTokenPayload,
    @Req() request: Request,
  ) {
    return this.organizations.approveAgencyLink(tenant, user.sub, clientOrgId, agencyOrgId, request.ip);
  }

  @Post(":clientOrgId/agencies/:agencyOrgId/revoke")
  @UseGuards(TenantIsolationGuard, PermissionsGuard)
  @RequirePermissions("ORG_SETTINGS_MANAGE")
  revokeAgencyLink(
    @Param("clientOrgId") clientOrgId: string,
    @Param("agencyOrgId") agencyOrgId: string,
    @CurrentTenant() tenant: TenantContext,
    @CurrentUser() user: AccessTokenPayload,
    @Req() request: Request,
  ) {
    return this.organizations.revokeAgencyLink(tenant, user.sub, clientOrgId, agencyOrgId, request.ip);
  }
}
