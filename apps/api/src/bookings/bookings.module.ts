import { Module } from "@nestjs/common";
import { PrismaModule } from "../prisma/prisma.module.js";
import { AuthModule } from "../auth/auth.module.js";
import { OrganizationsModule } from "../organizations/organizations.module.js";
import { NotificationsModule } from "../notifications/notifications.module.js";
import { PesapalService } from "../payments/pesapal.service.js";
import { BookingsService } from "./bookings.service.js";
import { BookingReliabilityService } from "./booking-reliability.service.js";
import { BookingStateMachineService } from "./booking-state-machine.service.js";
import { BreakPeriodsController, BusinessBookingsController, CustomerBookingsController, PesapalController, PublicBookingsController } from "./bookings.controller.js";

@Module({
  imports: [PrismaModule, AuthModule, OrganizationsModule, NotificationsModule],
  controllers: [PublicBookingsController, BusinessBookingsController, CustomerBookingsController, BreakPeriodsController, PesapalController],
  providers: [BookingsService, PesapalService, BookingReliabilityService, BookingStateMachineService],
  exports: [BookingsService],
})
export class BookingsModule {}