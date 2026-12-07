# My Dashboard — project context for Claude Code

A personal productivity dashboard (React + Vite), mobile-friendly, deployed to **Netlify**
with **Supabase** for cross-device data sync. Dark-orange theme, inline styles, cat flavour.
Forked from the work "Ops Tracker"; the local Express server was replaced with Netlify
serverless functions, and a passcode + cloud sync were added.

## Run

- `npm install` then `npm run build` — production build to `dist/`.
- `npm run dev` — Vite only (frontend); the `/api/*` functions are NOT served, so you
  can't pass the passcode gate. For the full app locally use `netlify dev` (needs
  `netlify-cli` + a local `.env`). See `SETUP.md`.

## Architecture

- `src/App.jsx` — state `{ data, changelog, settings }`, passcode gating (`authed`),
  cloud load/save, `mutate()`, all mutations, view routing, shared edit modals.
  - Load: cache-first (`readCache`) then reconcile with the cloud (`fetchRemote`).
  - Save: `writeCache` immediately + debounced `pushRemote` (600ms).
  - Cross-device: pulls remote on `focus`/`visibilitychange` (last-write-wins via
    `remoteUpdatedAt`). `skipSave` guards echo-saves after a programmatic setState.
- `src/lib/cloudStore.js` — passcode helpers (sessionStorage `pd-pass`), localStorage
  cache (`personal-dashboard-v1`), `fetchRemote`/`pushRemote` (→ `/api/data`),
  `assistantChat` (→ `/api/assistant`), `AuthError`. All requests send the
  `x-app-passcode` header.
- `src/components/PasscodeGate.jsx` — lock screen; verifies the passcode with one request.
- `src/components/` — `KanbanBoard` (board), `Planner` (Daily calendar + Weekly drag grid
  + pool), `board/BoardView` (+`GroupedList`), `Assistant` (Claude chat), `Settings`
  (colour editing), `Overview`, `ChangeLog` (per-entry delete), `Header` (clock + sync
  status + 🔒 lock), `Nav`, `StatusPill`, `modals/`, `ui/ui.jsx`.
- `src/components/ui/ui.jsx` — `useNow`, `inputStyle`, `DragHandle`, **`useIsMobile`**
  (matchMedia ≤640px). `isMobile` is threaded into `KanbanBoard` and `Planner` for
  horizontal-scroll layouts, and into `Header`/`App` for sizing/padding.
- `src/constants.js` — `THEME`, `STATUS`, `STAGES`, `BOARD`, `DEFAULT_SETTINGS`, etc.

## Serverless functions (`netlify/functions/`)

- `data.js` — GET/PUT the single `app_state` row in Supabase using the SERVICE ROLE key
  (server-side only). Passcode-gated via `x-app-passcode` vs `APP_PASSCODE`.
- `assistant.js` — `POST`; Anthropic proxy (`@anthropic-ai/sdk`, `claude-opus-4-8`).
  Cached system prompt + uncached task-snapshot system block; passcode-gated.
- Routing/redirects in `netlify.toml`: `/api/data` and `/api/assistant` → functions, plus
  an SPA fallback.

## Env vars (Netlify, or local `.env`)

`APP_PASSCODE`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ANTHROPIC_API_KEY`,
`ANTHROPIC_MODEL` (optional). Never expose the Supabase service key or Anthropic key to the
browser — they live only in the functions.

## Conventions

- Inline styles; deps are react/react-dom/vite + `@supabase/supabase-js` +
  `@anthropic-ai/sdk` (the last two are used by the functions).
- Every data mutation goes through `mutate()` and appends a changelog entry; `mutate()`
  preserves the `settings` slice (`return { ...prev, ... }`).
- Drag-and-drop is desktop-only (HTML5 DnD); ensure tap fallbacks stay working on mobile.

## Supabase schema

```sql
create table if not exists app_state (
  id text primary key, state jsonb not null, updated_at timestamptz not null default now()
);
alter table app_state enable row level security; -- service role only
```

## Not built (deferred)

Google Calendar sync — would be a third function (OAuth + token in Supabase, redirect URI
= live Netlify URL). See `SETUP.md` → "Add Google Calendar later".
