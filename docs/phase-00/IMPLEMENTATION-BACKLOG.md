# BrellBook — Implementation Backlog

Phase 00 establishes scope and architecture. The following epics become implementation tickets in the next phases.

## Priority definitions

- P0: required for a secure, functional MVP.
- P1: required for a public launch or a major target vertical.
- P2: advanced capability after core booking reliability.

## EPIC BB-001 — Repository and engineering foundation (P0)

- [ ] BB-001.1 Configure pnpm workspace and Turborepo.
- [ ] BB-001.2 Create apps/web, apps/mobile, apps/api and apps/worker.
- [ ] BB-001.3 Add shared TypeScript, lint, format and test configs.
- [ ] BB-001.4 Configure preview/production CI checks without automatic production deployment.
- [ ] BB-001.5 Add environment variable schema and secret hygiene checks.
- [ ] BB-001.6 Add contribution guide and pull-request template.

Acceptance: clean install, lint, typecheck and test commands run from repository root; no secrets committed.

## EPIC BB-002 — Design system (P0)

- [ ] BB-002.1 Implement Manrope font family and typography tokens.
- [ ] BB-002.2 Implement approved light and dark color tokens.
- [ ] BB-002.3 Implement real icon adapters (Lucide, SF Symbols and Material Symbols).
- [ ] BB-002.4 Implement customer floating navigation pill (358px target width, 60px height, 30px outer radius, safe-area aware).
- [ ] BB-002.5 Implement native iOS glass and Android blur with solid fallbacks.
- [ ] BB-002.6 Implement responsive primitives, forms, calendar, dialogs and sheets.
- [ ] BB-002.7 Add accessibility and reduced-transparency/reduced-motion handling.

Acceptance: no gradients/neon/fake content; correct rendering on target iOS and Android devices and web breakpoints.

## EPIC BB-003 — Identity and multi-tenancy (P0)

- [ ] BB-003.1 Create user, organization and membership models.
- [ ] BB-003.2 Registration, login, verification and recovery flows.
- [ ] BB-003.3 Organization creation and onboarding.
- [ ] BB-003.4 RBAC and organization-scoped access checks.
- [ ] BB-003.5 RLS and cross-tenant tests.
- [ ] BB-003.6 Audit events for privileged actions.

Acceptance: users can join multiple organizations; cross-tenant access tests fail closed.

## EPIC BB-004 — Business catalog and availability (P0)

- [ ] BB-004.1 Business profiles and public publishing.
- [ ] BB-004.2 Locations and timezone configuration.
- [ ] BB-004.3 Services, variants and add-ons.
- [ ] BB-004.4 Staff/resources and service-resource requirements.
- [ ] BB-004.5 Availability rules, breaks and exceptions.
- [ ] BB-004.6 Calendar views and manual booking entry.

Acceptance: availability reflects all applicable schedules, exceptions, buffers and resource constraints.

## EPIC BB-005 — Universal booking core (P0)

- [ ] BB-005.1 Booking lifecycle and state transitions.
- [ ] BB-005.2 Booking holds and expiry worker.
- [ ] BB-005.3 PostgreSQL overlap protection for exclusive resources.
- [ ] BB-005.4 Group session capacity.
- [ ] BB-005.5 Event ticket capacity and issuance.
- [ ] BB-005.6 Cancellation and rescheduling rules.
- [ ] BB-005.7 Transactional outbox and booking event history.

Acceptance: concurrency tests prove no confirmed double allocation; payment and booking states remain consistent.

## EPIC BB-006 — Customer and marketplace (P0/P1)

- [ ] BB-006.1 Public business and service pages.
- [ ] BB-006.2 Search/filter and category browse.
- [ ] BB-006.3 Customer guest/authenticated checkout.
- [ ] BB-006.4 Customer bookings and profile.
- [ ] BB-006.5 Favorites and eligibility-gated genuine reviews.
- [ ] BB-006.6 Moderation and reporting.

Acceptance: users can complete a booking on web and mobile; all public data is explicitly published.

## EPIC BB-007 — Smart booking links (P0)

- [ ] BB-007.1 Unique organization slug and collision-safe reservation.
- [ ] BB-007.2 Business/service/branch public routes.
- [ ] BB-007.3 Open Graph and share previews.
- [ ] BB-007.4 iOS Universal Links and AASA.
- [ ] BB-007.5 Android App Links and assetlinks.json.
- [ ] BB-007.6 QR generation, alias redirects and privacy-minimized analytics.

Acceptance: same HTTPS URL opens the exact native screen when verified app is installed, otherwise renders the web booking page.

## EPIC BB-008 — Direct merchant payments (P0/P1)

- [ ] BB-008.1 Payment provider adapter contract.
- [ ] BB-008.2 Merchant onboarding and credential/authorization handling.
- [ ] BB-008.3 First approved Tanzania provider integration.
- [ ] BB-008.4 Server-side transaction verification and idempotent webhook inbox.
- [ ] BB-008.5 Refund and reconciliation records.
- [ ] BB-008.6 Receipts and merchant reports.

Acceptance: provider confirms merchant-owned settlement; no booking is marked paid from a client redirect alone.

## EPIC BB-009 — SaaS billing and entitlements (P1)

- [ ] BB-009.1 Versioned plan/price catalog and usage rules.
- [ ] BB-009.2 Organization entitlement resolver.
- [ ] BB-009.3 Web billing and invoice history.
- [ ] BB-009.4 StoreKit purchase verification and server notifications.
- [ ] BB-009.5 Play Billing purchase verification and RTDN.
- [ ] BB-009.6 Restore purchases, upgrades, cancellations and refunds.
- [ ] BB-009.7 Cross-platform subscription reconciliation.

Acceptance: one organization entitlement state is derived from verified channel transactions; duplicate charges/purchases are handled safely.

## EPIC BB-010 — Agency and enterprise (P1/P2)

- [ ] BB-010.1 Agency organization and client relationship.
- [ ] BB-010.2 Explicit delegated permissions.
- [ ] BB-010.3 Multi-client operational dashboard.
- [ ] BB-010.4 Client-level reporting and audit.
- [ ] BB-010.5 White-label and custom domain configuration.
- [ ] BB-010.6 External API keys and webhooks.

Acceptance: agency access is limited to explicitly authorized clients and scopes.

## EPIC BB-011 — Notifications and automation (P1)

- [ ] BB-011.1 Email confirmation and reminders.
- [ ] BB-011.2 APNs and FCM push.
- [ ] BB-011.3 SMS provider adapter.
- [ ] BB-011.4 Official WhatsApp Business adapter and opt-in.
- [ ] BB-011.5 Delivery retries and customer preferences.
- [ ] BB-011.6 Waitlists and scheduled notifications.

Acceptance: failed delivery retries safely; duplicate messages are prevented; consent and opt-out are enforced.

## EPIC BB-012 — Production readiness (P0 before launch)

- [ ] BB-012.1 Automated unit, integration and end-to-end tests.
- [ ] BB-012.2 Tenant and permission security review.
- [ ] BB-012.3 Load, latency and mobile performance tests.
- [ ] BB-012.4 Backup restore and incident runbooks.
- [ ] BB-012.5 Privacy policy, terms, deletion and export flows.
- [ ] BB-012.6 Store metadata, privacy disclosures and reviewer access.
- [ ] BB-012.7 TestFlight and Play closed/internal testing.
- [ ] BB-012.8 Production release checklist and rollback plan.

Acceptance: no open P0 defects, verified production credentials, successful restore rehearsal and completed store review requirements.
