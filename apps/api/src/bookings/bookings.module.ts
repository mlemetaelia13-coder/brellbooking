import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { OrganizationsModule } from "../organizations/organizations.module.js";
import { NotificationOutboxService } from "../notifications/notification-outbox.service.js";
import { PesapalService } from "../payments/pesapal.service.js";
import { BookingsService } from "./bookings.service.js";
import { BreakPeriodsController, BusinessBookingsController, PesapalController, PublicBookingsController } from "./bookings.controller.js";

@Module({
  imports: [PrismaModule, AuthModule, OrganizationsModule],
  controllers: [PublicBookingsController, BusinessBookingsController, BreakPeriodsController, PesapalController],
  providers: [BookingsService, NotificationOutboxService, PesapalService],
  exports: [BookingsService, NotificationOutboxService],
})
export class BookingsModule {}