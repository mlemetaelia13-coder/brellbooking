import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import type { CanActivate, ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import { AuthService } from "./auth.service.js";
import { PrismaService } from "../prisma/prisma.service.js";
import type { AccessTokenPayload } from "./auth.types.js";

export type AuthenticatedRequest = Request & {
  user?: AccessTokenPayload;
  tenant?: unknown;
};

function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  const entry = header.split(";").map((item) => item.trim()).find((item) => item.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.slice(name.length + 1)) : undefined;
}

@Injectable()
export class AccessTokenGuard implements CanActivate {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(PrismaService) private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers.authorization;
    const bearer = authorization?.startsWith("Bearer ") ? authorization.slice(7) : undefined;
    const token = bearer ?? readCookie(request.headers.cookie, "bb_access");
    if (!token) throw new UnauthorizedException("Authentication is required.");

    const claims = this.auth.verifyAccessToken(token);
    this.prisma.assertConfigured();
    const session = await this.prisma.session.findFirst({
      where: {
        id: claims.sid,
        userId: claims.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      select: { id: true },
    });
    if (!session) throw new UnauthorizedException("Session is no longer active.");
    request.user = claims;
    return true;
  }
}
