import { DEFAULT_LIMITS, STRETCHES, moveType, movesForDay, dowMon } from "../constants.js";
import { isStrength } from "./bodyComp.js";

// 📊 One day's health scorecard, shared by the Progress calendar, summary, Home and Fitness.
// Categories: calories (stay under), water, protein, fibre (reach), then exercises,
// strength, stretches, physio (reach your daily count). A category whose target is 0 is
// skipped. GOOD DAY = 6+ hit · PARTIAL = 5 · MISSED = 4 or fewer.
export const GOOD_DAY_MIN = 6;
export const PARTIAL_MIN = 5;
export const CATEGORIES = [
  { key: "calories",  label: "Calories",  emoji: "🍽️" },
  { key: "water",     label: "Water",     emoji: "💧" },
  { key: "protein",   label: "Protein",   emoji: "🍗" },
  { key: "fibre",     label: "Fibre",     emoji: "🥦" },
  { key: "exercises", label: "Cardios",   emoji: "🏃" },
  { key: "strength",  label: "Strength",  emoji: "🏋️" },
  { key: "stretches", label: "Stretches", emoji: "🧘" },
  { key: "physio",    label: "Physio",    emoji: "🩺" },
];

export const libraryOf = (profile) => (profile?.stretches?.length ? profile.stretches : STRETCHES);

// Daily activity targets for a date. A box the user filled in wins; an empty box
// follows the weekly plan (how many strength / stretch / physio moves are scheduled
// that weekday). Cardios default to 1 a day.
export function dailyTargets(profile, dateKey) {
  const dow = dowMon(new Date(dateKey + "T00:00:00"));
  const planned = { strength: 0, stretches: 0, physio: 0 };
  for (const m of movesForDay(libraryOf(profile), dow)) {
    const t = moveType(m);
    planned[t === "stretch" ? "stretches" : t]++;
  }
  const recommended = { exercises: 1, ...planned };
  const set = profile?.dailyActivity || {};
  const target = {};
  for (const k of Object.keys(recommended)) {
    const v = set[k];
    target[k] = v === undefined || v === null || v === "" || Number.isNaN(Number(v)) ? recommended[k] : Number(v);
  }
  return { target, recommended };
}

// What was done that day: logged cardios, plus plan moves ticked off by type.
// Logged strength workouts (weights, HIIT, pilates...) count toward Strength, not Cardios.
export function activityCounts(fit, profile) {
  const lib = libraryOf(profile);
  let stretches = 0, physio = 0, strength = 0;
  for (const id of fit?.stretchesDone || []) {
    const t = moveType(lib.find((s) => s.id === id));
    if (t === "physio") physio++; else if (t === "strength") strength++; else stretches++;
  }
  const ex = fit?.exercises || [];
  for (const e of ex) {
    const cat = e.category || (isStrength(e.name) ? "strength" : "cardio");
    if (cat === "strength") strength++;
    else if (cat === "physio") physio++;
    // "cardio" counted below via filter
  }
  return { exercises: ex.filter((e) => { const c = e.category || (isStrength(e.name) ? "strength" : "cardio"); return c === "cardio"; }).length, strength, stretches, physio };
}

export function dayScore(k, { nutrition, water, fitness, profile, waterGoal }) {
  const items = nutrition?.[k]?.items || [];
  const snap = nutrition?.[k]?.targets || {};
  const cur = { ...DEFAULT_LIMITS, ...(profile?.targets || {}) };
  const L = {
    calories: snap.calories ?? cur.calories,
    protein: snap.protein ?? cur.protein,
    fibre: snap.fibre ?? cur.fibre,
    water: snap.waterGoal ?? waterGoal ?? 2000,
  };
  const fit = fitness?.log?.[k] || { exercises: [], stretchesDone: [] };
  const sum = (f) => Math.round(items.reduce((s, it) => s + (Number(it[f]) || 0), 0));
  const kcal = sum("kcal"), protein = sum("protein"), fibre = sum("fibre");
  const ml = water?.[k] || 0;
  const counts = activityCounts(fit, profile);
  const { target: daily } = dailyTargets(profile, k);
  const v = { calories: kcal, water: ml, protein, fibre, ...counts };
  const target = { calories: L.calories, water: L.water, protein: L.protein, fibre: L.fibre, ...daily };
  const has = items.length > 0 || ml > 0 || counts.exercises + counts.strength + counts.stretches + counts.physio > 0;
  const met = {
    calories: items.length > 0 && kcal <= L.calories,
    water: ml >= L.water,
    protein: !!L.protein && protein >= L.protein,
    fibre: !!L.fibre && fibre >= L.fibre,
    exercises: counts.exercises >= daily.exercises,
    strength: counts.strength >= daily.strength,
    stretches: counts.stretches >= daily.stretches,
    physio: counts.physio >= daily.physio,
  };
  const active = CATEGORIES.filter((c) => Number(target[c.key]) > 0).map((c) => c.key);
  const hits = active.filter((key) => met[key]).length;
  // if some categories are switched off (target 0), scale the bar down so it stays "all but one"
  const need = Math.min(GOOD_DAY_MIN, active.length);
  const partialNeed = Math.max(1, need - (GOOD_DAY_MIN - PARTIAL_MIN));
  const status = !has ? "none" : hits >= need ? "met" : hits >= partialNeed ? "partial" : "miss";
  return { v, target, met, active, hits, need, partialNeed, status, good: status === "met", has };
}
