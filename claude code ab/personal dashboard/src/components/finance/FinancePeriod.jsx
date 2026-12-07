import { useState, useMemo } from "react";
import { THEME, CAT, catColor } from "../../constants.js";
import { Stat, Seg } from "../ui/ui.jsx";
import { fmtSgd, rangeTotals, topCategories, monthRange, pad, dateKey, buildInsights, periodBudget, foldRecurring, dualTime } from "../../lib/finance.js";
import { categoryVibe } from "../../lib/vibes.js";

// Weekly = one consolidated card (range + arrows + spent/earned/net + day bars).
// Monthly = donut. Both: budget check + warning + a non-AI smart summary (with a
// dormant AI deep-dive button). Recurring lives in the Annual view.
export default function FinancePeriod({ finance, todayKey, isMobile, accent }) {
  const [mode, setMode] = useState("week");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState(null);
  const [pinned, setPinned] = useState(null); // index of the tapped day (weekly)
  const changePeriod = (fn) => { fn(); setSelected(null); setPinned(null); };
  // custom range (any two dates). Recurring payments aren't pro-rated into it; they live in Monthly / Annual.
  const [cFrom, setCFrom] = useState(todayKey.slice(0, 8) + "01");
  const [cTo, setCTo] = useState(todayKey);

  const allCats = finance.categories?.expense || [];
  const colorFor = (name) => catColor(name, Math.max(0, allCats.indexOf(name)), finance.categoryColors);
  const recurringMo = (finance.recurring || []).reduce((s, r) => s + (Number(r.amount) || 0), 0);

  // All period aggregation is memoized so a water tap / unrelated state change
  // doesn't re-scan the whole finance log. Output is identical.
  const { start, end, label, days, t, spent, net, cats, vibes, budget, over, insights } = useMemo(() => {
    const today = new Date(todayKey + "T00:00:00");
    let start, end, label, days = [];
    if (mode === "week") {
      const base = new Date(today);
      base.setDate(base.getDate() - ((base.getDay() + 6) % 7) + offset * 7);
      for (let i = 0; i < 7; i++) { const d = new Date(base); d.setDate(base.getDate() + i); days.push(dateKey(d)); }
      start = days[0]; end = days[6];
      const sun = new Date(base); sun.setDate(base.getDate() + 6);
      label = `${base.toLocaleDateString("en-SG", { day: "numeric", month: "short" })} – ${sun.toLocaleDateString("en-SG", { day: "numeric", month: "short" })}`;
    } else if (mode === "custom") {
      start = cFrom <= cTo ? cFrom : cTo; end = cFrom <= cTo ? cTo : cFrom;
      const f = (k) => new Date(k + "T00:00:00").toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" });
      label = `${f(start)} – ${f(end)}`;
    } else {
      const d = new Date(today.getFullYear(), today.getMonth() + offset, 1);
      const r = monthRange(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); start = r.start; end = r.end;
      label = d.toLocaleDateString("en-SG", { month: "long", year: "numeric" });
    }
    const t = rangeTotals(finance.log, start, end);
    // recurring counts toward monthly spend (not weekly) — folded into byCat too
    // so the donut/legend/budget bar agree with the headline total.
    const spent = mode === "month" ? t.spent + recurringMo : t.spent;
    const byCat = mode === "month" ? foldRecurring(t.byCat, finance.recurring, 1) : t.byCat;
    const cats = topCategories(byCat);
    const vibes = cats.map((c) => ({ name: c.name, msg: categoryVibe(c.name, c.amt, mode === "week" ? "week" : "month") })).filter((v) => v.msg);
    // a custom range gets the monthly budget pro-rated by its length
    const nDays = Math.round((new Date(end + "T00:00:00") - new Date(start + "T00:00:00")) / 86400000) + 1;
    const budget = mode === "custom" ? Math.round(((finance.goals?.monthlyBudget || 0) * nDays) / 30.4) : periodBudget(finance.goals?.monthlyBudget, mode);
    return { start, end, label, days, t, spent, net: t.earned - spent, cats, vibes, budget, over: budget > 0 && spent > budget, insights: buildInsights({ spent, earned: t.earned, budget }) };
  }, [finance.log, finance.recurring, finance.goals?.monthlyBudget, mode, offset, todayKey, recurringMo, cFrom, cTo]);

  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: isMobile ? 14 : 16 };
  const dateInput = { background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 10, color: THEME.text, fontSize: 13, fontFamily: "inherit", padding: "8px 10px", minWidth: 0, flex: 1, boxSizing: "border-box" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* ── one consolidated card: toggle + nav + totals + chart ── */}
      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", gap: 6 }}>
          <Seg flex active={mode === "week"} onClick={() => changePeriod(() => { setMode("week"); setOffset(0); })} accent={accent}>Weekly</Seg>
          <Seg flex active={mode === "month"} onClick={() => changePeriod(() => { setMode("month"); setOffset(0); })} accent={accent}>Monthly</Seg>
          <Seg flex active={mode === "custom"} onClick={() => changePeriod(() => { setMode("custom"); setOffset(0); })} accent={accent}>Custom</Seg>
        </div>

        {mode === "custom" ? (
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="date" value={cFrom} max={cTo} onChange={(e) => { const v = e.target.value; if (v) changePeriod(() => { setCFrom(v); if (v > cTo) setCTo(v); }); }} aria-label="From" style={dateInput} />
            <span style={{ color: THEME.textFaint, fontSize: 12 }}>to</span>
            <input type="date" value={cTo} min={cFrom} max={todayKey} onChange={(e) => { const v = e.target.value; if (v) changePeriod(() => { setCTo(v); if (v < cFrom) setCFrom(v); }); }} aria-label="To" style={dateInput} />
          </div>
        ) : (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <NavBtn onClick={() => changePeriod(() => setOffset(offset - 1))} accent={accent}>‹</NavBtn>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: THEME.text }}>{label}</div>
            {offset !== 0 && <button onClick={() => changePeriod(() => setOffset(0))} style={{ background: "transparent", border: "none", color: accent, fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>jump to current</button>}
          </div>
          <NavBtn onClick={() => changePeriod(() => setOffset(Math.min(0, offset + 1)))} accent={accent} disabled={offset >= 0}>›</NavBtn>
        </div>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10, borderTop: `1px solid ${THEME.border}`, borderBottom: `1px solid ${THEME.border}`, padding: "12px 0" }}>
          <Stat label="SPENT" value={fmtSgd(spent)} color={THEME.accentDeep} />
          <Stat label="EARNED" value={fmtSgd(t.earned)} color="#7BC96F" />
          <Stat label={net >= 0 ? "NET ▲" : "NET ▼"} value={fmtSgd(Math.abs(net))} color={net >= 0 ? "#7BC96F" : THEME.accentDeep} />
        </div>

        {/* budget bar + warning */}
        {budget > 0 && (
          <div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: THEME.textDim, marginBottom: 6 }}>
              <span>{mode === "week" ? "WEEKLY" : mode === "custom" ? "RANGE (PRO-RATED)" : "MONTHLY"} BUDGET</span>
              <span style={{ color: over ? THEME.accentDeep : THEME.textDim }}>{fmtSgd(spent)} / {fmtSgd(budget)}</span>
            </div>
            <Bar pct={Math.min(1, spent / budget)} color={over ? THEME.accentDeep : accent} />
            {over && <div style={{ fontSize: 11, color: THEME.accentDeep, marginTop: 6, fontWeight: 700 }}>⚠️ over budget by {fmtSgd(spent - budget)} 💀</div>}
          </div>
        )}

        {/* chart */}
        {mode === "week"
          ? <DayBars days={days} log={finance.log} colorFor={colorFor} selected={selected} onSelectCat={setSelected} pinned={pinned} setPinned={setPinned} accent={accent} isMobile={isMobile} />
          : cats.length > 0 && <div style={{ display: "flex", justifyContent: "center" }}><Donut cats={cats} total={spent} selected={selected} onSelect={setSelected} colorFor={colorFor} accent={accent} /></div>}
      </div>

      {/* vibe chips */}
      {vibes.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {vibes.map((v) => (
            <div key={v.name} style={{ background: `${colorFor(v.name)}1c`, border: `1px solid ${colorFor(v.name)}55`, borderRadius: 10, padding: "7px 11px", fontSize: 12, color: THEME.text }}>
              <b style={{ color: colorFor(v.name) }}>{v.name}</b> · {v.msg}
            </div>
          ))}
        </div>
      )}

      {/* smart summary (non-AI now; AI deep-dive later) */}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em" }}>🧠 SMART SUMMARY</div>
          <button disabled title="AI deep-dive — unlocks once the API key is added" style={{ background: "transparent", border: `1px dashed ${THEME.border}`, borderRadius: 8, color: THEME.textFaint, fontSize: 11, fontWeight: 600, fontFamily: "inherit", padding: "5px 10px", cursor: "not-allowed" }}>✨ AI deep-dive (soon)</button>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {insights.map((line, i) => <div key={i} style={{ fontSize: 12.5, color: THEME.text }}>{line}</div>)}
        </div>
      </div>

      {/* category legend (tap to highlight) */}
      {cats.length > 0 && (
        <div style={card}>
          <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
            {cats.map((c) => {
              const on = selected === c.name, dim = selected && !on;
              return (
                <button key={c.name} onClick={() => setSelected(on ? null : c.name)} style={{ textAlign: "left", background: on ? `${colorFor(c.name)}1c` : "transparent", border: "none", borderRadius: 8, padding: "5px 7px", cursor: "pointer", fontFamily: "inherit", opacity: dim ? 0.45 : 1, transition: "all 0.15s" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, color: THEME.text, marginBottom: 4, alignItems: "center", gap: 8 }}>
                    <span style={{ display: "flex", alignItems: "center", gap: 7 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: colorFor(c.name), flexShrink: 0 }} />{c.name}</span>
                    <span style={{ color: THEME.textDim, fontVariantNumeric: "tabular-nums" }}>{fmtSgd(c.amt)} · {Math.round((c.amt / spent) * 100)}%</span>
                  </div>
                  <Bar pct={c.amt / cats[0].amt} color={colorFor(c.name)} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* every transaction in the period (all by default). Tapping a day bar / category narrows it. */}
      <TransactionLog
        log={finance.log} recurring={mode === "month" ? finance.recurring : []}
        start={start} end={end}
        pinnedDay={mode === "week" && pinned != null ? days[pinned] : null} onClearDay={() => setPinned(null)}
        category={selected} setCategory={setSelected}
        colorFor={colorFor} accent={accent} card={card}
      />
    </div>
  );
}

// ── every transaction in the period: income + expenses, newest first by default ──
// A small filter/sort button (top right) opens type / category / payment-method filters and a sort.
const SORTS = [
  { key: "new",  label: "Newest first" },
  { key: "old",  label: "Oldest first" },
  { key: "high", label: "Highest amount" },
  { key: "low",  label: "Lowest amount" },
  { key: "cat",  label: "Category A–Z" },
];
function TransactionLog({ log, recurring = [], start, end, pinnedDay, onClearDay, category, setCategory, colorFor, accent, card }) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState("all");     // all | expense | income
  const [method, setMethod] = useState("");    // "" = any payment method
  const [sort, setSort] = useState("new");
  const from = pinnedDay || start, to = pinnedDay || end;

  const inRange = [];
  for (const k of Object.keys(log)) {
    if (k < from || k > to) continue;
    for (const e of log[k] || []) inRange.push({ ...e, dateKey: e.dateKey || k });
  }
  const cats = [...new Set(inRange.map((e) => e.category).filter(Boolean))].sort();
  const methods = [...new Set(inRange.map((e) => e.method).filter(Boolean))].sort();
  const isIncome = (e) => e.flow === "income";
  const when = (e) => e.dateKey + (e.ts || "");
  const amt = (e) => Math.abs(Number(e.amountSgd) || 0);

  const rows = inRange
    .filter((e) => (type === "all" || (type === "income") === isIncome(e)) && (!category || e.category === category) && (!method || e.method === method))
    .sort((a, b) => sort === "old" ? when(a).localeCompare(when(b))
      : sort === "high" ? amt(b) - amt(a)
      : sort === "low" ? amt(a) - amt(b)
      : sort === "cat" ? (a.category || "").localeCompare(b.category || "") || when(b).localeCompare(when(a))
      : when(b).localeCompare(when(a)));
  // recurring payments belong to the month view only; they're expenses with no single date
  const recur = pinnedDay || type === "income" ? [] : (recurring || []).filter((r) => Number(r.amount) > 0 && (!category || r.category === category) && (!method || r.method === method));

  const spent = rows.filter((e) => !isIncome(e)).reduce((s, e) => s + amt(e), 0) + recur.reduce((s, r) => s + Number(r.amount), 0);
  const earned = rows.filter(isIncome).reduce((s, e) => s + amt(e), 0);
  const count = rows.length + recur.length;
  const active = type !== "all" || !!method || !!category || !!pinnedDay || sort !== "new";
  const reset = () => { setType("all"); setMethod(""); setCategory(null); setSort("new"); if (pinnedDay) onClearDay(); };
  const dayLabel = (k) => new Date(k + "T00:00:00").toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short" });
  const showDate = from !== to;

  const sel = { background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.text, fontSize: 12.5, fontFamily: "inherit", padding: "7px 8px", minWidth: 0, width: "100%", boxSizing: "border-box" };
  const lab = { fontSize: 9.5, fontWeight: 800, color: THEME.textFaint, letterSpacing: "0.1em", marginBottom: 4 };
  const chip = (text, onX) => (
    <span key={text} style={{ display: "inline-flex", alignItems: "center", gap: 5, background: `${accent}1a`, border: `1px solid ${accent}55`, color: accent, borderRadius: 999, padding: "2px 9px", fontSize: 11, fontWeight: 700 }}>
      {text}<button onClick={onX} title="Clear" style={{ background: "transparent", border: "none", color: accent, cursor: "pointer", padding: 0, fontSize: 12, lineHeight: 1 }}>✕</button>
    </span>
  );

  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em" }}>🧾 {active ? "TRANSACTIONS" : "ALL TRANSACTIONS"} · {count}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort transactions" title="Sort"
            style={{ background: THEME.bg, border: `1px solid ${sort !== "new" ? accent : THEME.border}`, borderRadius: 8, color: THEME.text, fontSize: 12, fontFamily: "inherit", padding: "5px 6px", maxWidth: 130 }}>
            {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
          <span style={{ fontSize: 12.5, fontWeight: 800, fontVariantNumeric: "tabular-nums", textAlign: "right" }}>
            <span style={{ color: THEME.accentDeep }}>−{fmtSgd(spent)}</span>{earned > 0 && <span style={{ color: "#7BC96F" }}> · +{fmtSgd(earned)}</span>}
          </span>
          <button onClick={() => setOpen((o) => !o)} title="Filter & sort" aria-label="Filter and sort" aria-expanded={open}
            style={{ position: "relative", width: 30, height: 30, display: "flex", alignItems: "center", justifyContent: "center", background: open || active ? `${accent}1e` : "transparent", border: `1px solid ${open || active ? accent : THEME.border}`, borderRadius: 8, color: open || active ? accent : THEME.textDim, cursor: "pointer", padding: 0, touchAction: "manipulation" }}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M2 4h12M4.5 8h7M7 12h2" /></svg>
            {active && <span style={{ position: "absolute", top: -3, right: -3, width: 8, height: 8, borderRadius: "50%", background: accent }} />}
          </button>
        </div>
      </div>

      {open && (
        <div style={{ marginTop: 10, background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
          <div>
            <div style={lab}>SHOW</div>
            <div style={{ display: "flex", gap: 6 }}>
              {[["all", "All"], ["expense", "Expenses"], ["income", "Income"]].map(([k, t]) => (
                <button key={k} onClick={() => setType(k)} style={{ flex: 1, background: type === k ? `${accent}22` : "transparent", border: `1px solid ${type === k ? accent : THEME.border}`, borderRadius: 8, color: type === k ? accent : THEME.textDim, fontSize: 12, fontWeight: 700, fontFamily: "inherit", padding: "7px 6px", cursor: "pointer" }}>{t}</button>
              ))}
            </div>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <div style={lab}>CATEGORY</div>
              <select value={category || ""} onChange={(e) => setCategory(e.target.value || null)} style={sel}>
                <option value="">All categories</option>
                {[...new Set([...cats, ...(category && !cats.includes(category) ? [category] : [])])].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <div style={lab}>PAID WITH</div>
              <select value={method} onChange={(e) => setMethod(e.target.value)} style={sel}>
                <option value="">Any method</option>
                {methods.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
          </div>
          <div>
            <div style={lab}>SORT BY</div>
            <select value={sort} onChange={(e) => setSort(e.target.value)} style={sel}>
              {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </div>
          {active && <button onClick={reset} style={{ alignSelf: "flex-start", background: "transparent", border: "none", color: accent, fontSize: 12, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", padding: 0 }}>↺ reset filters</button>}
        </div>
      )}

      {(pinnedDay || category || type !== "all" || method) && (
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
          {pinnedDay && chip(dayLabel(pinnedDay), onClearDay)}
          {category && chip(category, () => setCategory(null))}
          {type !== "all" && chip(type === "income" ? "Income" : "Expenses", () => setType("all"))}
          {method && chip(method, () => setMethod(""))}
        </div>
      )}

      <div style={{ marginTop: 10 }}>
        {count === 0 ? (
          <div style={{ fontSize: 12, color: THEME.textFaint, fontStyle: "italic" }}>nothing logged here {CAT.nap}</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {rows.map((e) => (
              <Row key={e.id} income={isIncome(e)} color={colorFor(e.category)} top={e.note || e.category}
                sub={`${showDate ? dayLabel(e.dateKey) + " · " : ""}${dualTime(e)} · ${e.category}${e.method ? ` · ${e.method}` : ""}${e._travel ? " · ✈️" : ""}`}
                amt={e.amountSgd} />
            ))}
            {recur.map((r, i) => (
              <Row key={`r${i}`} color={colorFor(r.category)} top={r.name || r.category} sub={`🔁 recurring · ${r.category}`} amt={r.amount} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
function Row({ color, top, sub, amt, income }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "8px 11px" }}>
      <span style={{ width: 9, height: 9, borderRadius: 3, background: color, flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: THEME.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{top}</div>
        <div style={{ fontSize: 10.5, color: THEME.textFaint, marginTop: 2 }}>{sub}</div>
      </div>
      <span style={{ fontSize: 13, fontWeight: 700, color: income ? "#7BC96F" : THEME.text, fontVariantNumeric: "tabular-nums" }}>{income ? "+" : ""}{fmtSgd(Number(amt) || 0)}</span>
    </div>
  );
}

// ── day-by-day stacked bars (interactive: hover/tap a day → breakdown numbers) ──
function DayBars({ days, log, colorFor, selected, onSelectCat, pinned, setPinned, accent, isMobile }) {
  const LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const perDay = days.map((k) => {
    const byCat = {}; let total = 0;
    for (const e of log[k] || []) {
      if (e.flow === "income") continue;
      const a = Number(e.amountSgd) || 0;
      byCat[e.category] = (byCat[e.category] || 0) + a; total += a;
    }
    return { key: k, byCat, total, rows: Object.entries(byCat).sort((a, b) => b[1] - a[1]) };
  });
  const max = Math.max(1, ...perDay.map((d) => d.total));
  const H = 150;
  const [hover, setHover] = useState(null);
  const active = hover != null ? hover : pinned;          // hover preview, click to pin
  const act = active != null ? perDay[active] : null;
  const dayLabel = (k) => new Date(k + "T00:00:00").toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short" });

  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: isMobile ? 6 : 10, height: H }}>
        {perDay.map((d, i) => {
          const on = active === i;
          return (
            <div key={i}
              onMouseEnter={() => !isMobile && setHover(i)} onMouseLeave={() => !isMobile && setHover(null)}
              onClick={() => setPinned(pinned === i ? null : i)}
              style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", height: "100%", justifyContent: "flex-end", gap: 4, cursor: "pointer", touchAction: "manipulation" }}>
              <div style={{ fontSize: 9.5, color: on ? accent : THEME.textFaint, fontWeight: on ? 800 : 400, fontVariantNumeric: "tabular-nums", transition: "all 0.15s" }}>{d.total ? Math.round(d.total) : ""}</div>
              <div style={{ width: "100%", maxWidth: 34, display: "flex", flexDirection: "column-reverse", borderRadius: 7, overflow: "hidden", background: THEME.bg, boxShadow: on ? `0 4px 14px ${accent}55, inset 0 0 0 1.5px ${accent}` : "0 2px 6px rgba(0,0,0,0.28)", transform: on ? "translateY(-2px)" : "none", transition: "all 0.18s" }}>
                {d.rows.map(([cat, amt]) => (
                  <div key={cat} onClick={(e) => { e.stopPropagation(); onSelectCat(selected === cat ? null : cat); setPinned(i); }}
                    style={{ height: (amt / max) * (H - 26), background: colorFor(cat), opacity: selected && selected !== cat ? 0.22 : 1, boxShadow: "inset 0 1px 0 rgba(255,255,255,0.18)", transition: "opacity 0.15s" }} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ display: "flex", gap: isMobile ? 6 : 10, marginTop: 6 }}>
        {LABELS.map((l, i) => <div key={l} style={{ flex: 1, textAlign: "center", fontSize: 10, fontWeight: active === i ? 800 : 400, color: active === i ? accent : THEME.textFaint }}>{l[0]}</div>)}
      </div>

      {/* breakdown panel for the hovered/pinned day */}
      {act && act.total > 0 ? (
        <div style={{ marginTop: 12, background: THEME.bg, border: `1px solid ${accent}44`, borderRadius: 12, padding: "11px 13px", boxShadow: "0 6px 18px rgba(0,0,0,0.25)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8 }}>
            <span style={{ fontSize: 12.5, fontWeight: 800, color: THEME.text }}>{dayLabel(act.key)}</span>
            <span style={{ fontSize: 14, fontWeight: 800, color: accent, fontVariantNumeric: "tabular-nums" }}>{fmtSgd(act.total)}</span>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            {act.rows.map(([cat, amt]) => (
              <div key={cat} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12 }}>
                <span style={{ width: 9, height: 9, borderRadius: 3, background: colorFor(cat), flexShrink: 0 }} />
                <span style={{ flex: 1, color: THEME.text }}>{cat}</span>
                <span style={{ color: THEME.textDim, fontVariantNumeric: "tabular-nums" }}>{fmtSgd(amt)}</span>
                <span style={{ color: THEME.textFaint, width: 38, textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{Math.round((amt / act.total) * 100)}%</span>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{ marginTop: 10, fontSize: 11, color: THEME.textFaint, textAlign: "center" }}>{isMobile ? "tap" : "hover or tap"} a bar to see the breakdown 🐾</div>
      )}
    </div>
  );
}

// ── shared pieces (Stat + Seg come from ui.jsx) ──
function NavBtn({ onClick, accent, disabled, children }) {
  return <button onClick={onClick} disabled={disabled} style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 10, color: disabled ? THEME.textFaint : accent, fontSize: 18, fontWeight: 700, fontFamily: "inherit", padding: "2px 16px", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.4 : 1, touchAction: "manipulation" }}>{children}</button>;
}
function Bar({ pct, color }) {
  return <div style={{ height: 9, background: THEME.bg, borderRadius: 5, overflow: "hidden", boxShadow: "inset 0 1px 3px rgba(0,0,0,0.3)" }}><div style={{ width: `${Math.max(2, pct * 100)}%`, height: "100%", background: `linear-gradient(180deg, ${color}, ${color}cc)`, borderRadius: 5, boxShadow: `0 0 8px ${color}66`, transition: "width 0.3s" }} /></div>;
}
function Donut({ cats, total, selected, onSelect, colorFor, accent }) {
  const size = 150, stroke = 22, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  let offset = 0;
  const sel = cats.find((x) => x.name === selected);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ filter: "drop-shadow(0 4px 10px rgba(0,0,0,0.32))" }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={THEME.bg} strokeWidth={stroke} />
      {cats.map((cat) => {
        const frac = total ? cat.amt / total : 0, len = frac * c;
        const seg = (
          <circle key={cat.name} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colorFor(cat.name)}
            strokeWidth={selected && selected !== cat.name ? stroke - 8 : stroke}
            strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-offset}
            transform={`rotate(-90 ${size / 2} ${size / 2})`} opacity={selected && selected !== cat.name ? 0.35 : 1}
            style={{ cursor: "pointer", transition: "all 0.2s" }} onClick={() => onSelect(selected === cat.name ? null : cat.name)} />
        );
        offset += len; return seg;
      })}
      <text x="50%" y="46%" textAnchor="middle" dominantBaseline="middle" fontSize="20" fontWeight="800" fill={sel ? accent : THEME.text} style={{ fontVariantNumeric: "tabular-nums" }}>{sel ? `${Math.round((sel.amt / total) * 100)}%` : fmtSgd(total)}</text>
      <text x="50%" y="60%" textAnchor="middle" dominantBaseline="middle" fontSize="9.5" fill={THEME.textFaint}>{sel ? sel.name : "total spent"}</text>
    </svg>
  );
}
