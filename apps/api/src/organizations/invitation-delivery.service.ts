import { Inject, Injectable, Logger, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";

@Injectable()
export class InvitationDeliveryService {
  private readonly logger = new Logger(InvitationDeliveryService.name);

  constructor(@Inject(ConfigService) private readonly config: ConfigService) {}

  async sendInvite(input: {
    email: string;
    organizationName: string;
    role: string;
    token: string;
  }): Promise<void> {
    const environment = this.config.get<string>("NODE_ENV");
    const appUrl = this.config.get<string>("WEB_APP_URL") || "http://localhost:3000";
    const inviteUrl = new URL("/accept-invite", appUrl);
    inviteUrl.searchParams.set("token", input.token);

    if (environment !== "production") {
      this.logger.warn(
        `NON-PRODUCTION INVITE for ${input.email} to ${input.organizationName} as ${input.role}: ${inviteUrl.toString()}`,
      );
      return;
    }

    const apiKey = this.config.get<string>("RESEND_API_KEY");
    const from = this.config.get<string>("MAIL_FROM");
    if (!apiKey || !from) {
      throw new ServiceUnavailableException("Invitation email delivery is not configured.");
    }

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.email],
        subject: `Invitation to join ${input.organizationName} on BrellBook`,
        html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#0f172a"><h2>You have been invited to a BrellBook workspace</h2><p>You have been invited to join <strong>${input.organizationName.replace(/[&<>"]/g, "")}</strong> with the <strong>${input.role}</strong> role.</p><p><a href="${inviteUrl.toString()}" style="display:inline-block;padding:12px 18px;border-radius:8px;background:#0d9488;color:#fff;text-decoration:none;font-weight:700">Accept invitation</a></p><p>This invitation expires in 7 days. If you were not expecting it, you can ignore this email.</p></div>`,
      }),
    });

    if (!response.ok) {
      const details = await response.text().catch(() => "");
      this.logger.error(`Invitation email provider returned ${response.status}: ${details.slice(0, 500)}`);
      throw new ServiceUnavailableException("Invitation email could not be delivered.");
    }
  }
}
