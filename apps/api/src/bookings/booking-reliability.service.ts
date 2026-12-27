import { BadRequestException, ConflictException, Inject, Injectable, Logger } from "@nestjs/common";
import type { OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Prisma } from "@prisma/client";
import { createHash, randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import { PrismaService } from "../prisma/prisma.service.js";

const IDEMPOTENCY_TTL_SECONDS = 24 * 60 * 60;
const RELEASE_LOCK_SCRIPT = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('del', KEYS[1]) else return 0 end";

@Injectable()
export class BookingReliabilityService implements OnModuleDestroy {
  private readonly logger = new Logger(BookingReliabilityService.name);
  private readonly redis: Redis | null;
  private connectPromise: Promise<Redis | null> | null = null;

  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(ConfigService) config: ConfigService,
  ) {
    const url = config.get<string>("REDIS_URL");
    this.redis = url ? new Redis(url, { lazyConnect: true, maxRetriesPerRequest: 1, connectTimeout: 3_000 }) : null;
    this.redis?.on("error", () => this.logger.warn("Booking Redis unavailable; PostgreSQL remains authoritative."));
  }

  private async readyRedis(): Promise<Redis | null> {
    if (!this.redis || this.redis.status === "end") return null;
    if (this.connectPromise) return this.connectPromise;
    if (this.redis.status === "ready") return this.redis;
    if (this.redis.status !== "wait") return null;
    if (!this.connectPromise) {
      this.connectPromise = this.redis.connect().then(() => this.redis).catch(() => null).finally(() => {
        this.connectPromise = null;
      });
    }
    return this.connectPromise;
  }

  async executeIdempotent<T>(scope: string, key: string | undefined, request: unknown, operation: () => Promise<T>): Promise<T> {
    if (!key || key.length < 8 || key.length > 240) {
      throw new BadRequestException("A valid Idempotency-Key header (8–240 characters) is required.");
    }
    const requestHash = createHash("sha256").update(stableStringify(request)).digest("hex");
    const redisKey = "booking:idempotency:" + createHash("sha256").update(scope + ":" + key).digest("hex");
    const redis = await this.readyRedis();

    if (redis) {
      try {
        const cached = await redis.get(redisKey);
        if (cached) return readCached<T>(cached, requestHash);
      } catch {
        this.logger.warn("Redis idempotency read failed; using the PostgreSQL request ledger.");
      }
    }

    const now = new Date();
    const existing = await this.prisma.bookingIdempotency.findUnique({ where: { scope_key: { scope, key } } });
    if (existing && existing.expiresAt <= now) {
      await this.prisma.bookingIdempotency.deleteMany({ where: { id: existing.id, expiresAt: { lte: now } } });
    } else if (existing) {
      assertSameHash(existing.requestHash, requestHash);
      if (existing.status === "COMPLETED" && existing.response !== null) return existing.response as T;
      const response = await this.waitForResult(scope, key, requestHash);
      if (response !== null) return response as T;
      throw inProgress();
    }

    let record;
    try {
      record = await this.prisma.bookingIdempotency.create({
        data: { scope, key, requestHash, status: "PROCESSING", expiresAt: new Date(Date.now() + IDEMPOTENCY_TTL_SECONDS * 1000) },
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const response = await this.waitForResult(scope, key, requestHash);
      if (response !== null) return response as T;
      throw inProgress();
    }

    try {
      const response = await operation();
      // Persist the JSON-wire representation so a replay matches the original API payload.
      const wireResponse = JSON.parse(JSON.stringify(response)) as Prisma.InputJsonValue;
      await this.prisma.bookingIdempotency.update({
        where: { id: record.id },
        data: { status: "COMPLETED", response: wireResponse },
      });
      if (redis) {
        await redis.set(redisKey, JSON.stringify({ requestHash, response: wireResponse }), "EX", IDEMPOTENCY_TTL_SECONDS).catch(() => {
          this.logger.warn("Redis idempotency write failed; PostgreSQL retains the cached response.");
        });
      }
      return response;
    } catch (error) {
      await this.prisma.bookingIdempotency.deleteMany({ where: { id: record.id, status: "PROCESSING" } }).catch(() => undefined);
      throw error;
    }
  }

  private async waitForResult(scope: string, key: string, requestHash: string): Promise<unknown | null> {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 100));
      const row = await this.prisma.bookingIdempotency.findUnique({ where: { scope_key: { scope, key } } });
      if (!row || row.expiresAt <= new Date()) return null;
      assertSameHash(row.requestHash, requestHash);
      if (row.status === "COMPLETED" && row.response !== null) return row.response;
    }
    return null;
  }

  async withAvailabilityLocks<T>(keys: string[], operation: () => Promise<T>): Promise<T> {
    const redis = await this.readyRedis();
    if (!redis) return operation();
    const acquired: Array<{ key: string; token: string }> = [];
    let redisHealthy = true;
    try {
      for (const value of [...new Set(keys)].sort()) {
        const key = "lock:availability:" + value;
        const token = randomUUID();
        let locked = false;
        for (let attempt = 0; attempt < 20; attempt += 1) {
          const result = await redis.set(key, token, "PX", 30_000, "NX");
          if (result === "OK") { locked = true; break; }
          await new Promise((resolve) => setTimeout(resolve, 50));
        }
        if (!locked) {
          for (const acquiredLock of acquired.reverse()) {
            await redis.eval(RELEASE_LOCK_SCRIPT, 1, acquiredLock.key, acquiredLock.token).catch(() => undefined);
          }
          acquired.length = 0;
          throw new ConflictException({
            code: "SLOT_ALREADY_TAKEN",
            message: "This time slot is currently being reserved. Refresh availability and choose another time.",
          });
        }
        acquired.push({ key, token });
      }
    } catch (error) {
      if (error instanceof ConflictException) throw error;
      redisHealthy = false;
      this.logger.warn("Redis mutex failed; PostgreSQL advisory and serializable locks will protect this allocation.");
    } finally {
      if (!redisHealthy) {
        for (const lock of acquired.reverse()) await redis.eval(RELEASE_LOCK_SCRIPT, 1, lock.key, lock.token).catch(() => undefined);
        acquired.length = 0;
      }
    }

    try {
      return await operation();
    } finally {
      for (const lock of acquired.reverse()) await redis.eval(RELEASE_LOCK_SCRIPT, 1, lock.key, lock.token).catch(() => undefined);
    }
  }

  async onModuleDestroy(): Promise<void> {
    if (this.redis) await this.redis.quit().catch(() => undefined);
  }
}

function readCached<T>(value: string, expectedHash: string): T {
  const item = JSON.parse(value) as { requestHash: string; response: T };
  assertSameHash(item.requestHash, expectedHash);
  return item.response;
}
function assertSameHash(actual: string, expected: string): void {
  if (actual !== expected) throw new ConflictException({
    code: "IDEMPOTENCY_KEY_REUSED",
    message: "This Idempotency-Key was already used with a different request body.",
  });
}
function inProgress(): ConflictException {
  return new ConflictException({ code: "IDEMPOTENCY_IN_PROGRESS", message: "The request is still processing. Retry using the same Idempotency-Key." });
}
function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return "[" + value.map(stableStringify).join(",") + "]";
  const record = value as Record<string, unknown>;
  return "{" + Object.keys(record).sort().map((key) => JSON.stringify(key) + ":" + stableStringify(record[key])).join(",") + "}";
}
function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
