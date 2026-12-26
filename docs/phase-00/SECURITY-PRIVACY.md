# BrellBook — Security, Privacy and Store-Readiness Baseline

This document records engineering requirements. It is not a legal certification, penetration-test report or guarantee of App Store / Play Store approval.

## 1. Identity and access

- Secure account registration and session lifecycle.
- Verified email and/or phone according to risk and workflow.
- MFA for privileged accounts and support/admin actions.
- Server-side authorization on every protected API request.
- Role-based access control scoped to an organization, location and assigned resource.
- Separate platform support roles from platform super-admin roles.
- Do not use client-side role flags as an authorization boundary.
- Revoke sessions and device tokens on logout, account compromise or credential reset.

## 2. Multi-tenant isolation

- Organization is the tenant root for business-owned records.
- Every tenant query is scoped by an authorized organization membership.
- Composite foreign keys enforce tenant-consistent relationships.
- PostgreSQL RLS is defense in depth; application role and connection strategy must preserve it.
- Automated tests must attempt cross-tenant reads, updates, deletes, exports and object access.
- Agency access is based on explicit, revocable delegated permissions and is auditable.

## 3. Payments and financial integrity

- Never store raw card number or CVV.
- Do not store merchant provider passwords or API keys as plaintext database values.
- Use a secrets manager and store only secret references in PostgreSQL.
- Verify provider webhooks using documented signature/authentication mechanisms.
- Enforce idempotency on checkout creation, provider callbacks, refunds and store purchase events.
- Verify transaction state server-to-server; never trust a client success redirect.
- Keep append-only audit and financial event records; issue reversals/adjustments instead of silently editing settled transactions.
- Reconcile payment provider references and settlements.

## 4. Data protection

- TLS for all external connections.
- Encryption at rest through managed storage/database capabilities.
- Encrypt sensitive secrets and selected sensitive fields at application level where appropriate.
- Private R2 storage for non-public files; short-lived signed URLs for private access.
- Validate and scan uploaded files; use content-type and size restrictions.
- Minimize collected personal data and establish retention/deletion rules.
- Provide customer data export and account deletion workflows.
- Keep public profiles separate from private customer and booking data.

## 5. Privacy and sensitive verticals

- Publish a clear privacy policy and terms before store submission.
- Record consent and purpose where required.
- Support data access, correction, export and deletion requests.
- Define retention for bookings, invoices, fraud/security logs and payment records.
- Initial healthcare support is appointment scheduling only. Do not collect diagnosis, medical notes, prescriptions or records until a separate legal/security/compliance review is approved.
- Do not expose personal phone/email or booking details on public pages without explicit consent.
- Do not track precise location continuously; request location only when the user initiates a nearby search and explain why.

## 6. Marketplace trust and user-generated content

- Reviews must be tied to eligible completed bookings and real customer accounts.
- No fabricated reviews, ratings, testimonials or business verification badges.
- Provide reporting and moderation for listings, reviews and abusive content.
- Provide blocking/reporting and a support contact.
- Verification badges must identify what was checked and must not imply government endorsement unless actually granted.

## 7. Mobile and store privacy requirements

- Request only necessary device permissions, in context.
- Support in-app account deletion and a public deletion request page where required.
- Maintain accurate Google Play Data Safety and Apple App Privacy disclosures.
- Review third-party SDK privacy manifests and required-reason API usage.
- Provide reviewer access instructions and demo accounts with clearly labeled non-production data.
- Ensure payments follow relevant store billing rules based on digital vs physical service classification.
- Test deep links, restore purchases, notifications and permission denial.

## 8. Operational security

- Least-privilege service credentials.
- Separate preview and production databases, storage and provider secrets.
- No secrets in Git, screenshots, logs or client bundles.
- Dependency scanning and lockfile review.
- Rate limits for authentication, booking holds, public lookup, uploads and payment endpoints.
- Abuse controls such as CAPTCHA/Turnstile where appropriate, with server-side validation.
- Centralized structured logs with personal data redaction.
- Alerts for suspicious login activity, webhook failures, queue backlog and payment reconciliation gaps.
- Backup restore drills and documented incident response.

## 9. Release security gates

Production release requires:
- Threat model review.
- Cross-tenant authorization tests.
- Booking concurrency tests.
- Payment webhook/idempotency tests.
- Account deletion and data export tests.
- Dependency and secret scans.
- Mobile privacy permission review.
- Backup restore test.
- External security review appropriate to the risk profile.
