# BrellBook — System Architecture

Architecture style: TypeScript monorepo with a modular-monolith API and independently deployable web, mobile and background-worker applications.

## 1. Technology baseline

| Layer | Baseline |
|---|---|
| Monorepo | pnpm workspaces + Turborepo |
| Web | Next.js + React + TypeScript |
| Mobile | React Native + Expo Router |
| API | NestJS + Node.js + TypeScript |
| Database | PostgreSQL 18 on Neon |
| ORM/migrations | Prisma |
| Cache and jobs | Redis + BullMQ |
| Object storage | Cloudflare R2 |
| Authentication | Better Auth with server-validated organization membership |
| Realtime | WebSocket gateway for live operational updates |
| Validation | Zod at shared contracts and DTO boundaries |
| Web icons | Lucide |
| iOS icons | SF Symbols / approved native symbols |
| Android icons | Material Symbols / platform-native icons |
| Monitoring | Sentry plus structured logs and metrics |
| Mobile builds | EAS Build and native store pipelines |

Pin compatible stable package versions during Phase 02; do not use floating latest dependencies.

## 2. High-level components

~~~mermaid
flowchart TB
  C[Customer] --> WEB[Next.js Web]
  C --> MOB[Expo Mobile]
  B[Business Owner / Staff] --> WEB
  B --> MOB
  A[Agency] --> WEB
  SA[Platform Admin] --> WEB
  WEB --> API[NestJS API]
  MOB --> API
  API --> IAM[Identity and Tenant Access]
  API --> BOOK[Universal Booking Core]
  API --> BIZ[Business and Agency]
  API --> PAY[Merchant Payments]
  API --> BILL[SaaS Billing]
  API --> MARKET[Marketplace]
  API --> MSG[Notifications]
  API --> DB[(Neon PostgreSQL)]
  API --> REDIS[(Redis)]
  API --> R2[Cloudflare R2]
  REDIS --> WORKER[Background Worker]
  WORKER --> MSG
  WORKER --> PAY
~~~

## 3. Repository layout

~~~text
apps/
  web/       Next.js public marketplace, booking pages and workspaces
  mobile/    One Expo app for iOS and Android; role-aware customer/business modes
  api/       NestJS modular monolith
  worker/    BullMQ consumers, scheduled jobs and outbox processing
packages/
  database/       Prisma schema, migrations and DB client
  contracts/      Shared API contracts and public types
  validation/     Zod schemas
  auth/           Identity/session helpers
  permissions/    RBAC and organization-scoped authorization
  booking-core/   Booking lifecycle and domain rules
  availability/   Schedule and resource availability
  business/       Business, service and location domain
  marketplace/    Search and listing contracts
  payments/       Direct merchant payment adapters
  subscriptions/  Plans, purchase verification and entitlements
  notifications/  Email, push, SMS and WhatsApp adapters
  design-tokens/  Shared palette, typography and spacing tokens
  ui-web/         Reusable web components
  ui-mobile/      Reusable React Native components
infrastructure/
  docker/
  cloudflare/
  database/
docs/
tests/
~~~

## 4. API modules

1. Identity and sessions.
2. Organizations, memberships and roles.
3. Business profiles and locations.
4. Services, variants and add-ons.
5. Resources and staff.
6. Availability and scheduling.
7. Booking holds and lifecycle.
8. Sessions, attendees, events and tickets.
9. Customers and reviews.
10. Public booking links and deep-link metadata.
11. Direct merchant payment connections.
12. SaaS billing and entitlements.
13. Agency-client authorization.
14. Marketplace discovery.
15. Notifications and outbox.
16. Platform administration and audit.

Modules communicate through domain services and explicit contracts. Avoid circular module dependencies and direct cross-module table mutations.

## 5. Booking consistency

- PostgreSQL is the system of record.
- Availability shown to a customer is advisory until a transactional hold is created.
- A hold is time-limited and persisted in PostgreSQL.
- Resource allocation uses transaction boundaries and database constraints to prevent overlapping active reservations.
- Group/event inventory uses atomic capacity decrement or equivalent serializable/locked allocation.
- Confirm a booking only after approval/payment rules are satisfied.
- Redis may accelerate availability reads but must never be the only source of booking truth.

## 6. Eventing and background work

Use transactional outbox records for critical events such as booking confirmation, payment verification, subscription changes and refunds. A worker publishes/retries delivery with idempotency. Email, WhatsApp, SMS, push and reporting must not block the booking transaction.

## 7. Mobile and link architecture

- One Expo application supports customer and business modes with role-aware navigation.
- iOS uses native Liquid Glass where available; older iOS releases get accessible material fallbacks.
- Android uses supported blur/material APIs where available and solid fallbacks on unsupported or reduced-performance devices.
- Customer navigation uses the approved 4-tab floating pill: Explore, Saved, Bookings, Profile.
- Public HTTPS booking links are configured as iOS Universal Links and Android App Links.
- If the app is not installed or the social in-app browser does not hand off to the app, the same URL renders the web booking page.

## 8. Environment strategy

- GitHub preview branch maps to preview validation and preview database/storage.
- GitHub production branch maps to production release and production database/storage.
- Promote preview to production via reviewed pull request only.
- Do not automatically deploy from main.
- Secrets are injected through the chosen deployment platform/secret store; never commit connection strings or API keys.

## 9. Architecture decisions

- ADR-001: Modular monolith first; split services only when scale, isolation or team ownership justifies it.
- ADR-002: PostgreSQL is authoritative for bookings, money records and subscriptions.
- ADR-003: Merchant booking funds settle directly to the business's approved provider account.
- ADR-004: SaaS entitlements belong to the organization, not a particular device or user.
- ADR-005: Shared domain contracts, but platform-native mobile interactions and materials.
- ADR-006: No AI-generated visual artwork, fake testimonials, synthetic ratings or invented metrics in production UX.
