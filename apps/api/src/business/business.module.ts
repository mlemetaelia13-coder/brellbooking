import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { OrganizationsModule } from "../organizations/organizations.module.js";
import { AuditLogService } from "../audit/audit-log.service.js";
import { BusinessController } from "./business.controller.js";
import { BusinessService } from "./business.service.js";
import { R2UploadService } from "./r2-upload.service.js";

@Module({
  imports: [PrismaModule, AuthModule, OrganizationsModule],
  controllers: [BusinessController],
  providers: [BusinessService, R2UploadService, AuditLogService],
})
export class BusinessModule {}
