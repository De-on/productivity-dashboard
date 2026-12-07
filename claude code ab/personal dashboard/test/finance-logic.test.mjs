// Break-tests for the finance math: split shares, settle-up, investments,
// expected-expense calc, and the my-share sheet row. Run: node test/finance-logic.test.mjs
import {
  splitShares, tripBalances, settleUp, myShareRow, investTotals,
  expectedMonthlyExpense, toSheetRows, dayTotals, rangeTotals, yearByMonth,
} from "../src/lib/finance.js";

let fail = 0;
const approx = (a, b) => Math.abs(a - b) < 0.011;
const ck = (name, cond) => { console.log(`${cond ? "✓" : "✗ FAIL"}  ${name}`); if (!cond) fail++; };
const sum = (o) => Object.values(o).reduce((s, v) => s + v, 0);

// ── splitShares: parts always sum EXACTLY to the total (no lost/extra cents) ──
{
  for (const [amt, n] of [[10, 3], [100, 3], [0.03, 2], [99.99, 7], [1, 6], [5000.55, 4]]) {
    const ids = Array.from({ length: n }, (_, i) => `p${i}`);
    const sh = splitShares(amt, ids, "equal");
    ck(`equal split ${amt}/${n} sums to total`, approx(sum(sh), amt));
  }
  const custom = splitShares(50, ["a", "b"], "custom", { a: 20, b: 30 });
  ck("custom split respects given shares", custom.a === 20 && custom.b === 30);
  ck("no participants → empty shares (no crash)", Object.keys(splitShares(100, [], "equal")).length === 0);
}

// ── tripBalances + settleUp: everyone nets to zero; transfers balance ──
{
  const members = [{ id: "me", name: "You" }, { id: "b", name: "Sam" }, { id: "c", name: "Mei" }];
  const eq = (amt) => splitShares(amt, ["me", "b", "c"], "equal");
  const entries = [
    { amountSgd: 90, split: { payerId: "me", participants: ["me", "b", "c"], mode: "equal", shares: eq(90) } },
    { amountSgd: 30, split: { payerId: "b", participants: ["me", "b", "c"], mode: "equal", shares: eq(30) } },
    { amountSgd: 12.01, split: { payerId: "c", participants: ["me", "b"], mode: "equal", shares: splitShares(12.01, ["me", "b"], "equal") } },
  ];
  const bal = tripBalances(entries, members);
  const netSum = Object.values(bal).reduce((s, b) => s + b.net, 0);
  ck("balances net to ~0 across the group", approx(netSum, 0));
  const settles = settleUp(bal);
  // applying the settle transfers should zero everyone out
  const after = JSON.parse(JSON.stringify(bal));
  for (const s of settles) { after[s.from].net += s.amount; after[s.to].net -= s.amount; }
  ck("after settle-up everyone ~0", Object.values(after).every((b) => approx(b.net, 0)));
  ck("no self-payments in settle-up", settles.every((s) => s.from !== s.to));
  ck("all settle amounts positive", settles.every((s) => s.amount > 0));
  // entries with no split must be ignored (don't crash / don't count)
  ck("non-split + missing-split entries ignored", approx(Object.values(tripBalances([{ amountSgd: 50 }, ...entries], members)).reduce((s, b) => s + b.net, 0), 0));
}

// ── investTotals: value / invested / return ──
{
  const inv = {
    holdings: [{ valueSgd: 16800 }, { valueSgd: 1600 }],
    snapshots: [{ month: "2026-01", totalValue: 9000, contribution: 500 }, { month: "2026-02", totalValue: 11000, contribution: 500 }],
  };
  const t = investTotals(inv);
  ck("portfolio value = holdings sum", approx(t.value, 18400));
  ck("invested = sum contributions", approx(t.invested, 1000));
  ck("return = value − invested", approx(t.returnAbs, 17400));
  const empty = investTotals({});
  ck("empty investments → zeros, no crash", empty.value === 0 && empty.invested === 0 && empty.returnPct === null);
  const snapOnly = investTotals({ holdings: [], snapshots: [{ month: "2026-03", totalValue: 5000, contribution: 1000 }] });
  ck("no holdings → falls back to latest snapshot value", approx(snapOnly.value, 5000));
}

// ── expectedMonthlyExpense: averages prior months, excludes split + income ──
{
  const log = {
    "2026-04-10": [{ flow: "expense", amountSgd: 600 }, { flow: "income", amountSgd: 3000 }],
    "2026-05-10": [{ flow: "expense", amountSgd: 800 }, { flow: "expense", amountSgd: 200, split: { payerId: "me" } }],
  };
  const r = expectedMonthlyExpense(log, [{ amount: 100 }], "2026-06-15", 3);
  // months used: Apr (600) + May (800, the 200 split excluded) → avg 700 + 100 recurring = 800
  ck("expected expense excludes split + income, adds recurring", approx(r.suggested, 800) && r.monthsUsed === 2);
  ck("no data → suggested 0, no crash", expectedMonthlyExpense({}, [], "2026-06-15").suggested === 0);
}

// ── myShareRow: deterministic id + pro-rated foreign amount ──
{
  const entry = { id: "x9", dateKey: "2026-06-01", flow: "expense", category: "Food", method: "Cash", note: "ramen", amountSgd: 90, ts: new Date("2026-06-01T12:00:00Z").toISOString(), fx: { currency: "JPY", amount: 9000, rate: 0.01 } };
  const row = myShareRow(entry, 30, "me");
  ck("my-share row id is deterministic (<id>-me)", row[0] === "x9-me");
  ck("my-share amount = my share", row[6] === "30.00");
  ck("my-share foreign pro-rated (9000 × 30/90 = 3000)", row[8] === "3000");
  ck("note marked as split share", /my split share/.test(row[11]));
}

// ── toSheetRows skipSplit drops only split entries ──
{
  const log = { "2026-06-01": [{ id: "a", flow: "expense", category: "Food", amountSgd: 10 }, { id: "b", flow: "expense", category: "Food", amountSgd: 20, split: { payerId: "me" } }] };
  ck("skipSplit keeps non-split only", toSheetRows(log, { skipSplit: true }).length === 1);
  ck("default includes all", toSheetRows(log).length === 2);
}

// ── travel accounting: only my share, excluded from monthly, in annual as Travel ──
{
  const eq = (a) => splitShares(a, ["me", "b"], "equal");
  const log = {
    "2026-06-05": [
      { flow: "expense", category: "Food", amountSgd: 30 },                                            // normal
      { flow: "expense", category: "Food", amountSgd: 100, tripId: "t1", split: { payerId: "me", participants: ["me", "b"], mode: "equal", shares: eq(100) } }, // split travel, my share 50
      { flow: "expense", category: "Shopping", amountSgd: 40, tripId: "t1" },                           // solo travel (fully mine)
    ],
  };
  // day/month: travel excluded → only the normal $30
  ck("dayTotals excludes travel (only $30)", approx(dayTotals(log["2026-06-05"]).spent, 30));
  ck("weekly rangeTotals excludes travel", approx(rangeTotals(log, "2026-06-01", "2026-06-30").spent, 30));
  // annual: normal 30 + travel (my share 50 + solo 40 = 90) → 120, travel bucketed
  const annual = rangeTotals(log, "2026-01-01", "2026-12-31", { travel: "asCategory" });
  ck("annual includes travel as my share (30 + 50 + 40 = 120)", approx(annual.spent, 120));
  ck("annual buckets travel under 'Travel' (90)", approx(annual.byCat.Travel, 90) && approx(annual.byCat.Food, 30));
  ck("yearByMonth includeTravel adds my share", approx(yearByMonth(log, 2026, { includeTravel: true })[5].spent, 120));
  ck("yearByMonth default excludes travel", approx(yearByMonth(log, 2026)[5].spent, 30));
}

console.log(fail === 0 ? "\nALL FINANCE-LOGIC TESTS PASSED ✅" : `\n${fail} FAILED ❌`);
process.exit(fail === 0 ? 0 : 1);
