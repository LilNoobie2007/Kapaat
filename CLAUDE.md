# CLAUDE.md — Kapaat (Personal Atelier) Engineering Contract

> **Single Source of Truth:** This file is the ONLY documentation file in the repo. Do NOT create separate `docs/*.md` files. Track milestone progress by checking off `[x]` items directly in Section 6 below, and document all logic inside source files via TSDoc/JSDoc comments.

---

## 1. Brand Identity & Core Constraints
- **App Name:** **Kapaat** (*Tagline: "Your Private Atelier"*)
- **Audience:** 4–7 non-tech users in Mumbai, India (with occasional Pan-India trips). Must feel intuitive, warm, and luxury-grade from Day 1.
- **Budget Rule (STRICT ₹0 FOREVER):** ZERO paid or credit-metered AI APIs (no OpenAI, Anthropic, Gemini, Remove.bg, Replicate, or paid VTON). Every ML task runs on-device in the browser via Web Workers.
- **Target Device:** Mobile phones first (Android Chrome + iOS Safari PWA). All heavy vision work MUST run off the main thread in a Web Worker with WebGPU acceleration and automatic WASM CPU fallback.
- **Tech Stack:**
  - Frontend: React 19 + TypeScript (strict mode, zero `any`), Vite, Tailwind CSS, `vite-plugin-pwa`, Vitest.
  - On-Device ML: `@huggingface/transformers` (`^4.3.2`) — WebGPU (Android Chrome + Safari 26+) with WASM fallback; `briaai/RMBG-1.4` (quantized q8 cutout) with `Xenova/modnet` fallback on low-RAM phones; `TinyCLIP` zero-shot Indian + Western garment tagger.
  - Color Science: HTML5 Canvas K-Means pixel sampling + `culori` (OKLCH perceptual color harmony).
  - Weather: **Open-Meteo API** (keyless, free, Mumbai live temp/humidity/rain + Pan-India 14-day forecasts).
  - Backend & Storage: **Supabase Free Tier** (PostgreSQL + Auth + Storage). Hard cap every uploaded garment cutout to under 100 KB WebP + 15 KB WebP thumbnail, cached locally in IndexedDB so cloud egress stays near zero.

---

## 2. Design System — "Anti-AI Quiet Luxury"
- **STRICTLY BANNED:** Dark neon gradients, purple/blue AI glows, sparkle icons, generic dark-mode SaaS cards, cyberpunk visuals, or database-style CRUD copy ("No records found", "Submit item").
- **Color Palette (Light-First Editorial):**
  - Canvas Background: Warm Alabaster (`#F6F3EE`) with subtle 2% SVG paper-grain overlay.
  - Card Surface: Crisp Ivory (`#FDFBF7`) with `1px` Warm Stone borders (`#E7E2D8`).
  - Primary Ink: Deep Espresso (`#1C1917`), Muted Ink (`#6B645C`).
  - Signature Accents: Muted Terracotta (`#B85D3B`), Heritage Forest (`#1F3A32`), Antique Brass (`#A6894B`).
  - Optional Dark Theme ("Velvet Atelier"): Warm Charcoal (`#141210`) + Champagne Sand (`#EAE3D5`), zero glow.
- **Typography:**
  - Editorial Headings: `Cormorant Garamond` (wide-tracked serif).
  - UI & Controls: `Plus Jakarta Sans`.
  - Hindi Devanagari Support: `Noto Sans Devanagari`.
- **Psychology & Micro-Interactions:**
  - Studio Cutout Dignity: Auto-crop cutouts, apply subtle Canvas micro-contrast lift, place on linen card with realistic soft bottom contact shadow.
  - Decision Fatigue Cure: Open to one curated full-bleed Editorial Look Card (not a cluttered grid).
  - Tactile Feedback: Trigger `navigator.vibrate(10)` (guarded safely for iOS) on outfit shuffle and piece-lock actions.
  - Preload ML models quietly as *"Preparing your personal studio..."* — never show intimidating technical ML error/download jargon.

---

## 3. Multilingual Concierge & Mumbai/India Rules
- **3 Selectable Languages/Tones:**
  1. **Editorial English:** Refined magazine stylist voice.
  2. **Mumbai Hinglish:** Warm, natural local cadence (*"Arey [Name], aaj humidity high hai aur baarish ka scene hai..."*).
  3. **Clean Hindi:** Natural Devanagari phrasing.
- **Indian + Western Taxonomy:** Support *Kurta, Kurti, Palazzo, Saree, Blouse, Lehenga, Dupatta/Stole, Co-ord Set, Overshirt, Shirt, T-Shirt, Jeans, Chinos, Trousers, Dress, Jacket, Sneakers, Loafers, Kolhapuris, Juttis, Sandals*.
- **Mumbai Climate Heuristics:**
  - **Monsoon Guard:** Rain probability above 40% penalizes white bottoms, floor-length hems, and suede shoes; surfaces dark bottoms and quick-dry pieces.
  - **Humidity + AC Layering:** High humidity prioritizes breathable fabrics (cotton, linen, rayon) and optionally suggests one removable AC-office layer (overshirt, shrug, stole).

---

## 4. Official Branding & Attribution (MANDATORY)
- **Editorial Copyright Footer:** Must appear cleanly at the bottom of main scrollable views (Today & Profile):
  - Line 1: `Crafted & Engineered by Kevin Makwana` (tappable)
  - Line 2: `© 2026 Kevin Makwana · All Rights Reserved · Private Atelier Edition`
- **Tappable Colophon Bottom Sheet ("About This Atelier"):** Tapping `Kevin Makwana` opens a refined boutique sheet highlighting:
  - *Kapaat · Private Release v1.0*
  - *On-Device Vision Studio (Zero-Cloud Privacy)*
  - *Mumbai Climate & OKLCH Color-Science Engine*
  - *Designed & Engineered from scratch by Kevin Makwana · Mumbai, India*
- **Share Card Watermark:** Exported WhatsApp Flat-Lay PNG posters must include a subtle bottom serif stamp: `CURATED ON Kapaat · BY KEVIN MAKWANA`.

---

## 5. Mandatory Inline Code Documentation Rules
Because `CLAUDE.md` is the only Markdown doc, the codebase itself MUST be self-documenting:
1. **File Header Comment:** Every `.ts` and `.tsx` file begins with a 2–4 line block comment stating the module's role and dependencies.
2. **TSDoc on Every Export:** Every exported function, React component, custom hook, Web Worker message handler, and domain type MUST include TSDoc with:
   - Clear plain-English summary of WHAT it does and WHY it exists.
   - `@param` for every parameter and `@returns` for return values.
   - `@remarks` documenting non-obvious ML thresholds, OKLCH color math, Mumbai weather rules, or browser workarounds.
3. **Inline Why-Comments:** Briefly comment tricky blocks (Canvas pixel loops, IndexedDB transactions, Web Worker fallbacks, RLS policies).

---

## 6. Master Roadmap (Milestones 1–7)

### [x] Milestone 1 — Bootstrap, Quiet Luxury Design System & Mobile Shell
- Initialize Vite + React 19 + TypeScript (strict) + Tailwind CSS + `vite-plugin-pwa` + Vitest.
- Configure fonts (`Cormorant Garamond`, `Plus Jakarta Sans`, `Noto Sans Devanagari`), Quiet Luxury color tokens, and subtle 2% paper-grain overlay.
- Build thumb-friendly mobile PWA shell with 5-tab bottom dock (`Today`, `Closet`, `Studio`, `Trips`, `Profile`) and clean editorial empty states.
- Build the persistent **Kevin Makwana Copyright Footer** and tappable **About This Atelier** Colophon bottom sheet.
- **Gate:** `npx tsc --noEmit` and `npm run build` pass cleanly.

### [x] Milestone 2 — Supabase SQL Schema, Invite-Only Auth & Storage Guardrails
- Write `supabase/migrations/001_init.sql` with 6 normalized tables (`profiles`, `garments`, `outfits`, `outfit_items`, `wear_logs`, `trips`), indexes, and strict Row Level Security (RLS) so users only access their own data.
- Enforce **Invite-Only Gate** (invite code / 7-user email allowlist check via Postgres trigger/policy) so strangers cannot consume storage.
- Configure `garments` Storage bucket policy enforcing max file size `300 KB` and MIME type `image/webp` only.
- Build typed Supabase client, `.env.example`, and luxury 3-step onboarding (Invite Code -> Name/Nickname -> Preferred Language & Tone).
- **Gate:** `npx tsc --noEmit` and `npm run build` pass; SQL migration is valid and documented.

### [x] Milestone 3 — On-Device ML Cutout & Color Studio (Web Worker)
- Build dedicated Web Worker (`src/workers/mlStudio.worker.ts`) using `@huggingface/transformers` v4.3+ with WebGPU detection and automatic WASM fallback.
- Implement `briaai/RMBG-1.4` (quantized) background removal with `Xenova/modnet` fallback on memory-constrained phones.
- Implement `TinyCLIP` zero-shot classifier pre-loaded with Indian + Western garment labels.
- Build `src/lib/colorDna.ts` (Canvas K-Means sampling non-transparent pixels -> OKLCH dominant & accent hex via `culori`), auto-crop + micro-contrast polish, and dual WebP encoder (~80 KB cutout + ~15 KB thumbnail).
- Build `src/lib/imageCache.ts` (IndexedDB binary blob cache) and batch gallery import queue UI with 1-tap category/fabric/color confirmation.
- **Gate:** `npx tsc --noEmit`, `npm run build`, and Vitest tests for color extraction/auto-crop math pass.

### [x] Milestone 4 — Editorial Closet, Laundry Basket & JSON Backup
- Build lookbook masonry grid rendering cached WebP cutouts on Ivory cards with soft linen contact shadows.
- Add instant filter chips (Indian / Western / Footwear / Fabric Weight / Color Family / Clean vs. In Wash).
- Build garment detail bottom sheet to edit category, fabric (`cotton`, `linen`, `silk`, `denim`, `synthetic`, `wool`), occasion tags, optional ₹ purchase price, and delete garment (cleans up DB + Storage + IndexedDB).
- Implement **Laundry Basket ("In Wash")** toggle per garment and bulk **"Laundry Done"** reset button.
- Add 1-tap **Closet JSON Backup** export in Profile.
- **Gate:** `npx tsc --noEmit` and `npm run build` pass.

### [x] Milestone 5 — Mumbai Weather & Deterministic Stylist Brain
- Build keyless **Open-Meteo** service (`src/lib/weather.ts`) fetching Mumbai live temperature, relative humidity, rain probability, and 14-day city forecasts (with localStorage TTL cache).
- Build `src/lib/stylistEngine.ts` (pure TypeScript graph & scoring engine, under 20 ms runtime):
  - `culori` OKLCH color harmony scoring (monochrome, complementary, earth-tone, neutral-anchor).
  - **Mumbai Monsoon Guard** & **Humidity + AC Layering** heuristics.
  - Freshness boost (prioritizes unworn items, penalizes items worn in last 4 days, excludes "In Wash").
  - **"Style This Piece"** lock mode generating top 3 outfits anchored around one chosen garment.
- Build the **Morning 10-Second Concierge** on the `Today` tab (personalized greeting, live weather pill, full-bleed Editorial Look Card, **"Wear This"** logger, haptic **"Shuffle"**).
- Write comprehensive Vitest unit tests covering Monsoon Guard, OKLCH harmony, Laundry exclusion, and Piece Lock.
- **Gate:** `npx tsc --noEmit`, `npm run build`, and `npm test` pass 100%.

### [x] Milestone 6 — Multilingual Concierge, Psychology Hooks, Pan-India Trips & Flat-Lay Export
- Build `src/lib/hinglishParser.ts` (zero-API fuzzy intent/slot parser for English, Devanagari Hindi, and Romanized Hinglish + localized quick-chips) and `src/hooks/useVoiceConcierge.ts` (Web Speech API `en-IN` / `hi-IN`).
- Build `src/lib/stylistCopy.ts` generating 3-tone contextual stylist notes reading weather, color contrast, and days-since-worn.
- Build **Pan-India Trip Capsule Packer** (`Trips` tab): city selector (Jaipur, Goa, Udaipur, Manali, Delhi, Bengaluru, custom), Open-Meteo trip forecast, minimal-piece/max-outfit capsule solver, and interactive packing checklist.
- Build retention & psychology hooks:
  - **"Dust-Off" Forgotten Gem Nudge** (spots items untouched for 30+ days with 2 styling ideas).
  - **"Repeat Guard"** social group tags (*College Gang, Office, Family, Date*) warning before repeating an outfit with the same group.
  - **Closet Analytics:** Interactive Color DNA swatch wheel + ₹ Cost-Per-Wear leaderboard.
- Build `src/lib/flatLayExporter.ts` (HTML5 Canvas magazine flat-lay PNG generator with color swatches, date stamp, and `CURATED ON Kapaat · BY KEVIN MAKWANA` serif watermark for WhatsApp sharing).
- Write Vitest unit tests for Hinglish intent parsing and Trip Capsule solver.
- **Gate:** `npx tsc --noEmit`, `npm run build`, and `npm test` pass 100%.

### [x] Milestone 7 — Hardening, Keep-Alive & Production Launch
- Build hidden **Admin Storage Health Meter** (accessible via secret tap sequence in Colophon or admin email flag) showing live `MB used / 1,000 MB` and item counts per user.
- Add `.github/workflows/supabase-keepalive.yml` (free GitHub Actions cron running every 4 days to prevent 7-day Supabase free-tier auto-pause).
- Add graceful offline banner, mobile error boundary, PWA icons/splash metadata, and `vercel.json` SPA rewrites.
- Run final code audit verifying TSDoc coverage across all exported modules and zero TypeScript/build warnings.
- **Gate:** `npx tsc --noEmit`, `npm run build`, and `npm test` pass 100% with all 7 milestones checked `[x]` in `CLAUDE.md`.

---

## 7. Execution & Verification Protocol
- Work strictly **one milestone at a time in order (1 -> 7)**.
- Never jump ahead or silently skip features inside a milestone.
- At the end of EVERY milestone:
  1. Run `npx tsc --noEmit`, `npm run build`, and `npm test` (once tests exist). Fix all errors before moving on.
  2. Mark the completed milestone `[x]` in `CLAUDE.md`.
  3. Create a clean git commit (`feat(mX): <concise summary>`).
  4. Print a brief Milestone Handoff Summary listing created/modified files, verification results, and any `.env` or Supabase dashboard steps needed from Kevin.