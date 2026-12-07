# 🐱 Spuds Portal: personal life-ops dashboard

A private, phone-first app (installable PWA) for tasks, money and health. React + Vite on
**Netlify**, data synced across devices through **Supabase**, locked behind a passcode.
Built to run for under ~$5/month.

## Portals

### 🏠 Home
Greeting + buddy line, calorie ring, water, finance snapshot, today's schedule.
The fitness button shows one box per daily activity target (exercise / stretch / physio)
and its icon changes as you hit them: 🛋️ → 🚶 → 🏃 → 🏆.

### 😼 Finance
- **Day-to-day**: log expenses / income, receipt photos, tap to edit.
- **Weekly / Monthly**: stacked day bars or a donut. Tap a day or a category to see every
  entry behind it.
- **Annual**, **Investments**, **Net Worth**, **Files**, **Settings** (categories, colours,
  CSV export, Google Sheets sync).
- **Budget**: two bubbles. 💰 *Expected income* (usual monthly + a one-off figure for this
  month, with received-so-far). 💸 *Expected expenses* split into Food / Transport / Bills /
  Other, with "fill from my spending" (last 3 months + recurring).

### 💀 Health
- **Food log**: main card shows calories + protein. *View daily summary* shows everything:
  calories, protein, fibre, sugar, sodium, plus exercises / stretches / physio vs targets.
  Add food by hand or auto-fill from the food database.
- **Food database**: saved meals + ingredients. Ingredients can be per-grams (e.g. 80 kcal
  per 100 g → type 150 g); others per serving. Auto-fill copies the numbers, so editing a
  log entry never changes the preset.
- **Fitness**: today's plan (from your body scan + goal, tap to tick), workout log with
  km/h for walking/cycling and an *Other* option, stretches + physio by weekday.
  Workout burn = MET × your own BMR from the scan in force that day.
- **Progress**: weekly/monthly summary + a calendar. Seven categories: calories, water,
  protein, fibre, exercises, stretches, physio. **Good day = 6 of 7 hit, partial = 5.**
  Categories with a target of 0 are skipped.
- **Profile & goals**:
  - 🧬 **Body scans** (InBody etc.): attach photo/PDF (kept on that device only), type the
    numbers, review, confirm. Each scan has a *use from* date; *Recalculate past logs*
    re-scores workouts + day targets in its range. Auto-reading the scan is not built yet
    (needs the AI key + a scan-reader prompt).
  - Targets are **maintenance only**: BMR (scan reading, else 370 + 21.6 × lean mass) × 1.2.
    Goal (lose / maintain / recomp / gain) colours the targets and sets protein from lean mass.
  - 🎯 **Daily activity targets**: how many exercises / stretches / physio per day.

### 🗂️ Dashboard
Kanban board, planner, task list, assistant, overview, change log, settings.

## ✈️ Travel mode
Toggle in the header (top right). While on, the app turns blue, Finance → Day-to-day becomes
the trip screen (currency, split bills, PDF, trip sheet) and everything you log is tagged as
travel. With it off, Finance and Health show a **Normal / Travel only / Both** filter
(resets to Normal when you switch portal).

## Architecture
- **Frontend**: React 18 + Vite 5, inline styles, no router (view string in `src/App.jsx`).
- **State**: one object in `App.jsx`, cached in localStorage and saved to a single Supabase
  `app_state` row (debounced 600 ms). Other devices pull on focus and merge day-by-day.
  `normalizeState()` backfills new fields so older saves keep working.
- **Key libs**: `src/lib/travelLens.js` (travel filtering), `bodyComp.js` (scan → BMR,
  targets, burn, plan, easter eggs), `dayScore.js` (good-day scoring), `finance.js`.
- **Functions** (`netlify/functions/`): `data.js` (state GET/PUT), `assistant.js`,
  `google-calendar.js`, `finance-sheet.js`. All passcode-gated; secrets stay server-side.
- **Photos / files**: IndexedDB on the device (`src/lib/photoStore.js`), never synced.

## Run / deploy
- `npm install`
- `npm run dev`: local preview on port 5180. No passcode, no cloud, browser cache only.
- `npm test`: finance + sheet-sync tests.
- `npm run deploy`: builds and deploys **straight to production** on Netlify.
- Env vars (Netlify): `APP_PASSCODE`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`,
  `ANTHROPIC_API_KEY` (AI features stay off until set), `GOOGLE_SERVICE_ACCOUNT_B64`,
  `GOOGLE_CALENDAR_ID`, `GOOGLE_SHEET_ID`.

Full setup: [SETUP.md](SETUP.md). Deeper notes: [PROJECT_OVERVIEW.md](PROJECT_OVERVIEW.md).

## Updating on your phone
No reinstall needed. The service worker fetches the page fresh on each open, so a new
deploy shows up the next time you open the app (fully close and reopen it once if it
looks old).
