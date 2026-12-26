import { Module } from "@nestjs/common";
import { AuditLogService } from "../audit/audit-log.service.js";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AccessTokenGuard } from "./access-token.guard.js";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { OtpDeliveryService } from "./otp-delivery.service.js";

@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [AuthService, OtpDeliveryService, AccessTokenGuard, AuditLogService],
  exports: [AuthService, AccessTokenGuard],
})
export class AuthModule {}
