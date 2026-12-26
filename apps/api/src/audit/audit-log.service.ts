import { Inject, Injectable } from "@nestjs/common";
import type { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service.js";

export type AuditEventInput = {
  action: string;
  actorUserId?: string | null;
  organizationId?: string | null;
  ipAddress?: string | null;
  metadata?: Prisma.InputJsonValue;
};

@Injectable()
export class AuditLogService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async record(input: AuditEventInput): Promise<void> {
    this.prisma.assertConfigured();
    await this.prisma.securityAuditLog.create({
      data: {
        action: input.action,
        actorUserId: input.actorUserId ?? null,
        organizationId: input.organizationId ?? null,
        ipAddress: input.ipAddress ?? null,
        metadata: input.metadata ?? {},
      },
    });
  }
}
