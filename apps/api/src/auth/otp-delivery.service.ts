import { Inject, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { VerificationType } from "@prisma/client";

@Injectable()
export class OtpDeliveryService {
  private readonly logger = new Logger(OtpDeliveryService.name);

  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  async deliver(email: string, code: string, type: VerificationType): Promise<void> {
    const environment = this.config.get<string>("NODE_ENV");
    const deploymentEnvironment = this.config.get<string>("VERCEL_ENV");
    if (deploymentEnvironment === "preview" || environment === "preview" || environment === "test") {
      this.logger.warn(
        `PREVIEW ONLY — ${type} code for ${email}: ${code}. Never enable OTP logging in production.`,
      );
      return;
    }

    const apiKey = this.config.get<string>("RESEND_API_KEY");
    const from = this.config.get<string>("MAIL_FROM");
    if (!apiKey || !from) {
      throw new ServiceUnavailableException("Email delivery is not configured. Set RESEND_API_KEY and MAIL_FROM.");
    }

    const isReset = type === "PASSWORD_RESET";
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: isReset ? "Your BrellBook password reset code" : "Verify your BrellBook email",
        html: `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#0f172a"><h2>${isReset ? "Reset your password" : "Verify your email"}</h2><p>Your BrellBook verification code is:</p><p style="font-size:30px;font-weight:700;letter-spacing:8px;color:#0d9488">${code}</p><p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p></div>`,
      }),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      this.logger.error(`OTP email provider returned ${response.status}: ${detail.slice(0, 500)}`);
      throw new ServiceUnavailableException("Email delivery failed. Please try again later.");
    }
  }
}
