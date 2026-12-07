// Cloud sync + passcode for the personal dashboard.
//   - Passcode is held in sessionStorage and sent as the x-app-passcode header.
//   - State lives in Supabase, reached only through the Netlify functions
//     (/api/data) — the browser never holds Supabase keys.
//   - A localStorage cache mirrors the last state so the app loads instantly and
//     keeps working offline; writes go to cache immediately and to the cloud
//     (last-write-wins across devices, reconciled by updatedAt).

const PASS_KEY = "pd-pass";
const CACHE_KEY = "personal-dashboard-v1";

export class AuthError extends Error {}

export const getPasscode = () => sessionStorage.getItem(PASS_KEY) || "";
export const setPasscode = (p) => sessionStorage.setItem(PASS_KEY, p);
export const clearPasscode = () => sessionStorage.removeItem(PASS_KEY);

const headers = () => ({ "Content-Type": "application/json", "x-app-passcode": getPasscode() });

async function parse(res) {
  if (res.status === 401) throw new AuthError("Wrong passcode");
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (HTTP ${res.status})`);
  return data;
}

// ── local cache ────────────────────────────────────────────────
// Keep the localStorage cache small on phones: day-keyed slices (nutrition,
// water) are trimmed to the most recent N days here. The FULL history still
// lives in Supabase (pushRemote sends the untrimmed state), so nothing is lost
// in the cloud — only the offline cache is bounded.
const CACHE_DAY_LIMIT = 120;   // localStorage cache: ~4 months
const CLOUD_DAY_LIMIT = 730;   // Supabase row: ~2 years (bounds unbounded growth)
function pruneDays(map, limit = CACHE_DAY_LIMIT) {
  if (!map || typeof map !== "object") return map;
  const keys = Object.keys(map);
  if (keys.length <= limit) return map;
  const recent = keys.sort().slice(-limit); // YYYY-MM-DD sorts chronologically
  const out = {};
  for (const k of recent) out[k] = map[k];
  return out;
}
// Trim the day-keyed slices of a full state to a horizon (cache vs cloud differ).
function trimState(state, limit) {
  return {
    ...state,
    nutrition: pruneDays(state.nutrition, limit),
    water: pruneDays(state.water, limit),
    waterTravel: pruneDays(state.waterTravel, limit),
    finance: state.finance ? { ...state.finance, log: pruneDays(state.finance.log, limit) } : state.finance,
    fitness: state.fitness ? { ...state.fitness, log: pruneDays(state.fitness.log, limit) } : state.fitness,
  };
}

export function readCache() {
  try { return JSON.parse(localStorage.getItem(CACHE_KEY)); } catch { return null; }
}
export function writeCache(state) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(trimState(state, CACHE_DAY_LIMIT)));
  } catch { /* quota */ }
}

// ── remote (via Netlify function → Supabase) ───────────────────
// Conditional GET: pass the last-known updatedAt; the server returns
// { unchanged:true } without the (large) state blob when nothing changed.
export async function fetchRemote(since) {
  const url = since ? `/api/data?since=${encodeURIComponent(since)}` : "/api/data";
  const d = await parse(await fetch(url, { headers: headers() }));
  if (d.unchanged) return { unchanged: true, updatedAt: since ?? null };
  return { state: d.state ?? null, updatedAt: d.updatedAt ?? null };
}
export async function pushRemote(state) {
  // Bound the cloud copy to a multi-year horizon so the single row can't grow
  // without end (the cache is bounded tighter in writeCache).
  const body = JSON.stringify({ state: trimState(state, CLOUD_DAY_LIMIT) });
  const d = await parse(await fetch("/api/data", { method: "PUT", headers: headers(), body }));
  return d.updatedAt ?? null;
}

// Validate the passcode by making one authenticated request.
export async function verifyPasscode() {
  await fetchRemote();
  return true;
}

// ── google calendar (read-only pull) ───────────────────────────
export async function fetchCalendar() {
  const d = await parse(await fetch("/api/calendar", { headers: headers() }));
  return { events: d.events ?? [], timeZone: d.timeZone ?? null };
}

// ── finance → google sheets (upsert) ───────────────────────────
// Sends every row; the server adds new IDs and updates changed rows in place.
// opts can carry { sheetId, header } to target a different sheet (e.g. travel).
export async function syncSheet(rows, opts = {}) {
  return parse(await fetch("/api/finance-sheet", { method: "POST", headers: headers(), body: JSON.stringify({ rows, ...opts }) }));
}

// ── assistant ──────────────────────────────────────────────────
export async function assistantChat(messages, tasksContext, today) {
  return parse(await fetch("/api/assistant", { method: "POST", headers: headers(), body: JSON.stringify({ messages, tasksContext, today }) }));
}
