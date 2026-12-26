import { envSchema } from "./env.schema.js";

export function validateEnvironment(config: Record<string, unknown>) {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => {
        const field = issue.path.length > 0 ? issue.path.join(".") : "environment";
        return field + ": " + issue.message;
      })
      .join("; ");

    throw new Error("Invalid API environment: " + details);
  }

  // Preserve unrelated settings (for example R2 credentials) for later modules.
  return { ...config, ...result.data };
}
