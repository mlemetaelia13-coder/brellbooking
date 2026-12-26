import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaClient } from "@prisma/client";

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private connected = false;

  constructor(@Inject(ConfigService) private readonly config: ConfigService) {
    const databaseUrl = config.get<string>("DATABASE_URL");
    super(databaseUrl ? { datasources: { db: { url: databaseUrl } } } : {});
  }

  async onModuleInit(): Promise<void> {
    if (!this.config.get<string>("DATABASE_URL")) return;
    await this.$connect();
    this.connected = true;
  }

  async onModuleDestroy(): Promise<void> {
    if (this.connected) await this.$disconnect();
  }

  assertConfigured(): void {
    if (!this.config.get<string>("DATABASE_URL")) {
      throw new ServiceUnavailableException(
        "Database is not configured. Set the Neon pooled DATABASE_URL before using authentication or workspace APIs.",
      );
    }
  }
}
