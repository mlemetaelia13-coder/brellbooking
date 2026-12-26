# Phase 00 — Product Foundation

Status: foundation baseline recorded. External ownership, legal review, provider approval and domain choices remain pending where noted.

## Deliverables

| Deliverable | Document | Status |
|---|---|---|
| Product requirements | PRD.md | Baseline complete |
| System architecture | ARCHITECTURE.md | Baseline complete |
| Database entity model | DATABASE-ERD.md | Logical ERD complete; Prisma implementation follows in Phase 02 |
| Pricing and payment model | PRICING-PAYMENTS.md | Proposed v1 baseline |
| Security and privacy | SECURITY-PRIVACY.md | Baseline complete; formal review required before launch |
| Cloudflare and environments | CLOUDFLARE-ENVIRONMENTS.md | Neon and R2 environments provisioned; domain pending |
| Implementation tickets | IMPLEMENTATION-BACKLOG.md | Prioritized |

## Approved decisions

- Product model: hybrid SaaS + public marketplace.
- Business scope: universal, across appointments, resource/stay reservations, group sessions and events.
- Platforms: responsive Web, Android and iOS.
- Mobile: one React Native + Expo app for customer and business roles.
- Booking money: direct merchant settlement; BrellBook does not pool merchant booking proceeds.
- SaaS channels: Web billing, Apple StoreKit and Google Play Billing, subject to current store rules.
- Database: PostgreSQL on a new Neon project with production and preview branches.
- Storage: isolated Cloudflare R2 buckets for production and preview.
- Design: Manrope family, clean professional surfaces, no gradients/neon/fake content, real platform/library icons.
- Mobile navigation: approved four-tab floating Liquid Glass pill (Explore, Saved, Bookings, Profile), implemented natively per platform with accessible fallbacks.

## Environment identifiers

- Neon project: brellbooking-db (lively-frost-59332846)
- Neon production branch: br-floral-flower-bg7m0ffn
- Neon preview branch: br-restless-mouse-bgxmrrnm
- Cloudflare R2 production bucket: brellbooking-assets-production
- Cloudflare R2 preview bucket: brellbooking-assets-preview

No connection strings, provider credentials or API secrets are committed to this repository.

## Explicitly pending

- Final public domain and Cloudflare DNS zone.
- Cloudflare custom hostname and TLS setup.
- Merchant accounts and production approval from payment providers.
- Apple Developer and Google Play Console account ownership/verification.
- Tax treatment, legal terms and marketplace policies.
- Store prices by storefront and applicable tax/fees.
- App Store / Play Store review and approval.

## Scope guard

Phase 00 records decisions and creates repository/environment foundations. It does not claim the app is implemented, deployed, store-approved or legally certified.
