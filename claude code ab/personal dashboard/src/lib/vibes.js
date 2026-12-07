// "AI buddy without the AI" — deterministic, zero-cost reactions. Genz / cat /
// roast energy. Picks are stable per seed so they don't flicker on re-render.

function pick(arr, seed) {
  let h = 0;
  for (const ch of String(seed)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return arr[h % arr.length];
}

// ── per-category spend reactions (weekly/monthly views) ──
// Each: high = roast when over, low = praise when well under. Thresholds are
// weekly SGD; monthly multiplies by ~4.3. Categories not listed stay silent.
const CAT_RULES = {
  Food:          { week: 350, over: ["big back behaviour 💀", "food was wild this week 🍜🔥", "eating GOOD or eating broke? 🤑"], low: ["disciplined eater 😼 proud"] },
  Shopping:      { week: 300, over: ["retail therapy detected 🛍️💀", "the cart won 😭", "add-to-cart speedrun any%"], low: [] },
  Entertainment: { week: 200, over: ["living it UP 🎢", "fun ain't free huh 😹"], low: ["homebody arc 🛋️"] },
  Transport:     { week: 160, over: ["Grab is eating you alive 🚕💸"], low: ["walking everywhere 🐾 W"] },
  Beauty:        { week: 150, over: ["slay queen 💅", "beauty is pain (and money) 💸", "the face card stays funded 💳", "glow-up tax paid ✨", "worth every cent, you're gorgeous 😼", "self-care szn fr 💆"], low: ["natural beauty arc 🌿"] },
  Subscriptions: { week: 60,  over: ["how many subs do you NEED 📺💀"], low: [] },
  Bills:         { week: 0,   over: [], low: [] },
};

export function categoryVibe(category, total, period = "week") {
  const r = CAT_RULES[category];
  if (!r) return null;
  const threshold = period === "month" ? r.week * 4.3 : r.week;
  if (r.over.length && total > threshold) return pick(r.over, `${category}-over-${Math.round(total)}`);
  if (r.low.length && total > 0 && total < threshold * 0.35) return pick(r.low, `${category}-low-${Math.round(total)}`);
  return null;
}

// ── single-entry reaction (when logging an expense) ──
// Benchmark: ~200/day typical, 300–500 is a lot (excludes recurring). Per-category
// "ouch" thresholds for a single transaction.
const ENTRY_THRESH = { Food: 40, Groceries: 120, Transport: 30, Shopping: 120, Beauty: 80, Entertainment: 80, Bills: 200, Health: 100, Travel: 250, Subscriptions: 30, Other: 150 };

export function entryVibe(category, amountSgd) {
  const t = ENTRY_THRESH[category] ?? 150;
  if (amountSgd >= t * 3) return pick(["that's a LOT lined up 💀💸", "okay big spender 🫣", "the wallet felt that one 😵"], `${category}-${amountSgd}`);
  if (amountSgd >= t) return pick(["bit pricey 👀", "noted 😼 worth it?", "treat yourself ig 🤏"], `${category}-${amountSgd}`);
  return null;
}

// ── water reaction (shown on the water card) ──
export function waterVibe(ml, min = 1500, optimal = 2000) {
  if (ml >= optimal * 2.5) return pick(["I'M DROWNING HERE 🌊💀", "are you part fish?? 🐟", "ok that's a concerning amount of water 😵‍💫", "sloshing when you walk rn 🌊"], `wd-${ml}`);
  if (ml >= optimal) return pick(["optimal 🐾 hydrated icon", "splish splash, goal smashed 💧✨", "peak hydration 🚰👑"], `wo-${ml}`);
  if (ml >= min) return pick(["minimum hit ✅ now chase 2L", "decently hydrated 😼 keep sipping"], `wm-${ml}`);
  if (ml > 0) return pick(["a lil parched 🫤 drink up", "sip sip, you're behind 💧"], `wl-${ml}`);
  return pick(["bone dry 🦴 go drink water", "0ml?? hydrate bestie 🚱"], `wz-${ml}`);
}

// ── homepage buddy line — reacts to the day at a glance ──
// Returns one short line. Priority: most "interesting" signal wins.
export function homeBuddy({ hour = 12, eaten = 0, calTarget = 0, spentToday = 0, spentBenchmark = 200, packedCount = 0, waterMl = 0, waterMin = 1500 }) {
  const calPct = calTarget ? eaten / calTarget : 0;
  const early = hour < 12; // aligned with the Home greeting's morning cutoff

  // calories blowing up early
  if (calTarget && calPct >= 0.8 && early) return pick(["it's not even noon and you're at 80% cals 💀 pace yourself", "calorie speedrun detected 🍟 slow down champ"], `cal-${eaten}`);
  if (calTarget && calPct >= 1.05) return pick(["calories: exceeded. we move 😼", "over budget on cals 🫡 tmrw we lock in"], `calo-${eaten}`);

  // spending
  if (spentToday >= spentBenchmark * 2.2) return pick(["spending's POPPING off today 💸💀", "wallet's on a diet after this 🫣"], `sp-${Math.round(spentToday)}`);
  if (spentToday > 0 && spentToday <= spentBenchmark * 0.5 && hour > 14) return pick(["frugal king/queen today 👑🐾", "barely spent a thing, we love to see it ✅"], `sp2-${Math.round(spentToday)}`);

  // packed schedule
  if (packedCount >= 6) return pick(["schedule is STACKED today 🔒 lock in", "busy bee mode 🐝 you got this"], `pk-${packedCount}`);
  if (packedCount === 0 && hour > 10) return pick(["calendar's empty 😺 main-character free day?", "nothing scheduled — touch grass or grind, your call 🌱"], `pk0-${hour}`);

  // hydration
  if (waterMl < waterMin * 0.3 && hour > 13) return pick(["drink some WATER bestie 💧 you're parched", "hydration check: failing 🚱 sip sip"], `w-${waterMl}`);

  // default vibe by time
  if (early) return pick(["morning 🐱 let's make today count", "rise & grind ☕ (or rise & vibe)"], `m-${hour}`);
  if (hour < 18) return pick(["afternoon slump? push through 😼", "halfway there, keep going 🐾"], `a-${hour}`);
  return pick(["winding down 🌙 nice work today", "evening 😺 did we win today?"], `e-${hour}`);
}
