import { useState } from "react";
import { THEME, CAT } from "../../constants.js";
import { Stat } from "../ui/ui.jsx";
import { fmtSgd, yearByMonth, rangeTotals, topCategories, buildInsights, foldRecurring } from "../../lib/finance.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Annual overview: 12-month bars + year totals vs budget + smart summary +
// recurring payments (managed here; counted in monthly & annual totals).
export default function FinanceAnnual({ finance, todayKey, isMobile, accent, setFinanceConfig }) {
  const thisYear = Number(todayKey.slice(0, 4));
  const [year, setYear] = useState(thisYear);

  const months = yearByMonth(finance.log, year, { includeTravel: true });
  const yrRaw = rangeTotals(finance.log, `${year}-01-01`, `${year}-12-31`, { travel: "asCategory" });
  const recurringYr = (finance.recurring || []).reduce((s, r) => s + (Number(r.amount) || 0), 0) * 12;
  const yr = { spent: yrRaw.spent + recurringYr, earned: yrRaw.earned, net: yrRaw.earned - (yrRaw.spent + recurringYr), byCat: foldRecurring(yrRaw.byCat, finance.recurring, 12) };
  const cats = topCategories(yr.byCat);
  const maxMonth = Math.max(1, ...months.map((m) => Math.max(m.spent, m.earned)));
  const budget = (finance.goals?.monthlyBudget || 0) * 12;
  const overBudget = budget > 0 && yr.spent > budget;
  const MIN_YEAR = 2026;

  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: isMobile ? 14 : 16 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ ...card, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <button onClick={() => setYear(Math.max(MIN_YEAR, year - 1))} disabled={year <= MIN_YEAR} style={navBtn(accent, year <= MIN_YEAR)}>‹</button>
        <div style={{ fontSize: 18, fontWeight: 700, color: THEME.text }}>{year}</div>
        <button onClick={() => setYear(Math.min(thisYear, year + 1))} disabled={year >= thisYear} style={navBtn(accent, year >= thisYear)}>›</button>
      </div>

      <div style={{ ...card, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
        <Stat label="SPENT" value={fmtSgd(yr.spent)} color={THEME.accentDeep} />
        <Stat label="EARNED" value={fmtSgd(yr.earned)} color="#7BC96F" />
        <Stat label={yr.net >= 0 ? "SAVED ▲" : "NET ▼"} value={fmtSgd(Math.abs(yr.net))} color={yr.net >= 0 ? "#7BC96F" : THEME.accentDeep} />
      </div>

      {budget > 0 && (
        <div style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: THEME.textDim, marginBottom: 8 }}>
            <span>ANNUAL BUDGET</span>
            <span style={{ color: overBudget ? THEME.accentDeep : THEME.textDim }}>{fmtSgd(yr.spent)} / {fmtSgd(budget)}</span>
          </div>
          <div style={{ height: 9, background: THEME.bg, borderRadius: 5, overflow: "hidden" }}>
            <div style={{ width: `${Math.min(100, budget ? (yr.spent / budget) * 100 : 0)}%`, height: "100%", background: overBudget ? THEME.accentDeep : accent }} />
          </div>
          {overBudget && <div style={{ fontSize: 11, color: THEME.accentDeep, marginTop: 6, fontWeight: 700 }}>⚠️ over annual budget by {fmtSgd(yr.spent - budget)} 💀</div>}
        </div>
      )}

      {/* smart summary (non-AI now; AI deep-dive later) */}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em" }}>🧠 SMART SUMMARY</div>
          <button disabled title="AI deep-dive — unlocks once the API key is added" style={{ background: "transparent", border: `1px dashed ${THEME.border}`, borderRadius: 8, color: THEME.textFaint, fontSize: 11, fontWeight: 600, fontFamily: "inherit", padding: "5px 10px", cursor: "not-allowed" }}>✨ AI deep-dive (soon)</button>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {buildInsights({ spent: yr.spent, earned: yr.earned, byCat: yr.byCat, budget }).map((line, i) => <div key={i} style={{ fontSize: 12.5, color: THEME.text }}>{line}</div>)}
        </div>
      </div>

      {/* monthly bars */}
      <div style={card}>
        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 12 }}>{CAT.paw} BY MONTH</div>
        <div style={{ display: "flex", alignItems: "flex-end", gap: isMobile ? 3 : 6, height: 120 }}>
          {months.map((m, i) => (
            <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, height: "100%", justifyContent: "flex-end" }}>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 2, height: "100%" }} title={`${MONTHS[i]} · spent ${fmtSgd(m.spent)} · earned ${fmtSgd(m.earned)}`}>
                <div style={{ width: isMobile ? 5 : 9, height: `${(m.spent / maxMonth) * 100}%`, minHeight: m.spent ? 2 : 0, background: `linear-gradient(180deg, ${THEME.accentDeep}, ${THEME.accentDeep}bb)`, borderRadius: "3px 3px 0 0", boxShadow: `0 2px 6px ${THEME.accentDeep}44` }} />
                <div style={{ width: isMobile ? 5 : 9, height: `${(m.earned / maxMonth) * 100}%`, minHeight: m.earned ? 2 : 0, background: "linear-gradient(180deg, #7BC96F, #7BC96Fbb)", borderRadius: "3px 3px 0 0", boxShadow: "0 2px 6px rgba(123,201,111,0.3)" }} />
              </div>
              <span style={{ fontSize: 8, color: THEME.textFaint }}>{MONTHS[i][0]}</span>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 14, marginTop: 10, fontSize: 10, color: THEME.textFaint }}>
          <span><span style={{ color: THEME.accentDeep }}>■</span> spent</span>
          <span><span style={{ color: "#7BC96F" }}>■</span> earned</span>
        </div>
      </div>

      {/* top categories of the year */}
      <div style={card}>
        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 12 }}>TOP CATEGORIES · {year}</div>
        {cats.length === 0 ? (
          <div style={{ fontSize: 12, color: THEME.textFaint, fontStyle: "italic" }}>nothing logged this year {CAT.nap}</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {cats.slice(0, 8).map((c) => (
              <div key={c.name} style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: THEME.text }}>
                <span>{c.name}</span>
                <span style={{ color: THEME.textDim, fontVariantNumeric: "tabular-nums" }}>{fmtSgd(c.amt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* recurring is now managed in the Budget tab; still folded into these totals */}
      <div style={{ background: THEME.surface, border: `1px dashed ${THEME.border}`, borderRadius: 16, padding: 14, fontSize: 11.5, color: THEME.textFaint }}>
        🔁 Recurring payments ({fmtSgd((finance.recurring || []).reduce((s, r) => s + (Number(r.amount) || 0), 0))}/mo) are managed in the <b style={{ color: accent }}>Budget</b> tab and counted in these totals.
      </div>
    </div>
  );
}

function navBtn(accent, disabled) {
  return { background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 10, color: disabled ? THEME.textFaint : accent, fontSize: 18, fontWeight: 700, fontFamily: "inherit", padding: "2px 18px", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.4 : 1, touchAction: "manipulation" };
}
