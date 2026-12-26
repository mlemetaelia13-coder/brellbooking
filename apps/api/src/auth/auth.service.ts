import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { OAuth2Client } from "google-auth-library";
import {
  AccountType,
  OAuthProvider,
  Prisma,
  VerificationType,
} from "@prisma/client";
import type { User } from "@prisma/client";
import {
  createHmac,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";
import * as argon2 from "argon2";
import { PrismaService } from "../prisma/prisma.service.js";
import { OtpDeliveryService } from "./otp-delivery.service.js";
import type { AccessTokenPayload, AuthBundle, AuthUser, RequestMeta } from "./auth.types.js";

const ACCESS_TTL_SECONDS = 15 * 60;
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;

@Injectable()
export class AuthService {
  private readonly loginAttempts = new Map<string, { count: number; resetAt: number }>();

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) private readonly config: ConfigService,
    @Inject(OtpDeliveryService) private readonly otpDelivery: OtpDeliveryService,
  ) {}

  private secret(name: "JWT_ACCESS_SECRET" | "REFRESH_TOKEN_PEPPER" | "OTP_PEPPER"): string {
    const value = this.config.get<string>(name);
    if (!value || value.length < 32) {
      throw new ServiceUnavailableException(`${name} must be configured with at least 32 characters.`);
    }
    return value;
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private digest(value: string, secret: string): string {
    return createHmac("sha256", secret).update(value).digest("hex");
  }

  private secureEquals(left: string, right: string): boolean {
    const a = Buffer.from(left, "hex");
    const b = Buffer.from(right, "hex");
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private publicUser(user: User): AuthUser {
    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      accountType: user.accountType,
      emailVerifiedAt: user.emailVerifiedAt,
    };
  }

  private async throttle(key: string, maximum: number, windowMs: number): Promise<void> {
    this.prisma.assertConfigured();
    const now = new Date();
    const nextReset = new Date(now.getTime() + windowMs);
    const bucketKey = this.digest(`auth-rate-limit:${key}`, this.secret("OTP_PEPPER"));

    const [bucket] = await this.prisma.$queryRaw<Array<{ count: number; reset_at: Date }>>(
      Prisma.sql`
        INSERT INTO "auth_rate_limit_buckets" ("key", "count", "reset_at", "updated_at")
        VALUES (${bucketKey}, 1, ${nextReset}, CURRENT_TIMESTAMP)
        ON CONFLICT ("key") DO UPDATE SET
          "count" = CASE
            WHEN "auth_rate_limit_buckets"."reset_at" <= ${now} THEN 1
            ELSE "auth_rate_limit_buckets"."count" + 1
          END,
          "reset_at" = CASE
            WHEN "auth_rate_limit_buckets"."reset_at" <= ${now} THEN ${nextReset}
            ELSE "auth_rate_limit_buckets"."reset_at"
          END,
          "updated_at" = CURRENT_TIMESTAMP
        RETURNING "count", "reset_at"
      `,
    );

    if (!bucket || bucket.count > maximum) {
      throw new HttpException("Too many attempts. Try again later.", HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  private signAccessToken(user: User, sessionId: string): string {
    const now = Math.floor(Date.now() / 1000);
    const payload: AccessTokenPayload = {
      iss: "brellbook-api",
      aud: "brellbook-client",
      sub: user.id,
      sid: sessionId,
      email: user.email,
      accountType: user.accountType,
      iat: now,
      exp: now + ACCESS_TTL_SECONDS,
    };
    const encodedHeader = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const encodedPayload = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const input = `${encodedHeader}.${encodedPayload}`;
    const signature = createHmac("sha256", this.secret("JWT_ACCESS_SECRET"))
      .update(input)
      .digest("base64url");
    return `${input}.${signature}`;
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    const parts = token.split(".");
    if (parts.length !== 3) throw new UnauthorizedException("Invalid access token.");
    const [header, payload, signature] = parts;
    if (!header || !payload || !signature) throw new UnauthorizedException("Invalid access token.");
    const expected = createHmac("sha256", this.secret("JWT_ACCESS_SECRET"))
      .update(`${header}.${payload}`)
      .digest("base64url");
    const a = Buffer.from(signature);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException("Invalid access token.");
    }
    let claims: AccessTokenPayload;
    try {
      const parsedHeader = JSON.parse(Buffer.from(header, "base64url").toString("utf8")) as { alg?: string; typ?: string };
      claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as AccessTokenPayload;
      if (parsedHeader.alg !== "HS256" || parsedHeader.typ !== "JWT") throw new Error("Unsupported JWT header.");
    } catch {
      throw new UnauthorizedException("Invalid access token.");
    }
    const now = Math.floor(Date.now() / 1000);
    if (
      claims.iss !== "brellbook-api" ||
      claims.aud !== "brellbook-client" ||
      !claims.sub ||
      !claims.sid ||
      !Number.isFinite(claims.exp) ||
      claims.exp <= now
    ) {
      throw new UnauthorizedException("Expired or invalid access token.");
    }
    return claims;
  }

  private async createSession(
    tx: Prisma.TransactionClient,
    user: User,
    meta: RequestMeta,
    familyId?: string,
    activeOrganizationId?: string | null,
  ): Promise<{ id: string; refreshToken: string }> {
    const id = randomUUID();
    const secret = randomBytes(48).toString("base64url");
    const refreshToken = `${id}.${secret}`;
    await tx.session.create({
      data: {
        id,
        userId: user.id,
        refreshTokenHash: this.digest(refreshToken, this.secret("REFRESH_TOKEN_PEPPER")),
        tokenFamilyId: familyId ?? id,
        userAgent: meta.userAgent?.slice(0, 512) ?? null,
        ipAddress: meta.ipAddress?.slice(0, 64) ?? null,
        activeOrganizationId: activeOrganizationId ?? null,
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });
    return { id, refreshToken };
  }

  private async createBundle(
    user: User,
    meta: RequestMeta,
    action: string,
    metadata: Prisma.InputJsonValue = {},
  ): Promise<AuthBundle> {
    const session = await this.prisma.$transaction(async (tx) => {
      const created = await this.createSession(tx, user, meta);
      await tx.securityAuditLog.create({
        data: {
          actorUserId: user.id,
          action,
          metadata,
          ipAddress: meta.ipAddress ?? null,
        },
      });
      return created;
    });
    return {
      accessToken: this.signAccessToken(user, session.id),
      refreshToken: session.refreshToken,
      user: this.publicUser(user),
    };
  }

  private async issueOtp(user: User, type: VerificationType, meta: RequestMeta): Promise<void> {
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.verificationToken.updateMany({
        where: { userId: user.id, type, usedAt: null },
        data: { usedAt: now },
      });
      await tx.verificationToken.create({
        data: {
          userId: user.id,
          type,
          codeHash: this.digest(code, this.secret("OTP_PEPPER")),
          expiresAt: new Date(now.getTime() + OTP_TTL_MS),
        },
      });
      await tx.securityAuditLog.create({
        data: {
          actorUserId: user.id,
          action: type === VerificationType.EMAIL_VERIFY ? "EMAIL_OTP_ISSUED" : "PASSWORD_RESET_OTP_ISSUED",
          ipAddress: meta.ipAddress ?? null,
        },
      });
    });
    await this.otpDelivery.deliver(user.email, code, type);
  }

  private async verifyOtp(
    email: string,
    code: string,
    type: VerificationType,
  ): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { email: this.normalizeEmail(email) } });
    if (!user) throw new UnauthorizedException("Invalid or expired verification code.");

    const token = await this.prisma.verificationToken.findFirst({
      where: {
        userId: user.id,
        type,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: "desc" },
    });
    if (!token || token.attemptCount >= OTP_MAX_ATTEMPTS) {
      throw new UnauthorizedException("Invalid or expired verification code.");
    }

    const candidate = this.digest(code, this.secret("OTP_PEPPER"));
    if (!this.secureEquals(candidate, token.codeHash)) {
      const failedAttempt = await this.prisma.verificationToken.updateMany({
        where: { id: token.id, usedAt: null, attemptCount: token.attemptCount },
        data: {
          attemptCount: { increment: 1 },
          ...(token.attemptCount + 1 >= OTP_MAX_ATTEMPTS ? { usedAt: new Date() } : {}),
        },
      });
      if (failedAttempt.count !== 1) {
        throw new UnauthorizedException("Invalid or expired verification code.");
      }
      throw new UnauthorizedException("Invalid or expired verification code.");
    }

    const consumed = await this.prisma.verificationToken.updateMany({
      where: { id: token.id, usedAt: null, attemptCount: token.attemptCount },
      data: { usedAt: new Date() },
    });
    if (consumed.count !== 1) throw new UnauthorizedException("Verification code has already been used.");
    return user;
  }

  async register(
    input: {
      fullName: string;
      email: string;
      phone?: string;
      password: string;
      accountType: "CUSTOMER" | "BUSINESS_OPERATOR";
    },
    meta: RequestMeta,
  ): Promise<{ status: "EMAIL_VERIFICATION_REQUIRED"; user: AuthUser; expiresInSeconds: number }> {
    this.prisma.assertConfigured();
    const email = this.normalizeEmail(input.email);
    await this.throttle(`register:${email}:${meta.ipAddress ?? "unknown"}`, 5, 60 * 60 * 1000);
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException("An account with this email already exists.");
    const passwordHash = await argon2.hash(input.password, {
      type: argon2.argon2id,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 1,
    });
    let user: User;
    try {
      user = await this.prisma.user.create({
        data: {
          fullName: input.fullName.trim(),
          email,
          phone: input.phone || null,
          passwordHash,
          accountType: input.accountType as AccountType,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("Email or phone is already registered.");
      }
      throw error;
    }
    await this.issueOtp(user, VerificationType.EMAIL_VERIFY, meta);
    await this.prisma.securityAuditLog.create({
      data: {
        actorUserId: user.id,
        action: "USER_REGISTERED",
        ipAddress: meta.ipAddress ?? null,
        metadata: { accountType: input.accountType },
      },
    });
    return { status: "EMAIL_VERIFICATION_REQUIRED", user: this.publicUser(user), expiresInSeconds: 600 };
  }

  async verifyEmail(email: string, code: string, meta: RequestMeta): Promise<AuthBundle> {
    this.prisma.assertConfigured();
    const user = await this.verifyOtp(email, code, VerificationType.EMAIL_VERIFY);
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { emailVerifiedAt: new Date() },
    });
    await this.prisma.securityAuditLog.create({
      data: {
        actorUserId: user.id,
        action: "EMAIL_OTP_VERIFIED",
        ipAddress: meta.ipAddress ?? null,
      },
    });
    return this.createBundle(updated, meta, "LOGIN_SUCCESS", { method: "email_otp" });
  }

  async resendOtp(emailInput: string, meta: RequestMeta): Promise<{ status: "OTP_SENT"; expiresInSeconds: number }> {
    this.prisma.assertConfigured();
    const email = this.normalizeEmail(emailInput);

    // Apply the same cooldown to unknown, verified and unverified addresses to avoid account enumeration.
    await this.throttle(`otp-resend-cooldown:${email}`, 1, OTP_RESEND_COOLDOWN_MS);
    await this.throttle(`otp-resend-hourly:${email}:${meta.ipAddress ?? "unknown"}`, 5, 60 * 60 * 1000);

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.emailVerifiedAt) {
      return { status: "OTP_SENT", expiresInSeconds: 600 };
    }

    await this.issueOtp(user, VerificationType.EMAIL_VERIFY, meta);
    return { status: "OTP_SENT", expiresInSeconds: 600 };
  }

  async login(emailInput: string, password: string, meta: RequestMeta): Promise<AuthBundle> {
    this.prisma.assertConfigured();
    const email = this.normalizeEmail(emailInput);
    await this.throttle(`login:${email}:${meta.ipAddress ?? "unknown"}`, 10, 15 * 60 * 1000);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || !user.passwordHash) throw new UnauthorizedException("Invalid email or password.");
    const valid = await argon2.verify(user.passwordHash, password);
    if (!valid) throw new UnauthorizedException("Invalid email or password.");
    if (!user.emailVerifiedAt) {
      throw new ForbiddenException({
        code: "EMAIL_NOT_VERIFIED",
        message: "Verify your email address before signing in.",
      });
    }
    return this.createBundle(user, meta, "LOGIN_SUCCESS", { method: "password" });
  }

  private async googleClient(): Promise<OAuth2Client> {
    const clientId = this.config.get<string>("GOOGLE_CLIENT_ID");
    const clientSecret = this.config.get<string>("GOOGLE_CLIENT_SECRET");
    const redirectUri = this.config.get<string>("GOOGLE_REDIRECT_URI");
    if (!clientId || !clientSecret || !redirectUri) {
      throw new ServiceUnavailableException("Google OAuth is not configured.");
    }
    return new OAuth2Client(clientId, clientSecret, redirectUri);
  }

  async googleAuthorizationUrl(state: string, nonce: string): Promise<string> {
    const client = await this.googleClient();
    return client.generateAuthUrl({
      access_type: "offline",
      include_granted_scopes: true,
      prompt: "select_account",
      scope: ["openid", "email", "profile"],
      state,
      nonce,
    });
  }

  async loginWithGoogleCode(
    code: string,
    meta: RequestMeta,
    accountType: "CUSTOMER" | "BUSINESS_OPERATOR" | undefined,
    expectedNonce: string,
  ): Promise<AuthBundle> {
    const client = await this.googleClient();
    const tokens = await client.getToken(code);
    if (!tokens.tokens.id_token) throw new UnauthorizedException("Google did not return an ID token.");
    return this.loginWithGoogleIdToken(tokens.tokens.id_token, meta, accountType, expectedNonce);
  }

  async loginWithGoogleIdToken(
    idToken: string,
    meta: RequestMeta,
    accountType: "CUSTOMER" | "BUSINESS_OPERATOR" | undefined,
    expectedNonce: string,
  ): Promise<AuthBundle> {
    this.prisma.assertConfigured();
    const clientIds = [
      this.config.get<string>("GOOGLE_CLIENT_ID"),
      this.config.get<string>("GOOGLE_IOS_CLIENT_ID"),
      this.config.get<string>("GOOGLE_ANDROID_CLIENT_ID"),
    ].filter((value): value is string => Boolean(value));
    if (clientIds.length === 0) throw new ServiceUnavailableException("Google OAuth is not configured.");
    let payload;
    try {
      const ticket = await new OAuth2Client(clientIds[0]).verifyIdToken({ idToken, audience: clientIds });
      payload = ticket.getPayload();
    } catch {
      throw new UnauthorizedException("Google ID token is invalid.");
    }
    if (!payload?.sub || !payload.email || payload.email_verified !== true) {
      throw new UnauthorizedException("A verified Google account is required.");
    }
    const actualNonce = typeof payload.nonce === "string" ? Buffer.from(payload.nonce) : Buffer.alloc(0);
    const expectedNonceBuffer = Buffer.from(expectedNonce);
    if (
      actualNonce.length !== expectedNonceBuffer.length ||
      !timingSafeEqual(actualNonce, expectedNonceBuffer)
    ) {
      throw new UnauthorizedException("Google sign-in nonce validation failed.");
    }
    const email = this.normalizeEmail(payload.email);
    const user = await this.prisma.$transaction(async (tx) => {
      const oauthAccount = await tx.oAuthAccount.findUnique({
        where: {
          provider_providerAccountId: {
            provider: OAuthProvider.GOOGLE,
            providerAccountId: payload.sub!,
          },
        },
        include: { user: true },
      });
      if (oauthAccount) {
        if (oauthAccount.user.email !== email) {
          throw new ConflictException("This Google account is already linked to a different email.");
        }
        return oauthAccount.user;
      }

      const existing = await tx.user.findUnique({ where: { email } });
      let linked: User;
      if (existing) {
        if (!existing.emailVerifiedAt) {
          throw new ConflictException("Verify your existing email account before linking Google.");
        }
        if (existing.googleId && existing.googleId !== payload!.sub) {
          throw new ConflictException("Another Google account is already linked to this email.");
        }
        linked = await tx.user.update({
          where: { id: existing.id },
          data: {
            googleId: payload!.sub,
            avatarUrl: existing.avatarUrl ?? payload!.picture ?? null,
            fullName: existing.fullName || payload!.name || email,
          },
        });
      } else {
        linked = await tx.user.create({
          data: {
            email,
            googleId: payload!.sub,
            fullName: payload!.name?.slice(0, 120) || email,
            avatarUrl: payload!.picture ?? null,
            accountType: accountType === "BUSINESS_OPERATOR" ? AccountType.BUSINESS_OPERATOR : AccountType.CUSTOMER,
            emailVerifiedAt: new Date(),
          },
        });
      }
      await tx.oAuthAccount.create({
        data: {
          userId: linked.id,
          provider: OAuthProvider.GOOGLE,
          providerAccountId: payload!.sub,
        },
      });
      return linked;
    });

    const bundle = await this.createBundle(user, meta, "GOOGLE_OAUTH_LOGIN", { provider: "GOOGLE" });
    await this.prisma.securityAuditLog.create({
      data: { actorUserId: user.id, action: "LOGIN_SUCCESS", ipAddress: meta.ipAddress ?? null, metadata: { method: "google" } },
    });
    return bundle;
  }

  private async revokeCompromisedRefreshFamily(
    tokenFamilyId: string,
    userId: string,
    ipAddress?: string | null,
  ): Promise<void> {
    const revokedAt = new Date();
    await this.prisma.$transaction(async (tx) => {
      await tx.session.updateMany({
        where: { tokenFamilyId, revokedAt: null },
        data: { revokedAt },
      });
      await tx.securityAuditLog.create({
        data: {
          actorUserId: userId,
          action: "REFRESH_TOKEN_REUSE_DETECTED",
          ipAddress: ipAddress ?? null,
        },
      });
    });
  }

  async refresh(refreshToken: string | undefined, meta: RequestMeta): Promise<AuthBundle> {
    this.prisma.assertConfigured();
    if (!refreshToken) throw new UnauthorizedException("Refresh token is required.");
    const separator = refreshToken.indexOf(".");
    if (separator <= 0) throw new UnauthorizedException("Invalid refresh token.");
    const sessionId = refreshToken.slice(0, separator);
    const tokenHash = this.digest(refreshToken, this.secret("REFRESH_TOKEN_PEPPER"));
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { user: true },
    });
    if (!session || !this.secureEquals(tokenHash, session.refreshTokenHash)) {
      throw new UnauthorizedException("Invalid refresh token.");
    }
    const now = new Date();
    if (session.revokedAt) {
      await this.revokeCompromisedRefreshFamily(session.tokenFamilyId, session.userId, meta.ipAddress);
      throw new UnauthorizedException("Refresh token reuse detected. Sign in again.");
    }
    if (session.expiresAt <= now) {
      await this.prisma.session.update({ where: { id: session.id }, data: { revokedAt: now } });
      throw new UnauthorizedException("Refresh token has expired.");
    }

    let rotated: { id: string; refreshToken: string };
    try {
      rotated = await this.prisma.$transaction(async (tx) => {
        const newSession = await this.createSession(
          tx,
          session.user,
          meta,
          session.tokenFamilyId,
          session.activeOrganizationId,
        );
        const revoked = await tx.session.updateMany({
          where: { id: session.id, refreshTokenHash: tokenHash, revokedAt: null, expiresAt: { gt: now } },
          data: { revokedAt: now, replacedBySessionId: newSession.id },
        });
        if (revoked.count !== 1) throw new UnauthorizedException("Refresh token was already rotated.");
        await tx.securityAuditLog.create({
          data: { actorUserId: session.userId, action: "REFRESH_TOKEN_ROTATED", ipAddress: meta.ipAddress ?? null },
        });
        return newSession;
      });
    } catch (error) {
      const current = await this.prisma.session.findUnique({
        where: { id: session.id },
        select: { revokedAt: true },
      });
      if (current?.revokedAt) {
        await this.revokeCompromisedRefreshFamily(session.tokenFamilyId, session.userId, meta.ipAddress);
        throw new UnauthorizedException("Refresh token reuse detected. Sign in again.");
      }
      throw error;
    }
    return {
      accessToken: this.signAccessToken(session.user, rotated.id),
      refreshToken: rotated.refreshToken,
      user: this.publicUser(session.user),
    };
  }

  async logout(refreshToken: string | undefined): Promise<{ status: "SIGNED_OUT" }> {
    this.prisma.assertConfigured();
    if (refreshToken) {
      const separator = refreshToken.indexOf(".");
      if (separator > 0) {
        const sessionId = refreshToken.slice(0, separator);
        const tokenHash = this.digest(refreshToken, this.secret("REFRESH_TOKEN_PEPPER"));
        await this.prisma.session.updateMany({
          where: { id: sessionId, refreshTokenHash: tokenHash, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
    }
    return { status: "SIGNED_OUT" };
  }

  async forgotPassword(emailInput: string, meta: RequestMeta): Promise<{ status: "IF_ACCOUNT_EXISTS_OTP_SENT" }> {
    this.prisma.assertConfigured();
    const email = this.normalizeEmail(emailInput);
    await this.throttle(`password-reset:${email}:${meta.ipAddress ?? "unknown"}`, 3, 60 * 60 * 1000);
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user) {
      const last = await this.prisma.verificationToken.findFirst({
        where: { userId: user.id, type: VerificationType.PASSWORD_RESET },
        orderBy: { createdAt: "desc" },
      });
      if (!last || Date.now() - last.createdAt.getTime() >= OTP_RESEND_COOLDOWN_MS) {
        await this.issueOtp(user, VerificationType.PASSWORD_RESET, meta);
      }
    }
    return { status: "IF_ACCOUNT_EXISTS_OTP_SENT" };
  }

  async resetPassword(email: string, code: string, newPassword: string, meta: RequestMeta): Promise<{ status: "PASSWORD_RESET" }> {
    this.prisma.assertConfigured();
    const user = await this.verifyOtp(email, code, VerificationType.PASSWORD_RESET);
    const passwordHash = await argon2.hash(newPassword, {
      type: argon2.argon2id,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 1,
    });
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { passwordHash } });
      await tx.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.securityAuditLog.create({
        data: { actorUserId: user.id, action: "PASSWORD_RESET", ipAddress: meta.ipAddress ?? null },
      });
    });
    return { status: "PASSWORD_RESET" };
  }

  async getUser(userId: string): Promise<AuthUser> {
    this.prisma.assertConfigured();
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException("User was not found.");
    return this.publicUser(user);
  }
}
