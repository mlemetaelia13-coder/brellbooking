import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Inject,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AgencyAccessStatus, OrganizationRole, Prisma } from "@prisma/client";
import type { OrganizationType } from "@prisma/client";
import { createHmac, randomBytes } from "node:crypto";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuditLogService } from "../audit/audit-log.service.js";
import { InvitationDeliveryService } from "./invitation-delivery.service.js";
import type { TenantContext } from "./organization.types.js";

const DELEGABLE_PERMISSIONS = new Set([
  "BOOKINGS_READ",
  "MANAGE_BOOKINGS",
  "EDIT_SERVICES",
  "VIEW_FINANCE",
]);

@Injectable()
export class OrganizationsService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(AuditLogService) private readonly audit: AuditLogService,
    @Inject(InvitationDeliveryService) private readonly invitationDelivery: InvitationDeliveryService,
  ) {}

  async create(
    userId: string,
    input: { name: string; slug: string; type: "BUSINESS" | "AGENCY" },
    ipAddress?: string | null,
  ) {
    this.prisma.assertConfigured();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException("User was not found.");
    if (user.accountType !== "BUSINESS_OPERATOR") {
      throw new ForbiddenException("Switch to a Business / Agency account before creating a workspace.");
    }

    try {
      const organization = await this.prisma.$transaction(async (tx) => {
        const created = await tx.organization.create({
          data: {
            name: input.name.trim(),
            slug: input.slug.toLowerCase(),
            type: input.type as OrganizationType,
            ownerId: userId,
          },
        });
        await tx.organizationMember.create({
          data: {
            userId,
            organizationId: created.id,
            role: OrganizationRole.OWNER,
            status: "ACTIVE",
          },
        });
        await tx.securityAuditLog.create({
          data: {
            actorUserId: userId,
            organizationId: created.id,
            action: "ORG_CREATED",
            ipAddress: ipAddress ?? null,
            metadata: { type: input.type, slug: created.slug },
          },
        });
        return created;
      });
      return organization;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("That workspace URL is already in use.");
      }
      throw error;
    }
  }

  async mine(userId: string) {
    this.prisma.assertConfigured();
    const [memberships, agencyAccess] = await Promise.all([
      this.prisma.organizationMember.findMany({
        where: { userId, status: "ACTIVE" },
        include: { organization: true },
        orderBy: { createdAt: "asc" },
      }),
      this.prisma.agencyClientAccess.findMany({
        where: {
          status: "ACTIVE",
          agencyOrg: {
            members: {
              some: {
                userId,
                status: "ACTIVE",
                role: { in: [OrganizationRole.OWNER, OrganizationRole.ADMIN] },
              },
            },
          },
        },
        include: { clientOrg: true, agencyOrg: true },
        orderBy: { createdAt: "asc" },
      }),
    ]);
    return {
      personal: { id: "personal", type: "CUSTOMER", name: "Personal", accessMode: "PERSONAL" },
      organizations: memberships.map((membership) => ({
        organization: membership.organization,
        role: membership.role,
        branchScope: membership.branchScope,
        accessMode: "DIRECT" as const,
      })),
      agencyManagedClients: agencyAccess.map((access) => ({
        organization: access.clientOrg,
        agencyOrganization: access.agencyOrg,
        delegatedPermissions: access.delegatedPermissions,
        accessMode: "AGENCY" as const,
      })),
    };
  }

  async inviteMember(
    tenant: TenantContext,
    actorUserId: string,
    organizationId: string,
    input: { email: string; role: "ADMIN" | "MANAGER" | "STAFF"; branchScope?: string[] },
    ipAddress?: string | null,
  ) {
    this.prisma.assertConfigured();
    if (tenant.id !== organizationId) throw new ForbiddenException("Workspace route does not match active tenant.");
    if (tenant.accessMode !== "DIRECT") {
      throw new ForbiddenException("Agency delegation cannot be used to invite client-organization members.");
    }
    if (input.role === "ADMIN" && tenant.role !== "OWNER") {
      throw new ForbiddenException("Only workspace owners can invite administrators.");
    }
    const organization = await this.prisma.organization.findUnique({ where: { id: organizationId } });
    if (!organization) throw new NotFoundException("Workspace was not found.");

    const rawToken = randomBytes(32).toString("base64url");
    const pepper = this.config.get<string>("REFRESH_TOKEN_PEPPER");
    if (!pepper || pepper.length < 32) throw new BadRequestException("REFRESH_TOKEN_PEPPER is not configured.");
    const tokenHash = createHmac("sha256", pepper).update(rawToken).digest("hex");
    const invite = await this.prisma.organizationInvite.create({
      data: {
        organizationId,
        invitedEmail: input.email.trim().toLowerCase(),
        role: input.role as OrganizationRole,
        branchScope: input.branchScope ?? [],
        tokenHash,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        createdById: actorUserId,
      },
    });
    await this.audit.record({
      actorUserId,
      organizationId,
      action: "ORG_MEMBER_INVITED",
      ipAddress: ipAddress ?? null,
      metadata: { inviteId: invite.id, role: input.role, invitedEmail: invite.invitedEmail },
    });
    await this.invitationDelivery.sendInvite({
      email: invite.invitedEmail,
      organizationName: organization.name,
      role: input.role,
      token: rawToken,
    });
    const nonProduction = this.config.get<string>("NODE_ENV") !== "production";
    return {
      id: invite.id,
      status: "INVITED",
      expiresAt: invite.expiresAt,
      ...(nonProduction ? { previewInviteToken: rawToken } : {}),
    };
  }

  async acceptInvite(userId: string, rawToken: string, ipAddress?: string | null) {
    this.prisma.assertConfigured();
    const pepper = this.config.get<string>("REFRESH_TOKEN_PEPPER");
    if (!pepper || pepper.length < 32) {
      throw new BadRequestException("REFRESH_TOKEN_PEPPER is not configured.");
    }
    const tokenHash = createHmac("sha256", pepper).update(rawToken).digest("hex");
    const invite = await this.prisma.organizationInvite.findUnique({
      where: { tokenHash },
      include: { organization: true },
    });
    if (!invite || invite.acceptedAt || invite.expiresAt <= new Date()) {
      throw new NotFoundException("This invitation is invalid or has expired.");
    }

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || !user.emailVerifiedAt || user.email !== invite.invitedEmail) {
      throw new ForbiddenException("Sign in with the verified email address that received this invitation.");
    }

    const membership = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.organizationInvite.updateMany({
        where: { id: invite.id, acceptedAt: null, expiresAt: { gt: new Date() } },
        data: { acceptedAt: new Date() },
      });
      if (claimed.count !== 1) {
        throw new ConflictException("This invitation has already been accepted or has expired.");
      }

      const existing = await tx.organizationMember.findUnique({
        where: {
          userId_organizationId: {
            userId,
            organizationId: invite.organizationId,
          },
        },
      });
      let member;
      if (existing) {
        if (existing.status === "ACTIVE") {
          throw new ConflictException("You are already an active member of this workspace.");
        }
        member = await tx.organizationMember.update({
          where: { id: existing.id },
          data: {
            role: invite.role,
            branchScope: invite.branchScope,
            status: "ACTIVE",
          },
        });
      } else {
        member = await tx.organizationMember.create({
          data: {
            userId,
            organizationId: invite.organizationId,
            role: invite.role,
            branchScope: invite.branchScope,
            status: "ACTIVE",
          },
        });
      }

      await tx.securityAuditLog.create({
        data: {
          actorUserId: userId,
          organizationId: invite.organizationId,
          action: "ORG_INVITATION_ACCEPTED",
          ipAddress: ipAddress ?? null,
          metadata: { inviteId: invite.id, role: invite.role },
        },
      });
      return member;
    });
    return { status: "JOINED", membership, organization: invite.organization };
  }

  async requestAgencyClientLink(
    tenant: TenantContext,
    actorUserId: string,
    agencyId: string,
    clientOrgId: string,
    delegatedPermissions: string[],
    ipAddress?: string | null,
  ) {
    this.prisma.assertConfigured();
    if (tenant.id !== agencyId || tenant.type !== "AGENCY" || tenant.accessMode !== "DIRECT") {
      throw new ForbiddenException("Only a direct member of the selected agency can link a client.");
    }
    const unknown = delegatedPermissions.filter((permission) => !DELEGABLE_PERMISSIONS.has(permission));
    if (unknown.length > 0) throw new BadRequestException(`Unsupported delegated permissions: ${unknown.join(", ")}`);
    if (delegatedPermissions.length === 0) throw new BadRequestException("Select at least one delegated permission.");

    const [agency, client] = await Promise.all([
      this.prisma.organization.findUnique({ where: { id: agencyId } }),
      this.prisma.organization.findUnique({ where: { id: clientOrgId } }),
    ]);
    if (!agency || agency.type !== "AGENCY") throw new BadRequestException("agencyOrgId must reference an AGENCY organization.");
    if (!client || client.type !== "BUSINESS") throw new BadRequestException("clientOrgId must reference a BUSINESS organization.");
    if (client.id === agency.id) throw new BadRequestException("An organization cannot be linked to itself.");

    const access = await this.prisma.agencyClientAccess.upsert({
      where: { agencyOrgId_clientOrgId: { agencyOrgId: agencyId, clientOrgId } },
      create: {
        agencyOrgId: agencyId,
        clientOrgId,
        delegatedPermissions,
        status: AgencyAccessStatus.PENDING,
      },
      update: {
        delegatedPermissions,
        status: AgencyAccessStatus.PENDING,
      },
    });
    await this.audit.record({
      actorUserId,
      organizationId: agencyId,
      action: "AGENCY_LINK_REQUESTED",
      ipAddress: ipAddress ?? null,
      metadata: { clientOrgId, delegatedPermissions },
    });
    return { ...access, message: "Client approval is required before agency access becomes active." };
  }

  async approveAgencyLink(
    tenant: TenantContext,
    actorUserId: string,
    clientOrgId: string,
    agencyOrgId: string,
    ipAddress?: string | null,
  ) {
    this.prisma.assertConfigured();
    if (tenant.id !== clientOrgId || tenant.accessMode !== "DIRECT" || !["OWNER", "ADMIN"].includes(tenant.role)) {
      throw new ForbiddenException("Only a client organization owner or administrator can approve agency access.");
    }
    const access = await this.prisma.agencyClientAccess.findUnique({
      where: { agencyOrgId_clientOrgId: { agencyOrgId, clientOrgId } },
    });
    if (!access || access.status !== AgencyAccessStatus.PENDING) {
      throw new NotFoundException("Pending agency access request was not found.");
    }
    const updated = await this.prisma.agencyClientAccess.update({
      where: { id: access.id },
      data: { status: AgencyAccessStatus.ACTIVE },
    });
    await this.audit.record({
      actorUserId,
      organizationId: clientOrgId,
      action: "AGENCY_LINKED",
      ipAddress: ipAddress ?? null,
      metadata: { agencyOrgId, delegatedPermissions: access.delegatedPermissions },
    });
    return updated;
  }

  async setActiveOrganization(userId: string, sessionId: string, organizationId: string | null) {
    this.prisma.assertConfigured();
    if (organizationId) {
      const direct = await this.prisma.organizationMember.findUnique({
        where: { userId_organizationId: { userId, organizationId } },
        select: { status: true },
      });
      if (direct?.status !== "ACTIVE") {
        const agencyAccess = await this.prisma.agencyClientAccess.findFirst({
          where: {
            clientOrgId: organizationId,
            status: "ACTIVE",
            agencyOrg: {
              members: {
                some: {
                  userId,
                  status: "ACTIVE",
                  role: { in: [OrganizationRole.OWNER, OrganizationRole.ADMIN] },
                },
              },
            },
          },
          select: { id: true },
        });
        if (!agencyAccess) {
          throw new ForbiddenException("You cannot switch to a workspace you do not have active access to.");
        }
      }
    }

    const updated = await this.prisma.session.updateMany({
      where: {
        id: sessionId,
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { activeOrganizationId: organizationId },
    });
    if (updated.count !== 1) throw new ForbiddenException("The current session is no longer active.");

    await this.audit.record({
      actorUserId: userId,
      organizationId,
      action: "ACTIVE_ORGANIZATION_CHANGED",
      metadata: { activeOrganizationId: organizationId },
    });
    return { activeOrganizationId: organizationId };
  }

  async revokeAgencyLink(
    tenant: TenantContext,
    actorUserId: string,
    organizationId: string,
    agencyOrgId: string,
    ipAddress?: string | null,
  ) {
    this.prisma.assertConfigured();
    if (tenant.id !== organizationId || tenant.accessMode !== "DIRECT" || !["OWNER", "ADMIN"].includes(tenant.role)) {
      throw new ForbiddenException("Only the client organization owner or administrator can revoke agency access.");
    }
    const access = await this.prisma.agencyClientAccess.findUnique({
      where: { agencyOrgId_clientOrgId: { agencyOrgId, clientOrgId: organizationId } },
    });
    if (!access) throw new NotFoundException("Agency access relationship was not found.");
    const updated = await this.prisma.agencyClientAccess.update({
      where: { id: access.id },
      data: { status: AgencyAccessStatus.REVOKED },
    });
    await this.audit.record({
      actorUserId,
      organizationId,
      action: "AGENCY_ACCESS_REVOKED",
      ipAddress: ipAddress ?? null,
      metadata: { agencyOrgId },
    });
    return updated;
  }
}
