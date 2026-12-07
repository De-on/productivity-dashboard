# Implementation Prompts — Spuds Portal backlog

Copy-paste any block into a session. All assume: preserve every existing user-facing
feature, keep cost under ~$5/mo, never ship secrets to the browser, and run
`npm run build` to confirm it passes after the change.

---

## 🚨 Fix first (correctness / data-loss / security)

**1. Stop cross-device clobber (whole-state last-write-wins).**
> Two open devices editing different slices currently overwrite each other because every
> save PUTs the full state and `data.js` upserts the whole row. Implement a merge so
> disjoint edits don't clobber. Start with the cheap client-side fix: on the focus/load
> pull in `src/App.jsx`, deep-merge the day-keyed maps (`nutrition`, `water`,
> `finance.log`, `fitness.log`) by key-union and merge per-day arrays by entry `id`,
> keeping last-write-wins only for scalar slices (`settings`, `profile`). Then (optional,
> bigger) add a server-side patch-merge path in `netlify/functions/data.js` that accepts
> only changed slices. Keep the single-row model. Preserve all features.

**2. Don't seed demo data into the real cloud in production.**
> The demo-seed effect in `src/App.jsx` gates only on `loaded`, so production installs
> persist ~45–60 days of fake data into Supabase. Make demo data ephemeral: seed only in
> PREVIEW (`import.meta.env.DEV`, where pushRemote is already skipped) AND skip auto-seed
> when the cloud row already existed (`remote.data` non-null on load). Keep the "looks
> alive" demo in local preview. Don't break the `demoSeeded`/`fitnessSeeded` guards.

**3. Harden the passcode gate.**
> All functions gate on one shared passcode compared with plain `!==`, no rate limiting,
> while holding the Supabase service-role key. Keep the shared-passcode model but: use a
> constant-time compare (`crypto.timingSafeEqual` on equal-length buffers) in `data.js`,
> `finance-sheet.js`, `google-calendar.js`; add light per-request brute-force friction
> (small per-IP delay or a Netlify edge rule on `/api/*`); and document that the passcode
> should be long/high-entropy. No feature change.

**4. Fix the service worker pinning a stale app shell on deploy.**
> `public/sw.js` serves the navigation/app shell cache-first with a fixed cache name, so
> returning PWA users can be stuck on an old `index.html` referencing missing hashed
> bundles. Switch navigations (HTML document requests) to network-first (or
> stale-while-revalidate), keep cache-first only for hashed static assets, and bump/derive
> the cache name so `activate` actually prunes. Keep offline + installability working.

**5. Bound the cloud history so the row stops growing forever.**
> `pruneDays` only trims the localStorage cache; `pushRemote` PUTs the full untrimmed
> state, so the Supabase row grows unbounded. Apply a generous multi-year trim
> (e.g. last 730 days) to the day-keyed maps inside `pushRemote` in `src/lib/cloudStore.js`
> so the cloud copy stops growing, while keeping everything the annual/net-worth views
> show. This is a (large) history-retention trim — use 730 days unless told otherwise.

---

## ⚡ Quick wins (cheap, pure, high ROI)

**6. Delete the dead `ops` slice end-to-end.**
> The `ops` slice (`DEFAULT_OPS`/`seedOps`) is seeded, stored, and synced but read by
> nothing (its only consumer `Actionables.jsx` is never mounted). Remove `ops` from the
> import, `normalizeState`, initial `useState`, the destructure, and the fresh-cloud seed
> object in `src/App.jsx`, and delete `src/data/opsDemo.js`. `normalizeState` backfills
> missing keys, so older saved states just stop carrying `ops`. Zero user-facing change.

**7. Add a conditional GET so phone focus-pulls don't re-download the whole blob.**
> The client pulls on every focus/visibilitychange and only uses the result if `updatedAt`
> changed, but `data.js` always returns the full state. Add `GET /api/data?since=<updatedAt>`:
> in `data.js` first `select('updated_at')`; if it equals the client value, return
> `{ unchanged: true }` without selecting `state`; only return full state when timestamps
> differ. Thread the last-known `updatedAt` through `fetchRemote` in `src/lib/cloudStore.js`
> and the pull effect in `src/App.jsx`. Identical behaviour, big egress savings.

**8. Delete the three confirmed-dead components.**
> Delete `src/components/Actionables.jsx`, `src/components/Nav.jsx`, and
> `src/components/board/KanbanColumns.jsx` (all unreachable; PortalNav/KanbanBoard are
> live), and remove the `Actionables` import in `src/App.jsx`. ~450 unreachable lines gone,
> no behavioural change. (Do alongside the `ops` removal.)

**9. Memoize the per-render scans.**
> A single water +/- tap re-runs heavy aggregations because every setter returns a new
> top-level ref. Hoist one stable `const todayKey = localDateKey()` in `src/App.jsx` and
> pass it down. Wrap derived work in `useMemo` in `Home.jsx`, `DailyView.jsx`,
> `finance/FinancePeriod.jsx`, `finance/FinanceAnnual.jsx`, and
> `health/ProgressCalendar.jsx` (build a `{dateKey->detail}` map for the calendar with O(1)
> hover lookups). Optionally `React.memo` the heavy views. Output must stay byte-identical.

**10. Fix the broken FX-rate button.**
> `fetchRate` in `src/lib/finance.js` calls `exchangerate.host/convert`, which now requires
> a key and silently returns null, so the ↻ button in `src/components/Finance.jsx` no-ops.
> Switch to the keyless `frankfurter.app` (`/latest?from=SGD&to=<CUR>`, read `data.rates`),
> and surface a "rate fetch failed — enter manually" message when it returns null. No
> ongoing cost.

**11. Cap task/note text length centrally.**
> Task quick-add and edit store raw strings, bypassing `validate.js`, so a long paste
> inflates the synced row. Apply `cleanText(text, 200)` and `cleanText(note, 1000)` in
> `addItem`, `saveTaskEdit`, and `patchTask` in `src/App.jsx`, mirroring the finance path.
> No user-facing change.

---

## 🐛 Bugs

**12. Make recurring payments consistent across all finance views.**
> Recurring spend is added to the monthly total but not weekly, and never to `byCat`, so
> the budget bar, donut, and category legend on the same screen contradict each other.
> In `src/components/finance/FinancePeriod.jsx` and `finance/FinanceAnnual.jsx`, fold
> recurring into `byCat` as a synthetic prorated per-category amount (weekly =
> `recurringMo*7/30`, monthly = `recurringMo`, annual = `recurringMo*12`) and apply it to
> weekly too, so totals, donut, legend, and budget bar all agree. Pick one consistent model.

**13. Resolve the recurring double-count / export gap in Budget.**
> `FinanceGoals` computes `actualSavedYtd = earned − (spent + recurringMo*monthsElapsed)`,
> assuming recurring is never in the log — but if the user also logs the real expense it's
> double-counted, and since recurring is never written to the log, CSV/Sheets exports
> exclude it. Pick ONE model and apply it everywhere: either treat recurring as
> forecast-only (exclude from "actual" spent, label bars "logged spend") or auto-materialize
> recurring into the log on its `dayOfMonth`. Coordinate with prompt #12.

**14. Fix the water-goal default drift.**
> `WATER.optimal` is 2000, but `Profile.jsx` initialises and saves the water field with
> `|| 2500` while passing `|| 2000` down, so unsaved users see 2500 in the form but are
> graded against 2000. Use `profile?.waterGoal ?? WATER.optimal` consistently in
> `src/components/health/Profile.jsx` (initial state, `save()`, and the props passed to
> HealthSummary/ProgressCalendar). Trivial consistency fix.

**15. Snapshot daily targets so changing goals doesn't rewrite history.**
> `ProgressCalendar` and `HealthSummary` grade every past day against the *current*
> `profile.targets`, so switching goal (e.g. maintain→lose) retroactively flips old green
> days red. When food is first logged for a day, snapshot that day's targets onto the
> nutrition slice (`nutrition[day].calTarget`, sugar limit, water goal), and have the
> calendar/summary prefer the per-day snapshot, falling back to current limits when absent.
> Tiny storage cost; keeps history honest.

---

## ✨ Feature suggestions

**16. Make the Net Worth tab real (or hide it).**
> `FinanceNetWorth.jsx` renders hardcoded module-level constants — same numbers for
> everyone, nothing editable. Either (a) store `assets`/`liabilities`/age-goals in the
> `finance` slice and pass `setFinanceConfig` so the user can add/edit/delete rows
> (a real feature), or (b) until then hide the `fin-networth` nav entry / show a clear
> "coming soon" state. Tell me which; default to (a).

**17. Show net calories (eaten − burned) on Home.**
> Home's calorie ring shows "eaten of target / left today" and ignores exercise, even
> though `fitToday` is already loaded there. In `src/components/Home.jsx` compute
> `burned = sum(fitToday.exercises.kcal)` and surface net under the ring (e.g.
> "net {eaten−burned} · {burned} burned"), matching the meal-log summary. Pure add.

**18. Add an in-app editor for stretch routines.**
> `Fitness.jsx` says "swap these for your own links" but `STRETCHES` is hardcoded with
> YouTube *search* links. Add an editable list stored in `profile.stretches` (falling back
> to `STRETCHES` when unset) with a minimal "Edit routine" affordance to paste a real URL +
> rename. Stored in the JSONB (no backend cost). If not building it, just fix the copy.

**19. Add fast-entry accelerators to the expense form.**
> The add-expense form in `src/components/Finance.jsx` keeps flow/category/method for repeat
> entry but lacks accelerators. Add a "repeat last entry" action on day-log rows, a
> quick-amount chip row (last few distinct amounts for the selected category), and a "make
> recurring" action that prefills the Annual recurring form. All client-side, reading
> existing state. Pure feature-add.

---

## 🧹 Code health

**20. Consolidate duplicated micro-components into `ui.jsx`.**
> `Stat`, `Seg`, `NavBtn`/`navBtn`, and single-fill `Bar` are reimplemented across
> `finance/FinancePeriod.jsx`, `FinanceAnnual.jsx`, `FinanceGoals.jsx`, `FinanceNetWorth.jsx`,
> `health/Fitness.jsx`, and `health/HealthSummary.jsx`. Add parametrised versions to
> `src/components/ui/ui.jsx` (Stat with `size`/`weight`/`letterSpacing`/`sub`; one `Seg`;
> one `NavBtn`; one `Bar`) and import across the files, passing only differing props so
> render stays pixel-identical. Exclude the FinanceGoals 50/30/20 three-segment bar. Pure refactor.

**21. Fix homeBuddy's dead spend reactions + hour mismatch.**
> `homeBuddy` keys spend lines off `spentBenchmark` (default 200) which Home never passes,
> and uses `early = hour < 13` while the greeting uses `< 12`. In `src/components/Home.jsx`,
> pass a real per-user benchmark (`spentMonth/30` is already computed) into `homeBuddy`, and
> align the early-hour cutoff with the greeting. Feature-neutral polish.

**22. Prevent profile edits being lost on navigation.**
> Profile fields live in local state and persist only via the explicit `save()`, so typing a
> value then switching tabs discards it silently. In `src/components/health/Profile.jsx` add
> debounced autosave on valid change (the cloud write is already debounced) OR a persistent
> "unsaved changes" hint. Feature-neutral UX hardening.
