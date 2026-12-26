import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { VerificationType } from "@prisma/client";

@Injectable()
export class OtpDeliveryService {
  private readonly logger = new Logger(OtpDeliveryService.name);

  constructor(private readonly config: ConfigService) {}

  async deliver(email: string, code: string, type: VerificationType): Promise<void> {
    const environment = this.config.get<string>("NODE_ENV");
    if (environment === "preview" || environment === "test") {
      this.logger.warn(
        `PREVIEW ONLY — ${type} code for ${email}: ${code}. Never enable OTP logging in production.`,
      );
      return;
    }

    // Production delivery intentionally fails closed until an email provider is configured.
    // Add a provider-backed adapter here; never expose OTPs in API responses or production logs.
    throw new Error("Email delivery provider is not configured.");
  }
}
