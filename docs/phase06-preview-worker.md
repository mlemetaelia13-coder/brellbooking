# BrellBook Phase 06 — Preview Worker

This file describes the dedicated, always-on BullMQ worker service. It is intentionally separate from the Vercel API Functions process.

## Worker source

- Repository: mlemetaelia13-coder/brellbooking
- Branch: preview
- Dockerfile: Dockerfile.notifications-worker
- Start command: baked into the image as pnpm --filter @brellbook/api start:worker
- Required process flags: NODE_ENV=preview, NOTIFICATION_WORKER_ENABLED=true

The Dockerfile uses the repository root as the build context. On Railway, create a new service from the GitHub repository and the preview branch, then set the custom Dockerfile path to Dockerfile.notifications-worker (or set RAILWAY_DOCKERFILE_PATH=Dockerfile.notifications-worker). Keep this as a separate service from the Vercel API and use one worker replica initially.

## Required Preview variables

Set these on the worker service only:

- NODE_ENV=preview
- NOTIFICATION_WORKER_ENABLED=true
- DATABASE_URL: Neon Preview pooled connection string for BrellBook.
- REDIS_URL: Redis TCP connection URI, preferably TLS (rediss://...) when the provider supports it.
- DIRECT_URL: Neon Preview direct connection string if the Prisma deployment tooling requires it.

The Vercel API project brellbooking also needs the same Redis TCP URI in its Preview / git branch preview only environment so API requests can enqueue jobs. Do not add it to Production or to the Web project unless a separate use is required.

If the Redis database is provisioned on Railway in the same environment, use the private service reference for the worker. Vercel cannot reach Railway's private network; the API needs a provider's external TLS endpoint or a Redis Marketplace resource that is reachable from Vercel. Do not copy a private-only Railway hostname into Vercel.

## Optional provider variables

Real delivery remains channel-specific. Without these, the adapter records a clearly-labelled PREVIEW_MOCK delivery result.

- Email: RESEND_API_KEY, MAIL_FROM
- SMS: AFRICASTALKING_USERNAME, AFRICASTALKING_API_KEY, optional AFRICASTALKING_SENDER_ID; or TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_SMS_FROM
- WhatsApp: WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID, WHATSAPP_TEMPLATE_NAME; or Twilio WhatsApp settings
- Push: EXPO_ACCESS_TOKEN

Provider credentials must belong to the BrellBook account and must not be committed to Git.

## Validation after connecting Redis and the worker

1. Confirm the worker logs report both BullMQ workers started and that Redis has no connection errors.
2. Create a test booking on Preview and verify notification_logs moves from PENDING to QUEUED, then to DELIVERED (or a transparent PREVIEW_MOCK result if that channel has no provider credentials).
3. Simulate a provider failure and confirm attempts, backoff, lastError, and the final FAILED state.
4. Confirm a booking reschedule replaces both deterministic reminder jobs and a cancellation removes them.
5. Keep this worker on Preview until the full reliability tests pass. Do not connect it to the Production Neon branch or Production environment.

## CI

GitHub Actions provides isolated PostgreSQL and Redis services for the automated checks. The API E2E workflow runs Prisma migrations, generates the client, compiles the API, and then executes the Jest notification reliability suite. Dispatch retries use a fivefold backoff: with three total attempts the two retry waits are 5 seconds and 25 seconds (125 seconds is the next theoretical interval if a fourth attempt is configured). The repository command is:

    pnpm --filter @brellbook/api test:e2e
