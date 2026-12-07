import { useState } from "react";
import { THEME, CAT, catColor } from "../../constants.js";
import { inputStyle, NumberInput, Stat } from "../ui/ui.jsx";
import { fmtSgd, rangeTotals, monthTotals, EXPENSE_BUCKETS, expectedByBucket } from "../../lib/finance.js";
import { num, money } from "../../lib/validate.js";

// Proper finance goal-setting (savings-first / "pay yourself first"):
//  • monthly take-home income
//  • savings-rate target (% of income) → auto monthly + yearly savings goal
//  • emergency fund target (months of expenses) with live progress
//  • a monthly spend budget (feeds the period/annual budget bars)
// References the 50/30/20 rule as a guide. All client-side, no AI.
const MAX = 100_000_000;

export default function FinanceGoals({ finance, todayKey, isMobile, accent, setFinanceConfig }) {
  const g = finance.goals || {};
  const incomeCats = finance.categories?.income || ["Salary"];
  const [income, setIncome] = useState(g.monthlyIncome ? String(g.monthlyIncome) : "");
  const [incomeSource, setIncomeSource] = useState(g.incomeSource || incomeCats[0] || "Salary");
  const [rate, setRate] = useState(g.savingsRatePct != null ? String(g.savingsRatePct) : "20");
  const [investRate, setInvestRate] = useState(g.investRatePct != null ? String(g.investRatePct) : "10");
  const [months, setMonths] = useState(g.emergencyMonths != null ? String(g.emergencyMonths) : "6");
  // expected expenses split into 4 buckets; total = the monthly budget.
  // Older saves only had one total → it starts in "Other" so nothing is lost.
  const initBuckets = () => {
    const b = g.expectedBreakdown;
    if (b) return Object.fromEntries(EXPENSE_BUCKETS.map((x) => [x.key, b[x.key] != null ? String(b[x.key]) : ""]));
    return { food: "", transport: "", bills: "", other: g.monthlyBudget ? String(g.monthlyBudget) : "" };
  };
  const [buckets, setBuckets] = useState(initBuckets);
  const mKey = todayKey.slice(0, 7);
  const [thisMonth, setThisMonth] = useState(g.incomeByMonth?.[mKey] != null ? String(g.incomeByMonth[mKey]) : "");
  const [saved, setSaved] = useState(false);

  const incomeN = num(income, { min: 0, max: MAX });
  const rateN = num(rate, { min: 0, max: 100 });
  const investRateN = num(investRate, { min: 0, max: 100 });
  const monthsN = num(months, { min: 0, max: 60 });
  const bucketN = Object.fromEntries(EXPENSE_BUCKETS.map((x) => [x.key, buckets[x.key] === "" ? 0 : num(buckets[x.key], { min: 0, max: MAX })]));
  const bucketsOk = EXPENSE_BUCKETS.every((x) => bucketN[x.key] !== null);
  const budgetN = bucketsOk ? money(EXPENSE_BUCKETS.reduce((s, x) => s + bucketN[x.key], 0)) : null;
  const thisMonthN = thisMonth === "" ? null : num(thisMonth, { min: 0, max: MAX });
  const thisMonthErr = thisMonth !== "" && thisMonthN === null;
  const valid = incomeN !== null && rateN !== null && monthsN !== null && bucketsOk && !thisMonthErr;

  // smart per-bucket estimate from the last few months (excludes split group bills)
  const est = expectedByBucket(finance.log, finance.recurring || [], todayKey, 3);
  const estTotal = money(EXPENSE_BUCKETS.reduce((s, x) => s + est[x.key], 0));
  const fillEstimate = () => setBuckets(Object.fromEntries(EXPENSE_BUCKETS.map((x) => [x.key, est[x.key] ? String(est[x.key]) : ""])));
  // income actually received this month vs what's expected
  const earnedThisMonth = monthTotals(finance.log, mKey).earned;
  const expectedThisMonth = thisMonthN ?? incomeN ?? 0;
  const monthName = new Date(todayKey + "T00:00:00").toLocaleDateString("en-SG", { month: "long" });

  // live actuals for THIS year
  const year = Number(todayKey.slice(0, 4));
  const monthsElapsed = Number(todayKey.slice(5, 7));
  const yr = rangeTotals(finance.log, `${year}-01-01`, `${year}-12-31`);
  const recurringMo = (finance.recurring || []).reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const avgMonthlyExpense = money(yr.spent / Math.max(1, monthsElapsed) + recurringMo);

  const monthlySave = incomeN !== null ? money(incomeN * (rateN || 0) / 100) : 0;
  const yearlySave = money(monthlySave * 12);
  const emergencyTarget = money(avgMonthlyExpense * (monthsN || 0));
  const actualSavedYtd = yr.earned - (yr.spent + recurringMo * monthsElapsed);
  const actualRate = incomeN ? Math.round((actualSavedYtd / (incomeN * monthsElapsed || 1)) * 100) : null;

  function save() {
    if (!valid) return;
    const incomeByMonth = { ...(g.incomeByMonth || {}) };
    if (thisMonthN != null) incomeByMonth[mKey] = money(thisMonthN); else delete incomeByMonth[mKey];
    setFinanceConfig({ goals: { ...g, year, monthlyIncome: money(incomeN), incomeSource, savingsRatePct: rateN, investRatePct: investRateN ?? 0, emergencyMonths: monthsN, monthlyBudget: money(budgetN || 0), expectedExpenses: budgetN, expectedBreakdown: Object.fromEntries(EXPENSE_BUCKETS.map((x) => [x.key, money(bucketN[x.key] || 0)])), incomeByMonth } });
    setSaved(true); setTimeout(() => setSaved(false), 1800);
  }

  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: isMobile ? 14 : 16 };
  const label = { fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 6 };

  // 50/30/20 split of income
  const split = incomeN ? { needs: money(incomeN * 0.5), wants: money(incomeN * 0.3), save: money(incomeN * 0.2) } : null;

  // personalized, non-AI suggestions computed from the user's actual numbers
  const topCat = Object.entries(yr.byCat).sort((a, b) => b[1] - a[1])[0];
  const suggestions = (() => {
    if (!incomeN) return [];
    const out = [];
    if (actualRate != null && rateN != null && actualRate < rateN) {
      out.push({ icon: "📉", text: `You're saving ${actualRate}% vs your ${rateN}% target — trim about ${fmtSgd(Math.max(0, (rateN - actualRate) / 100 * incomeN))}/mo to close the gap.` });
    } else if (actualRate != null) {
      out.push({ icon: "🟢", text: `Saving ${actualRate}% — at or above your ${rateN}% target. Bump the target or invest the surplus.` });
    }
    if (topCat) out.push({ icon: "🔎", text: `Biggest spend this year: ${topCat[0]} (${fmtSgd(topCat[1])}). Cutting 10% frees ~${fmtSgd(topCat[1] * 0.1 / Math.max(1, monthsElapsed))}/mo.` });
    if (recurringMo > 0) out.push({ icon: "🔁", text: `${fmtSgd(recurringMo)}/mo in recurring — cancelling one unused sub saves up to ${fmtSgd(recurringMo * 12)}/yr.` });
    if (emergencyTarget > 0) out.push({ icon: "🛟", text: `Emergency fund ~${Math.round(Math.min(1, Math.max(0, actualSavedYtd) / emergencyTarget) * 100)}% of ${fmtSgd(emergencyTarget)} — keep it in a high-yield savings account.` });
    out.push({ icon: "⚡", text: `Automate ${fmtSgd(monthlySave)} on payday so saving happens before spending.` });
    return out;
  })();

  const TIPS = [
    "Pay yourself first — move savings the day you're paid, not what's left over.",
    "Keep 3–6 months of expenses as an emergency fund before investing aggressively.",
    "Try to keep fixed costs (rent, bills, subs) under 50% of take-home.",
    "Review subscriptions monthly — small recurring charges quietly add up.",
    "Invest consistently (dollar-cost averaging) beats trying to time the market.",
    "A budget you check weekly beats a perfect budget you never open.",
  ];
  const tip = TIPS[(monthsElapsed + Number(todayKey.slice(8, 10))) % TIPS.length];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* 💰 expected income bubble */}
      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 12, background: "#7BC96F0d", border: "1px solid #7BC96F44" }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: "#7BC96F" }}>💰 Expected income</div>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1.3fr 1fr", gap: 12 }}>
          <div>
            <div style={label}>USUAL MONTHLY INCOME</div>
            <NumberInput min="0" value={income} onChange={setIncome} placeholder="take-home $" style={inputStyle()} />
          </div>
          <div>
            <div style={label}>INCOME SOURCE</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ width: 12, height: 12, borderRadius: 3, background: catColor(incomeSource, Math.max(0, incomeCats.indexOf(incomeSource)), finance.categoryColors), flexShrink: 0 }} />
              <select value={incomeSource} onChange={(e) => setIncomeSource(e.target.value)} style={inputStyle()}>
                {incomeCats.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div style={{ fontSize: 10, color: THEME.textFaint, marginTop: 4 }}>edit sources + colours in Settings</div>
          </div>
        </div>
        <div>
          <div style={label}>EXPECTED INCOME THIS MONTH ({monthName.toUpperCase()})</div>
          <NumberInput min="0" value={thisMonth} onChange={setThisMonth} placeholder={incomeN ? `same as usual (${fmtSgd(incomeN)})` : "e.g. salary + bonus"} style={{ ...inputStyle(), borderColor: thisMonthErr ? THEME.accentDeep : THEME.border }} />
          <div style={{ fontSize: 10.5, color: THEME.textFaint, marginTop: 4 }}>Only for {monthName}, e.g. a bonus or a short month. Leave blank to use your usual income.</div>
        </div>
        {expectedThisMonth > 0 && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: THEME.textDim, marginBottom: 6 }}>
              <span>RECEIVED SO FAR</span>
              <span style={{ fontVariantNumeric: "tabular-nums" }}>{fmtSgd(earnedThisMonth)} / {fmtSgd(expectedThisMonth)}</span>
            </div>
            <div style={{ height: 9, background: THEME.bg, borderRadius: 5, overflow: "hidden" }}>
              <div style={{ width: `${Math.min(100, Math.max(2, (earnedThisMonth / expectedThisMonth) * 100))}%`, height: "100%", background: "#7BC96F", borderRadius: 5 }} />
            </div>
          </div>
        )}
      </div>

      {/* 💸 expected expenses bubble (4-bucket breakdown) */}
      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 12, background: `${THEME.accentDeep}0d`, border: `1px solid ${THEME.accentDeep}44` }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: THEME.accentDeep }}>💸 Expected monthly expenses</div>
          {estTotal > 0 && (
            <button onClick={fillEstimate} title={`Average of your last ${est.monthsUsed} month(s) + recurring`} style={{ background: `${accent}1a`, border: `1px solid ${accent}55`, borderRadius: 8, color: accent, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "5px 10px", cursor: "pointer" }}>
              ✨ fill from my spending ({fmtSgd(estTotal)})
            </button>
          )}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(4, 1fr)", gap: 10 }}>
          {EXPENSE_BUCKETS.map((b) => (
            <div key={b.key}>
              <div style={{ ...label, color: b.color }}>{b.emoji} {b.label.toUpperCase()}</div>
              <NumberInput min="0" value={buckets[b.key]} onChange={(v) => setBuckets((s) => ({ ...s, [b.key]: v }))} placeholder={est[b.key] ? `~${Math.round(est[b.key])}` : "$"} style={{ ...inputStyle(), borderColor: bucketN[b.key] === null ? THEME.accentDeep : THEME.border }} />
            </div>
          ))}
        </div>
        {budgetN > 0 && (
          <div>
            <div style={{ display: "flex", height: 12, borderRadius: 6, overflow: "hidden", marginBottom: 6 }}>
              {EXPENSE_BUCKETS.map((b) => bucketN[b.key] > 0 && <div key={b.key} title={b.label} style={{ width: `${(bucketN[b.key] / budgetN) * 100}%`, background: b.color }} />)}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: THEME.text }}>
              <span style={{ color: THEME.textDim }}>Total = your monthly budget</span>
              <b style={{ fontVariantNumeric: "tabular-nums" }}>{fmtSgd(budgetN)}</b>
            </div>
          </div>
        )}
        <div style={{ fontSize: 10.5, color: THEME.textFaint }}>
          Food includes Groceries. Bills includes Subscriptions. Everything else goes in Other. {est.monthsUsed ? `Estimate uses your last ${est.monthsUsed} month${est.monthsUsed === 1 ? "" : "s"} plus recurring payments.` : "Log a few expenses and an estimate appears."}
        </div>
      </div>

      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: accent }}>🎯 Saving goals: pay yourself first</div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
          <div>
            <div style={label}>SAVINGS RATE %</div>
            <NumberInput min="0" max="100" value={rate} onChange={setRate} placeholder="20" style={inputStyle()} />
          </div>
          <div>
            <div style={label}>INVEST RATE %</div>
            <NumberInput min="0" max="100" value={investRate} onChange={setInvestRate} placeholder="10" style={inputStyle()} />
            <div style={{ fontSize: 9.5, color: THEME.textFaint, marginTop: 3 }}>{investRateN ? `${fmtSgd((incomeN || 0) * investRateN / 100)}/mo → Investments 📈` : "tracked in Investments"}</div>
          </div>
          <div>
            <div style={label}>EMERGENCY (months)</div>
            <NumberInput min="0" value={months} onChange={setMonths} placeholder="6" style={inputStyle()} />
          </div>
        </div>

        <button onClick={save} disabled={!valid} style={{ alignSelf: "flex-start", background: valid ? `${accent}26` : "transparent", border: `1px solid ${valid ? accent : THEME.border}`, borderRadius: 10, color: valid ? accent : THEME.textFaint, fontSize: 13, fontWeight: 700, fontFamily: "inherit", padding: "10px 20px", cursor: valid ? "pointer" : "not-allowed" }}>
          {saved ? "✓ Saved" : "Save goals"}
        </button>
      </div>

      {/* computed plan */}
      {incomeN ? (
        <>
          <div style={{ ...card, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
            <Stat label="SAVE / MONTH" value={fmtSgd(monthlySave)} color={accent} letterSpacing="0.06em" />
            <Stat label="SAVE / YEAR" value={fmtSgd(yearlySave)} color="#7BC96F" letterSpacing="0.06em" />
            <Stat label="EMERGENCY FUND" value={fmtSgd(emergencyTarget)} color={THEME.accent2} letterSpacing="0.06em" />
          </div>

          {/* live progress */}
          <div style={card}>
            <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 12 }}>{CAT.paw} {year} SO FAR</div>
            <Row name="Net saved YTD" value={fmtSgd(actualSavedYtd)} good={actualSavedYtd >= 0} />
            <Row name="Your savings rate" value={actualRate != null ? `${actualRate}%` : "—"} note={`target ${rateN ?? 0}%`} good={actualRate != null && actualRate >= (rateN ?? 0)} />
            <Row name="Avg monthly spend" value={fmtSgd(avgMonthlyExpense)} note="incl. recurring" />
          </div>

          {/* 50/30/20 guide */}
          {split && (
            <div style={card}>
              <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 10 }}>50 / 30 / 20 GUIDE</div>
              <div style={{ display: "flex", height: 14, borderRadius: 7, overflow: "hidden", marginBottom: 10 }}>
                <div style={{ width: "50%", background: "#3B82F6" }} />
                <div style={{ width: "30%", background: "#F2A33C" }} />
                <div style={{ width: "20%", background: "#2FA56A" }} />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: THEME.textDim }}>
                <span><b style={{ color: "#3B82F6" }}>Needs 50%</b> {fmtSgd(split.needs)}</span>
                <span><b style={{ color: "#F2A33C" }}>Wants 30%</b> {fmtSgd(split.wants)}</span>
                <span><b style={{ color: "#2FA56A" }}>Save 20%</b> {fmtSgd(split.save)}</span>
              </div>
            </div>
          )}

          {/* personalized suggestions (non-AI, computed from your numbers) */}
          <div style={card}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em" }}>💡 SUGGESTIONS FOR YOU</div>
              <button disabled title="AI suggestions — unlocks once the API key is added" style={{ background: "transparent", border: `1px dashed ${THEME.border}`, borderRadius: 8, color: THEME.textFaint, fontSize: 11, fontWeight: 600, fontFamily: "inherit", padding: "5px 10px", cursor: "not-allowed" }}>✨ AI suggestions (soon)</button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {suggestions.map((s, i) => (
                <div key={i} style={{ fontSize: 12.5, color: THEME.text, display: "flex", gap: 8 }}><span>{s.icon}</span><span>{s.text}</span></div>
              ))}
            </div>
          </div>

          {/* rotating general tips */}
          <div style={{ ...card, background: `${accent}10`, border: `1px solid ${accent}33` }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: accent, letterSpacing: "0.1em", marginBottom: 6 }}>🐾 TIP</div>
            <div style={{ fontSize: 12.5, color: THEME.text }}>{tip}</div>
          </div>
        </>
      ) : (
        <div style={{ ...card, fontSize: 12, color: THEME.textFaint, fontStyle: "italic" }}>Enter your monthly income to build a savings plan {CAT.nap}</div>
      )}

      {/* recurring payments (moved here from Annual; counted in monthly + annual totals) */}
      <Recurring
        recurring={finance.recurring || []}
        categories={finance.categories?.expense || []}
        colorFor={(name) => catColor(name, Math.max(0, (finance.categories?.expense || []).indexOf(name)), finance.categoryColors)}
        accent={accent}
        setFinanceConfig={setFinanceConfig}
      />
    </div>
  );
}

// ── recurring payments (monthly fixed costs) ──
function Recurring({ recurring, categories, colorFor, accent, setFinanceConfig }) {
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(categories[0] || "Bills");
  const [day, setDay] = useState("1");
  const total = recurring.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const ok = name.trim() && Number(amount) > 0;

  function add() {
    if (!ok) return;
    setFinanceConfig({ recurring: [...recurring, { id: `rec-${Date.now()}`, name: name.trim().slice(0, 40), amount: money(Number(amount)), category, dayOfMonth: Math.min(28, Math.max(1, Number(day) || 1)), method: "Credit card" }] });
    setName(""); setAmount("");
  }
  const remove = (id) => setFinanceConfig({ recurring: recurring.filter((r) => r.id !== id) });
  const inp = { background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.text, padding: "8px 10px", fontSize: 12, fontFamily: "inherit", width: "100%", boxSizing: "border-box" };

  return (
    <div style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em" }}>🔁 RECURRING (monthly)</div>
        <div style={{ fontSize: 12, color: THEME.textDim }}>{fmtSgd(total)}/mo · {fmtSgd(total * 12)}/yr</div>
      </div>
      <div style={{ fontSize: 10.5, color: THEME.textFaint, marginBottom: 12 }}>Fixed costs (subs, bills) — folded into your monthly & annual totals automatically.</div>
      {recurring.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 7, marginBottom: 12 }}>
          {recurring.map((r) => (
            <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 10, background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "8px 11px" }}>
              <span style={{ width: 9, height: 9, borderRadius: 3, background: colorFor(r.category), flexShrink: 0 }} />
              <span style={{ flex: 1, fontSize: 13, color: THEME.text, minWidth: 0, overflowWrap: "anywhere" }}>{r.name}</span>
              <span style={{ fontSize: 11, color: THEME.textFaint }}>day {r.dayOfMonth}</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: THEME.text }}>{fmtSgd(r.amount)}</span>
              <button onClick={() => remove(r.id)} title="Remove" style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 14, lineHeight: 1 }}>✕</button>
            </div>
          ))}
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.8fr 1fr 0.6fr auto", gap: 6, alignItems: "center" }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Netflix" style={inp} />
        <input type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[-eE+]/g, ""))} placeholder="$/mo" style={inp} />
        <select value={category} onChange={(e) => setCategory(e.target.value)} style={inp}>{categories.map((c) => <option key={c} value={c}>{c}</option>)}</select>
        <input type="number" inputMode="numeric" min="1" max="28" value={day} onChange={(e) => setDay(e.target.value.replace(/[^0-9]/g, ""))} title="Day of month" style={inp} />
        <button onClick={add} disabled={!ok} style={{ background: ok ? `${accent}26` : "transparent", border: `1px solid ${ok ? accent : THEME.border}`, borderRadius: 8, color: ok ? accent : THEME.textFaint, fontSize: 16, fontWeight: 700, fontFamily: "inherit", padding: "0 12px", cursor: ok ? "pointer" : "not-allowed" }}>＋</button>
      </div>
    </div>
  );
}

function Row({ name, value, note, good }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "7px 0", borderBottom: `1px solid ${THEME.border}` }}>
      <span style={{ fontSize: 13, color: THEME.text }}>{name}</span>
      <span style={{ display: "flex", gap: 8, alignItems: "baseline" }}>
        <b style={{ fontSize: 15, color: good === false ? THEME.accentDeep : good === true ? "#7BC96F" : THEME.text, fontVariantNumeric: "tabular-nums" }}>{value}</b>
        {note && <span style={{ fontSize: 10, color: THEME.textFaint }}>{note}</span>}
      </span>
    </div>
  );
}
