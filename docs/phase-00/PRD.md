# BrellBook — Product Requirements Document

Version: 0.1.0
Product: BrellBook
Positioning: Universal booking infrastructure for businesses, agencies and customers.
Working tagline: Book Smarter. Manage Better.

## 1. Vision

BrellBook enables a small business, multi-branch company or agency to publish a professional booking page, manage availability and reservations, collect customer payments directly through its own merchant account, and operate from one platform. Customers can discover businesses through the marketplace or book directly using a shareable business URL.

BrellBook is a hybrid product:
1. SaaS: businesses and agencies subscribe to operational tools.
2. Marketplace: customers discover participating businesses and services.
3. Direct booking network: businesses share their BrellBook booking links on Instagram, WhatsApp, TikTok, websites, QR codes and other channels.

## 2. Target users

- Independent providers and micro-businesses.
- Salons, barbers, spas, studios and wellness providers.
- Hotels, lodges, serviced apartments and accommodation operators.
- Clinics and professional practices for appointment scheduling only initially; no medical records or diagnosis storage.
- Tour operators, travel agencies and activity providers.
- Event organizers, venues, trainers and class operators.
- Vehicle, venue, room and equipment rental businesses.
- Multi-branch companies, franchises and enterprise groups.
- Agencies managing booking operations for multiple client businesses.
- Customers searching for or directly booking services.

## 3. Product surfaces

| Surface | Users | Primary jobs |
|---|---|---|
| Public marketplace | Customers and visitors | Search, compare public listings, view availability and book |
| Public business page | Customers | View a business, service, price, policies and booking options |
| Customer account | Customers | Manage bookings, cancellations, saved businesses and profile |
| Business workspace | Owners and managers | Configure services, resources, staff, schedules, bookings and payments |
| Staff experience | Employees | View assigned schedule, bookings and customer check-in details |
| Agency workspace | Agencies | Manage authorized client businesses and reporting |
| Platform admin | BrellBook operations | Moderate listings, manage subscriptions, support and platform health |

## 4. Supported booking models

### 4.1 Appointment
A customer selects a service, date/time and optionally a staff member. Availability depends on duration, staff hours, buffers, breaks, booking policies and existing reservations.

### 4.2 Resource / stay reservation
A customer reserves a resource for an interval. Examples include a hotel room, vehicle, venue or equipment. Support capacity, check-in/check-out and non-overlapping allocations.

### 4.3 Group session
A scheduled session has capacity and multiple attendees. Examples include tours, classes and training. Inventory must not exceed capacity.

### 4.4 Event / ticket
An event has sessions or dates and ticket types with independently controlled inventory. Seating plans can follow later.

## 5. Core customer requirements

- Search businesses by category, text and location.
- Open a business page without requiring an account.
- Share and open a business or service URL.
- Follow one link into the native app when installed, otherwise use the web page.
- View accurate service descriptions, pricing, availability and policies.
- Complete guest checkout where business policy permits.
- Choose an approved payment method offered by the business's connected merchant.
- Receive a confirmation only after required booking approval/payment conditions are met.
- View and manage personal bookings after authentication.
- Request cancellation or rescheduling under the applicable policy.
- Submit a review only for an eligible completed booking; display genuine reviews only.

## 6. Core business requirements

- Guided business onboarding and profile publishing.
- One or more branches/locations.
- Service catalog, options, add-ons and pricing.
- Staff, rooms, vehicles, venues and equipment resources.
- Working schedules, exceptions, breaks and buffers.
- Live calendar and booking management.
- Manual bookings for phone, walk-in or social-media enquiries.
- Customer directory and booking history.
- Direct merchant payment connection and transaction status.
- Receipts and refund records.
- Public booking URLs and QR codes.
- Reports based on actual stored data.
- Role-scoped team access.
- Subscription plan and usage visibility.

## 7. Agency and enterprise requirements

- An agency can manage multiple client organizations through explicitly authorized relationships.
- Client data remains tenant-isolated.
- Each client controls which agency users can access it and which permissions are delegated.
- Agency branding, templates, domain mapping and consolidated reporting are plan-gated.
- Enterprise supports custom limits, integrations, support terms and negotiated contracts.
- Agency membership does not automatically grant financial or customer-data access.

## 8. Marketplace requirements

- Public business listings are opt-in and subject to moderation.
- Listings expose only fields marked public by the business.
- Search results do not invent rating, popularity, availability or review metrics.
- Ratings are computed from valid, eligible reviews; no seeded/fabricated testimonials.
- Ranking logic should be explainable and should not sell undisclosed trust signals.
- Business verification is a distinct status with documented checks.

## 9. Non-functional requirements

- Strong organization-level tenant isolation.
- No overlapping active allocation for exclusive resources.
- Idempotent payment and webhook processing.
- Timezone-safe scheduling using UTC timestamps and an explicit IANA timezone per location.
- Accessible contrast, keyboard navigation and screen-reader labels.
- Responsive web and native mobile experiences.
- Real device testing, including lower-powered Android hardware.
- Observable errors, traces, queue failures and payment reconciliation.
- Backup and restore testing.
- No misleading claims about compliance, store approval or availability.

## 10. Initial market and localization

Initial market assumption: Tanzania, with architecture for East African expansion.
- Initial display currency: TZS.
- Store and transaction currency must be explicit per transaction.
- Languages: English and Kiswahili.
- Timezones: store IANA timezone identifiers; default for a new Tanzania business may be Africa/Dar_es_Salaam, but allow each location to choose its timezone.
- Country-specific tax, consumer, privacy and payment requirements must be reviewed before enabling each market.

## 11. Out of scope for initial release

- Storing clinical records, diagnoses or prescriptions.
- Acting as a bank, wallet or merchant-of-record for business bookings.
- Unapproved split payouts or holding merchant funds.
- Fake ratings, seeded testimonials or invented analytics.
- AI-generated decorative illustrations or autogenerated product copy presented as verified facts.
- Full hotel property-management accounting and channel-manager integrations.
- Complex seating maps before event inventory and ticket flows are stable.

## 12. Success measures

Measure only from real events and database records:
- Time from business signup to first published service.
- Time from signup to first confirmed booking.
- Search-to-business-page conversion.
- Business-page-to-booking-start conversion.
- Booking completion rate.
- Payment success and reconciliation rate.
- Business retention and subscription renewal.
- Repeat booking rate.
- Support and cancellation rates.
- Booking conflict incidents (target zero confirmed conflicts for exclusive resources).

Do not pre-populate dashboards with invented metrics.
