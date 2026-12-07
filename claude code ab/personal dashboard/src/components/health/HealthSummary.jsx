import { useState } from "react";
import { THEME, HEALTH, DEFAULT_LIMITS, CAT } from "../../constants.js";
import { Stat, Seg } from "../ui/ui.jsx";
import { dayScore, GOOD_DAY_MIN } from "../../lib/dayScore.js";

// Health summary: averages + adherence for a week, a month or a custom range.
// Weekly / Monthly have ‹ › arrows to step back through earlier periods.
const pad = (n) => String(n).padStart(2, "0");
const keyOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const short = (k, withYear) => new Date(k + "T00:00:00").toLocaleDateString("en-SG", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}) });

export default function HealthSummary({ nutrition, water, fitness, profile, limits, waterGoal, isMobile, accent }) {
  const [mode, setMode] = useState("week");   // week | month | custom
  const [offset, setOffset] = useState(0);    // 0 = this week/month, -1 = previous...
  const today = new Date();
  const todayStr = keyOf(today);
  const [cFrom, setCFrom] = useState(keyOf(new Date(today.getFullYear(), today.getMonth(), 1)));
  const [cTo, setCTo] = useState(todayStr);
  const lim = { ...DEFAULT_LIMITS, ...(limits || {}) };
  const goal = waterGoal || 2000;

  // Build the list of day keys for the chosen period (never past today, so averages
  // aren't diluted by days that haven't happened yet).
  const days = [];
  let label = "";
  if (mode === "week") {
    const mon = new Date(today); mon.setDate(today.getDate() - ((today.getDay() + 6) % 7) + offset * 7);
    for (let i = 0; i < 7; i++) { const d = new Date(mon); d.setDate(mon.getDate() + i); if (keyOf(d) <= todayStr) days.push(keyOf(d)); }
    const sun = new Date(mon); sun.setDate(mon.getDate() + 6);
    label = `${short(keyOf(mon))} – ${short(keyOf(sun))}`;
  } else if (mode === "month") {
    const first = new Date(today.getFullYear(), today.getMonth() + offset, 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    for (let d = new Date(first); d <= last; d.setDate(d.getDate() + 1)) if (keyOf(d) <= todayStr) days.push(keyOf(d));
    label = first.toLocaleDateString("en-SG", { month: "long", year: "numeric" });
  } else {
    const a = cFrom <= cTo ? cFrom : cTo, b = cFrom <= cTo ? cTo : cFrom;
    const end = b < todayStr ? b : todayStr;
    for (let d = new Date(a + "T00:00:00"); keyOf(d) <= end && days.length < 400; d.setDate(d.getDate() + 1)) days.push(keyOf(d));
    label = `${short(a, true)} – ${short(b, true)}`;
  }
  const N = days.length || 1;

  let kcalSum = 0, proteinSum = 0, fibreSum = 0, waterSum = 0, burnedSum = 0;
  let loggedDays = 0, calMetDays = 0, waterMetDays = 0, goodDays = 0;
  let foodDays = 0, waterDays = 0; // days that actually have food / water logged
  const done = { exercises: 0, strength: 0, stretches: 0, physio: 0 };
  const tgt = { exercises: 0, strength: 0, stretches: 0, physio: 0 };
  for (const k of days) {
    const items = nutrition?.[k]?.items || [];
    const snap = nutrition?.[k]?.targets; // per-day target snapshot (falls back to current)
    const calLim = snap?.calories ?? lim.calories;
    const dayGoal = snap?.waterGoal ?? goal;
    const ml = water?.[k] || 0;
    const fit = fitness?.log?.[k] || { exercises: [], stretchesDone: [] };
    const kcal = items.reduce((s, it) => s + (Number(it.kcal) || 0), 0);
    if (items.length || ml) loggedDays++;
    if (items.length) foodDays++;
    if (ml > 0) waterDays++;
    if (items.length && kcal <= calLim) calMetDays++;
    if (ml >= dayGoal) waterMetDays++;
    kcalSum += kcal;
    proteinSum += items.reduce((s, it) => s + (Number(it.protein) || 0), 0);
    fibreSum += items.reduce((s, it) => s + (Number(it.fibre) || 0), 0);
    waterSum += ml;
    burnedSum += fit.exercises.reduce((s, e) => s + (Number(e.kcal) || 0), 0);
    const sc = dayScore(k, { nutrition, water, fitness, profile, waterGoal: goal });
    for (const key of Object.keys(done)) { done[key] += sc.v[key]; tgt[key] += sc.target[key]; }
    if (sc.good) goodDays++;
  }
  // averages count ONLY the days you actually logged (so blank days don't drag it to 0).
  const avgFood = (n) => Math.round(n / (foodDays || 1));
  const avgWaterL = (waterSum / (waterDays || 1) / 1000).toFixed(1);

  // AVG CAL colour: green at/under goal; redder for every +50 kcal over.
  const avgCal = avgFood(kcalSum);
  const calColor = (() => {
    const g = lim.calories || 2000;
    if (avgCal <= g) return HEALTH.green;
    const shades = [HEALTH.amber, "#F2803C", "#EC5E3A", HEALTH.red, "#C62828", "#8E1414"];
    return shades[Math.min(Math.floor((avgCal - g) / 50), shades.length - 1)];
  })();

  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 18, padding: isMobile ? 16 : 20 };
  const changeMode = (m) => { setMode(m); setOffset(0); };
  const navBtn = (disabled) => ({ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 10, color: disabled ? THEME.textFaint : accent, fontSize: 18, fontWeight: 700, fontFamily: "inherit", padding: "2px 16px", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.4 : 1, touchAction: "manipulation" });
  const dateInput = { background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 10, color: THEME.text, fontSize: 13, fontFamily: "inherit", padding: "8px 10px", minWidth: 0, flex: 1, boxSizing: "border-box" };
  const unitLabel = mode === "week" ? "week" : mode === "month" ? "month" : "range";

  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: accent }}>📈 Summary</div>
        <div style={{ display: "flex", gap: 6 }}>
          <Seg active={mode === "week"} onClick={() => changeMode("week")} accent={accent}>Weekly</Seg>
          <Seg active={mode === "month"} onClick={() => changeMode("month")} accent={accent}>Monthly</Seg>
          <Seg active={mode === "custom"} onClick={() => changeMode("custom")} accent={accent}>Custom</Seg>
        </div>
      </div>

      {/* which period? arrows for week/month, two dates for a custom range */}
      {mode === "custom" ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 14 }}>
          <input type="date" value={cFrom} max={cTo} onChange={(e) => { const v = e.target.value; if (v) { setCFrom(v); if (v > cTo) setCTo(v); } }} style={dateInput} aria-label="From" />
          <span style={{ color: THEME.textFaint, fontSize: 12 }}>to</span>
          <input type="date" value={cTo} min={cFrom} max={todayStr} onChange={(e) => { const v = e.target.value; if (v) { setCTo(v); if (v < cFrom) setCFrom(v); } }} style={dateInput} aria-label="To" />
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
          <button onClick={() => setOffset(offset - 1)} style={navBtn(false)} title={`Previous ${unitLabel}`}>‹</button>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 14, fontWeight: 700, color: THEME.text }}>{label}</div>
            {offset !== 0 && <button onClick={() => setOffset(0)} style={{ background: "transparent", border: "none", color: accent, fontSize: 11, cursor: "pointer", fontFamily: "inherit" }}>jump to current</button>}
          </div>
          <button onClick={() => setOffset(Math.min(0, offset + 1))} disabled={offset >= 0} style={navBtn(offset >= 0)} title={`Next ${unitLabel}`}>›</button>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr 1fr" : "repeat(5, 1fr)", gap: 10, marginBottom: 14 }}>
        <Stat label="AVG CAL" value={avgCal} sub={`/ ${lim.calories} goal`} color={calColor} size={17} weight={800} letterSpacing="0.05em" labelWeight={800} />
        <Stat label="AVG PROTEIN" value={avgFood(proteinSum)} sub={`g / ${lim.protein} goal`} color={HEALTH.green} size={17} weight={800} letterSpacing="0.05em" labelWeight={800} />
        <Stat label="AVG FIBRE" value={avgFood(fibreSum)} sub={`g / ${lim.fibre} goal`} color={HEALTH.leaf} size={17} weight={800} letterSpacing="0.05em" labelWeight={800} />
        <Stat label="AVG WATER" value={avgWaterL} sub="L/logged day" color="#4FA3D1" size={17} weight={800} letterSpacing="0.05em" labelWeight={800} />
        <Stat label="BURNED" value={burnedSum} sub="kcal total" color={HEALTH.green} size={17} weight={800} letterSpacing="0.05em" labelWeight={800} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginBottom: 14 }}>
        <Stat label="CARDIOS" value={done.exercises} sub={`/ ${tgt.exercises} target`} color={accent} size={17} weight={800} letterSpacing="0.05em" labelWeight={800} />
        <Stat label="STRENGTH" value={done.strength} sub={`/ ${tgt.strength} target`} color="#E5604D" size={17} weight={800} letterSpacing="0.05em" labelWeight={800} />
        <Stat label="STRETCHES" value={done.stretches} sub={`/ ${tgt.stretches} target`} color={HEALTH.amber} size={17} weight={800} letterSpacing="0.05em" labelWeight={800} />
        <Stat label="PHYSIO" value={done.physio} sub={tgt.physio ? `/ ${tgt.physio} target` : "no target"} color="#A07CFE" size={17} weight={800} letterSpacing="0.05em" labelWeight={800} />
      </div>

      {/* adherence bars */}
      <Adh label={`Good days (${GOOD_DAY_MIN}+ goals hit)`} n={goodDays} total={N} color={HEALTH.primary} />
      <Adh label="Days logged" n={loggedDays} total={N} color={accent} />
      <Adh label="Calorie goal met" n={calMetDays} total={N} color={HEALTH.primary} />
      <Adh label="Water goal met" n={waterMetDays} total={N} color="#4FA3D1" />
      <div style={{ fontSize: 11, color: THEME.textFaint, marginTop: 10 }}>{CAT.paw} {label} · {days.length} day{days.length === 1 ? "" : "s"}{offset === 0 && mode !== "custom" ? " so far" : ""} · averages over {foodDays || 0} logged day{foodDays === 1 ? "" : "s"} (blank days don't count)</div>
    </div>
  );
}

function Adh({ label, n, total, color }) {
  const pct = total ? n / total : 0;
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: THEME.text, marginBottom: 5 }}>
        <span>{label}</span><span style={{ color: THEME.textDim }}>{n}/{total} days · {Math.round(pct * 100)}%</span>
      </div>
      <div style={{ height: 8, background: THEME.surfaceAlt, borderRadius: 5, overflow: "hidden" }}>
        <div style={{ width: `${Math.max(2, pct * 100)}%`, height: "100%", background: color, borderRadius: 5 }} />
      </div>
    </div>
  );
}
