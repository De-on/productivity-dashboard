import { ownSpend } from "./finance.js";

// ✈️ Travel lens — one place that decides which data each screen sees.
//
// scope: "normal" (home life only) | "travel" (travel only) | "both" (combined)
//
// A record counts as travel when it has a `tripId` (trip expenses from the trip
// screen) or `travel: true` (food / workouts / quick expenses logged while travel
// mode was on). Water is a single number per day, so travel water lives in its
// own `waterTravel` map instead.
//
// These functions only build READ views — they never change stored data.

export const isTravelEntry = (e) => !!(e?.tripId || e?.travel);
const keep = (scope, e) => scope === "both" || (scope === "travel") === isTravelEntry(e);

// Finance: trip expenses are flattened into ordinary-looking entries (amount =
// MY share of a split bill) so the existing day/week/month/annual maths counts
// them normally. They're marked `_travel` so the UI shows ✈️ and blocks editing
// them from the normal screen (the real entry is edited in travel mode).
export function scopeFinance(finance, scope) {
  if (!finance) return finance;
  const log = {};
  for (const [day, list] of Object.entries(finance.log || {})) {
    const out = [];
    for (const e of list || []) {
      if (!keep(scope, e)) continue;
      if (!isTravelEntry(e)) { out.push(e); continue; }
      const { tripId, split, ...rest } = e;
      out.push({ ...rest, amountSgd: e.flow === "income" ? e.amountSgd : ownSpend(e), _travel: true });
    }
    if (out.length) log[day] = out;
  }
  return { ...finance, log };
}

export function scopeNutrition(nutrition = {}, scope) {
  if (scope === "both") return nutrition;
  const out = {};
  for (const [day, d] of Object.entries(nutrition)) out[day] = { ...d, items: (d.items || []).filter((it) => keep(scope, it)) };
  return out;
}

export function scopeWater(water = {}, waterTravel = {}, scope) {
  if (scope === "normal") return water;
  if (scope === "travel") return waterTravel;
  const out = { ...water };
  for (const [day, ml] of Object.entries(waterTravel)) out[day] = (out[day] || 0) + ml;
  return out;
}

// Workouts are tagged; the stretch checklist is a shared daily habit, so it's kept as-is.
export function scopeFitness(fitness, scope) {
  if (!fitness || scope === "both") return fitness;
  const log = {};
  for (const [day, d] of Object.entries(fitness.log || {})) log[day] = { ...d, exercises: (d.exercises || []).filter((x) => keep(scope, x)) };
  return { ...fitness, log };
}

// What the water counter currently shows for a day under a scope.
export function shownWater(state, dateKey, scope) {
  const n = state.water?.[dateKey] || 0, t = state.waterTravel?.[dateKey] || 0;
  return scope === "travel" ? t : scope === "both" ? n + t : n;
}
