// ── Theme ───────────────────────────────────────────────────────
// Neutral tokens are CSS variables so a single [data-theme] swap on <html>
// recolours the whole app (light/dark). Accents stay literal so the
// `${accent}1e`-style alpha concatenations used across the UI keep working.
// The variable VALUES live in index.html (:root and :root[data-theme="light"]).
export const THEME = {
  bg:        "var(--c-bg)",        // app background
  surface:   "var(--c-surface)",   // cards
  surfaceAlt:"var(--c-surfaceAlt)",// raised / inputs
  border:    "var(--c-border)",
  borderLit: "var(--c-borderLit)",
  text:      "var(--c-text)",
  textDim:   "var(--c-textDim)",
  textFaint: "var(--c-textFaint)",
  accent:    "#FF8A3D",   // primary orange
  accent2:   "#FFB627",   // amber
  accentDeep:"#FF5E3A",   // deep orange-red
  font:      "'DM Mono','Fira Mono',monospace",
};

// Finance portal uses a subtly different typeface (geometric sans) so it reads as
// its own "money" space while staying clearly part of the app.
export const FINANCE_FONT = "'Space Grotesk','DM Mono',monospace";

// Health uses a rounded, friendly typeface (wellness/food-app feel).
export const HEALTH_FONT = "'Nunito','DM Mono',sans-serif";

export const STATUS = {
  todo:    { label: "To Do",       color: "#FF7A59", bg: "rgba(255,122,89,0.13)" },
  wip:     { label: "In Progress", color: "#FFB627", bg: "rgba(255,182,39,0.13)" },
  done:    { label: "Done",        color: "#7BC96F", bg: "rgba(123,201,111,0.13)" },
  blocked: { label: "Blocked",     color: "#9c8366", bg: "rgba(156,131,102,0.13)" },
};

export const STATUS_ORDER = ["todo", "wip", "done", "blocked"];

// order used by the column board (left → right)
export const COLUMN_ORDER = ["todo", "wip", "blocked", "done"];

// Trello-style board stages. Each maps 1:1 onto an existing status, so the
// Kanban board, Task List and Overview all stay in sync.
// `header` here is the *default* column colour — users can override it in
// Settings (stored in settings.boardColumns, keyed by stage.key).
export const STAGES = [
  { key: "backlog", label: "Backlog", status: "todo",    header: "#F4A07C" }, // light orange
  { key: "doing",   label: "Doing",   status: "wip",     header: "#F5C56B" }, // amber
  { key: "review",  label: "Review",  status: "blocked", header: "#E8918C" }, // rose
  { key: "done",    label: "Done",    status: "done",    header: "#86E08D" }, // green
];
export const STATUS_TO_STAGE = { todo: "backlog", wip: "doing", blocked: "review", done: "done" };

// Default editable colours for the board (overridable in Settings).
export const DEFAULT_BOARD_COLUMNS = Object.fromEntries(STAGES.map((s) => [s.key, s.header]));
export const DEFAULT_BOARD_PANEL = "#B5530F"; // warm burnt-orange board background
export const DEFAULT_BOARD_COLUMN_BODY = "#EBECF0"; // light grey column body (themeable)

// ── colour + alpha helpers ──────────────────────────────────────
// Board colours can carry an opacity, stored as an 8-digit hex (#RRGGBBAA) so a
// translucent "glassy" board (e.g. black @ 20% over the dark theme) just works
// as a plain CSS background. <input type=color> only speaks #RRGGBB, so we split
// the stored value into { hex, alpha% } for the picker and re-join on change.
// NOTE: only the board uses this — company colours stay 6-digit because they're
// alpha-concatenated elsewhere (`${color}18`), which 8-digit hex would break.
export function splitColor(v) {
  const m = String(v || "").match(/^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/);
  if (!m) return { hex: /^#[0-9a-fA-F]{3,8}$/.test(v) ? v : "#000000", alpha: 100 };
  const alpha = m[2] === undefined ? 100 : Math.round((parseInt(m[2], 16) / 255) * 100);
  return { hex: `#${m[1]}`, alpha };
}
export function joinColor(hex, alpha = 100) {
  if (alpha >= 100) return hex;
  const a = Math.max(0, Math.min(255, Math.round((alpha / 100) * 255)));
  return `${hex}${a.toString(16).padStart(2, "0")}`;
}
// True when a stored colour carries partial transparency (drives the glass blur).
export function isTranslucent(v) {
  const { alpha } = splitColor(v);
  return alpha < 100;
}

// Trello-look surface colours (this view intentionally diverges from the dark theme).
// `panel` is the default board background; it's overridable via settings.boardPanel.
export const BOARD = {
  panel: DEFAULT_BOARD_PANEL,
  column: "#EBECF0",  // light grey column body
  card: "#ffffff",
  cardText: "#1f2d3d",
  cardSub: "#6b778c",
};

// Default settings slice (persisted alongside data + changelog).
export const DEFAULT_SETTINGS = {
  boardPanel: DEFAULT_BOARD_PANEL,
  boardColumns: DEFAULT_BOARD_COLUMNS,
  boardColumnBody: DEFAULT_BOARD_COLUMN_BODY, // column body behind the cards
  theme: "dark", // "dark" | "light" — global appearance
};

export const SORT_OPTIONS = [
  { value: "manual",   label: "Manual" },
  { value: "status",   label: "By Status" },
  { value: "duration", label: "By Duration" },
];

// Preset durations for the "how long will this take" field ("" = unset).
// Canonical format: "[n] h [n] min" (either part optional, at least one).
export const DURATION_OPTIONS = ["", "15 min", "30 min", "45 min", "1 h", "1 h 30 min", "2 h", "3 h", "4 h"];

// Parse a duration string → minutes (or null). Handles "2 h", "30 min",
// "1 h 30 min", "1.5 h", and a bare number (treated as minutes).
export function parseDuration(str) {
  if (!str) return null;
  const s = String(str).toLowerCase();
  const h = s.match(/([\d.]+)\s*h/);
  const m = s.match(/([\d.]+)\s*min/);
  let total = 0, found = false;
  if (h) { total += parseFloat(h[1]) * 60; found = true; }
  if (m) { total += parseFloat(m[1]); found = true; }
  if (!found) { const n = s.match(/^\s*([\d.]+)\s*$/); if (n) { total = parseFloat(n[1]); found = true; } }
  return found && total > 0 ? Math.round(total) : null;
}

// Validate the custom-entry format: "[n] h [n] min", at least one part present.
export function isValidDuration(str) {
  if (!str) return true; // empty = no duration, allowed
  const m = String(str).trim().toLowerCase().match(/^(?:(\d+)\s*h)?\s*(?:(\d+)\s*min)?$/);
  return !!m && (m[1] !== undefined || m[2] !== undefined);
}

// ── Finance tracker ─────────────────────────────────────────────
// Default categories (user can add/remove/rename — stored in the finance slice).
export const FINANCE_CATEGORIES = {
  expense: ["Food", "Groceries", "Transport", "Shopping", "Beauty", "Health", "Bills", "Entertainment", "Travel", "Subscriptions", "Other"],
  income: ["Salary", "Freelance", "Allowance", "Refund", "Investment", "Other"],
};
export const FINANCE_METHODS = ["Cash", "PayNow", "Debit card", "Credit card", "GrabPay"];

// Common currencies for the travel toggle (code → symbol). Free-type also allowed.
export const CURRENCIES = [
  { code: "SGD", symbol: "$" }, { code: "USD", symbol: "$" }, { code: "EUR", symbol: "€" },
  { code: "GBP", symbol: "£" }, { code: "JPY", symbol: "¥" }, { code: "MYR", symbol: "RM" },
  { code: "THB", symbol: "฿" }, { code: "IDR", symbol: "Rp" }, { code: "KRW", symbol: "₩" },
  { code: "AUD", symbol: "$" }, { code: "CNY", symbol: "¥" }, { code: "HKD", symbol: "$" },
  { code: "TWD", symbol: "NT$" }, { code: "VND", symbol: "₫" }, { code: "INR", symbol: "₹" },
  { code: "PHP", symbol: "₱" },
];

// A few common travel destinations → IANA timezone (for dual local/SGT time).
export const TRAVEL_ZONES = [
  { label: "Japan", tz: "Asia/Tokyo", currency: "JPY" },
  { label: "Malaysia", tz: "Asia/Kuala_Lumpur", currency: "MYR" },
  { label: "Thailand", tz: "Asia/Bangkok", currency: "THB" },
  { label: "Indonesia (Jakarta)", tz: "Asia/Jakarta", currency: "IDR" },
  { label: "South Korea", tz: "Asia/Seoul", currency: "KRW" },
  { label: "China", tz: "Asia/Shanghai", currency: "CNY" },
  { label: "Hong Kong", tz: "Asia/Hong_Kong", currency: "HKD" },
  { label: "Taiwan", tz: "Asia/Taipei", currency: "TWD" },
  { label: "Vietnam", tz: "Asia/Ho_Chi_Minh", currency: "VND" },
  { label: "Philippines", tz: "Asia/Manila", currency: "PHP" },
  { label: "Australia (Sydney)", tz: "Australia/Sydney", currency: "AUD" },
  { label: "UK", tz: "Europe/London", currency: "GBP" },
  { label: "USA (New York)", tz: "America/New_York", currency: "USD" },
  { label: "Europe (Paris)", tz: "Europe/Paris", currency: "EUR" },
  { label: "India", tz: "Asia/Kolkata", currency: "INR" },
];

// Bold, distinct default category colours (high-contrast / ADHD-friendly).
// Users can override per-category in finance.categoryColors.
export const CAT_COLORS = ["#E8920C", "#2FA56A", "#3B82F6", "#E5604D", "#9C5BD4", "#F2A33C", "#14B8A6", "#EC4899", "#6366F1", "#84CC16", "#F59E0B", "#06B6D4"];

// Resolve a colour for a category (override → palette by index).
export function catColor(name, index = 0, overrides = {}) {
  return overrides[name] || CAT_COLORS[index % CAT_COLORS.length];
}

// Default net-worth milestones (editable per-user in the Net Worth tab).
export const DEFAULT_MILESTONES = [
  { id: "ms-ef",   label: "Emergency fund", target: 15000 },
  { id: "ms-100k", label: "First $100k",     target: 100000 },
  { id: "ms-250k", label: "$250k invested",  target: 250000 },
  { id: "ms-500k", label: "$500k net worth", target: 500000 },
];

export const DEFAULT_FINANCE = {
  log: {},                              // day-keyed: { "YYYY-MM-DD": [entry, ...] }
  categories: FINANCE_CATEGORIES,       // { expense: [...], income: [...] }
  categoryColors: {},                   // { "Food": "#E8920C", ... } user overrides
  methods: FINANCE_METHODS,
  recurring: [],                        // [{ id, name, amount, category, dayOfMonth, method }] — monthly/annual only
  trips: [],                            // [{ id, name, dest, tz, currency, rate, members:[{id,name}], sheetId, createdKey }]
  activeTripId: null,                   // currently-open trip in the Travel tab
  personalSheetId: "",                  // the user's OWN expense Google Sheet (optional; for split my-share + main sync)
  // lightweight investment tracker — holdings + monthly value snapshots; feeds Net Worth.
  investments: { holdings: [], snapshots: [], sheetId: "" },
  // editable net-worth rows (investments line is pulled in live from `investments`).
  // snapshots: monthly { month, value } points for the trend; milestones: editable goals.
  netWorth: { assets: [], liabilities: [], snapshots: [], milestones: DEFAULT_MILESTONES },
  // proper goal-setting (savings-first): income (+ source), savings rate, emergency, expected expenses, invest rate.
  goals: { year: null, monthlyIncome: 0, incomeSource: "Salary", savingsRatePct: 20, investRatePct: 10, emergencyMonths: 6, monthlyBudget: 0, expectedExpenses: null },
};

// Investment asset types (kept loose — IPL fund is the main one for now).
export const INVEST_TYPES = ["Fund", "Forex", "Stock", "ETF", "Option", "Crypto", "Bond", "Cash", "Other"];

// Water rules: increments of 100ml; 1.5L minimum, 2L optimal (per day).
export const WATER = { step: 100, min: 1500, optimal: 2000 };
export const MIN_DATE = "2026-01-01"; // app keeps no data before 2026

// ── Portals (top-level sections) ────────────────────────────────
// The app is organised into themed portals. Home is a hub that launches them;
// inside a portal the nav shows only that portal's sub-tabs + a Home button.
export const PORTALS = {
  finance: {
    label: "Finance", icon: "😼", home: "fin-day",
    tabs: [
      { key: "fin-day",      label: "Day-to-day",       icon: "🧾" },
      { key: "fin-period",   label: "Weekly / Monthly", icon: "📊" },
      { key: "fin-annual",   label: "Annual",           icon: "📆" },
      { key: "fin-budget",   label: "Budget",           icon: "🎯" },
      { key: "fin-invest",   label: "Investments",      icon: "📈" },
      { key: "fin-networth", label: "Net Worth",        icon: "💎" },
      { key: "fin-files",    label: "Files",            icon: "📁" },
      { key: "fin-settings", label: "Settings",         icon: "⚙️" },
    ],
    // grouped so the 9 tabs read as 3 calm clusters (less overwhelm, ADHD-friendly).
    groups: [
      { label: "Spending", keys: ["fin-day", "fin-period", "fin-annual"] },
      { label: "Wealth",   keys: ["fin-budget", "fin-invest", "fin-networth"] },
      { label: "Setup",    keys: ["fin-files", "fin-settings"] },
    ],
  },
  dashboard: {
    label: "Dashboard", icon: "🗂️", home: "board",
    tabs: [
      { key: "board",     label: "Board",      icon: "🗂️" },
      { key: "planner",   label: "Planner",    icon: "🗓️" },
      { key: "tasklist",  label: "Task List",  icon: "📋" },
      { key: "assistant", label: "Assistant",  icon: "🤖" },
      { key: "overview",  label: "Overview",   icon: "🐾" },
      { key: "log",       label: "Change Log", icon: "📜" },
      { key: "settings",  label: "Settings",   icon: "⚙️" },
    ],
  },
  health: {
    label: "Health", icon: "💀", home: "health-food",
    tabs: [
      { key: "health-food",    label: "Food log",        icon: "🍱" },
      { key: "health-db",      label: "Food database",   icon: "📚" },
      { key: "health-fitness", label: "Fitness",         icon: "🏃" },
      { key: "health-progress", label: "Progress",       icon: "📈" },
      { key: "health-profile", label: "Profile & goals", icon: "🎯" },
    ],
  },
};

// Per-portal accent boosters (base stays the orange-dark theme).
export const PORTAL_THEMES = {
  home:      { accent: "#FF8A3D", accent2: "#FFB627" }, // classic orange
  finance:   { accent: "#E8920C", accent2: "#FFC93C" }, // warm amber-gold (money), in the orange family
  dashboard: { accent: "#FF8A3D", accent2: "#FFB627" }, // classic orange
  health:    { accent: "#2FA56A", accent2: "#34B97D" }, // fresh wellness green
};

// Health accent set (neutrals come from the global theme so it follows light/dark).
// Green-forward + warm supporting colours = a friendly "fresh / food" feel.
export const HEALTH = {
  primary:   "#2FA56A", // fresh green
  green:     "#34B97D",
  leaf:      "#7BC96F",
  amber:     "#F2A33C", // sugar
  red:       "#E5604D", // sodium / over
  berry:     "#C45BAA",
};

// Time-of-day meal slots (Singapore-style meal log).
export const MEAL_SLOTS = [
  { key: "early",     label: "Early Morning", time: "12am – 5am",  emoji: "🥟" },
  { key: "morning",   label: "Morning",       time: "5am – 11am",  emoji: "🍞" },
  { key: "midday",    label: "Midday",        time: "11am – 2pm",  emoji: "🍜" },
  { key: "afternoon", label: "Afternoon",     time: "2pm – 5pm",   emoji: "🥪" },
  { key: "evening",   label: "Evening",       time: "5pm – 9pm",   emoji: "🍳" },
  { key: "night",     label: "Night",         time: "9pm – 12am",  emoji: "🍡" },
];

// Default daily nutrient limits (used until the user edits them).
export const DEFAULT_LIMITS = { calories: 2000, sugar: 50, sodium: 2000, protein: 60, fibre: 30 };

// Map an hour-of-day → meal slot key (for expense→food cross-logging).
export function slotForHour(h) {
  if (h < 5) return "early";
  if (h < 11) return "morning";
  if (h < 14) return "midday";
  if (h < 17) return "afternoon";
  if (h < 21) return "evening";
  return "night";
}
// Representative hour for a slot (for food→expense cross-logging timestamps).
export const SLOT_HOUR = { early: 3, morning: 8, midday: 12, afternoon: 15, evening: 19, night: 22 };

// ── Fitness ─────────────────────────────────────────────────────
// Common exercises with MET values → kcal = MET × weightKg × hours.
export const COMMON_EXERCISES = [
  // speed: "walk" | "cycle" → an optional km/h box refines the MET
  { name: "Walking", met: 3.5, emoji: "🚶", speed: "walk" },
  { name: "Brisk walk", met: 4.3, emoji: "🚶‍♂️", speed: "walk" },
  { name: "Cycling", met: 7.5, emoji: "🚴", speed: "cycle" },
  { name: "Snowboarding", met: 5.3, emoji: "🏂" },
  { name: "Swimming", met: 8.3, emoji: "🏊" },
  { name: "HIIT", met: 8.0, emoji: "🔥" },
  { name: "Strength training", met: 5.0, emoji: "🏋️" },
  { name: "Yoga", met: 2.5, emoji: "🧘" },
  { name: "Jump rope", met: 11.0, emoji: "🪢" },
  { name: "Stair climbing", met: 8.0, emoji: "🪜" },
  { name: "Dancing", met: 5.0, emoji: "💃" },
  { name: "Pilates", met: 3.0, emoji: "🤸" },
  { name: "Tai Chi", met: 3.5, emoji: "☯️" },
];
// Removed from the picker but still recognised for old logs (emoji + recalculation).
export const LEGACY_EXERCISES = [
  { name: "Running", met: 9.8, emoji: "🏃" },
  { name: "Basketball", met: 6.5, emoji: "🏀" },
  { name: "Badminton", met: 5.5, emoji: "🏸" },
];
// "Other" workouts: pick how hard it felt.
export const CUSTOM_INTENSITY = [
  { key: "light", label: "Light (easy, can chat)", met: 3 },
  { key: "moderate", label: "Moderate (a bit puffed)", met: 5 },
  { key: "vigorous", label: "Vigorous (hard to talk)", met: 8 },
];
// MET from speed. Walking: ACSM walking equation. Cycling: Compendium speed bands.
export function metFromSpeed(type, kmh) {
  const v = Number(kmh);
  if (!v || v <= 0) return null;
  if (type === "walk") return Math.round(((0.1 * (v * 1000 / 60) + 3.5) / 3.5) * 10) / 10;
  if (type === "cycle") return v < 16 ? 4 : v < 19 ? 6.8 : v < 22 ? 8 : v < 25 ? 10 : v < 30 ? 12 : 15.8;
  return null;
}
export const exerciseEmoji = (name = "") =>
  [...COMMON_EXERCISES, ...LEGACY_EXERCISES].find((e) => name === e.name || name.startsWith(e.name + " ·"))?.emoji || "🏃";

// kcal burned for an exercise: MET × weight(kg) × (minutes/60).
export function exerciseKcal(met, minutes, weightKg = 68) {
  return Math.round((Number(met) || 0) * weightKg * ((Number(minutes) || 0) / 60));
}

// Stretch LIBRARY — a weekly plan of 14 (2 per day). `day` is 0=Mon … 6=Sun, so
// the app auto-shows today's pair (the routine differs daily, repeats weekly).
// All editable — the user can repoint URLs, rename, change the day, or add more.
const ytq = (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q + " stretch routine")}`;
export const STRETCHES = [
  { id: "neck",      name: "Neck & shoulders",  mins: 5,  color: "#2FA56A", day: 0, url: ytq("neck shoulder") },
  { id: "hamstr",    name: "Hamstrings",        mins: 6,  color: "#3B82F6", day: 0, url: ytq("hamstring") },
  { id: "shoulders", name: "Shoulder mobility", mins: 5,  color: "#14B8A6", day: 1, url: ytq("shoulder mobility") },
  { id: "hipflex",   name: "Hip flexors",       mins: 7,  color: "#F2A33C", day: 1, url: ytq("hip flexor") },
  { id: "upperback", name: "Upper back",        mins: 5,  color: "#6366F1", day: 2, url: ytq("upper back") },
  { id: "glutes",    name: "Glutes",            mins: 6,  color: "#EC4899", day: 2, url: ytq("glute") },
  { id: "chest",     name: "Chest opener",      mins: 5,  color: "#F59E0B", day: 3, url: ytq("chest opener") },
  { id: "quads",     name: "Quads",             mins: 6,  color: "#84CC16", day: 3, url: ytq("quad") },
  { id: "lowerback", name: "Lower back",        mins: 5,  color: "#9C5BD4", day: 4, url: ytq("lower back") },
  { id: "calves",    name: "Calves",            mins: 4,  color: "#06B6D4", day: 4, url: ytq("calf") },
  { id: "spine",     name: "Spine twist",       mins: 5,  color: "#E5604D", day: 5, url: ytq("spinal twist") },
  { id: "sidebody",  name: "Side body",         mins: 5,  color: "#2FA56A", day: 5, url: ytq("side body") },
  { id: "wrists",    name: "Wrists & forearms", mins: 4,  color: "#3B82F6", day: 6, url: ytq("wrist forearm") },
  { id: "fullbody",  name: "Full-body flow",    mins: 10, color: "#C45BAA", day: 6, url: ytq("full body") },
];

// Mon-start day index for today (0=Mon … 6=Sun).
export const dowMon = (d = new Date()) => (d.getDay() + 6) % 7;
// Today's stretch set from a library (those assigned to today's weekday).
// `type` is "stretch" (default for older items) or "physio".
export const MOVE_TYPES = [
  { key: "strength", label: "Strength",  emoji: "🏋️", color: "#E5604D" },
  { key: "stretch",  label: "Stretches", emoji: "🧘", color: "#F2A33C" },
  { key: "physio",   label: "Physio",    emoji: "🩺", color: "#A07CFE" },
];
export const moveType = (s) => (s?.type === "physio" || s?.type === "strength" ? s.type : "stretch");
// Everything the weekly plan schedules for one weekday (0 = Mon), strength first.
export function movesForDay(list = STRETCHES, dow = dowMon()) {
  const order = { strength: 0, stretch: 1, physio: 2 };
  return list.filter((s) => (s.day ?? 0) === dow).sort((a, b) => order[moveType(a)] - order[moveType(b)]);
}
export function stretchesForToday(list = STRETCHES, dow = dowMon(), type = "stretch") {
  const ofType = list.filter((s) => moveType(s) === type);
  const today = ofType.filter((s) => (s.day ?? 0) === dow);
  if (today.length || type === "physio") return today;
  return ofType.slice(0, 2); // stretch fallback if none tagged for today
}
// Daily activity targets (Profile & goals) — how many of each to hit per day.
// Only workouts have a fixed fallback; strength / stretches / physio fall back to
// whatever the weekly plan schedules for that weekday (see lib/dayScore.js dailyTargets).
export const DEFAULT_DAILY_ACTIVITY = { exercises: 1 };
export const DOW_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const DEFAULT_FITNESS = { log: {} }; // day-keyed: { "YYYY-MM-DD": { exercises:[], stretchesDone:[] } }

// Which portal a given view key belongs to.
export function portalOf(view) {
  if (view === "home") return "home";
  if (view.startsWith("fin-")) return "finance";
  if (view.startsWith("health-")) return "health";
  return "dashboard";
}

// playful cat flavour
export const CAT = {
  mascot: "🐱",
  paw: "🐾",
  nap: "😺",
  love: "😻",
  empty: "🙀",
};
