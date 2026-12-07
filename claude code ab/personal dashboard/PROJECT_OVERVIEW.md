# Spuds Portal — Project Overview

A personal, mobile-first life-ops dashboard (PWA) that bundles tasks, finance, and
health into one themed app. Built as a learning prototype toward a larger SME
AI-ops/CRM product. Optimised to run at **under ~$5/month** total.

---

## 1. Purpose

- **One private hub** for the user's day-to-day life: tasks/planning, money, food,
  fitness, and calendar — instead of juggling separate apps.
- **Phone-first**, installable as an app, works offline.
- **Cheap to run**: free/near-free tiers (Netlify + Supabase), AI used sparingly.
- **Personalised + playful**: per-section themes, a cat mascot, and deterministic
  "AI buddy" reactions (no API tokens spent).
- Long-term aim: prove the patterns (agentic assistance, approval-gated edits,
  structured data) for a future small-business operations platform.

---

## 2. Tech stack

- **Frontend**: React 18 + Vite 5, single-page app, **inline styles only** (no CSS
  framework), emoji/SVG visuals (no chart library — keeps the bundle small).
- **Hosting**: Netlify (static build + serverless functions).
- **Database**: Supabase (Postgres) — a **single JSONB row** holds the whole app state.
- **AI (dormant)**: Anthropic Claude via a serverless proxy (Sonnet by default).
- **Integrations**: Google Calendar (read-only) + Google Sheets (write) via one
  Google **service account** (JWT auth, no extra deps).
- **PWA**: hand-written manifest + service worker + icon (no plugin).
- Bundle ≈ **100 KB gzipped**; ~50 source files, ~7,000 lines.

---

## 3. How it works (high level)

- The app is a **client-heavy SPA**. Almost all logic runs in the browser.
- **All app data is one JavaScript object** held in React state in `src/App.jsx`,
  mirrored to:
  - **localStorage** (instant load + offline), trimmed to recent history.
  - **Supabase** (source of truth across devices), via Netlify functions.
- **Serverless functions** are thin, secure proxies — the browser never holds
  database/API secrets; every request carries a shared **passcode** header.
- **Routing** is a simple in-state `view` string → "portals" and "tabs" (no router lib).

### Load / save / sync flow
- **Load**: read localStorage cache first (instant) → then reconcile with Supabase
  (`/api/data` GET). Cloud wins if newer.
- **Save**: write cache immediately → **debounced 600ms** push of the full state to
  Supabase (`/api/data` PUT). Skipped in local preview.
- **Cross-device**: re-pull on window `focus`/`visibilitychange`; **last-write-wins**
  by row timestamp. (Known limitation — see §11.)
- **Preview mode**: running `npm run dev` (`import.meta.env.DEV`) **bypasses the
  passcode + cloud** and runs purely off cache, so the UI can be previewed locally.

---

## 4. App structure — portals & tabs

The app is organised into **portals** (top-level sections), each with its own accent
colour and font. **Home** is a hub that launches the others; inside a portal the nav
shows only that portal's tabs + a Home button.

- **🏠 Home** (hub, orange)
  - Greeting + a deterministic **buddy line** (reacts to schedule/calories/spend/water)
  - Snapshot cards: **calorie ring**, **water** (drop shapes + snark), **finance**
    (spent today / month), **fitness** (stretch ticks + workout yay/ney)
  - **Today's schedule** (reuses the Daily planner)
  - Portal launcher buttons (Finance / Dashboard / Health)

- **😼 Finance** (amber-gold, Space Grotesk font)
  - **Day-to-day**: hero balance card, add expense/income (travel mode = foreign
    amount + currency + FX rate + dual local/SGT time), per-day log, tap-to-edit,
    genz "vibe" reactions on pricey entries, daily-budget warning
  - **Weekly / Monthly**: one consolidated card (range + arrows + totals + chart);
    weekly = day-by-day **stacked bar chart**, monthly = interactive **donut**;
    category legend, budget bar + over-warning, non-AI **smart summary**
  - **Annual**: 12-month bars, year totals vs budget, top categories, **recurring
    payments** management (counted in monthly + annual)
  - **Budget**: savings-first goals (income, savings-rate %, emergency fund, monthly
    budget), 50/30/20 guide, **personalised suggestions** (non-AI) + tips
  - **Net Worth**: placeholder with sample assets/liabilities/allocation/goals-by-age
  - **Settings**: categories, payment methods, **editable category colours**,
    CSV export, Google Sheets sync

- **🗂️ Dashboard** (orange) — the original productivity tracker
  - **Board** (Kanban), **Planner** (daily calendar + weekly grid + task pool),
    **Task List** (grouped), **Assistant** (Claude chat — old path), **Overview**,
    **Change Log**, **Settings** (colours + light/dark toggle)

- **💀 Health** (green, Nunito font)
  - **Food log**: Singapore-style meal log — Calories / Sugar / Sodium vs **editable
    daily limits**, meals grouped by **time-of-day slot**, water (ml), daily summary
    (incl. burned/net + stretches)
  - **Fitness**: workout log with **MET-based calories burned**, common-exercise list,
    **stretch routine** (YouTube-thumbnail tiles + done checkmarks), AI recommender
    (dormant)
  - **Profile & goals**: body stats (age/sex/ethnicity/country/height/weight/activity/
    goal/water-goal) → **Mifflin-St Jeor** targets (calories + macros + sugar + sodium);
    weekly/monthly **summary**; **progress calendar** (each day colour-coded; hover =
    rich card; tap = open that day's log)

---

## 5. Data model (the one state object)

`state = {`
- `data` — Kanban tasks (companies → sections → items)
- `changelog` — audit log of task mutations (capped at 500)
- `settings` — board colours, panel, **theme** (`"dark"|"light"`)
- `ops` — *legacy/unused demo blob (slated for removal)*
- `profile` — body stats + computed `targets` + `waterGoal`
- `nutrition` — day-keyed `{ "YYYY-MM-DD": { items:[{id,name,kcal,sugar,sodium,slot}] } }`
- `water` — day-keyed `{ "YYYY-MM-DD": millilitres }`
- `finance` — `{ log: {day:[entries]}, categories, categoryColors, methods, recurring[], travel, goals }`
- `fitness` — `{ log: { "YYYY-MM-DD": { exercises:[{id,name,minutes,kcal}], stretchesDone:[ids] } } }`
- `demoSeeded`, `fitnessSeeded` — one-time demo-seed guards

`}`

- **Day-keyed maps** are the growth driver; the **local cache is trimmed to 120 days**
  (cloud currently keeps everything — see §11).
- `normalizeState()` on load **backfills any missing slice** with safe defaults, so new
  features never drop old data.

---

## 6. Backend (Netlify serverless functions)

All are **passcode-gated** (`x-app-passcode` header vs `APP_PASSCODE`) and hold the
secrets server-side only.

- **`data.js`** — GET/PUT the single Supabase `app_state` row (uses the **service-role**
  key). The whole state goes in/out.
- **`assistant.js`** — Anthropic proxy for the (older) chat assistant; cached system
  prompt + task snapshot.
- **`google-calendar.js`** — read-only pull of **multiple** Google Calendars (one
  service account, comma-separated `GOOGLE_CALENDAR_ID`); merges + de-duplicates;
  never writes back.
- **`finance-sheet.js`** — **upsert** finance rows into a Google Sheet (adds new rows,
  updates changed ones by ID, skips unchanged); one-way push.

Routing in `netlify.toml`: `/api/data`, `/api/assistant`, `/api/calendar`,
`/api/finance-sheet` → functions, plus SPA fallback.

---

## 7. AI design (built, dormant until a key is added)

- **One API call per action — no chat, no streaming, no retries.** All context
  (tasks, calendar, profile) is injected into a **single message**; Claude returns
  **structured JSON only**; the app renders an **approve/edit/reject** preview before
  saving anything. Parse failure → show error (dead end by design).
- System prompts + schemas live in **`src/constants/prompts.js`** (scheduler, receipt
  scan, food photo) — separate from logic, easy to edit.
- **Cost**: ≈ **2–3¢** per "fill my week" schedule call; ≈ **1–2¢** per receipt/food
  photo (Sonnet). Comfortably under the $5/mo cap.
- Dormant features: AI scheduler, **receipt scan + translation**, **food-photo
  calories**, finance/stretch suggestions. Buttons exist but are disabled until the
  `ANTHROPIC_API_KEY` is set.

---

## 8. Security model

- Secrets (**Supabase service-role key, Anthropic key, Google service-account key**)
  live **only in Netlify env vars / functions** — never shipped to the browser or
  committed.
- Access gate: a single shared **passcode** (in `sessionStorage`, cleared on close).
  *Not bank-grade* — keep the URL private. (Hardening recommended — see §11.)
- **No SQL** anywhere → no SQL injection (Supabase client is parameterised; state is
  one JSONB blob).
- **Input hardening** (`src/lib/validate.js`): number inputs block `e`/`+`/`-`/negatives,
  text is length-capped + control-chars stripped, **CSV export guards against formula
  injection**. React escapes all output (no `dangerouslySetInnerHTML`).
- Calendar is **read-only**; food/receipt photos are never stored (only extracted
  numbers); planned receipt photos → Supabase Storage, auto-deleted after 30 days.

---

## 9. Theming & UX

- **Light/dark** toggle (Settings) drives CSS variables on `<html>` — recolours the
  whole app; orange/amber accents stay.
- **Per-portal identity**: Finance = amber + Space Grotesk; Health = green + Nunito;
  Dashboard/Home = orange + DM Mono. Each portal's header reads "Spuds Finance /
  Health / Dashboard".
- Mobile-tuned for a Samsung S23 Ultra (≥44px tap targets, single-column cards).
- **Deterministic "buddy"/vibe reactions** (`src/lib/vibes.js`) add personality with
  zero API cost (e.g. water over 5 L → "I'M DROWNING HERE 🌊💀").

---

## 10. Run / build / deploy

- `npm install`
- `npm run dev` — Vite only; **preview mode** (no backend, no passcode, cache-only).
- `npm run build` — production build to `dist/` (functions + cloud active).
- `npm run deploy` — Netlify deploy.
- **PWA install**: only on the deployed HTTPS site (dev skips the service worker) →
  open in mobile Chrome → "Install app / Add to Home screen" → runs standalone + offline.

### Env vars (Netlify)
- `APP_PASSCODE` — the access passcode
- `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` — database
- `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` (optional) — AI (when enabling)
- `GOOGLE_SERVICE_ACCOUNT_B64` — base64 of the service-account JSON
- `GOOGLE_CALENDAR_ID` — one or more calendar IDs (comma-separated)
- `GOOGLE_SHEET_ID` — target spreadsheet for finance sync

### Demo data
- On first load with empty slices, ~45–60 days of realistic sample data
  (`src/data/demoSeed.js`) populate finance/health/fitness so the app "looks alive."
  Seeds once (guarded), never touches tasks. Clear via **Settings → Data**.

---

## 11. Known limitations / improvement backlog (from full audit)

**Fix first (correctness / security):**
- **Cross-device clobber**: whole-state last-write-wins can overwrite another open
  device's edits to a different slice → needs per-slice / day-key merge.
- **Demo data persists to the real cloud** in production → gate to preview / a button.
- **Passcode** is brute-forceable (plain compare, no rate-limit) → harden.
- **Service worker** can pin a stale app shell on deploy → network-first for HTML.
- **Cloud history grows unbounded** (only the local cache is trimmed) → bound it.

**Cheap wins:** delete the dead `ops` slice + `Actionables.jsx`/`Nav.jsx`/
`KanbanColumns.jsx`; add a conditional GET (don't re-download the blob just to compare
a timestamp); memoize per-render scans; fix the FX-rate button (dead API).

**Known bugs:** recurring spend is inconsistent between weekly/monthly and excluded
from category breakdowns/exports; water-goal default drifts (2000 vs 2500); changing
goals retroactively recolours past calendar days.

**Feature gaps:** Net Worth tab is sample-only (not editable); Home calorie ring
ignores exercise; stretch links aren't editable in-app.

---

## 12. Key files

- `src/App.jsx` — state, sync, routing, all mutations, modals
- `src/constants.js` — theme, portals, finance/health/fitness config, water rules
- `src/constants/prompts.js` — AI system prompts + schemas (dormant)
- `src/lib/` — `cloudStore.js` (cache + cloud + passcode), `finance.js`, `vibes.js`,
  `validate.js`, `changelog.js`
- `src/components/` — `Home`, `Header`, `PortalNav`, `DailyView`, `finance/*`,
  `health/*`, `board/*`, `modals/*`, `ui/ui.jsx`
- `src/data/` — `initialData.js` (seed tasks), `demoSeed.js` (sample data)
- `netlify/functions/` — `data.js`, `assistant.js`, `google-calendar.js`,
  `finance-sheet.js`
- `public/` — `manifest.webmanifest`, `sw.js`, `icon.svg`
- Docs — `CLAUDE.md`, `README.md`, `SETUP.md`, this file
