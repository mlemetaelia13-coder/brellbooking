# BrellBook — Logical Database ERD

Database: PostgreSQL 18 (Neon)  
ORM: Prisma  
Status: Logical model baseline; exact Prisma migrations are delivered in Phase 02.

## 1. Entity relationship overview

~~~mermaid
erDiagram
  USERS ||--o{ ORG_MEMBERS : joins
  ORGANIZATIONS ||--o{ ORG_MEMBERS : has
  ORGANIZATIONS ||--o{ LOCATIONS : owns
  ORGANIZATIONS ||--o{ SERVICES : offers
  LOCATIONS ||--o{ RESOURCES : contains
  SERVICES ||--o{ SERVICE_RESOURCES : requires
  RESOURCES ||--o{ SERVICE_RESOURCES : assigned
  ORGANIZATIONS ||--o{ CUSTOMERS : manages
  CUSTOMERS ||--o{ BOOKINGS : makes
  ORGANIZATIONS ||--o{ BOOKINGS : owns
  BOOKINGS ||--o{ BOOKING_ITEMS : includes
  BOOKINGS ||--o{ RESOURCE_ALLOCATIONS : reserves
  RESOURCES ||--o{ RESOURCE_ALLOCATIONS : allocated
  BOOKINGS ||--o{ BOOKING_PAYMENTS : has
  ORGANIZATIONS ||--o{ PAYMENT_CONNECTIONS : connects
  ORGANIZATIONS ||--o{ SUBSCRIPTIONS : subscribes
  PLANS ||--o{ SUBSCRIPTIONS : prices
  AGENCIES ||--o{ AGENCY_CLIENTS : manages
  ORGANIZATIONS ||--o{ PUBLIC_BOOKING_LINKS : publishes
~~~

## 2. Identity and tenancy

- users: global user identity, login identifiers and profile fields.
- organizations: tenant root for a business or agency.
- org_members: user-to-organization membership.
- roles, permissions, role_permissions, member_role_assignments: scoped RBAC.
- agency_clients: agency-to-client relationship, approval state, scope and delegated permissions.
- locations: physical/operational branches.

An individual user can belong to several organizations. Never assume that the user's active organization is sufficient authorization; validate membership and resource scope on every private request.

## 3. Catalog and scheduling

- services: organization-owned bookable offering and booking type.
- service_variants: package, duration and price variants.
- service_addons: optional additions.
- resources: staff, room, vehicle, venue, equipment or other capacity.
- service_resources: resource requirements for an offering.
- availability_rules: recurring schedule rules with local timezone.
- availability_exceptions: holidays, breaks, days off and one-off changes.
- booking_policies: notice windows, cancellation and reschedule rules.

## 4. Universal booking entities

- customers: customer identity scoped to a business relationship; optional global user link.
- bookings: reservation aggregate, booking reference, type, status, timestamps, timezone, amounts and source.
- booking_items: booked services, packages, tickets or other line items.
- booking_holds: expiring temporary reservation holds.
- resource_allocations: exclusive resource time ranges.
- sessions: scheduled group classes, tours or activity instances.
- session_attendees: customer/session membership and attendee status.
- events: event metadata and schedule.
- event_ticket_types: ticket classes and sale windows.
- ticket_inventory / ticket_issued: capacity, issuance and redemption.
- booking_events: append-only lifecycle event history.

Booking status and payment status are separate dimensions. A booking can be confirmed with a remaining balance where policy permits.

## 5. Direct merchant payment entities

- payment_connections: organization-owned provider connection and secret reference.
- payment_methods: provider methods enabled for the business.
- booking_payment_orders: checkout/order attempts.
- booking_payment_transactions: provider transactions and verified status.
- booking_refunds: refund requests and provider outcomes.
- payment_webhook_events: idempotent provider event inbox.
- payment_reconciliation_runs: comparisons between provider records and local ledger.
- merchant_settlements: settlement evidence returned by provider where available.
- payment_audit_logs: append-only operational activity.

Never store raw card numbers, CVV or provider passwords in application tables. Persist a secret-manager reference for encrypted merchant credentials.

## 6. SaaS billing and entitlements

- plans: Free, Starter, Growth, Business, Agency, Enterprise.
- plan_prices: price/currency/channel/storefront version.
- plan_features: named features and quantitative limits.
- subscriptions: organization-level subscription state and billing source.
- subscription_transactions: web, Apple and Google transaction references.
- subscription_events: purchase, renewal, grace, cancellation, refund and expiration.
- subscription_invoices: web invoice and payment history.
- store_purchase_records: Apple signed transaction / Google purchase token references (encrypted).
- entitlements: effective organization capabilities and limits.
- usage_counters: metered use, period and idempotent aggregation.

Store provider and billing source explicitly. Do not treat an Apple transaction ID, Google purchase token and web PSP reference as interchangeable identifiers.

## 7. Public booking links and marketplace

- business_public_profiles: public fields and publish state.
- public_booking_links: unique organization slug, type and target.
- booking_link_aliases: old slug redirects.
- booking_link_events: privacy-minimized visit/source events.
- marketplace_listings: searchable and moderated listing.
- reviews: eligible reviews under explicit rules, linked to completed bookings.
- review_moderation_events: reporting and moderation audit.
- favorites: customer saved listings.

Use unique normalized slugs and never expose private customer booking records from public routes.

## 8. Platform operations

- notifications, notification_deliveries, notification_preferences.
- outbox_events: transactional event outbox.
- idempotency_records: request deduplication.
- webhook_events: provider event inbox.
- audit_logs: security and business actions.
- support_cases: customer/business support cases.
- feature_flags: controlled releases.
- api_keys: organization-scoped external API access, hashed at rest.

## 9. Database integrity rules

1. UUID primary keys and explicit foreign keys.
2. Tenant-owned rows carry organization_id.
3. Composite foreign keys or equivalent constraints ensure related records belong to the same tenant.
4. PostgreSQL RLS is defense in depth; API authorization remains mandatory. Application role must not bypass RLS.
5. Use NUMERIC for money, never floating-point.
6. Use ISO currency codes and persist currency on every monetary transaction.
7. Store UTC instants in TIMESTAMPTZ; store IANA timezone on location/booking context.
8. For exclusive resources, enforce non-overlap of active time ranges at the database layer (e.g. GiST exclusion constraint using tstzrange and &&).
9. Expiring holds must be cleaned by a worker, but booking correctness cannot depend on Redis TTL.
10. Payment, subscription and booking event histories must be append-only or corrected with explicit compensating records.
11. Provider webhook IDs and idempotency keys must be uniquely constrained in their proper scope.
12. Index organization + time/status access patterns for calendars and dashboards.

## 10. Money model

- Amounts are decimal major units using fixed precision (e.g. NUMERIC(19,4)) or integer minor units with currency exponent handling.
- Never mix currencies in one total.
- Persist quoted price, discounts, taxes, fees and total as distinct values.
- Snapshot service name/price/tax context into booking line items so later catalog edits do not rewrite historical transactions.
