import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import { OrganizationRole } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";
import type { AuthenticatedRequest } from "../auth/access-token.guard.js";
import type { TenantContext } from "./organization.types.js";

const ROLE_PERMISSIONS: Record<OrganizationRole, string[]> = {
  OWNER: ["*"],
  ADMIN: [
    "ORG_READ",
    "ORG_MEMBERS_INVITE",
    "ORG_MEMBERS_MANAGE",
    "ORG_SETTINGS_MANAGE",
    "BOOKINGS_READ",
    "BOOKINGS_MANAGE",
    "MANAGE_BOOKINGS",
    "SERVICES_MANAGE",
    "EDIT_SERVICES",
    "VIEW_FINANCE",
    "TEAM_READ",
    "TEAM_MANAGE",
  ],
  MANAGER: [
    "ORG_READ",
    "BOOKINGS_READ",
    "BOOKINGS_MANAGE",
    "MANAGE_BOOKINGS",
    "SERVICES_MANAGE",
    "EDIT_SERVICES",
    "TEAM_READ",
  ],
  STAFF: ["ORG_READ", "BOOKINGS_READ", "MANAGE_BOOKINGS"],
};

export function permissionsForRole(role: OrganizationRole): string[] {
  return ROLE_PERMISSIONS[role];
}

@Injectable()
export class TenantIsolationGuard implements CanActivate {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;
    if (!user) throw new UnauthorizedException("Authentication is required before tenant resolution.");

    const headerValue = request.headers["x-organization-id"];
    let organizationId = Array.isArray(headerValue) ? headerValue[0] : headerValue;
    if (!organizationId) {
      this.prisma.assertConfigured();
      const session = await this.prisma.session.findFirst({
        where: { id: user.sid, userId: user.sub, revokedAt: null, expiresAt: { gt: new Date() } },
        select: { activeOrganizationId: true },
      });
      organizationId = session?.activeOrganizationId ?? undefined;
    }
    if (!organizationId) throw new BadRequestException("Select a workspace using x-organization-id.");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(organizationId)) {
      throw new BadRequestException("x-organization-id must be a valid UUID.");
    }

    this.prisma.assertConfigured();
    const direct = await this.prisma.organizationMember.findUnique({
      where: {
        userId_organizationId: {
          userId: user.sub,
          organizationId,
        },
      },
      include: { organization: true },
    });

    if (direct?.status === "ACTIVE") {
      const tenant: TenantContext = {
        id: direct.organization.id,
        name: direct.organization.name,
        type: direct.organization.type,
        accessMode: "DIRECT",
        role: direct.role,
        branchScope: direct.branchScope,
        permissions: permissionsForRole(direct.role),
      };
      request.tenant = tenant;
      return true;
    }

    const agencyAccess = await this.prisma.agencyClientAccess.findFirst({
      where: {
        clientOrgId: organizationId,
        status: "ACTIVE",
        agencyOrg: {
          members: {
            some: {
              userId: user.sub,
              status: "ACTIVE",
              role: { in: [OrganizationRole.OWNER, OrganizationRole.ADMIN] },
            },
          },
        },
      },
      include: {
        clientOrg: true,
        agencyOrg: {
          include: {
            members: {
              where: { userId: user.sub, status: "ACTIVE" },
              select: { role: true },
              take: 1,
            },
          },
        },
      },
    });

    const agencyRole = agencyAccess?.agencyOrg.members[0]?.role;
    if (
      agencyAccess &&
      agencyRole &&
      (agencyRole === OrganizationRole.OWNER || agencyRole === OrganizationRole.ADMIN)
    ) {
      request.tenant = {
        id: agencyAccess.clientOrg.id,
        name: agencyAccess.clientOrg.name,
        type: agencyAccess.clientOrg.type,
        accessMode: "AGENCY",
        role: agencyRole,
        agencyOrgId: agencyAccess.agencyOrgId,
        branchScope: [],
        permissions: agencyAccess.delegatedPermissions,
      } satisfies TenantContext;
      return true;
    }

    throw new ForbiddenException("You do not have active access to this organization.");
  }
}
