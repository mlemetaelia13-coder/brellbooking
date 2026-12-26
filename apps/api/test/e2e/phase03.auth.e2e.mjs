import "reflect-metadata";
import { afterAll, beforeAll, beforeEach, describe, expect, jest, test } from "@jest/globals";
import { randomUUID } from "node:crypto";
import * as argon2 from "argon2";
import request from "supertest";
import { Test } from "@nestjs/testing";
import { ValidationPipe, Controller, Get, Req, UseGuards } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Reflector } from "@nestjs/core";
import { OAuth2Client } from "google-auth-library";
import { AuthController } from "../../dist/auth/auth.controller.js";
import { AuthService } from "../../dist/auth/auth.service.js";
import { OtpDeliveryService } from "../../dist/auth/otp-delivery.service.js";
import { PrismaService } from "../../dist/prisma/prisma.service.js";
import { AccessTokenGuard } from "../../dist/auth/access-token.guard.js";
import { OrganizationsController } from "../../dist/organizations/organizations.controller.js";
import { OrganizationsService } from "../../dist/organizations/organizations.service.js";
import { InvitationDeliveryService } from "../../dist/organizations/invitation-delivery.service.js";
import { TenantIsolationGuard } from "../../dist/organizations/tenant-isolation.guard.js";
import { PermissionsGuard } from "../../dist/organizations/permissions.guard.js";
import { RequirePermissions } from "../../dist/organizations/require-permissions.decorator.js";
import { AuditLogService } from "../../dist/audit/audit-log.service.js";

const configValues = {
  NODE_ENV: "test",
  JWT_ACCESS_SECRET: "access-secret-for-e2e-tests-only-123456789",
  REFRESH_TOKEN_PEPPER: "refresh-pepper-for-e2e-tests-only-123456",
  OTP_PEPPER: "otp-pepper-for-e2e-tests-only-1234567890",
  GOOGLE_CLIENT_ID: "brellbook-web-client.apps.googleusercontent.com",
  GOOGLE_IOS_CLIENT_ID: "brellbook-ios-client.apps.googleusercontent.com",
  GOOGLE_ANDROID_CLIENT_ID: "brellbook-android-client.apps.googleusercontent.com",
  GOOGLE_CLIENT_SECRET: "test-google-client-secret",
  GOOGLE_REDIRECT_URI: "http://localhost:4000/api/auth/google/callback",
  WEB_APP_URL: "http://localhost:3000",
};

class MemoryPrisma {
  users = [];
  sessions = [];
  verificationTokens = [];
  auditLogs = [];
  oauthAccounts = [];
  organizations = [];
  memberships = [];
  agencyAccess = [];
  invites = [];

  assertConfigured() {}
  async $connect() {}
  async $disconnect() {}
  async $transaction(callback) { return callback(this); }
  async $queryRaw() { return [{ count: 1, reset_at: new Date(Date.now() + 60_000) }]; }

  user = {
    findUnique: async ({ where }) => {
      if (where.id) return this.users.find((user) => user.id === where.id) ?? null;
      if (where.email) return this.users.find((user) => user.email === where.email) ?? null;
      if (where.googleId) return this.users.find((user) => user.googleId === where.googleId) ?? null;
      if (where.phone) return this.users.find((user) => user.phone === where.phone) ?? null;
      return null;
    },
    create: async ({ data }) => {
      const now = new Date();
      const user = {
        id: randomUUID(),
        phone: null,
        passwordHash: null,
        googleId: null,
        avatarUrl: null,
        emailVerifiedAt: null,
        phoneVerifiedAt: null,
        createdAt: now,
        updatedAt: now,
        ...data,
      };
      this.users.push(user);
      return user;
    },
    update: async ({ where, data }) => {
      const user = this.users.find((entry) => entry.id === where.id);
      if (!user) throw new Error("User missing");
      Object.assign(user, data, { updatedAt: new Date() });
      return user;
    },
  };

  session = {
    create: async ({ data }) => {
      const session = { createdAt: new Date(), revokedAt: null, ...data };
      this.sessions.push(session);
      return session;
    },
    findUnique: async ({ where, include }) => {
      const session = this.sessions.find((entry) => entry.id === where.id);
      if (!session) return null;
      if (include?.user) return { ...session, user: this.users.find((user) => user.id === session.userId) };
      return session;
    },
    findFirst: async ({ where }) => this.sessions.find((entry) =>
      (!where.id || entry.id === where.id) &&
      (!where.userId || entry.userId === where.userId) &&
      (where.revokedAt === undefined || entry.revokedAt === where.revokedAt) &&
      (!where.expiresAt?.gt || entry.expiresAt > where.expiresAt.gt)
    ) ?? null,
    update: async ({ where, data }) => {
      const session = this.sessions.find((entry) => entry.id === where.id);
      if (!session) throw new Error("Session missing");
      Object.assign(session, data);
      return session;
    },
    updateMany: async ({ where, data }) => {
      let count = 0;
      for (const session of this.sessions) {
        const matches =
          (!where.id || session.id === where.id) &&
          (!where.userId || session.userId === where.userId) &&
          (!where.tokenFamilyId || session.tokenFamilyId === where.tokenFamilyId) &&
          (!where.refreshTokenHash || session.refreshTokenHash === where.refreshTokenHash) &&
          (where.revokedAt === undefined || session.revokedAt === where.revokedAt) &&
          (!where.expiresAt?.gt || session.expiresAt > where.expiresAt.gt);
        if (matches) { Object.assign(session, data); count += 1; }
      }
      return { count };
    },
  };

  verificationToken = {
    updateMany: async ({ where, data }) => {
      let count = 0;
      for (const token of this.verificationTokens) {
        const matches =
          (!where.id || token.id === where.id) &&
          (!where.userId || token.userId === where.userId) &&
          (!where.type || token.type === where.type) &&
          (where.usedAt === undefined || token.usedAt === where.usedAt) &&
          (where.attemptCount === undefined || token.attemptCount === where.attemptCount) &&
          (where.attemptCount?.lt === undefined || token.attemptCount < where.attemptCount.lt);
        if (matches) {
          if (data.attemptCount?.increment) token.attemptCount += data.attemptCount.increment;
          if (data.usedAt) token.usedAt = data.usedAt;
          count += 1;
        }
      }
      return { count };
    },
    create: async ({ data }) => {
      const token = { id: randomUUID(), createdAt: new Date(), usedAt: null, attemptCount: 0, ...data };
      this.verificationTokens.push(token);
      return token;
    },
    findFirst: async ({ where, orderBy }) => {
      const items = this.verificationTokens.filter((token) =>
        (!where.userId || token.userId === where.userId) &&
        (!where.type || token.type === where.type) &&
        (where.usedAt === undefined || token.usedAt === where.usedAt) &&
        (!where.expiresAt?.gt || token.expiresAt > where.expiresAt.gt)
      ).sort((a, b) => b.createdAt - a.createdAt);
      return items[0] ?? null;
    },
    update: async ({ where, data }) => {
      const token = this.verificationTokens.find((entry) => entry.id === where.id);
      if (!token) throw new Error("Token missing");
      if (data.attemptCount?.increment) token.attemptCount += data.attemptCount.increment;
      if (data.usedAt) token.usedAt = data.usedAt;
      return token;
    },
    updateManyById: async () => ({ count: 0 }),
  };

  securityAuditLog = {
    create: async ({ data }) => {
      const row = { id: randomUUID(), createdAt: new Date(), ...data };
      this.auditLogs.push(row);
      return row;
    },
  };

  oAuthAccount = {
    findUnique: async ({ where }) => {
      const key = where.provider_providerAccountId;
      return this.oauthAccounts.find((entry) => entry.provider === key.provider && entry.providerAccountId === key.providerAccountId)
        ? {
            ...this.oauthAccounts.find((entry) => entry.provider === key.provider && entry.providerAccountId === key.providerAccountId),
            user: this.users.find((user) => user.id === this.oauthAccounts.find((entry) => entry.provider === key.provider && entry.providerAccountId === key.providerAccountId).userId),
          }
        : null;
    },
    create: async ({ data }) => {
      const row = { id: randomUUID(), createdAt: new Date(), ...data };
      this.oauthAccounts.push(row);
      return row;
    },
  };

  organizationMember = {
    create: async ({ data }) => {
      const member = { id: randomUUID(), createdAt: new Date(), updatedAt: new Date(), ...data };
      this.memberships.push(member);
      return member;
    },
    update: async ({ where, data }) => {
      const member = this.memberships.find((entry) => entry.id === where.id);
      if (!member) throw new Error("Membership missing");
      Object.assign(member, data);
      return member;
    },
    findUnique: async ({ where, include }) => {
      const key = where.userId_organizationId;
      const member = this.memberships.find((entry) => entry.userId === key.userId && entry.organizationId === key.organizationId);
      if (!member) return null;
      if (include?.organization) {
        return { ...member, organization: this.organizations.find((org) => org.id === member.organizationId) };
      }
      return member;
    },
  };

  agencyClientAccess = {
    findFirst: async ({ where, include }) => {
      const access = this.agencyAccess.find((entry) =>
        entry.clientOrgId === where.clientOrgId &&
        entry.status === where.status &&
        this.memberships.some((member) =>
          member.organizationId === entry.agencyOrgId &&
          member.userId === where.agencyOrg?.members?.some?.userId
        )
      );
      // The real guard's relation filter is modeled explicitly by checking user membership below.
      const found = this.agencyAccess.find((entry) =>
        entry.clientOrgId === where.clientOrgId &&
        entry.status === where.status &&
        this.memberships.some((member) =>
          member.organizationId === entry.agencyOrgId &&
          member.userId === where.agencyOrg?.members?.some?.userId
        )
      ) ?? access;
      if (!found) {
        // Test routes set the actor on request and the guard query contains it only inside Prisma's relation filter.
        const actorId = this.currentActorId;
        const fallback = this.agencyAccess.find((entry) =>
          entry.clientOrgId === where.clientOrgId &&
          entry.status === where.status &&
          this.memberships.some((member) => member.organizationId === entry.agencyOrgId && member.userId === actorId && member.status === "ACTIVE" && ["OWNER", "ADMIN"].includes(member.role))
        );
        if (!fallback) return null;
        return this.expandAgencyAccess(fallback, include);
      }
      return this.expandAgencyAccess(found, include);
    },
  };

  organization = {
    findUnique: async ({ where }) => this.organizations.find((entry) => entry.id === where.id || entry.slug === where.slug) ?? null,
  };
  organizationInvite = {
    create: async ({ data }) => {
      const invite = { id: randomUUID(), createdAt: new Date(), acceptedAt: null, ...data };
      this.invites.push(invite);
      return invite;
    },
    findUnique: async ({ where, include }) => {
      const invite = this.invites.find((entry) => entry.tokenHash === where.tokenHash);
      return invite ? {
        ...invite,
        ...(include?.organization ? { organization: this.organizations.find((org) => org.id === invite.organizationId) } : {}),
      } : null;
    },
    updateMany: async ({ where, data }) => {
      const invite = this.invites.find((entry) =>
        entry.id === where.id &&
        entry.acceptedAt === where.acceptedAt &&
        entry.expiresAt > where.expiresAt.gt
      );
      if (!invite) return { count: 0 };
      Object.assign(invite, data);
      return { count: 1 };
    },
  };

  currentActorId = null;
  expandAgencyAccess(entry, include) {
    const agencyOrg = this.organizations.find((org) => org.id === entry.agencyOrgId);
    const clientOrg = this.organizations.find((org) => org.id === entry.clientOrgId);
    return {
      ...entry,
      clientOrg,
      agencyOrg: {
        ...agencyOrg,
        members: this.memberships.filter((member) =>
          member.organizationId === entry.agencyOrgId &&
          member.userId === this.currentActorId &&
          member.status === "ACTIVE"
        ).map((member) => ({ role: member.role })),
      },
    };
  }
}

const prisma = new MemoryPrisma();
const delivery = {
  last: null,
  async deliver(email, code, type) { this.last = { email, code, type }; },
};
const config = { get: (key) => configValues[key] };
let app;
let server;

class TenantProbeController {
  finance(req) { return { tenant: req.tenant }; }
  bookings(req) { return { tenant: req.tenant }; }
}
Controller("tenant-probe")(TenantProbeController);
UseGuards(AccessTokenGuard, TenantIsolationGuard, PermissionsGuard)(TenantProbeController);
for (const [methodName, route, permission] of [
  ["finance", "finance", "VIEW_FINANCE"],
  ["bookings", "bookings", "MANAGE_BOOKINGS"],
]) {
  const descriptor = Object.getOwnPropertyDescriptor(TenantProbeController.prototype, methodName);
  Get(route)(TenantProbeController.prototype, methodName, descriptor);
  Req()(TenantProbeController.prototype, methodName, 0);
  RequirePermissions(permission)(TenantProbeController.prototype, methodName, descriptor);
}

function resetFakeDb() {
  prisma.users = [];
  prisma.sessions = [];
  prisma.verificationTokens = [];
  prisma.auditLogs = [];
  prisma.oauthAccounts = [];
  prisma.organizations = [];
  prisma.memberships = [];
  prisma.agencyAccess = [];
  prisma.invites = [];
  prisma.currentActorId = null;
  delivery.last = null;
}

async function seedUser({ email = "staff@brellbook.test", role = "STAFF" } = {}) {
  const passwordHash = await argon2.hash("StrongPassword123!");
  const user = {
    id: randomUUID(), email, phone: null, passwordHash, googleId: null, avatarUrl: null,
    fullName: "BrellBook Test User", accountType: "BUSINESS_OPERATOR",
    emailVerifiedAt: new Date(), phoneVerifiedAt: null, createdAt: new Date(), updatedAt: new Date(),
  };
  prisma.users.push(user);
  prisma.organizations.push(
    { id: "10000000-0000-4000-8000-000000000001", name: "Org One", slug: "org-one", type: "BUSINESS", ownerId: user.id },
    { id: "20000000-0000-4000-8000-000000000002", name: "Org Two", slug: "org-two", type: "BUSINESS", ownerId: randomUUID() },
  );
  prisma.memberships.push({
    id: randomUUID(), userId: user.id, organizationId: "10000000-0000-4000-8000-000000000001",
    role, status: "ACTIVE", branchScope: [],
  });
  return user;
}

beforeAll(async () => {
  const moduleRef = await Test.createTestingModule({
    controllers: [AuthController, OrganizationsController, TenantProbeController],
    providers: [
      { provide: PrismaService, useValue: prisma },
      { provide: ConfigService, useValue: config },
      { provide: OtpDeliveryService, useValue: delivery },
      { provide: AuthService, useFactory: (p, c, o) => new AuthService(p, c, o), inject: [PrismaService, ConfigService, OtpDeliveryService] },
      { provide: AuditLogService, useFactory: (p) => new AuditLogService(p), inject: [PrismaService] },
      { provide: InvitationDeliveryService, useValue: { async sendInvite() {} } },
      { provide: OrganizationsService, useFactory: (p, c, a, d) => new OrganizationsService(p, c, a, d), inject: [PrismaService, ConfigService, AuditLogService, InvitationDeliveryService] },
      AccessTokenGuard,
      TenantIsolationGuard,
      PermissionsGuard,
    ],
  }).compile();

  app = moduleRef.createNestApplication();
  app.setGlobalPrefix("api");
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
  await app.init();
  server = app.getHttpServer();
});

afterAll(async () => {
  jest.restoreAllMocks();
  await app?.close();
});

beforeEach(() => {
  resetFakeDb();
  jest.restoreAllMocks();
});

describe("BrellBook Phase 03 authentication and tenant security", () => {
  test("registers, verifies email OTP, logs in, rotates refresh token and detects reuse", async () => {
    const registered = await request(server).post("/api/auth/register").send({
      fullName: "Test Customer",
      email: "customer@brellbook.test",
      phone: "+255754123456",
      password: "StrongPassword123!",
      accountType: "CUSTOMER",
    }).expect(201);

    expect(registered.body.status).toBe("EMAIL_VERIFICATION_REQUIRED");
    expect(delivery.last?.email).toBe("customer@brellbook.test");
    expect(delivery.last?.code).toMatch(/^\d{6}$/);

    const verified = await request(server).post("/api/auth/verify-email").send({
      email: "customer@brellbook.test",
      code: delivery.last.code,
      platform: "mobile",
    }).expect(201);

    expect(verified.body.accessToken).toBeTruthy();
    expect(verified.body.refreshToken).toBeTruthy();
    expect(prisma.users[0].emailVerifiedAt).toBeInstanceOf(Date);

    const loggedIn = await request(server).post("/api/auth/login").send({
      email: "customer@brellbook.test",
      password: "StrongPassword123!",
      platform: "mobile",
    }).expect(201);

    const rotated = await request(server).post("/api/auth/refresh").send({
      refreshToken: loggedIn.body.refreshToken,
      platform: "mobile",
    }).expect(201);

    expect(rotated.body.refreshToken).not.toBe(loggedIn.body.refreshToken);
    await request(server).post("/api/auth/refresh").send({
      refreshToken: loggedIn.body.refreshToken,
      platform: "mobile",
    }).expect(401);

    const currentFamily = prisma.sessions.filter((session) => session.tokenFamilyId === loggedIn.body.refreshToken.split(".")[0]);
    expect(currentFamily.every((session) => session.revokedAt instanceof Date)).toBe(true);
  });

  test("locks a verification code after five incorrect attempts", async () => {
    await request(server).post("/api/auth/register").send({
      fullName: "OTP Attempt Test",
      email: "otp-attempts@brellbook.test",
      password: "StrongPassword123!",
      accountType: "CUSTOMER",
    }).expect(201);

    const validCode = delivery.last.code;
    const invalidCode = validCode === "000000" ? "999999" : "000000";
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await request(server).post("/api/auth/verify-email").send({
        email: "otp-attempts@brellbook.test",
        code: invalidCode,
        platform: "mobile",
      }).expect(401);
    }

    await request(server).post("/api/auth/verify-email").send({
      email: "otp-attempts@brellbook.test",
      code: validCode,
      platform: "mobile",
    }).expect(401);
    expect(prisma.sessions).toHaveLength(0);
  });

  test("verifies a Google OIDC ID token and links an existing verified account", async () => {
    const user = await seedUser({ email: "google-link@brellbook.test" });
    const verifiedPayload = {
      sub: "google-subject-123",
      email: user.email,
      email_verified: true,
      nonce: "test-google-nonce-123456789012345678901234567890",
      name: "Verified Google User",
      picture: "https://images.example.test/avatar.png",
    };
    jest.spyOn(OAuth2Client.prototype, "verifyIdToken").mockImplementation(async () => ({
      getPayload: () => verifiedPayload,
    }));

    const result = await request(server).post("/api/auth/google/token").send({
      idToken: "mock-google-id-token-value-with-minimum-thirty-two-characters",
      nonce: "test-google-nonce-123456789012345678901234567890",
      accountType: "BUSINESS_OPERATOR",
      platform: "mobile",
    }).expect(201);

    expect(result.body.accessToken).toBeTruthy();
    expect(prisma.users).toHaveLength(1);
    expect(prisma.users[0].googleId).toBe("google-subject-123");
    expect(prisma.oauthAccounts).toHaveLength(1);
    expect(prisma.oauthAccounts[0].userId).toBe(user.id);
    expect(prisma.auditLogs.some((row) => row.action === "GOOGLE_OAUTH_LOGIN")).toBe(true);
  });

  test("blocks User A from an unrelated organization and blocks STAFF from member invites", async () => {
    const user = await seedUser({ role: "STAFF" });
    const login = await request(server).post("/api/auth/login").send({
      email: user.email, password: "StrongPassword123!", platform: "mobile",
    }).expect(201);

    await request(server)
      .post("/api/organizations/10000000-0000-4000-8000-000000000001/members/invite")
      .set("Authorization", `Bearer ${login.body.accessToken}`)
      .set("x-organization-id", "10000000-0000-4000-8000-000000000001")
      .send({ email: "new-staff@brellbook.test", role: "STAFF" })
      .expect(403);

    await request(server)
      .get("/api/tenant-probe/finance")
      .set("Authorization", `Bearer ${login.body.accessToken}`)
      .set("x-organization-id", "not-a-uuid")
      .expect(400);

    await request(server)
      .get("/api/tenant-probe/finance")
      .set("Authorization", `Bearer ${login.body.accessToken}`)
      .set("x-organization-id", "20000000-0000-4000-8000-000000000002")
      .expect(403);

    await request(server)
      .post("/api/organizations/20000000-0000-4000-8000-000000000002/members/invite")
      .set("Authorization", `Bearer ${login.body.accessToken}`)
      .set("x-organization-id", "20000000-0000-4000-8000-000000000002")
      .send({ email: "other@brellbook.test", role: "STAFF" })
      .expect(403);
  });


  test("invites a teammate with role and branch scope, then accepts once with the invited verified email", async () => {
    const owner = await seedUser({ email: "owner@brellbook.test", role: "OWNER" });
    const ownerLogin = await request(server).post("/api/auth/login").send({
      email: owner.email, password: "StrongPassword123!", platform: "mobile",
    }).expect(201);

    const inviteResponse = await request(server)
      .post("/api/organizations/10000000-0000-4000-8000-000000000001/members/invite")
      .set("Authorization", `Bearer ${ownerLogin.body.accessToken}`)
      .set("x-organization-id", "10000000-0000-4000-8000-000000000001")
      .send({ email: "invitee@brellbook.test", role: "MANAGER", branchScope: ["branch-north"] })
      .expect(201);

    expect(inviteResponse.body.status).toBe("INVITED");
    expect(inviteResponse.body.previewInviteToken).toBeTruthy();

    const inviteePasswordHash = await argon2.hash("StrongPassword123!");
    prisma.users.push({
      id: randomUUID(), email: "invitee@brellbook.test", phone: null, passwordHash: inviteePasswordHash,
      googleId: null, avatarUrl: null, fullName: "Invited User", accountType: "BUSINESS_OPERATOR",
      emailVerifiedAt: new Date(), phoneVerifiedAt: null, createdAt: new Date(), updatedAt: new Date(),
    });
    const inviteeLogin = await request(server).post("/api/auth/login").send({
      email: "invitee@brellbook.test", password: "StrongPassword123!", platform: "mobile",
    }).expect(201);

    const accepted = await request(server).post("/api/organizations/invites/accept")
      .set("Authorization", `Bearer ${inviteeLogin.body.accessToken}`)
      .send({ token: inviteResponse.body.previewInviteToken })
      .expect(201);

    expect(accepted.body.status).toBe("JOINED");
    expect(accepted.body.membership.role).toBe("MANAGER");
    expect(accepted.body.membership.branchScope).toEqual(["branch-north"]);

    await request(server).post("/api/organizations/invites/accept")
      .set("Authorization", `Bearer ${inviteeLogin.body.accessToken}`)
      .send({ token: inviteResponse.body.previewInviteToken })
      .expect(404);
  });

  test("agency member receives only explicitly delegated permissions and loses access after revocation", async () => {
    const agencyUser = await seedUser({ email: "agency-admin@brellbook.test", role: "ADMIN" });
    const agencyId = "10000000-0000-4000-8000-000000000001";
    const clientId = "30000000-0000-4000-8000-000000000003";
    prisma.organizations.push({ id: clientId, name: "Client Business", slug: "client-business", type: "BUSINESS", ownerId: randomUUID() });
    prisma.organizations[0].type = "AGENCY";
    prisma.memberships[0].role = "ADMIN";
    prisma.agencyAccess.push({
      id: randomUUID(), agencyOrgId: agencyId, clientOrgId: clientId,
      delegatedPermissions: ["VIEW_FINANCE"], status: "ACTIVE",
    });

    const login = await request(server).post("/api/auth/login").send({
      email: agencyUser.email, password: "StrongPassword123!", platform: "mobile",
    }).expect(201);

    prisma.currentActorId = agencyUser.id;
    await request(server)
      .get("/api/tenant-probe/finance")
      .set("Authorization", `Bearer ${login.body.accessToken}`)
      .set("x-organization-id", clientId)
      .expect(200)
      .expect((response) => {
        expect(response.body.tenant.accessMode).toBe("AGENCY");
        expect(response.body.tenant.permissions).toEqual(["VIEW_FINANCE"]);
      });

    await request(server)
      .get("/api/tenant-probe/bookings")
      .set("Authorization", `Bearer ${login.body.accessToken}`)
      .set("x-organization-id", clientId)
      .expect(403);

    prisma.agencyAccess[0].status = "REVOKED";
    await request(server)
      .get("/api/tenant-probe/finance")
      .set("Authorization", `Bearer ${login.body.accessToken}`)
      .set("x-organization-id", clientId)
      .expect(403);
  });
});
