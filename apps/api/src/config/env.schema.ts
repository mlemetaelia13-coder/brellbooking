import { z } from "zod";

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "preview", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://localhost:8081,http://localhost:19006"),
  DATABASE_URL: z.string().url().optional(),
  REDIS_URL: z.string().url().optional(),
});

export type ApiEnvironment = z.infer<typeof envSchema>;
