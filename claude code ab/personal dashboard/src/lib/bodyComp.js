// 🧬 Body composition engine — turns body-scan results (InBody-style) into
// maintenance calories, macro targets, workout burn and a daily activity plan.
// Pure functions, no React, no network.
//
// A scan: { id, date, appliesFrom, weight, bodyFatPct, smm, ffm, bmr, visceral, fileId }
//   weight kg · bodyFatPct % · smm = skeletal muscle mass kg · ffm = fat-free mass kg
//   bmr = the scan's own BMR reading (kcal) if it prints one · fileId = photo/PDF on device
//
// Calories are MAINTENANCE ONLY (no activity multiplier): BMR × 1.2 baseline for
// daily life. Workouts are counted separately from what you actually log.

export const BASELINE_FACTOR = 1.2;

export const GOALS = [
  { key: "lose",     label: "Lose fat",     color: "#E5604D", adj: -400, hint: "eat about 400 kcal under baseline" },
  { key: "maintain", label: "Maintain",     color: "#2FA56A", adj: 0,    hint: "eat at baseline" },
  { key: "recomp",   label: "Body recomp",  color: "#A07CFE", adj: 0,    hint: "eat at baseline, protein high, lift often" },
  { key: "gain",     label: "Gain muscle",  color: "#4EA8DE", adj: 250,  hint: "eat about 250 kcal over baseline" },
];
export const goalOf = (key) => GOALS.find((g) => g.key === key) || GOALS[1];

// ── scans ──
export const sortScans = (scans = []) => [...scans].sort((a, b) => (a.appliesFrom || a.date).localeCompare(b.appliesFrom || b.date));
// The scan in force on a given day: the latest one whose appliesFrom ≤ day.
// Days before the first scan use the first scan (best info we have).
export function scanFor(scans = [], dateKey) {
  const s = sortScans(scans);
  if (!s.length) return null;
  let pick = s[0];
  for (const x of s) if ((x.appliesFrom || x.date) <= dateKey) pick = x;
  return pick;
}
// Date range a scan governs: [appliesFrom, day before the next scan starts]
export function scanRange(scans = [], scan) {
  const s = sortScans(scans);
  const i = s.findIndex((x) => x.id === scan.id);
  const from = i === 0 ? "0000-01-01" : (scan.appliesFrom || scan.date); // first scan also covers older days
  const next = s[i + 1];
  if (!next) return { from, to: "9999-12-31" };
  const d = new Date((next.appliesFrom || next.date) + "T00:00:00"); d.setDate(d.getDate() - 1);
  const to = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  return { from, to };
}

export function leanMass(scan) {
  if (!scan) return null;
  if (Number(scan.ffm) > 0) return Number(scan.ffm);
  if (Number(scan.weight) > 0 && Number(scan.bodyFatPct) >= 0) return Number(scan.weight) * (1 - Number(scan.bodyFatPct) / 100);
  return null;
}

// BMR: the scan's own reading > Katch-McArdle from lean mass > Mifflin-St Jeor from profile.
export function bmrFor(scan, profile = {}) {
  if (scan && Number(scan.bmr) > 0) return { bmr: Math.round(Number(scan.bmr)), source: "scan reading" };
  const ffm = leanMass(scan);
  if (ffm) return { bmr: Math.round(370 + 21.6 * ffm), source: "Katch-McArdle (lean mass)" };
  const w = Number(profile.weight), h = Number(profile.height), a = Number(profile.age);
  if (w && h && a) return { bmr: Math.round(10 * w + 6.25 * h - 5 * a + (profile.sex === "female" ? -161 : 5)), source: "Mifflin-St Jeor (no scan yet)" };
  return null;
}

// Daily targets. `calories` = maintenance baseline; goal only changes protein + the hint.
export function targetsFor(scan, profile = {}, goalKey = "maintain") {
  const b = bmrFor(scan, profile);
  if (!b) return null;
  const weight = Number(scan?.weight) || Number(profile.weight) || 68;
  const ffm = leanMass(scan);
  const calories = Math.max(1000, Math.round((b.bmr * BASELINE_FACTOR) / 10) * 10);
  // protein from lean mass when we have it (more accurate than body weight)
  const perLean = { lose: 2.4, recomp: 2.4, gain: 2.2, maintain: 2.0 }[goalKey] ?? 2.0;
  const protein = Math.round(ffm ? perLean * ffm : 1.8 * weight);
  const fat = Math.round((calories * 0.25) / 9);
  const carbs = Math.max(0, Math.round((calories - protein * 4 - fat * 9) / 4));
  const sugar = Math.round((calories * 0.10) / 4);
  const fibre = Math.round((calories / 1000) * 14);
  const g = goalOf(goalKey);
  return {
    bmr: b.bmr, bmrSource: b.source, calories, goalCalories: calories + g.adj,
    protein, fat, carbs, sugar, sodium: 2000, fibre, scanId: scan?.id || null,
  };
}

// Workout burn. With a scan: "corrected MET" = MET × your own resting burn per
// hour (BMR/24) — fits your body better than the generic 1 kcal/kg/h. Without
// one: classic MET × weight.
export function workoutKcal(met, minutes, scan, fallbackWeight = 68) {
  const m = Number(met) || 0, h = (Number(minutes) || 0) / 60;
  const b = scan ? bmrFor(scan) : null;
  if (b) return Math.round(m * (b.bmr / 24) * h);
  return Math.round(m * (Number(scan?.weight) || fallbackWeight) * h);
}

// ── activity plan ──
const STRENGTH = /strength|weight|hiit|pilates|gym|lift/i;
export const isStrength = (name = "") => STRENGTH.test(name);
// Healthy-ish body-fat ceilings + "low muscle" ratio (SMM ÷ weight), by sex.
const BF_HIGH = { male: 20, female: 28 };
const SMM_LOW = { male: 0.40, female: 0.33 };
// Strength days by count (0 = Mon … 6 = Sun)
const STRENGTH_DAYS = { 2: [1, 4], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 3, 4, 5] };

export function activityPlan(scan, profile = {}, goalKey = "maintain", dow = 0) {
  const sex = profile.sex === "female" ? "female" : "male";
  const base = { lose: { s: 3, c: 35 }, maintain: { s: 2, c: 25 }, recomp: { s: 4, c: 20 }, gain: { s: 4, c: 15 } }[goalKey] || { s: 3, c: 25 };
  let strength = base.s, cardio = base.c;
  const reasons = [];
  const bf = Number(scan?.bodyFatPct), w = Number(scan?.weight), smm = Number(scan?.smm);
  if (bf && bf > BF_HIGH[sex]) { cardio += 10; reasons.push(`body fat ${bf}% is above ${BF_HIGH[sex]}%, so +10 min cardio a day`); }
  if (smm && w && smm / w < SMM_LOW[sex]) { strength = Math.min(5, strength + 1); reasons.push("muscle is on the low side, so +1 strength day"); }
  if (!scan) reasons.push("add a body scan to personalise this");
  const days = STRENGTH_DAYS[strength] || STRENGTH_DAYS[3];
  return { strengthPerWeek: strength, cardioMin: cardio, strengthToday: days.includes(dow), restDay: dow === 6 && !days.includes(6), reasons };
}

// ── encouraging easter eggs 🐾 ──
// Deterministic per day + progress, so the message doesn't flicker on re-render.
const hash = (s) => { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
const pick = (arr, seed) => arr[hash(seed) % arr.length];
export function fitnessEgg({ dateKey, done, total, burned, streak = 0 }) {
  if (burned >= 600) return pick(["🍕 you just burned off ~2 slices of pizza. Spuds is impressed.", "🔥 600+ kcal. Spuds had to sit down just watching."], dateKey);
  if (total && done >= total) return pick([
    "🎉 all done! Spuds is doing a little victory loaf.",
    "🏆 plan complete. Muscles: built. Excuses: zero.",
    "😼 Spuds approves. Spuds rarely approves.",
    "✨ recomp arc is going crazy rn.",
  ], dateKey + "done");
  if (streak >= 5) return `🔥 ${streak}-day streak. Spuds is printing you a tiny medal.`;
  if (done > 0) return pick([
    "💪 halfway-ish! Keep the zoomies going.",
    "🐾 good start. One more and Spuds stops judging.",
    "⚡ momentum unlocked. Don't let it nap.",
  ], dateKey + "some");
  if (hash(dateKey) % 23 === 0) return "🥚 rare egg: Spuds believes in you more than in treats. That's a lot.";
  return pick([
    "🐱 Spuds is stretching. Your turn.",
    "🌱 tiny workout > no workout.",
    "🎧 one song's worth of movement counts. Go.",
    "🍠 sweet potato power. Let's move.",
  ], dateKey);
}

// ── backlog recalculation ──
// Re-scores every day a scan governs: workout kcal (from the stored MET) and the
// day's frozen nutrition targets. Returns the patched slices + a change count.
export function recalcForScan(state, scan, metFor) {
  const scans = state.profile?.scans || [];
  const { from, to } = scanRange(scans, scan);
  const goalKey = state.profile?.goal || "recomp";
  const t = targetsFor(scan, state.profile, goalKey);
  let workouts = 0, days = 0;
  const log = { ...(state.fitness?.log || {}) };
  for (const [k, d] of Object.entries(log)) {
    if (k < from || k > to || !d.exercises?.length) continue;
    log[k] = { ...d, exercises: d.exercises.map((e) => {
      const met = e.met ?? metFor(e.name);
      if (!met) return e;
      workouts++;
      return { ...e, met, kcal: workoutKcal(met, e.minutes, scan) };
    }) };
  }
  const nutrition = { ...(state.nutrition || {}) };
  if (t) for (const [k, d] of Object.entries(nutrition)) {
    if (k < from || k > to) continue;
    days++;
    nutrition[k] = { ...d, targets: { ...(d.targets || {}), calories: t.calories, protein: t.protein, fibre: t.fibre, sugar: t.sugar, sodium: t.sodium, ...(state.profile?.targetOverrides || {}) } };
  }
  return { fitness: { ...state.fitness, log }, nutrition, workouts, days, from, to };
}
