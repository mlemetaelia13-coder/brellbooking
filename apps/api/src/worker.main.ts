import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule, { bufferLogs: true });
  const config = app.get(ConfigService);
  if (!config.get<boolean>("NOTIFICATION_WORKER_ENABLED")) {
    await app.close();
    throw new Error("Set NOTIFICATION_WORKER_ENABLED=true on the dedicated BrellBook worker runtime.");
  }

  const logger = new Logger("BrellBookNotificationWorker");
  logger.log("BullMQ notification dispatch and reminder workers are running.");
  const shutdown = async (signal: string) => {
    logger.log("Received " + signal + "; closing notification workers.");
    await app.close();
    process.exit(0);
  };
  process.once("SIGTERM", () => void shutdown("SIGTERM"));
  process.once("SIGINT", () => void shutdown("SIGINT"));
}

void bootstrap().catch((error: unknown) => {
  const logger = new Logger("BrellBookNotificationWorker");
  logger.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
