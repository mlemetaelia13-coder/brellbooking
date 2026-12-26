import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { validateEnvironment } from "./config/validate-env.js";
import { HealthController } from "./health/health.controller.js";
import { PrismaModule } from "./prisma/prisma.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { OrganizationsModule } from "./organizations/organizations.module.js";
import { BusinessModule } from "./business/business.module.js";
import { BookingsModule } from "./bookings/bookings.module.js";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnvironment,
    }),
    PrismaModule,
    AuthModule,
    OrganizationsModule,
    BusinessModule,
    BookingsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
