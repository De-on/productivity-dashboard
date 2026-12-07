// One-time demo data so every section looks alive (finance charts, meal log,
// progress calendar). Seeded only when those slices are empty and `demoSeeded`
// is false — it never touches the task `data` slice, and won't re-seed once set.
const pad = (n) => String(n).padStart(2, "0");
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const round2 = (n) => Math.round(n * 100) / 100;

// Singapore-leaning food list: { name, kcal, sugar(g), sodium(mg), slot }
const FOODS = [
  { name: "Kaya toast set", kcal: 450, sugar: 18, sodium: 600, slot: "morning" },
  { name: "Teh tarik", kcal: 130, sugar: 20, sodium: 60, slot: "morning" },
  { name: "Chicken rice", kcal: 600, sugar: 3, sodium: 1200, slot: "midday" },
  { name: "Laksa", kcal: 700, sugar: 6, sodium: 1500, slot: "midday" },
  { name: "Bak chor mee", kcal: 510, sugar: 4, sodium: 1100, slot: "midday" },
  { name: "Fruit bowl", kcal: 120, sugar: 22, sodium: 5, slot: "afternoon" },
  { name: "Bubble tea", kcal: 330, sugar: 38, sodium: 40, slot: "afternoon" },
  { name: "Nasi lemak", kcal: 650, sugar: 5, sodium: 900, slot: "evening" },
  { name: "Char kway teow", kcal: 740, sugar: 8, sodium: 1350, slot: "evening" },
  { name: "Salad bowl", kcal: 250, sugar: 6, sodium: 300, slot: "evening" },
  { name: "Greek yoghurt", kcal: 150, sugar: 9, sodium: 50, slot: "night" },
];

// Finance templates: { category, flow, min, max, notes[] }
const EXPENSES = [
  { category: "Food", min: 4, max: 18, notes: ["hawker lunch", "kopi + toast", "supper", "食べ放題", "拉面"] },
  { category: "Groceries", min: 15, max: 80, notes: ["NTUC run", "fruits + veg", "weekly groceries"] },
  { category: "Transport", min: 1.2, max: 28, notes: ["MRT", "Grab home", "bus", "EZ-link top up"] },
  { category: "Shopping", min: 12, max: 150, notes: ["t-shirt", "phone case", "gift", "本屋"] },
  { category: "Beauty", min: 8, max: 60, notes: ["skincare", "haircut"] },
  { category: "Entertainment", min: 6, max: 45, notes: ["movie", "arcade", "concert tix"] },
  { category: "Bills", min: 20, max: 120, notes: ["phone bill", "utilities"] },
  { category: "Subscriptions", min: 5, max: 20, notes: ["Spotify", "iCloud", "Netflix"] },
  { category: "Health", min: 6, max: 70, notes: ["pharmacy", "gym day pass", "vitamins"] },
];
const INCOME = [
  { category: "Salary", amount: 3200, note: "monthly pay" },
  { category: "Allowance", amount: 400, note: "allowance" },
  { category: "Freelance", amount: 250, note: "side gig 副业" },
];

let counter = 0;
const uid = () => `demo-${counter++}`;

export function buildDemo(todayKey) {
  const today = new Date(todayKey + "T00:00:00");
  const dayKey = (back) => { const d = new Date(today); d.setDate(d.getDate() - back); return iso(d); };

  // ── nutrition + water: last 45 days ──
  const nutrition = {};
  const water = {};
  for (let b = 0; b < 45; b++) {
    const k = dayKey(b);
    const n = 2 + Math.floor(Math.random() * 3); // 2–4 items
    const items = [];
    for (let i = 0; i < n; i++) {
      const f = pick(FOODS);
      items.push({ id: uid(), name: f.name, kcal: f.kcal, sugar: f.sugar, sodium: f.sodium, slot: f.slot });
    }
    nutrition[k] = { items };
    water[k] = Math.round(rand(800, 2400) / 100) * 100;
  }

  // ── finance: last 60 days ──
  const log = {};
  for (let b = 0; b < 60; b++) {
    const k = dayKey(b);
    const day = new Date(today); day.setDate(day.getDate() - b);
    const rows = [];
    const n = Math.floor(rand(1, 3.5)); // 1–3 expenses
    for (let i = 0; i < n; i++) {
      const t = pick(EXPENSES);
      const hour = 8 + Math.floor(Math.random() * 13);
      const ts = new Date(day); ts.setHours(hour, Math.floor(Math.random() * 60), 0, 0);
      // sprinkle a few travel (foreign-currency, CJK note) entries in the last ~12 days
      const travel = b < 12 && Math.random() < 0.25;
      const amtSgd = round2(rand(t.min, t.max));
      rows.push({
        id: uid(), ts: ts.toISOString(), dateKey: k, flow: "expense",
        category: t.category, method: pick(["PayNow", "Cash", "Credit card", "GrabPay"]),
        note: pick(t.notes), amountSgd: amtSgd,
        tz: travel ? "Asia/Tokyo" : null,
        fx: travel ? { currency: "JPY", amount: Math.round(amtSgd / 0.0088), rate: 0.0088, place: "Japan" } : null,
        photo: null,
      });
    }
    if (b === 1 || b === 31) { const inc = INCOME[0]; const ts = new Date(day); ts.setHours(9, 0, 0, 0); rows.push({ id: uid(), ts: ts.toISOString(), dateKey: k, flow: "income", category: inc.category, method: "PayNow", note: inc.note, amountSgd: inc.amount, tz: null, fx: null, photo: null }); }
    if (b === 14) { const inc = INCOME[2]; const ts = new Date(day); ts.setHours(20, 0, 0, 0); rows.push({ id: uid(), ts: ts.toISOString(), dateKey: k, flow: "income", category: inc.category, method: "PayNow", note: inc.note, amountSgd: inc.amount, tz: null, fx: null, photo: null }); }
    if (rows.length) log[k] = rows;
  }

  // ── a sample trip with split expenses (Japan, 3 people) ──
  const tripId = "trip-demo";
  const members = [{ id: "me", name: "You" }, { id: "m-sam", name: "Sam" }, { id: "m-mei", name: "Mei" }];
  const TRIP_ITEMS = [
    { cat: "Food", jpy: 4200, note: "izakaya 居酒屋", back: 2, split: true, status: "synced", settled: true },
    { cat: "Transport", jpy: 1600, note: "JR pass top-up", back: 3, split: true, status: "synced", settled: false },
    { cat: "Shopping", jpy: 8900, note: "Don Quijote 買い物", back: 4, split: true, status: "pending", settled: false },
    { cat: "Entertainment", jpy: 3000, note: "karaoke カラオケ", back: 5, split: true, status: "pending", settled: false },
    { cat: "Food", jpy: 1200, note: "conbini solo run", back: 1, split: false, status: "pending", settled: false },
  ];
  const RATE = 0.0088;
  for (const t of TRIP_ITEMS) {
    const day = new Date(today); day.setDate(day.getDate() - t.back);
    const k = iso(day); day.setHours(12 + (t.back % 6), 15, 0, 0);
    const amtSgd = round2(t.jpy * RATE);
    const entry = {
      id: uid(), ts: day.toISOString(), dateKey: k, flow: "expense", category: t.cat,
      method: pick(["Cash", "Credit card"]), note: t.note, amountSgd: amtSgd, tripId,
      tz: "Asia/Tokyo", fx: { currency: "JPY", amount: t.jpy, rate: RATE, place: "Japan" },
    };
    if (t.split) {
      const ids = members.map((m) => m.id);
      const each = Math.floor((amtSgd / ids.length) * 100) / 100;
      const shares = {}; ids.forEach((id) => { shares[id] = each; });
      shares[ids[0]] = round2(shares[ids[0]] + (amtSgd - each * ids.length));
      entry.split = { payerId: pick(ids), participants: ids, mode: "equal", shares, myStatus: t.status, settled: t.settled };
    }
    (log[k] = log[k] || []).unshift(entry);
  }

  // ── profile + goals ──
  const profile = {
    age: 25, sex: "male", ethnicity: "Chinese", country: "Singapore",
    height: 175, weight: 68, activity: "moderate", goal: "maintain", waterGoal: 2000,
    targets: { calories: 2400, protein: 122, carbs: 270, fat: 67, sugar: 60, sodium: 2000, bmr: 1680 },
  };

  // a couple of recurring monthly payments (shown only in monthly/annual)
  const recurring = [
    { id: "rec-1", name: "Phone plan", amount: 30, category: "Bills", dayOfMonth: 5, method: "Credit card" },
    { id: "rec-2", name: "Spotify", amount: 11.98, category: "Subscriptions", dayOfMonth: 12, method: "Credit card" },
    { id: "rec-3", name: "Gym membership", amount: 75, category: "Health", dayOfMonth: 1, method: "Credit card" },
  ];

  // ── fitness: last 21 days (some workouts + stretches) ──
  const EX = [["Brisk walk", 4.3], ["Running", 9.8], ["Cycling", 7.5], ["HIIT", 8], ["Strength training", 5], ["Badminton", 5.5]];
  const STRETCH_IDS = ["neck", "hamstr", "hips", "back", "fullbody"];
  const fitnessLog = {};
  for (let b = 0; b < 21; b++) {
    const k = dayKey(b);
    const exercises = [];
    if (Math.random() < 0.6) { const [name, met] = pick(EX); const minutes = Math.round(rand(20, 50)); exercises.push({ id: uid(), name, minutes, kcal: Math.round(met * 68 * (minutes / 60)) }); }
    const stretchesDone = STRETCH_IDS.filter(() => Math.random() < 0.45);
    if (exercises.length || stretchesDone.length) fitnessLog[k] = { exercises, stretchesDone };
  }

  return {
    nutrition, water, profile,
    finance: {
      log, recurring,
      trips: [{ id: tripId, name: "Tokyo 2026", dest: "Japan", tz: "Asia/Tokyo", currency: "JPY", rate: RATE, members, sheetId: "", createdKey: todayKey }],
      activeTripId: tripId,
      investments: {
        holdings: [
          { id: "h-ipl", name: "IPL Fund", type: "Fund", units: 1200, unitsSold: 200, currency: "SGD", valueSgd: 16800, note: "monthly DCA" },
          { id: "h-vwra", name: "VWRA ETF", type: "ETF", units: 14, unitsSold: 0, currency: "USD", valueSgd: 1600, note: "" },
        ],
        snapshots: (() => {
          const out = []; let v = 9000;
          for (let i = 5; i >= 0; i--) { const d = new Date(today.getFullYear(), today.getMonth() - i, 1); v += rand(1200, 2000); out.push({ id: `snap-${i}`, month: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, totalValue: round2(v), contribution: 500 }); }
          return out;
        })(),
        sheetId: "",
      },
      netWorth: {
        assets: [
          { id: "a-cash", name: "Cash & savings", valueSgd: 12500, color: "#2FA56A" },
          { id: "a-cpf", name: "CPF (OA + SA)", valueSgd: 9600, color: "#9C5BD4" },
        ],
        liabilities: [{ id: "l-cc", name: "Credit card balance", valueSgd: 800 }],
        snapshots: (() => {
          const out = []; let v = 31000;
          for (let i = 5; i >= 0; i--) { const d = new Date(today.getFullYear(), today.getMonth() - i, 1); v += rand(1400, 2600); out.push({ id: `nws-${d.getFullYear()}-${pad(d.getMonth() + 1)}`, month: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, value: round2(v) }); }
          return out;
        })(),
      },
      goals: { year: today.getFullYear(), monthlyIncome: 3600, incomeSource: "Salary", savingsRatePct: 20, investRatePct: 10, emergencyMonths: 6, monthlyBudget: 2000, expectedExpenses: 2000 },
    },
    fitness: { log: fitnessLog },
  };
}
