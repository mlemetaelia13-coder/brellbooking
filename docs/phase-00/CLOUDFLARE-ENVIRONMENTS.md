# BrellBook — Neon, Cloudflare and Environment Setup

## 1. Neon database

A new Neon project has been created specifically for BrellBook; legacy projects/branches are not reused.

- Project name: brellbooking-db
- Project ID: lively-frost-59332846
- PostgreSQL version: 18
- Region: aws-eu-central-1
- Database: brellbook
- Owner role: brellbook_owner

| Environment | Branch | Branch ID |
|---|---|---|
| Production | production (default) | br-floral-flower-bg7m0ffn |
| Preview | preview | br-restless-mouse-bgxmrrnm |

Production and preview are separate Neon branches. Preview is forked from the initial production branch. Do not put real customer data in preview. Use synthetic/demo data, clearly labeled.

Neon account policy did not permit changing the compute suspend interval during project creation; the project retained its account default. This is not a deployment blocker.

No database connection string has been committed. Add each branch's connection URL as a separate deployment secret when a host and environment are selected:
- Production: DATABASE_URL
- Preview: DATABASE_URL

## 2. Cloudflare R2

Two new isolated buckets have been created:

| Environment | Bucket |
|---|---|
| Production | brellbooking-assets-production |
| Preview | brellbooking-assets-preview |

Use private access by default. Public business images should be served through a controlled public-media strategy once a domain is chosen; private customer documents must use signed URLs and authorization checks. Do not enable anonymous bucket access broadly.

Recommended object key namespaces:
- businesses/{organizationId}/...
- users/{userId}/...
- bookings/{bookingId}/... (private)
- events/{eventId}/...
- temp/{uploadId}/...

Never let the client choose arbitrary bucket names or arbitrary storage keys. The API should create scoped upload intents and validate owner, file type, size and destination.

## 3. Brand and domain checks

Cloudflare Registrar availability check was run for these candidate domains on 26 December 2026:

| Domain | Registrar availability response | Registration price | Renewal price |
|---|---|---:|---:|
| brellbook.com | Registrable (standard tier) | USD 11.17 | USD 11.17 |
| brellbook.app | Registrable (standard tier) | USD 8.20 | USD 14.20 |
| brellbook.net | Registrable (standard tier) | USD 11.86 | USD 11.86 |
| brellbook.co | Registrable (standard tier) | USD 30.00 | USD 30.00 |

These are the prices returned by Cloudflare Registrar at check time. Availability and prices can change; checkout is the final confirmation. No domain was purchased or registered. Recommended first choice for consideration: brellbook.com, subject to the owner's approval and legal name/trademark review.

A public web search also surfaced a similarly spelled UK company, BREBOOK SOFTWARE LIMITED, described as software development (https://find-and-update.company-information.service.gov.uk/company/12354704). This is not evidence of a conflict or infringement, but it is a reason to complete a professional trademark/name clearance for target markets before final brand launch.

## 4. Cloudflare account and DNS

Cloudflare connection is authenticated to the user's account. At Phase 00 inspection time, the account has no DNS zones configured. Therefore:
- No DNS records or custom hostnames have been changed.
- No domain has been purchased or registered.
- No Worker has been deployed.
- No production deployment has been triggered.

A final BrellBook domain is required before configuring:
- DNS records and TLS.
- Public booking hostnames.
- iOS Associated Domains and Apple App Site Association file.
- Android App Links and assetlinks.json.
- R2 custom media hostname.
- Production/preview web hostnames.

Do not create a DNS zone or modify registrar nameservers until the user supplies/chooses the domain and confirms ownership.

## 5. Cloudflare products

- R2: object storage for uploads and media; use environment-separated buckets.
- DNS: authoritative DNS after the final domain is confirmed.
- WAF / rate limiting: protect public booking lookup, authentication, uploads and payment webhook endpoints as suitable.
- Turnstile: anti-abuse protection for registration, public forms and high-risk anonymous endpoints, with server-side token verification.
- Workers: use only for a concrete edge need (e.g. controlled redirects, image/media delivery or lightweight edge routing). Do not deploy a Worker without source code, configuration and an environment-specific validation step.
- Workers for SaaS: consider later only if custom hostname volume and certificate/routing requirements justify it.

## 6. Environment separation

| Resource | Preview | Production |
|---|---|---|
| GitHub branch | preview | production |
| Neon branch | preview | production |
| R2 bucket | brellbooking-assets-preview | brellbooking-assets-production |
| Payment provider | Sandbox/test merchant | Approved live merchant |
| Push notification | Test app identifiers | Store app identifiers |
| Domains | Preview hostname pending | Production domain pending |
| Secrets | Preview-only secrets | Production-only secrets |

Never share merchant live credentials, app signing keys or production database URLs with preview.

## 7. Pending setup

- Owner selects and registers the final domain.
- Domain is added to Cloudflare and DNS ownership is verified.
- Web hosting choice and its GitHub integration.
- API hosting/runtime decision based on selected backend deployment target.
- Environment-specific secrets and connection strings.
- R2 CORS rules after actual web origin is known.
- Public asset hostname and cache policy.
- Turnstile site/secret keys after domains are selected.
- Apple and Android app identifiers and associated domain files.
