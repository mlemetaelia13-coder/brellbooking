# BrellBook

**Book Smarter. Manage Better.**

BrellBook is a cross-platform universal booking platform combining a multi-tenant SaaS workspace with a customer-facing services marketplace.

## Product surfaces

- Customer marketplace and booking experience — Web, Android and iOS.
- Business workspace — Web, Android and iOS.
- Agency workspace — Web-first, with mobile operational access.
- Platform administration — Web.
- Public business booking pages with unique shareable URLs and native deep links.

## Core booking types

1. Appointments (salons, clinics, consultants and other scheduled services).
2. Resource and stay reservations (rooms, vehicles, venues and equipment).
3. Group sessions (tours, classes and scheduled activities).
4. Events and ticket inventory.

## Approved product standards

- Professional, production-grade UX; no AI-template appearance.
- No gradients, neon glow, fabricated testimonials, fabricated ratings or invented metrics.
- Manrope typography family.
- Deep Ocean Teal brand: `#0D9488`.
- Light surfaces: `#F8FAFC`, `#FFFFFF`, text `#0F172A`, muted `#64748B`.
- Dark surfaces: `#0B0C0E`, `#14161A`, border `#242730`, text `#F8FAFC`, muted `#94A3B8`.
- Real icon systems: Lucide on web, SF Symbols on iOS and Material Symbols on Android where appropriate.
- Adaptive Liquid Glass navigation: native iOS treatment, Android-compatible blur, accessible solid fallback.
- Customer floating navigation: Explore, Saved, Bookings, Profile.

## Architecture baseline

- Monorepo: pnpm workspaces + TypeScript.
- Web: Next.js.
- Mobile: React Native + Expo (one app for Android and iOS).
- API: NestJS / Node.js modular monolith.
- Data: PostgreSQL on Neon; Prisma migrations.
- Cache and jobs: Redis + BullMQ.
- Object storage: Cloudflare R2.
- Payments: direct merchant settlement for bookings; channel-compliant SaaS subscriptions.
- Notifications: APNs, Firebase Cloud Messaging, email, SMS and official WhatsApp Business integrations.

## Repository branches

- `preview`: integration, QA and staging-ready work.
- `production`: reviewed release line.
- `main`: repository bootstrap/default branch. No deployment is triggered by Phase 00.

Feature branches should target `preview`. A reviewed and tested release is promoted from `preview` to `production` by pull request.

## Documentation

See [Phase 00 Product Foundation](docs/phase-00/README.md) for the PRD, architecture, ERD, pricing, payment model, security baseline, Cloudflare environment notes and implementation backlog.

## Status

Phase 00 documentation and environment foundations are being established. The application has not yet been implemented or deployed.
