# BrellBook

**Book Smarter. Manage Better.**

BrellBook is a multi-platform universal booking, travel and hospitality platform for customers, businesses, agencies and enterprise operators.

## Product surfaces

- Customer discovery and booking — Web, Android and iOS.
- Business workspace — Web, Android and iOS.
- Agency workspace — Web-first with mobile operational access.
- Platform administration — Web.
- Public business booking pages with unique links and app deep links.

## Phase 01 stack

- pnpm 12 workspaces + Turborepo.
- Web: Next.js 16 App Router, Tailwind CSS 4, Manrope, Lucide.
- Mobile: Expo SDK 59, React Native 0.89, expo-font, expo-blur, expo-glass-effect and expo-symbols.
- API: NestJS 12, Zod environment validation, CORS and Swagger.
- Shared tokens: @brellbook/tokens.
- Shared primitives: @brellbook/ui.
- Database foundation: Neon PostgreSQL 18.
- Object storage foundation: environment-separated Cloudflare R2 buckets.

## Design standards

- Manrope family; weights 400, 500, 600, 700 and 800.
- Light canvas #F8FAFC, white surfaces, slate text and #0D9488 primary.
- Dark Matte Carbon canvas #090A0C, card #14161A, border #242730 and text #F8FAFC.
- Deep Abyssal Teal #064E4B and Radiant Seafoam #2DD4BF as brand accents.
- No gradients, neon glow, fabricated testimonials, fake ratings or invented analytics.
- Real icons: Lucide on web; SF Symbols on iOS and Material Symbols on Android via expo-symbols.
- Native iOS Liquid Glass where available; Android-compatible blur with accessible solid fallbacks.
- Customer mobile navigation follows the approved 4-tab floating pill: Explore, Saved, Bookings, Profile.

## Branch workflow

- preview is the active development/staging branch.
- main is the intended protected production branch.
- Feature branches merge into preview through pull requests.
- Promote reviewed preview changes to main through an explicit release pull request.
- CI is configured only for pushes to preview and pull requests targeting preview.
- CI runs install with the committed pnpm lockfile, lint, typecheck, build and API health/Swagger smoke tests.
- No deployment workflow is configured.

GitHub's connected integration in this workspace cannot change the repository default branch or apply branch protection rulesets. Follow .github/BRANCH-GOVERNANCE.md to set preview as the default branch and protect main in repository settings. A legacy Git branch named production is retained but is not the production release branch; the Neon environments remain production and preview.

## Requirements

- Node.js 24.x.
- pnpm 12.x.
- Xcode and Android Studio/emulators for native device builds.
- GitHub access to the repository.

## Install and run

From the repository root:

### macOS / Linux

~~~bash
corepack enable
corepack prepare pnpm@12.0.0 --activate
git fetch origin
git switch preview
git pull --ff-only origin preview
cp .env.example .env
pnpm install --frozen-lockfile
pnpm dev
~~~

### Windows PowerShell

~~~powershell
corepack enable
corepack prepare pnpm@12.0.0 --activate
git fetch origin
git switch preview
git pull --ff-only origin preview
Copy-Item .env.example .env
pnpm install --frozen-lockfile
pnpm dev
~~~

The root dev script starts all three apps concurrently:
- Web: http://localhost:3000
- API: http://localhost:4000
- API health: http://localhost:4000/api/health
- Swagger: http://localhost:4000/api/docs
- Expo Metro: the URL/QR code printed by Expo CLI.

## Verification

~~~bash
pnpm lint
pnpm typecheck
pnpm build
~~~

The GitHub Actions preview workflow additionally starts the compiled API and verifies the health and Swagger endpoints. Native signed APK/IPA generation and real-device testing are separate EAS/store steps and are not claimed by the JavaScript bundle export.

## Documentation

- [Phase 00 Product Foundation](docs/phase-00/README.md)
- [Phase 01 Design System & Infrastructure](docs/phase-01/README.md)
- [Branch governance instructions](.github/BRANCH-GOVERNANCE.md)

## Current status

Phase 01 scaffolding and CI quality gates are in place on preview. Production has not been deployed. Business workflows, booking lifecycle, persistence integrations, payment integrations and store submission assets are separate subsequent phases.
