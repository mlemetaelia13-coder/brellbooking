import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Inject,
  NotFoundException,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service.js";
import { AuditLogService } from "../audit/audit-log.service.js";
import type { TenantContext } from "../organizations/organization.types.js";
import { R2UploadService } from "./r2-upload.service.js";

type Actor = { userId: string; ipAddress?: string | null };
type LocationInput = {
  name: string; slug: string; addressLine1?: string; addressLine2?: string; city?: string;
  region?: string; postalCode?: string; countryCode?: string; phone?: string; email?: string;
  timezone?: string; currency?: string; isPrimary?: boolean;
};
type ProfileInput = {
  displayName: string; legalName?: string; description?: string; category?: string; email?: string;
  phone?: string; website?: string; logoUrl?: string; coverImageUrl?: string; countryCode?: string;
  defaultCurrency?: string; timezone?: string;
};

@Injectable()
export class BusinessService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(AuditLogService) private readonly audit: AuditLogService,
    @Inject(R2UploadService) private readonly uploads: R2UploadService,
  ) {}

  private assertBusiness(tenant: TenantContext): void {
    if (tenant.type !== "BUSINESS") {
      throw new ForbiddenException("Business management is only available inside a BUSINESS workspace.");
    }
    this.prisma.assertConfigured();
  }

  private locationFilter(tenant: TenantContext) {
    return tenant.branchScope.length > 0 ? { id: { in: tenant.branchScope } } : {};
  }

  private async assertLocation(tenant: TenantContext, locationId?: string | null) {
    if (!locationId) {
      if (tenant.branchScope.length > 0) {
        throw new ForbiddenException("Choose one of your assigned branches before creating this item.");
      }
      return null;
    }
    if (tenant.branchScope.length > 0 && !tenant.branchScope.includes(locationId)) {
      throw new ForbiddenException("You do not have access to this branch.");
    }
    const location = await this.prisma.businessLocation.findFirst({
      where: { id: locationId, organizationId: tenant.id },
    });
    if (!location) throw new NotFoundException("Branch was not found in this workspace.");
    return location;
  }

  async getProfile(tenant: TenantContext) {
    this.assertBusiness(tenant);
    return this.prisma.businessProfile.findUnique({ where: { organizationId: tenant.id } });
  }

  async saveProfile(tenant: TenantContext, actor: Actor, input: ProfileInput) {
    this.assertBusiness(tenant);
    const profile = await this.prisma.businessProfile.upsert({
      where: { organizationId: tenant.id },
      create: { organizationId: tenant.id, ...input },
      update: input,
    });
    await this.audit.record({
      actorUserId: actor.userId, organizationId: tenant.id, ipAddress: actor.ipAddress ?? null,
      action: "BUSINESS_PROFILE_UPDATED", metadata: { displayName: profile.displayName },
    });
    return profile;
  }

  async listLocations(tenant: TenantContext) {
    this.assertBusiness(tenant);
    return this.prisma.businessLocation.findMany({
      where: { organizationId: tenant.id, ...this.locationFilter(tenant) },
      orderBy: [{ isPrimary: "desc" }, { name: "asc" }],
    });
  }

  async createLocation(tenant: TenantContext, actor: Actor, input: LocationInput) {
    this.assertBusiness(tenant);
    if (tenant.branchScope.length > 0) {
      throw new ForbiddenException("Only users with workspace-wide branch access can create branches.");
    }
    if (input.isPrimary) {
      await this.prisma.businessLocation.updateMany({
        where: { organizationId: tenant.id }, data: { isPrimary: false },
      });
    }
    const location = await this.prisma.businessLocation.create({
      data: { organizationId: tenant.id, ...input },
    });
    await this.audit.record({
      actorUserId: actor.userId, organizationId: tenant.id, ipAddress: actor.ipAddress ?? null,
      action: "BUSINESS_BRANCH_CREATED", metadata: { locationId: location.id, slug: location.slug },
    });
    return location;
  }

  async updateLocation(tenant: TenantContext, actor: Actor, id: string, input: Partial<LocationInput>) {
    this.assertBusiness(tenant);
    await this.assertLocation(tenant, id);
    if (input.isPrimary) {
      await this.prisma.businessLocation.updateMany({
        where: { organizationId: tenant.id }, data: { isPrimary: false },
      });
    }
    const updated = await this.prisma.businessLocation.updateMany({
      where: { id, organizationId: tenant.id }, data: input,
    });
    if (updated.count !== 1) throw new NotFoundException("Branch was not found.");
    await this.audit.record({
      actorUserId: actor.userId, organizationId: tenant.id, ipAddress: actor.ipAddress ?? null,
      action: "BUSINESS_BRANCH_UPDATED", metadata: { locationId: id },
    });
    return this.prisma.businessLocation.findUnique({ where: { id } });
  }

  async listServices(tenant: TenantContext, locationId?: string) {
    this.assertBusiness(tenant);
    if (locationId) await this.assertLocation(tenant, locationId);
    const locationClause = locationId
      ? { OR: [{ locationId }, { locationId: null }] }
      : tenant.branchScope.length > 0
        ? { OR: [{ locationId: null }, { locationId: { in: tenant.branchScope } }] }
        : {};
    return this.prisma.serviceItem.findMany({
      where: { organizationId: tenant.id, ...locationClause },
      include: { location: { select: { id: true, name: true } } },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    });
  }

  async createService(tenant: TenantContext, actor: Actor, input: {
    name: string; description?: string; category?: string; resourceType?: string; durationMinutes: number;
    bufferMinutes?: number; bufferBeforeMinutes?: number; bufferAfterMinutes?: number;
    minLeadTimeMinutes?: number; maxAdvanceDays?: number; usdPrice?: string;
    price: string; currency: string; locationId?: string;
  }) {
    this.assertBusiness(tenant);
    await this.assertLocation(tenant, input.locationId);
    const service = await this.prisma.serviceItem.create({
      data: {
        organizationId: tenant.id, ...input, price: input.price,
        bufferBeforeMinutes: input.bufferBeforeMinutes ?? 0,
        bufferAfterMinutes: input.bufferAfterMinutes ?? input.bufferMinutes ?? 15,
        minLeadTimeMinutes: input.minLeadTimeMinutes ?? 60,
        maxAdvanceDays: input.maxAdvanceDays ?? 60,
        ...(input.usdPrice !== undefined ? { usdPrice: input.usdPrice } : {}),
      },
    });
    await this.audit.record({
      actorUserId: actor.userId, organizationId: tenant.id, ipAddress: actor.ipAddress ?? null,
      action: "BUSINESS_SERVICE_CREATED", metadata: { serviceId: service.id, currency: service.currency },
    });
    return service;
  }

  async listStaff(tenant: TenantContext, locationId?: string) {
    this.assertBusiness(tenant);
    if (locationId) await this.assertLocation(tenant, locationId);
    const locationClause = locationId
      ? { OR: [{ locationId }, { locationId: null }] }
      : tenant.branchScope.length > 0
        ? { OR: [{ locationId: null }, { locationId: { in: tenant.branchScope } }] }
        : {};
    return this.prisma.staffProfile.findMany({
      where: { organizationId: tenant.id, ...locationClause },
      include: { location: { select: { id: true, name: true } } },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    });
  }

  async createStaff(tenant: TenantContext, actor: Actor, input: {
    name: string; title?: string; email?: string; phone?: string; bio?: string; avatarUrl?: string; locationId?: string;
  }) {
    this.assertBusiness(tenant);
    await this.assertLocation(tenant, input.locationId);
    const member = await this.prisma.staffProfile.create({
      data: { organizationId: tenant.id, ...input },
    });
    await this.audit.record({
      actorUserId: actor.userId, organizationId: tenant.id, ipAddress: actor.ipAddress ?? null,
      action: "BUSINESS_STAFF_CREATED", metadata: { staffProfileId: member.id, locationId: member.locationId },
    });
    return member;
  }

  async getWorkingHours(tenant: TenantContext, locationId: string) {
    this.assertBusiness(tenant);
    await this.assertLocation(tenant, locationId);
    return this.prisma.workingHours.findMany({
      where: { organizationId: tenant.id, locationId, staffProfileId: null },
      orderBy: { dayOfWeek: "asc" },
    });
  }

  async setWorkingHours(tenant: TenantContext, actor: Actor, locationId: string, hours: Array<{
    dayOfWeek: number; opensAt: string; closesAt: string; isClosed: boolean;
  }>) {
    this.assertBusiness(tenant);
    await this.assertLocation(tenant, locationId);
    if (hours.length !== 7 || new Set(hours.map((item) => item.dayOfWeek)).size !== 7) {
      throw new BadRequestException("Provide exactly one working-hours entry for every day of the week.");
    }
    for (const item of hours) {
      if (!item.isClosed && item.opensAt >= item.closesAt) {
        throw new BadRequestException("Closing time must be later than opening time.");
      }
    }
    const rows = await this.prisma.$transaction(async (tx) => {
      await tx.workingHours.deleteMany({
        where: { organizationId: tenant.id, locationId, staffProfileId: null },
      });
      await tx.workingHours.createMany({
        data: hours.map((item) => ({ organizationId: tenant.id, locationId, ...item })),
      });
      return tx.workingHours.findMany({
        where: { organizationId: tenant.id, locationId, staffProfileId: null },
        orderBy: { dayOfWeek: "asc" },
      });
    });
    await this.audit.record({
      actorUserId: actor.userId, organizationId: tenant.id, ipAddress: actor.ipAddress ?? null,
      action: "BUSINESS_WORKING_HOURS_UPDATED", metadata: { locationId },
    });
    return rows;
  }

  async listResources(tenant: TenantContext, locationId?: string) {
    this.assertBusiness(tenant);
    if (locationId) await this.assertLocation(tenant, locationId);
    const locationClause = locationId
      ? { OR: [{ locationId }, { locationId: null }] }
      : tenant.branchScope.length > 0
        ? { OR: [{ locationId: null }, { locationId: { in: tenant.branchScope } }] }
        : {};
    return this.prisma.resourceItem.findMany({
      where: { organizationId: tenant.id, ...locationClause },
      include: { location: { select: { id: true, name: true } } },
      orderBy: [{ isActive: "desc" }, { name: "asc" }],
    });
  }

  async createResource(tenant: TenantContext, actor: Actor, input: {
    name: string; type?: string; capacity?: number; locationId?: string;
  }) {
    this.assertBusiness(tenant);
    await this.assertLocation(tenant, input.locationId);
    const resource = await this.prisma.resourceItem.create({
      data: { organizationId: tenant.id, ...input },
    });
    await this.audit.record({
      actorUserId: actor.userId, organizationId: tenant.id, ipAddress: actor.ipAddress ?? null,
      action: "BUSINESS_RESOURCE_CREATED", metadata: { resourceId: resource.id },
    });
    return resource;
  }

  async getPolicy(tenant: TenantContext) {
    this.assertBusiness(tenant);
    return this.prisma.businessPolicy.findUnique({ where: { organizationId: tenant.id } });
  }

  async savePolicy(tenant: TenantContext, actor: Actor, input: {
    cancellationWindowHours?: number; minimumAdvanceHours?: number; maximumAdvanceDays?: number;
    bufferBeforeMinutes?: number; bufferAfterMinutes?: number; minLeadTimeMinutes?: number; maxAdvanceDays?: number;
    allowReschedule?: boolean; requireApproval?: boolean; depositRequired?: boolean;
    depositPercentage?: number; cancellationTerms?: string;
  }) {
    this.assertBusiness(tenant);
    const policy = await this.prisma.businessPolicy.upsert({
      where: { organizationId: tenant.id },
      create: { organizationId: tenant.id, ...input },
      update: input,
    });
    await this.audit.record({
      actorUserId: actor.userId, organizationId: tenant.id, ipAddress: actor.ipAddress ?? null,
      action: "BUSINESS_POLICY_UPDATED", metadata: { policyId: policy.id },
    });
    return policy;
  }

  createUpload(tenant: TenantContext, input: { contentType: string; sizeBytes: number; purpose: string }) {
    this.assertBusiness(tenant);
    return this.uploads.createUpload({ organizationId: tenant.id, ...input });
  }

  async confirmUpload(tenant: TenantContext, objectKey: string) {
    this.assertBusiness(tenant);
    return this.uploads.confirmUpload(tenant.id, objectKey);
  }
}
