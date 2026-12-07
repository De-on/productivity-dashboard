// Finance helpers: dual-time formatting, totals, CSV export, FX rate lookup.
// Pure/browser-only — no secrets, no backend. Amounts are always stored in SGD
// (the canonical column); foreign amount + rate are kept alongside for reference.
import { csvCell, money } from "./validate.js";

const SGT = "Asia/Singapore";

export const pad = (n) => String(n).padStart(2, "0");
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const monthKey = (k) => k.slice(0, 7); // "YYYY-MM"

// Render a stored instant (ISO string) as HH:MM in a given timezone.
export function timeIn(iso, tz) {
  try {
    return new Intl.DateTimeFormat("en-SG", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz }).format(new Date(iso));
  } catch { return ""; }
}

// "14:30 Tokyo · 13:30 SGT" when travelling; just "13:30" at home.
export function dualTime(entry) {
  const sgt = timeIn(entry.ts, SGT);
  if (entry.tz && entry.tz !== SGT) {
    const local = timeIn(entry.ts, entry.tz);
    const place = (entry.fx?.place || entry.tz.split("/").pop() || "local").replace(/_/g, " ");
    return `${local} ${place} · ${sgt} SGT`;
  }
  return sgt;
}

export const fmtSgd = (n) => `$${(Number(n) || 0).toLocaleString("en-SG", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Current HH:MM in a timezone (defaults to the browser/SGT) — for form defaults.
export function nowTime(tz) {
  return timeIn(new Date().toISOString(), tz || SGT);
}

// Build a UTC instant (ISO) from a wall-clock date+time interpreted in `tz`.
// When travelling, the time the user types is the *local* (destination) time;
// we convert it to a canonical instant so both local and SGT render correctly.
export function makeInstant(dateStr, timeStr, tz) {
  if (!tz || tz === SGT) {
    // browser runs in SGT — a naive Date parse is already correct
    const d = new Date(`${dateStr}T${timeStr || "00:00"}`);
    return isNaN(d) ? new Date().toISOString() : d.toISOString();
  }
  // Treat the wall clock as UTC, then subtract the tz's offset at that moment.
  const naive = new Date(`${dateStr}T${timeStr || "00:00"}:00Z`);
  if (isNaN(naive)) return new Date().toISOString();
  const asTz = new Date(naive.toLocaleString("en-US", { timeZone: tz }));
  const asUtc = new Date(naive.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(naive.getTime() - (asTz - asUtc)).toISOString();
}

const ME = "me";
// The amount of an entry that counts as the USER's own spend:
//  • split travel bill → only my share   • solo travel → full   • normal → full
export function ownSpend(e) {
  if (e.flow === "income") return 0;
  if (e.tripId && e.split) return Number(e.split.shares?.[ME]) || 0;
  return Number(e.amountSgd) || 0;
}

// Sum a day's entries (income positive, expense negative → net).
// Travel expenses (tripId) are EXCLUDED here — they're tracked under the Travel
// tab and only roll up into the Annual view (as a "Travel" category, my share).
export function dayTotals(entries = []) {
  let spent = 0, earned = 0;
  for (const e of entries) {
    if (e.tripId) continue;                 // travel handled separately
    const amt = Number(e.amountSgd) || 0;
    if (e.flow === "income") earned += amt; else spent += amt;
  }
  return { spent, earned, net: earned - spent };
}

// Sum every entry whose date key is in the given month ("YYYY-MM").
export function monthTotals(log = {}, mKey) {
  let spent = 0, earned = 0;
  for (const k of Object.keys(log)) {
    if (monthKey(k) !== mKey) continue;
    const t = dayTotals(log[k]);
    spent += t.spent; earned += t.earned;
  }
  return { spent, earned, net: earned - spent };
}

// Flatten the whole log into rows and build a CSV string (Excel/Sheets friendly).
// Cells are hardened against spreadsheet formula injection via csvCell().
export function toCSV(log = {}) {
  const head = ["Date", "Time (SGT)", "Local time", "Flow", "Category", "Amount (SGD)", "Method", "Foreign amount", "Currency", "Rate", "Note"];
  const rows = [head];
  const days = Object.keys(log).sort();
  for (const day of days) {
    for (const e of log[day] || []) {
      rows.push([
        day,
        timeIn(e.ts, SGT),
        e.tz ? timeIn(e.ts, e.tz) : "",
        e.flow,
        e.category,
        (Number(e.amountSgd) || 0).toFixed(2),
        e.method || "",
        e.fx ? e.fx.amount : "",
        e.fx ? e.fx.currency : "",
        e.fx ? e.fx.rate : "",
        e.note || "",
      ]);
    }
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

// Column order shared with the Google Sheets sync (server writes the same header).
export const SHEET_HEADER = ["ID", "Date", "Time (SGT)", "Local time", "Flow", "Category", "Amount (SGD)", "Method", "Foreign amount", "Currency", "Rate", "Note"];

// Flatten the log into rows for Sheets sync. Each row: [id, ...cells] in
// SHEET_HEADER order. The server keys on the ID column to add vs update.
// opts.skipSplit drops split-trip expenses — their personal portion (my share)
// is pushed separately via myShareRow(), so this avoids double-counting the
// full group bill in your own sheet.
export function toSheetRows(log = {}, { skipSplit = false } = {}) {
  const out = [];
  for (const day of Object.keys(log).sort()) {
    for (const e of log[day] || []) {
      if (skipSplit && e.split) continue;
      out.push(sheetRow(e, day));
    }
  }
  return out;
}

function sheetRow(e, day, override = {}) {
  return [
    String(override.id ?? e.id),
    e.dateKey || day || "",
    timeIn(e.ts, SGT),
    e.tz ? timeIn(e.ts, e.tz) : "",
    e.flow,
    e.category,
    (Number(override.amountSgd ?? e.amountSgd) || 0).toFixed(2),
    e.method || "",
    override.fxAmount != null ? String(override.fxAmount) : (e.fx ? String(e.fx.amount) : ""),
    e.fx ? e.fx.currency : "",
    e.fx ? String(e.fx.rate) : "",
    override.note ?? e.note ?? "",
  ];
}

// One row for the user's OWN sheet representing ONLY their share of a split
// expense. Deterministic id (`<id>-me`) so re-syncing UPDATES the same row
// instead of adding a duplicate. Foreign amount is pro-rated to the share.
export function myShareRow(entry, myShareSgd, meId = "me") {
  const full = Number(entry.amountSgd) || 0;
  const ratio = full > 0 ? myShareSgd / full : 0;
  const fxAmount = entry.fx ? Math.round(Number(entry.fx.amount) * ratio * 100) / 100 : null;
  return sheetRow(entry, entry.dateKey, {
    id: `${entry.id}-me`,
    amountSgd: myShareSgd,
    fxAmount,
    note: `${entry.note ? entry.note + " · " : ""}my split share`,
  });
}

// Smart "expected monthly expenses": average actual spend over the most recent
// N complete-ish months (excludes split-trip group bills), plus recurring.
export function expectedMonthlyExpense(log = {}, recurring = [], asOfKey, lookback = 3) {
  const recurringMo = recurring.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const [y, m] = asOfKey.split("-").map(Number);
  const buckets = [];
  for (let i = 1; i <= lookback; i++) {
    const d = new Date(y, m - 1 - i, 1); // i months back
    const mKey = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    let spent = 0;
    for (const k of Object.keys(log)) {
      if (k.slice(0, 7) !== mKey) continue;
      for (const e of log[k] || []) {
        if (e.flow === "income" || e.tripId || e.split) continue; // skip income + travel/group bills
        spent += Number(e.amountSgd) || 0;
      }
    }
    buckets.push(spent);
  }
  const withData = buckets.filter((b) => b > 0);
  const avg = withData.length ? withData.reduce((s, v) => s + v, 0) / withData.length : 0;
  return { suggested: money(avg + recurringMo), monthsUsed: withData.length, recurringMo: money(recurringMo) };
}

// ── aggregations for the period / annual views ──────────────────
// Monday-based week key, e.g. "2026-W26", + a readable label range.
export function weekInfo(d = new Date()) {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = (date.getUTCDay() + 6) % 7; // Mon=0
  date.setUTCDate(date.getUTCDate() - day); // back to Monday
  const monday = new Date(date);
  const thursday = new Date(date); thursday.setUTCDate(date.getUTCDate() + 3);
  const yearStart = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((thursday - yearStart) / 86400000) + 1) / 7);
  const key = `${thursday.getUTCFullYear()}-W${pad(week)}`;
  return { key, monday: dateKey(monday) };
}

// Sum the entries whose date falls in [startKey, endKey] inclusive.
// travel: "exclude" (weekly/monthly — travel kept out) | "asCategory" (annual —
// travel counted as my own share, bucketed under a single "Travel" category).
export function rangeTotals(log = {}, startKey, endKey, { travel = "exclude" } = {}) {
  let spent = 0, earned = 0;
  const byCat = {};
  for (const k of Object.keys(log)) {
    if (k < startKey || k > endKey) continue;
    for (const e of log[k] || []) {
      const amt = Number(e.amountSgd) || 0;
      if (e.flow === "income") { earned += amt; continue; }
      if (e.tripId) {
        if (travel === "exclude") continue;
        const own = ownSpend(e);
        spent += own; byCat.Travel = (byCat.Travel || 0) + own;
        continue;
      }
      spent += amt; byCat[e.category] = (byCat[e.category] || 0) + amt;
    }
  }
  return { spent, earned, net: earned - spent, byCat };
}

// Per-category spend totals (descending) for a range result's byCat map.
export function topCategories(byCat = {}) {
  return Object.entries(byCat).map(([name, amt]) => ({ name, amt })).sort((a, b) => b.amt - a.amt);
}

// Twelve monthly totals for a calendar year (index 0 = Jan).
// includeTravel adds travel as my-own-share spend (used by the Annual view).
export function yearByMonth(log = {}, year, { includeTravel = false } = {}) {
  const months = Array.from({ length: 12 }, () => ({ spent: 0, earned: 0 }));
  for (const k of Object.keys(log)) {
    if (Number(k.slice(0, 4)) !== year) continue;
    const m = Number(k.slice(5, 7)) - 1;
    for (const e of log[k] || []) {
      const amt = Number(e.amountSgd) || 0;
      if (e.flow === "income") months[m].earned += amt;
      else if (e.tripId) { if (includeTravel) months[m].spent += ownSpend(e); }
      else months[m].spent += amt;
    }
  }
  return months;
}

// Non-AI "smart summary": deterministic insight lines from a period's totals.
// (Cheap default; an AI deep-dive can replace/augment later.)
// Only the lines NOT already shown by the category legend/donut: budget status
// + net. (Biggest-category + spread are dropped — the legend below shows them.)
export function buildInsights({ spent = 0, earned = 0, budget = 0 }) {
  const out = [];
  if (budget > 0) {
    const pct = Math.round((spent / budget) * 100);
    out.push(spent > budget ? `⚠️ Over budget by ${fmtSgd(spent - budget)} (${pct}% used)` : `✅ Budget: ${pct}% used · ${fmtSgd(budget - spent)} left`);
  }
  const net = earned - spent;
  out.push(net >= 0 ? `🟢 Net positive: +${fmtSgd(net)}` : `🔴 Net negative: −${fmtSgd(Math.abs(net))}`);
  return out;
}

// Fold recurring payments into a category-totals map (prorated by `factor`:
// 1 = monthly, 12 = annual). Keeps the donut/legend/budget consistent with the
// recurring-inclusive headline total.
export function foldRecurring(byCat = {}, recurring = [], factor = 1) {
  const out = { ...byCat };
  for (const r of recurring) {
    const amt = (Number(r.amount) || 0) * factor;
    if (amt > 0) out[r.category] = (out[r.category] || 0) + amt;
  }
  return out;
}

// Budget for a period given a monthly budget figure.
export function periodBudget(monthlyBudget = 0, mode = "month") {
  if (!monthlyBudget) return 0;
  if (mode === "week") return Math.round((monthlyBudget * 12) / 52);
  if (mode === "year") return monthlyBudget * 12;
  if (mode === "day") return Math.round(monthlyBudget / 30);
  return monthlyBudget;
}

// First/last day keys of a month "YYYY-MM".
export function monthRange(mKey) {
  const [y, m] = mKey.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return { start: `${mKey}-01`, end: `${mKey}-${pad(last)}` };
}

// Trigger a CSV download in the browser.
export function downloadCSV(log, filename = "finance.csv") {
  const blob = new Blob([toCSV(log)], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

// ── travel trips + expense splitting ────────────────────────────
// Travel expenses are ordinary `log` entries tagged with `tripId` (so they flow
// into personal totals/CSV/Sheets automatically). A split entry also carries
// `split: { payerId, participants:[memberId], mode:'equal'|'custom', shares:{memberId:sgd} }`.

// All entries belonging to a trip, newest first, each with its dateKey attached.
export function tripEntries(log = {}, tripId) {
  if (!tripId) return [];
  const out = [];
  for (const day of Object.keys(log)) {
    for (const e of log[day] || []) if (e.tripId === tripId) out.push({ ...e, dateKey: e.dateKey || day });
  }
  return out.sort((a, b) => (b.ts || "").localeCompare(a.ts || ""));
}

// Split an SGD amount across participants. Equal = even split with the rounding
// remainder put on the first participant so the parts sum exactly to the total.
export function splitShares(amountSgd, participants = [], mode = "equal", custom = {}) {
  const total = money(amountSgd);
  if (!participants.length) return {};
  if (mode === "custom") {
    const out = {};
    for (const p of participants) out[p] = money(custom[p] || 0);
    return out;
  }
  const each = Math.floor((total / participants.length) * 100) / 100;
  const out = {};
  participants.forEach((p, i) => { out[p] = each; });
  const used = each * participants.length;
  out[participants[0]] = money(out[participants[0]] + (total - used)); // remainder
  return out;
}

// Per-member balance across a trip's split entries.
// net > 0 → the group owes this member; net < 0 → this member owes the group.
export function tripBalances(entries = [], members = []) {
  const bal = {};
  for (const m of members) bal[m.id] = { paid: 0, owed: 0, net: 0 };
  for (const e of entries) {
    const s = e.split;
    if (!s || !s.payerId || !(s.participants || []).length) continue;
    const shares = s.shares || splitShares(e.amountSgd, s.participants, s.mode, s.shares);
    if (bal[s.payerId]) bal[s.payerId].paid += Number(e.amountSgd) || 0;
    for (const p of s.participants) if (bal[p]) bal[p].owed += Number(shares[p]) || 0;
  }
  for (const id of Object.keys(bal)) bal[id].net = money(bal[id].paid - bal[id].owed);
  return bal;
}

// Greedy settle-up: who pays whom to zero everyone out. [{ from, to, amount }].
export function settleUp(balances = {}) {
  const debtors = [], creditors = [];
  for (const [id, b] of Object.entries(balances)) {
    if (b.net < -0.005) debtors.push({ id, amt: -b.net });
    else if (b.net > 0.005) creditors.push({ id, amt: b.net });
  }
  debtors.sort((a, b) => b.amt - a.amt); creditors.sort((a, b) => b.amt - a.amt);
  const out = [];
  let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const pay = Math.min(debtors[i].amt, creditors[j].amt);
    if (pay > 0.005) out.push({ from: debtors[i].id, to: creditors[j].id, amount: money(pay) });
    debtors[i].amt -= pay; creditors[j].amt -= pay;
    if (debtors[i].amt <= 0.005) i++;
    if (creditors[j].amt <= 0.005) j++;
  }
  return out;
}

// Column order for the travel sheet (a separate spreadsheet from the main one).
export const TRIP_SHEET_HEADER = ["ID", "Date", "Local time", "SGT", "Category", "Amount (SGD)", "Foreign", "Currency", "Rate", "Paid by", "Split with", "Note"];

// Rows for the travel sheet upsert — keyed on ID like the main finance sheet.
export function toTripSheetRows(entries = [], members = []) {
  const nameOf = (id) => members.find((m) => m.id === id)?.name || "";
  return entries.map((e) => [
    String(e.id),
    e.dateKey || "",
    e.tz ? timeIn(e.ts, e.tz) : "",
    timeIn(e.ts, SGT),
    e.category || "",
    (Number(e.amountSgd) || 0).toFixed(2),
    e.fx ? String(e.fx.amount) : "",
    e.fx ? e.fx.currency : "",
    e.fx ? String(e.fx.rate) : "",
    e.split ? nameOf(e.split.payerId) : "",
    e.split ? (e.split.participants || []).map(nameOf).filter(Boolean).join(" / ") : "",
    e.note || "",
  ]);
}

// ── investments (lightweight) ───────────────────────────────────
// Portfolio value = sum of holding values (SGD). Invested = sum of monthly
// contributions logged in snapshots. Return = value − invested.
export function investTotals(investments = {}) {
  const holdings = investments.holdings || [];
  const snaps = investments.snapshots || [];
  const value = money(holdings.reduce((s, h) => s + (Number(h.valueSgd) || 0), 0));
  const invested = money(snaps.reduce((s, sn) => s + (Number(sn.contribution) || 0), 0));
  const latestSnap = snaps.slice().sort((a, b) => (a.month || "").localeCompare(b.month || "")).slice(-1)[0] || null;
  // current value prefers live holdings sum; falls back to the latest snapshot total
  const current = value > 0 ? value : money(Number(latestSnap?.totalValue) || 0);
  const returnAbs = money(current - invested);
  const returnPct = invested > 0 ? Math.round((returnAbs / invested) * 1000) / 10 : null;
  return { value: current, holdingsValue: value, invested, returnAbs, returnPct, latestSnap };
}

export const INVEST_SHEET_HEADER = ["ID", "Name", "Type", "Units", "Units sold", "Currency", "Value (SGD)", "Note"];
export function toInvestSheetRows(holdings = []) {
  return holdings.map((h) => [
    String(h.id), h.name || "", h.type || "", String(h.units ?? ""), String(h.unitsSold ?? ""),
    h.currency || "SGD", (Number(h.valueSgd) || 0).toFixed(2), h.note || "",
  ]);
}

// Fetch 1 unit of `from` in SGD from a free, no-key, CORS-enabled API.
// Returns a number, or null on failure (caller falls back to manual entry).
export async function fetchRate(from, to = "SGD") {
  if (!from || from === to) return 1;
  try {
    // frankfurter.app is keyless + CORS-enabled (ECB reference rates).
    const res = await fetch(`https://api.frankfurter.app/latest?from=${from}&to=${to}`);
    const d = await res.json();
    const r = d?.rates?.[to];
    return typeof r === "number" && r > 0 ? r : null;
  } catch { return null; }
}

// ── expected-expense buckets (Budget tab) ───────────────────────
// Every expense category rolls up into one of four planning buckets.
export const EXPENSE_BUCKETS = [
  { key: "food",      label: "Food",      emoji: "🍜", color: "#F2A33C" },
  { key: "transport", label: "Transport", emoji: "🚇", color: "#4EA8DE" },
  { key: "bills",     label: "Bills",     emoji: "🧾", color: "#2FA56A" },
  { key: "other",     label: "Other",     emoji: "🛍️", color: "#A07CFE" },
];
export function bucketOf(category = "") {
  const c = category.toLowerCase();
  if (/food|grocer|dining|drink|meal|cafe|coffee/.test(c)) return "food";
  if (/transport|grab|taxi|mrt|bus|fuel|petrol|parking|car/.test(c)) return "transport";
  if (/bill|util|rent|subscri|phone|mobile|internet|insur|loan/.test(c)) return "bills";
  return "other";
}
// Average monthly spend per bucket over the last `lookback` months that had any
// spending (+ recurring payments in their bucket). Split/group travel bills skipped.
export function expectedByBucket(log = {}, recurring = [], asOfKey, lookback = 3) {
  const [y, m] = asOfKey.split("-").map(Number);
  const sums = { food: 0, transport: 0, bills: 0, other: 0 };
  let monthsUsed = 0;
  for (let i = 1; i <= lookback; i++) {
    const d = new Date(y, m - 1 - i, 1);
    const mKey = `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
    const month = { food: 0, transport: 0, bills: 0, other: 0 };
    let any = false;
    for (const k of Object.keys(log)) {
      if (k.slice(0, 7) !== mKey) continue;
      for (const e of log[k] || []) {
        if (e.flow === "income" || e.tripId || e.split) continue;
        month[bucketOf(e.category)] += Number(e.amountSgd) || 0; any = true;
      }
    }
    if (any) { monthsUsed++; for (const b in sums) sums[b] += month[b]; }
  }
  const out = {};
  for (const b in sums) out[b] = monthsUsed ? sums[b] / monthsUsed : 0;
  for (const r of recurring) out[bucketOf(r.category)] += Number(r.amount) || 0;
  for (const b in out) out[b] = money(out[b]);
  return { ...out, monthsUsed };
}
