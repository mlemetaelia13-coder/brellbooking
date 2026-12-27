import { z } from "zod";

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "preview", "production"]).default("development"),
  VERCEL_ENV: z.enum(["development", "preview", "production"]).optional(),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGINS: z
    .string()
    .default("http://localhost:3000,http://localhost:8081,http://localhost:19006"),
  DATABASE_URL: z.string().url().optional(),
  DIRECT_URL: z.string().url().optional(),
  REDIS_URL: z.string().url().optional(),
  NOTIFICATION_WORKER_ENABLED: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  PESAPAL_BASE_URL: z.string().url().optional(),
  PESAPAL_CONSUMER_KEY: z.string().optional(),
  PESAPAL_CONSUMER_SECRET: z.string().optional(),
  PESAPAL_IPN_ID: z.string().optional(),
  PESAPAL_IPN_URL: z.string().url().optional(),
  JWT_ACCESS_SECRET: z.string().min(32).optional(),
  REFRESH_TOKEN_PEPPER: z.string().min(32).optional(),
  OTP_PEPPER: z.string().min(32).optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_IOS_CLIENT_ID: z.string().optional(),
  GOOGLE_ANDROID_CLIENT_ID: z.string().optional(),
  GOOGLE_REDIRECT_URI: z.string().url().optional(),
  WEB_APP_URL: z.string().url().default("http://localhost:3000"),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  EXPO_ACCESS_TOKEN: z.string().optional(),
  AFRICASTALKING_USERNAME: z.string().optional(),
  AFRICASTALKING_API_KEY: z.string().optional(),
  AFRICASTALKING_SENDER_ID: z.string().optional(),
  TWILIO_ACCOUNT_SID: z.string().optional(),
  TWILIO_AUTH_TOKEN: z.string().optional(),
  TWILIO_SMS_FROM: z.string().optional(),
  TWILIO_WHATSAPP_FROM: z.string().optional(),
  WHATSAPP_ACCESS_TOKEN: z.string().optional(),
  WHATSAPP_PHONE_NUMBER_ID: z.string().optional(),
  WHATSAPP_TEMPLATE_NAME: z.string().optional(),
  WHATSAPP_TEMPLATE_LANGUAGE: z.string().optional(),
  WHATSAPP_GRAPH_API_VERSION: z.string().optional(),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET_NAME: z.string().optional(),
  R2_PUBLIC_BASE_URL: z.string().url().optional(),
}).superRefine((value, context) => {
  // Vercel sets NODE_ENV=production for both Preview and Production builds.
  // VERCEL_ENV is the authoritative deployment target at runtime.
  const deploymentEnvironment = value.VERCEL_ENV ?? value.NODE_ENV;
  if (deploymentEnvironment !== "production") return;
  const required: Array<keyof typeof value> = [
    "DATABASE_URL",
    "DIRECT_URL",
    "JWT_ACCESS_SECRET",
    "REFRESH_TOKEN_PEPPER",
    "OTP_PEPPER",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "GOOGLE_IOS_CLIENT_ID",
    "GOOGLE_ANDROID_CLIENT_ID",
    "GOOGLE_REDIRECT_URI",
    "RESEND_API_KEY",
    "MAIL_FROM",
  ];
  for (const field of required) {
    if (!value[field]) {
      context.addIssue({
        code: "custom",
        path: [field],
        message: "This setting is required in production.",
      });
    }
  }
});

export type ApiEnvironment = z.infer<typeof envSchema>;
