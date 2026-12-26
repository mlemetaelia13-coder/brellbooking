# Phase 01 — Design System & Project Infrastructure

**Version:** 1.0.0  
**Target branch:** preview  
**Status:** Source scaffolds and design tokens are committed. The full product is not yet implemented.

## 1. Monorepo

~~~text
brellbook/
  apps/
    web/       Next.js App Router web app
    mobile/    Expo / React Native app for iOS and Android
    api/       NestJS REST API
  packages/
    config/    shared TypeScript, ESLint and Prettier configuration
    tokens/    shared color, typography, spacing, radius, glass and shadow tokens
    ui/        cross-platform Button primitive and icon name contracts
  docs/
    phase-00/
    phase-01/
  .github/
    workflows/ci.yml
~~~

## 2. Toolchain baseline

| Area | Version |
|---|---|
| Node.js | 24.x |
| pnpm | 12.x |
| Turborepo | 2.x |
| Next.js | 16.x |
| Tailwind CSS | 4.x |
| React | 19.x |
| Expo | SDK 59 |
| React Native | 0.89 |
| NestJS | 12.x |
| TypeScript | 5.9.x baseline |
| PostgreSQL | 18 (Neon) |

## 3. Design tokens

### Brand

- Deep Abyssal Teal: #064E4B.
- Core Ocean Teal: #0D9488.
- Radiant Seafoam: #2DD4BF.

### Light mode

- Canvas: #F8FAFC.
- Elevated surface: #FFFFFF.
- Secondary surface: #F1F5F9.
- Border: #E2E8F0.
- Primary text: #0F172A.
- Secondary text: #475569.
- Muted: #64748B.

### Dark Matte Carbon

- Canvas: #090A0C.
- Elevated card: #14161A.
- Secondary surface: #1C1F26.
- Hairline border: #242730.
- Primary text: #F8FAFC.
- Secondary text: #94A3B8.

### Typography and layout

- Manrope weights 400, 500, 600, 700 and 800.
- 4px spacing base.
- Control radius 10px, card radius 16px, panel radius 20px.
- Liquid Glass blur target 24px.
- Floating navigation width max 358px, height 60px, outer radius 30px and bottom offset 16px plus safe area.

No gradient or neon treatments are used. The brand mark is currently represented by a restrained typographic B placeholder; the final vector master logo and adaptive app icon export should be supplied/approved before store artwork is locked.

## 4. Liquid Glass navigation

The mobile FloatingLiquidNavPill implements:
- Explore, Saved, Bookings and Profile tabs.
- 24px native symbols (SF Symbols on iOS and Material Symbols on Android through expo-symbols).
- Spring-animated inner teal capsule.
- Optional booking badge count; default is hidden and no sample count is fabricated.
- Safe-area-aware bottom positioning.
- Native GlassView on iOS when the system API is available.
- expo-blur on other supported platforms and solid theme-aware fallback materials.
- Accessible labels and selected states.

The implementation is deliberately platform-adaptive. Android does not claim to implement Apple's native Liquid Glass API.

## 5. Web application

- Next.js App Router.
- Manrope loaded through next/font/google.
- Tailwind CSS 4 and shared CSS variables from @brellbook/tokens.
- Light/Dark/System theme preference persisted in localStorage.
- lucide-react icons.
- Preview states explicitly tell users when marketplace/onboarding features are not yet connected.
- No fictional businesses, star ratings, testimonials or activity counters.

## 6. Mobile application

- Expo Router entry.
- Manrope font weights loaded with expo-font and the Manrope font package.
- expo-symbols provides SF Symbols on iOS and Material Symbols on Android.
- expo-glass-effect is checked at runtime and only used when available.
- expo-blur is used for compatible frosted surfaces; solid fallbacks remain available.
- AsyncStorage persists the theme preference.
- A single app shell supports future Customer and Business modes.

## 7. API application

- NestJS 12 modular API scaffold.
- Global API prefix: /api.
- Health endpoint: GET /api/health returns exactly:
  `{ "status": "ok", "service": "brellbook-api" }`
- Swagger UI: /api/docs.
- CORS allowlist configured with CORS_ORIGINS.
- Zod validates NODE_ENV, PORT, CORS_ORIGINS and optional database/Redis URLs.
- No database queries or migrations are performed in Phase 01.

## 8. CI and branch governance

CI workflow triggers only on:
- push to preview;
- pull requests targeting preview.

It runs:
1. frozen dependency install using the committed pnpm-lock.yaml;
2. lint;
3. TypeScript typecheck;
4. web, mobile bundle and API builds;
5. API health and Swagger HTTP smoke tests.

There is no deploy step. The lockfile is committed to the repository for reproducible installs.

The available GitHub connector cannot change repository default-branch or branch protection administration settings. Apply the required rules manually using .github/BRANCH-GOVERNANCE.md and verify that main is protected and preview is the default branch.

## 9. Commands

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

Windows PowerShell:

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

## 10. Build limitations

The CI Expo export bundles JavaScript for web, Android and iOS. It does not produce signed Android APK/AAB or iOS IPA files. Native EAS builds require the configured Expo account, signing credentials, bundle identifiers and store-specific assets. Physical-device verification is still required before store submission.
