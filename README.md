# Kapaat · Your Private Atelier

A private, invite-only, mobile-first AI wardrobe PWA built for Mumbai's climate on a ₹0, on-device tech stack.

**Live:** [kapaat.vercel.app](https://kapaat.vercel.app) · **Current release:** `v1.0.0-beta.3` (pre-release)

---

## Features

Kapaat is organized around five bottom-navigation tabs:

- **Today** — Weather-aware daily outfit curation (`weather.ts`, Open-Meteo), Mumbai **Monsoon Guard** alerts when rain probability reaches 55% or higher, swipe-to-shuffle look cards, and wear logging (`wearLog.ts`).
- **Closet** — Wardrobe management with filters (`closetFilters.ts`), color-family and OKLCH Color DNA matching (`colorFamily.ts`, `colorDna.ts`), Hinglish natural-language parsing (`hinglishParser.ts`), and local backup/export (`backup.ts`).
- **Studio** — On-device Web Worker ML background removal (`mlStudio.worker`), image polish (`imagePolish.ts`), WebP encoding within size budgets (`@jsquash/webp`, `webpBudget.ts`), flat-lay generation (`flatLay.ts`), and queued batch imports (`importQueue.ts`).
- **Trips** — Capsule wardrobe planning for travel (`tripCapsule.ts`).
- **Profile & Atelier** — Invite-only OTP onboarding (`inviteCode.ts`), mandatory device permissions gate (Camera & Notifications), cross-tab interactive guided tour, swipe-down bottom sheets, and tone preferences (`editorial_en`, `mumbai_hinglish`, `clean_hindi`).

### Notifications & Web Push

- **In-app Atelier Notes** persisted in `public.notifications` (deduplicated per user per day via `dedupe_key`).
- **15-day non-repeating daily rotation** across English (`editorial_en`), Hinglish (`mumbai_hinglish`), and Hindi (`clean_hindi`), appending a Monsoon Guard note when Mumbai precipitation probability is `>= 55%`.
- **OS Notification Panel delivery** via `public/push-sw.js` (imported by Workbox `importScripts`) with `renotify: true`, dynamic `daily:<YYYY-MM-DD>` tags, and same-origin `notificationclick` navigation.
- **High-urgency Web Push dispatch** via `scripts/send-push.mjs` (`web-push@3.6.7`, `TTL: 21600`, `urgency: 'high'`) with automatic deletion of expired `404`/`410` subscriptions.
- **VAPID key hygiene** — `src/lib/notifications.ts` trims `VITE_VAPID_PUBLIC_KEY` and compares `applicationServerKey` byte-for-byte (`sameServerKey`) so stale browser subscriptions re-register cleanly after a key rotation.

### PWA & Offline Behavior

- Built with `vite-plugin-pwa` (`registerType: 'autoUpdate'`), standalone portrait manifest (`#F6F3EE` theme/background, `lang: 'en-IN'`), and a root-mounted `InstallBanner` capturing `beforeinstallprompt` at boot.
- The ONNX Runtime `.wasm` binary (~27 MB) is excluded from initial precaching (`globIgnores: ['**/*.wasm']`) and runtime-cached with `CacheFirst` only after the user opens Studio.
- Google Fonts are runtime-cached for offline typography; initial precache is 14 entries (~1.35 MB).

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| UI & Routing | React 19, TypeScript, Tailwind CSS (`@tailwindcss/vite`) |
| Build & PWA | Vite 7.3.8, `vite-plugin-pwa` 1.3.0 (Workbox `generateSW`) |
| On-Device ML & Media | ONNX Runtime Web (WASM), Web Workers (`es`), `@jsquash/webp` |
| Backend & Auth | Supabase (Postgres, RLS, OTP Auth, Storage) |
| Web Push | `web-push@3.6.7` + Service Worker (`public/push-sw.js`) |
| Hosting & CI | Vercel, GitHub Actions (`ci-gate`, `push-dispatch`, `supabase-keepalive`) |
| Testing & Hooks | Vitest 3.2.7 (23 test files, 304 tests, TSDoc audit), Husky |
| Runtime | Node.js 24 |

---

## Project Structure

```text
.
├── .github/workflows/
│   └── push-dispatch.yaml         # Daily Web Push dispatch + manual trigger (plus ci-gate & supabase-keepalive workflows)
├── .husky/                        # 4-gate pre-commit hook
├── public/
│   ├── apple-touch-icon.png
│   ├── icon-192.png
│   ├── icon-512.png
│   ├── icon.svg
│   └── push-sw.js                 # Background push & notificationclick handlers
├── scripts/
│   └── send-push.mjs              # Dispatches daily Web Push & logs Atelier Notes
├── src/
│   ├── docs.audit.test.ts         # Enforces file headers & TSDoc on exports
│   ├── lib/                       # Stylist engine, Color DNA, Hinglish parser, notifications, studio helpers, tests
│   └── types/navigation.test.ts
├── supabase/migrations/
│   ├── 001_init.sql               # Core schema, RLS, invite functions
│   ├── 002_admin_storage.sql      # Admin storage reporting
│   ├── 003_keepalive.sql          # Keep-alive RPC
│   ├── 004_fix_authenticated_grants.sql
│   ├── 005_notifications.sql      # notifications & push_subscriptions tables
│   └── 006_fix_service_role_grants.sql
├── .env.example
├── CLAUDE.md                      # Engineering contract & architecture reference
├── index.html
├── package.json
├── vercel.json                    # SPA rewrites, Cache-Control & Permissions-Policy headers
└── vite.config.ts
```

---

## Local Development

### Prerequisites

- Node.js 24 (matches GitHub Actions)
- A Supabase project with migrations `001`–`006` applied
- A VAPID key pair for Web Push (`npx web-push generate-vapid-keys`)

### Setup

```bash
npm ci
cp .env.example .env
# Fill in VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, and VITE_VAPID_PUBLIC_KEY
```

### Commands

```bash
npm run dev      # Start local Vite dev server
npm test         # Run Vitest unit suite & TSDoc audit (304 tests)
npm run build    # Strict tsc --noEmit + production Vite build
```

---

## Environment Variables & Secrets

Frontend build variables (`.env` locally and **Vercel Project Settings**):

| Variable | Purpose |
| --- | --- |
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Public anon key used by the browser client |
| `VITE_VAPID_PUBLIC_KEY` | Public VAPID key passed to `pushManager.subscribe()` |

GitHub Actions repository secrets (**Settings → Secrets and variables → Actions** for `push-dispatch`):

| Secret | Purpose |
| --- | --- |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Service-role key used by `scripts/send-push.mjs` |
| `VAPID_PUBLIC_KEY` | **Must match** Vercel's `VITE_VAPID_PUBLIC_KEY` exactly (no quotes/spaces) |
| `VAPID_PRIVATE_KEY` | Matching private VAPID key |
| `VAPID_SUBJECT` | Contact URI, e.g. `mailto:you@example.com` |

---

## Database & Migrations

Migrations in `supabase/migrations/` are append-only:

| File | Summary |
| --- | --- |
| `001_init.sql` | Core tables (`profiles`, `garments`, `outfits`, `outfit_items`, `trips`, `wear_logs`), RLS, and invite functions (`private.mint_invite`, `public.check_invite`) |
| `002_admin_storage.sql` | Administrative storage reporting |
| `003_keepalive.sql` | Zero-data keep-alive RPC for free-tier project availability |
| `004_fix_authenticated_grants.sql` | Explicit `authenticated` role privileges on `public` tables |
| `005_notifications.sql` | `public.notifications` and `public.push_subscriptions` tables |
| `006_fix_service_role_grants.sql` | Explicit `service_role` privileges on `profiles`, `push_subscriptions`, and `notifications` (required because `service_role` bypasses RLS policies, not missing SQL table grants) |

### Minting an Invite (`v1.0.0-beta.3`)

Run in the Supabase SQL Editor with the invited member's lowercase email:

```sql
select private.mint_invite('member@example.com');
```

> Making the email parameter optional (unbound single-use codes) is planned for `v1.0.0-beta.4`.

---

## Automation & CI/CD

### Pre-commit Gate (Husky)

Every commit runs 4 local checks:
1. `.env` leak check on staged files
2. Strict TypeScript check (`tsc --noEmit`)
3. Vitest suite (23 files, 304 tests) including `src/docs.audit.test.ts` (file header block comments and `@param` / `@returns` TSDoc on exports)
4. Production build (`tsc --noEmit && vite build`)

### GitHub Actions

- **`ci-gate`** — Runs install, typecheck, tests, and build on pushes to `main`.
- **`push-dispatch`** (`push-dispatch.yaml`) — Installs `web-push@3.6.7` and runs `node scripts/send-push.mjs` daily (`cron: '30 2 * * *'`, nominally 08:00 AM IST; free-tier cron schedules can run several hours later) plus manual `workflow_dispatch`.
- **`supabase-keepalive`** — Scheduled ping every 4 days to prevent Supabase free-tier pausing.

---

## Deployment Notes (`vercel.json`)

- **SPA fallback:** Rewrites non-asset, extensionless paths to `/index.html` while serving `/push-sw.js` and static files directly.
- **Caching:** `/assets/*` is cached as `immutable` (1 year); `sw.js`, `push-sw.js`, `workbox-*.js`, `manifest.webmanifest`, and `index.html` use `public, max-age=0, must-revalidate`.
- **Headers:** `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy: camera=(self), geolocation=(self), microphone=(self)`.

---

## Releases & Roadmap

- **`v1.0.0-beta.1`** — Initial invite-only beta release (milestones 1–7).
- **`v1.0.0-beta.2`** — Supabase/Web Push scaffolding, mandatory device permissions gate, cross-tab guided tour, and mobile swipe gestures.
- **`v1.0.0-beta.3`** *(current)* — Working end-to-end OS Web Push delivery (`push-dispatch`, `web-push@3.6.7`, high-urgency sends, `sbFetch` empty-body fix), `push-sw.js` `renotify` & cache headers, VAPID `sameServerKey` check, camera `Permissions-Policy` fix, boot-time `beforeinstallprompt` + root `InstallBanner`, and migration `006`.
- **`v1.0.0-beta.4`** *(next)* — Optional-email invite minting (unbound single-use codes) and remaining beta polish.
- **`v1.0.0`** — Stable release once `beta.4` testing wraps up (skipping an `rc.1` feature freeze).

---

## Documentation & Engineering Contract

Architecture details, module contracts, and milestone history live in [`CLAUDE.md`](./CLAUDE.md).

Built by **Kevin Makwana** ([`LilNoobie2007`](https://github.com/LilNoobie2007)).