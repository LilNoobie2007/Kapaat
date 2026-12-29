# Kapaat — Personal Atelier

A private, mobile-first AI wardrobe Progressive Web App engineered for Mumbai's climate and Pan-India travel. Built on a strict **₹0 infrastructure** architecture with on-device browser ML, perceptual OKLCH color science, and an editorial Quiet Luxury interface.

---

## Core Highlights

- **On-Device Vision Studio (Zero-Cloud ML):** Runs `briaai/RMBG-1.4` (with `Xenova/modnet` fallback on lower-RAM phones) and zero-shot Indian + Western garment tagging directly inside a dedicated Web Worker via `@huggingface/transformers` (WebGPU with WASM fallback), with clamped mask cleanup to prevent cutout halos and pinholes.
- **Zero-Cost Storage Discipline:** Every photo is background-removed, speckle/pinhole cleaned, auto-cropped, micro-contrast polished, and encoded into an `< 100 KB` WebP cutout + `< 15 KB` thumbnail before upload, backed by an IndexedDB offline cache.
- **Mumbai Climate & Deterministic Stylist Brain:** Integrates keyless Open-Meteo weather with a pure TypeScript scoring engine (`culori` OKLCH color harmony, Mumbai Monsoon Guard, humidity + AC-office layering, freshness decay, and *Style This Piece* lock mode).
- **Multilingual Zero-API Concierge:** Supports **Editorial English**, **Mumbai Hinglish**, and **Clean Hindi (Devanagari)** via a local fuzzy intent/slot parser and native Web Speech API voice input (`en-IN` / `hi-IN`).
- **Trips, Psychology & Sharing:** Includes a Pan-India Trip Capsule Packer, 30-day *Dust-Off* forgotten gem nudges, *Repeat Guard* social group memory, Color DNA & ₹ Cost-Per-Wear analytics, Laundry Basket tracking, and HTML5 Canvas WhatsApp flat-lay PNG export.
- **Private & Guarded:** Invite-code gated signup (`KPT-XXXX`), 6-digit email OTP verification (with clipboard paste & iOS autofill), strict Postgres Row Level Security (RLS), hidden 5-tap Admin Storage Health telemetry, automated 4-day Supabase keep-alive, and a 4-stage Husky + GitHub Actions CI gate.

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend & PWA** | React 19, TypeScript (strict), Vite, Tailwind CSS, `vite-plugin-pwa` |
| **On-Device AI/ML** | `@huggingface/transformers`, Web Workers, WebGPU / ONNX WASM, `culori` |
| **Backend & Storage** | Supabase (PostgreSQL, Row Level Security, Auth OTP, Storage Buckets) |
| **Weather Data** | Open-Meteo API (keyless) |
| **Quality & Ops** | Vitest (304 unit + TSDoc audit tests), Husky pre-commit hook, GitHub Actions CI & Keep-Alive, Vercel |

---

## Local Development

### 1. Prerequisites
- Node.js 22+ (tested on Node 24)
- A free [Supabase](https://supabase.com) project

### 2. Install & Configure
```bash
git clone [https://github.com/LilNoobie2007/Kapaat.git](https://github.com/LilNoobie2007/Kapaat.git)
cd Kapaat
npm ci
cp .env.example .env
```

Fill in `.env` with your Supabase project credentials (never use `service_role`):
```env
VITE_SUPABASE_URL=[https://your-project-ref.supabase.co](https://your-project-ref.supabase.co)
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
```

### 3. Push Database Migrations
```bash
npx supabase login
npx supabase link --project-ref your-project-ref
npx supabase db push --remote
```

### 4. Run & Verify
```bash
npm run dev          # Start local dev server
npx tsc --noEmit     # Strict TypeScript check
npm test             # Run Vitest suite + TSDoc audit
npm run build        # Verify production & PWA bundle
```

---

## Admin Setup

1. Mint an invite code in the Supabase SQL Editor:
   ```sql
   select private.mint_invite();
   ```
2. Complete onboarding in the app, copy your user UUID from **Authentication → Users**, and grant admin access:
   ```sql
   update public.profiles set is_admin = true where id = '<your-user-uuid>';
   ```
3. Open **Profile → Kevin Makwana → tap "About This Atelier" 5 times** to inspect live Storage Health (`MB used / 1,000 MB`).

---

## Attribution

Crafted & Engineered by **Kevin Makwana** · Mumbai, India  
© 2026 Kevin Makwana · All Rights Reserved · Private Atelier Edition