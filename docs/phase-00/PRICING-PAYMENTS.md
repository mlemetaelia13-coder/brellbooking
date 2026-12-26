# BrellBook — Pricing, Entitlements and Payment Architecture

Pricing status: proposed Tanzania launch baseline (not yet published in stores or merchant checkout).  
Booking collection: direct merchant settlement.  
SaaS billing: Web + Apple + Google channels with unified organization entitlements.

## 1. Proposed subscription pricing

| Plan | Monthly | Annual upfront | Annual discount |
|---|---:|---:|---:|
| Free | TZS 0 | TZS 0 | — |
| Starter | TZS 19,000 | TZS 190,000 | 2 months |
| Growth | TZS 49,000 | TZS 490,000 | 2 months |
| Business | TZS 99,000 | TZS 990,000 | 2 months |
| Agency | TZS 199,000 | TZS 1,990,000 | 2 months |
| Enterprise | From TZS 299,000 | From TZS 2,990,000 | Contract |

Prices are a product proposal. Before publication, validate taxes, gateway fees, Apple/Google storefront pricing, currency conversion, refund obligations and the applicable store fee program. Do not assume the same net proceeds across channels.

## 2. Proposed plan entitlements

| Entitlement | Free | Starter | Growth | Business | Agency | Enterprise |
|---|---:|---:|---:|---:|---:|---|
| Locations | 1 | 1 | 3 | 10 | Client-based | Custom |
| Staff accounts | 1 | 3 | 10 | 30 | Agency seats + client limits | Custom |
| Monthly booking quota | 20 | 200 | 1,000 | 3,000 | Per-client plans | Custom |
| Public booking link | Yes | Yes | Yes | Yes | Per client | Yes |
| Calendar and booking management | Basic | Yes | Yes | Yes | Multi-client | Advanced |
| Customer management | Basic | Yes | Yes | Advanced | Consolidated | Custom |
| Analytics | Basic | Basic | Advanced | Advanced | Consolidated | Custom |
| Automation | — | Basic | Yes | Advanced | Advanced | Custom |
| Custom branding | — | Basic | Yes | Yes | White-label options | Full |
| API access | — | — | Limited | Yes | Yes | Advanced |
| Custom domains | — | — | — | Optional add-on | Yes | Yes |

Exact usage definitions must be implemented (e.g. what counts as a billable booking, treatment of cancelled/duplicate bookings, and overage behavior). Do not silently block a live reservation or charge overage without clear plan terms and customer notice.

## 3. Add-ons (provisional)

- Additional branch: TZS 10,000/month.
- Additional five staff seats: TZS 10,000/month.
- Additional agency client: TZS 15,000/month.
- Custom domain: TZS 20,000/month.
- WhatsApp/SMS: usage-based credits with published rates.
- Enterprise onboarding and custom integration: quoted contract.

These amounts need margin and market validation before launch.

## 4. Booking payment model — direct merchant settlement

- Each business connects its own approved merchant account/provider arrangement.
- Customer booking payments are initiated under that business's merchant identity and settle directly through the provider to the business.
- BrellBook records booking, order, provider reference, payment verification, receipts and reconciliation metadata.
- BrellBook does not pool merchant funds, act as unapproved escrow/wallet or promise split payouts.
- Do not use one BrellBook master merchant account as a substitute for separate merchant ownership.
- Provider onboarding, credential delegation and settlement support must be verified per provider and country.
- If a business has no connected online payment provider, offer only explicitly configured alternatives (e.g. pay at venue or bank transfer) and label payment status honestly.

### Booking flow

1. Customer selects business/service/resource/date.
2. Backend calculates availability and creates a persisted, expiring hold.
3. Backend loads the business's active merchant connection.
4. Payment adapter creates a checkout/order using that merchant's provider configuration.
5. Customer completes payment at the provider.
6. Backend verifies final transaction status server-side or via authenticated provider webhook.
7. Idempotent transaction record is written.
8. Booking is confirmed only when booking rules and payment/approval conditions are met.
9. Receipt and notifications are queued via transactional outbox.
10. Refunds are initiated through the original merchant provider and reconciled.

A redirect/success page is not proof of payment.

## 5. SaaS subscription billing

### Web
- Web checkout through BrellBook's own approved platform merchant account after provider approval.
- Invoice/payment attempts are stored separately from booking transactions.
- Automatic recurring charging is enabled only if provider/merchant agreement supports it and the customer has authorized it; otherwise use secure renewal checkout links and reminders.

### iOS
- Digital SaaS functionality sold within the iOS app uses StoreKit / In-App Purchase when required by Apple's rules.
- Verify signed transactions server-side and process App Store Server Notifications.
- Restore purchases and handle renewals, billing grace, revocation, refunds and account edge cases.
- Do not present an external payment link as a policy bypass.

### Android
- Digital SaaS functionality sold within the Play-distributed Android app uses Google Play Billing when required by Google Play policy.
- Verify purchase tokens with Google Play Developer API and process Real-time Developer Notifications.
- Acknowledge purchases as required, handle renewals, grace, account hold, cancellation and refunds.
- Do not use an external checkout link as a policy bypass.

### Cross-platform entitlements
- Subscription belongs to an organization, not a device.
- A verified subscription purchased on one channel may unlock the entitled organization workspace across platforms where permitted by current store rules.
- Keep channel-specific purchase records and store product IDs, but resolve one authoritative organization entitlement state.
- Avoid double charging; require explicit migration/upgrade flows before changing billing channel.
- Plan upgrades/downgrades and proration must be defined per billing provider.

## 6. Separation of financial records

Booking payments and SaaS billing are separate ledgers/domains. Booking GMV belonging to merchants must not be reported as BrellBook subscription revenue. Record provider fees, store fees, taxes, refunds and net settlement as distinct facts where returned by providers.

## 7. Compliance gates

Before production:
- Verify payment provider authorization for direct merchant connections and delegated API use.
- Confirm supported countries, currencies, payment methods, settlement accounts and refunds.
- Review Apple App Review Guidelines and current StoreKit rules.
- Review Google Play Payments policy and current billing requirements.
- Confirm any region/storefront-specific external billing programs or exemptions before relying on them.
- Complete tax, invoicing, consumer protection and financial-services legal review for each launch market.
