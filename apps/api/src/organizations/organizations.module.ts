import { Module } from "@nestjs/common";
import { AuditLogService } from "../audit/audit-log.service.js";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AccessTokenGuard } from "../auth/access-token.guard.js";
import { AuthModule } from "../auth/auth.module.js";
import { OrganizationsController } from "./organizations.controller.js";
import { OrganizationsService } from "./organizations.service.js";
import { PermissionsGuard } from "./permissions.guard.js";
import { TenantIsolationGuard } from "./tenant-isolation.guard.js";
import { InvitationDeliveryService } from "./invitation-delivery.service.js";

@Module({
  imports: [PrismaModule, AuthModule],
  controllers: [OrganizationsController],
  providers: [OrganizationsService, InvitationDeliveryService, TenantIsolationGuard, PermissionsGuard, AccessTokenGuard, AuditLogService],
  exports: [OrganizationsService, TenantIsolationGuard, PermissionsGuard],
})
export class OrganizationsModule {}
