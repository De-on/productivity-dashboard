import { useMemo, useState } from "react";
import DailyView from "./DailyView.jsx";
import { THEME, CAT, PORTALS, PORTAL_THEMES, WATER, STRETCHES, stretchesForToday, dowMon } from "../constants.js";
import { dayTotals, monthTotals, monthKey, fmtSgd } from "../lib/finance.js";
import { homeBuddy, waterVibe } from "../lib/vibes.js";
import { streakCount } from "../lib/streaks.js";
import { num, money } from "../lib/validate.js";
import { toast } from "./ui/Toaster.jsx";
import { dayScore } from "../lib/dayScore.js";

// Home = today at a glance: calorie ring + water, then today's schedule.
// Reads day-keyed `nutrition` / `water` slices; calorie logging arrives in the
// Health tab (Phase 2), so the ring shows 0 / target until then.

export default function Home({ data, calendarEvents, profile, nutrition, water, todayKey, setWater, setTaskStatus, onEditTask, finance, fitness, addExpense, openPortal, isMobile }) {
  const calTarget = profile?.targets?.calories || 2000;
  const eaten = (nutrition?.[todayKey]?.items || []).reduce((s, it) => s + (Number(it.kcal) || 0), 0);
  const calPct = Math.min(1, calTarget ? eaten / calTarget : 0);

  const WATER_STEP = WATER.step; // 100ml — standardised with the Fitness/Food tabs
  const DROP_ML = 250;           // each drop shape = 250ml so the row stays compact
  const waterGoal = profile?.waterGoal || WATER.optimal; // 2000ml
  const waterMl = water?.[todayKey] || 0;
  const goalDrops = Math.max(1, Math.round(waterGoal / DROP_ML)); // shapes to fill the goal
  const filledDrops = Math.round(waterMl / DROP_ML);
  const shownDrops = Math.min(Math.max(goalDrops, filledDrops), 28); // cap so it never sprawls forever
  const waterSnark = waterVibe(waterMl, WATER.min, waterGoal);

  const finLog = finance?.log || {};
  const spentToday = dayTotals(finLog[todayKey] || []).spent;
  // month scan memoized so unrelated state (water taps) doesn't re-scan history
  const spentMonth = useMemo(() => monthTotals(finLog, monthKey(todayKey)).spent, [finLog, todayKey]);

  // budget pulse: month spend vs the monthly budget → green / amber / red dot.
  const monthlyBudget = Number(finance?.goals?.monthlyBudget) || 0;
  const budgetPct = monthlyBudget > 0 ? spentMonth / monthlyBudget : null;
  const budget = budgetPct == null ? null
    : budgetPct > 1 ? { color: THEME.accentDeep, label: `${Math.round(budgetPct * 100)}% of budget · over by ${fmtSgd(spentMonth - monthlyBudget)}` }
    : budgetPct >= 0.75 ? { color: "#F2A33C", label: `${Math.round(budgetPct * 100)}% of budget used` }
    : { color: "#2FA56A", label: `${Math.round(budgetPct * 100)}% of budget · ${fmtSgd(monthlyBudget - spentMonth)} left` };

  // zero-cost streaks (consecutive days): water hit, food logged, moved.
  const streaks = useMemo(() => ([
    { emoji: "💧", n: streakCount(todayKey, (k) => (water?.[k] || 0) >= WATER.min), label: "water" },
    { emoji: "🍱", n: streakCount(todayKey, (k) => (nutrition?.[k]?.items || []).length > 0), label: "food log" },
    { emoji: "🏃", n: streakCount(todayKey, (k) => { const d = fitness?.log?.[k]; return !!d && (((d.exercises || []).length > 0) || ((d.stretchesDone || []).length > 0)); }), label: "move" },
  ]), [water, nutrition, fitness, todayKey]);

  const fitToday = fitness?.log?.[todayKey] || { exercises: [], stretchesDone: [] };
  const stretchLib = profile?.stretches?.length ? profile.stretches : STRETCHES;
  const todayStretches = stretchesForToday(stretchLib, dowMon(new Date(todayKey + "T00:00:00")));
  const stretchTotal = todayStretches.length || 1;
  const sDone = new Set(fitToday.stretchesDone || []);
  const stretchesDone = todayStretches.filter((s) => sDone.has(s.id)).length;
  const exercisedToday = (fitToday.exercises || []).length > 0;
  const burned = (fitToday.exercises || []).reduce((s, e) => s + (Number(e.kcal) || 0), 0);
  const netCal = Math.round(eaten - burned); // exercise offsets intake
  const calLeft = Math.max(0, calTarget - netCal);

  // how packed is today? timed tasks due today + calendar events today (memoized).
  const packedCount = useMemo(() => {
    let n = (calendarEvents || []).filter((e) => e.date === todayKey).length;
    for (const c of Object.values(data || {})) for (const s of c.sections || []) for (const it of s.items || [])
      if (it.dueDate === todayKey) n++;
    return n;
  }, [data, calendarEvents, todayKey]);
  const buddy = homeBuddy({ hour: new Date().getHours(), eaten, calTarget, spentToday, spentBenchmark: Math.max(50, Math.round(spentMonth / 30)), packedCount, waterMl, waterMin: WATER.min });

  const greeting = (() => {
    const h = new Date().getHours();
    if (h < 12) return "Good morning";
    if (h < 18) return "Good afternoon";
    return "Good evening";
  })();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <div style={{ fontSize: isMobile ? 15 : 17, fontWeight: 700, color: THEME.text }}>
          {greeting} {CAT.mascot}
        </div>
        <div style={{ fontSize: 12.5, color: THEME.accent2, marginTop: 3 }}>{buddy}</div>
        {/* streak chips — only show ones that are actually going */}
        <div style={{ display: "flex", gap: 7, marginTop: 8, flexWrap: "wrap" }}>
          {streaks.filter((s) => s.n > 0).map((s) => (
            <span key={s.label} title={`${s.n}-day ${s.label} streak`} style={{ display: "inline-flex", alignItems: "center", gap: 4, background: `${THEME.accent}14`, border: `1px solid ${THEME.accent}33`, borderRadius: 999, padding: "3px 9px", fontSize: 11, fontWeight: 700, color: THEME.accent2 }}>
              {s.emoji} {s.n}🔥 <span style={{ color: THEME.textFaint, fontWeight: 600 }}>{s.label}</span>
            </span>
          ))}
          {streaks.every((s) => s.n === 0) && (
            <span style={{ fontSize: 11, color: THEME.textFaint }}>no streaks yet — log water, food or a workout to start one 🐾</span>
          )}
        </div>
      </div>

      {/* portal launcher */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
        {["finance", "dashboard", "health"].map((key) => {
          const p = PORTALS[key];
          const ac = PORTAL_THEMES[key].accent;
          return (
            <button key={key} onClick={() => openPortal(p.home)} style={{
              background: `${ac}14`, border: `1px solid ${ac}55`, borderRadius: 14,
              padding: isMobile ? "12px 6px" : "14px 10px", cursor: "pointer", fontFamily: "inherit",
              display: "flex", flexDirection: "column", alignItems: "center", gap: 5, touchAction: "manipulation",
            }}>
              <span style={{ fontSize: isMobile ? 22 : 26 }}>{p.icon}</span>
              <span style={{ fontSize: isMobile ? 11 : 12, fontWeight: 700, color: ac, letterSpacing: "0.04em" }}>{p.label}</span>
            </button>
          );
        })}
      </div>

      {/* snapshot cards */}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 12 }}>
        {/* Calories */}
        <div style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: 16, display: "flex", alignItems: "center", gap: 16 }}>
          <Ring pct={calPct} color={THEME.accent} label={`${Math.round(eaten)}`} sub="kcal" />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: THEME.accent, letterSpacing: "0.1em" }}>{CAT.paw} CALORIES</div>
            <div style={{ fontSize: 13, color: THEME.textDim, marginTop: 4 }}>
              {Math.round(eaten)} of {calTarget} kcal
            </div>
            <div style={{ fontSize: 11, color: THEME.textFaint, marginTop: 2 }}>
              {calLeft} left today{burned > 0 ? ` · ${Math.round(burned)} burned 🏃` : ""}
            </div>
            {/* actions: log food + fitness, on one seamless row */}
            <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <button onClick={() => openPortal("health-food")} style={{ background: `${THEME.accent}1e`, border: `1px solid ${THEME.accent}55`, borderRadius: 9, color: THEME.accent, fontSize: isMobile ? 13 : 12, fontWeight: 700, fontFamily: "inherit", padding: "8px 13px", cursor: "pointer", touchAction: "manipulation" }}>
                + Log food
              </button>
              <button onClick={() => openPortal("health-fitness")} title="Fitness — stretches & workout" style={{ display: "flex", alignItems: "center", gap: 8, background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 9, padding: "7px 11px", cursor: "pointer", fontFamily: "inherit", touchAction: "manipulation" }}>
                {(() => {
                  // one box per unit of today's activity targets (Profile & goals → Daily activity targets)
                  const sc = dayScore(todayKey, { nutrition, water, fitness, profile });
                  const kinds = [
                    { k: "exercises", c: "#7BC96F", label: "cardio" },
                    { k: "strength", c: "#E5604D", label: "strength" },
                    { k: "stretches", c: THEME.accent2, label: "stretch" },
                    { k: "physio", c: "#A07CFE", label: "physio" },
                  ].filter((x) => sc.target[x.k] > 0);
                  const total = kinds.reduce((s, x) => s + sc.target[x.k], 0);
                  const done = kinds.reduce((s, x) => s + Math.min(sc.v[x.k], sc.target[x.k]), 0);
                  const allHit = total > 0 && done >= total;
                  const icon = allHit ? "🏆" : done === 0 ? "🛋️" : done / total >= 0.5 ? "🏃" : "🚶";
                  const word = allHit ? "yay" : done === 0 ? "ney" : `${done}/${total}`;
                  return (
                    <>
                      <span style={{ display: "flex", gap: 3 }} title={kinds.map((x) => `${Math.min(sc.v[x.k], sc.target[x.k])}/${sc.target[x.k]} ${x.label}`).join(" · ")}>
                        {kinds.flatMap((x) => Array.from({ length: sc.target[x.k] }, (_, i) => {
                          const on = i < sc.v[x.k];
                          return <span key={x.k + i} style={{ width: 11, height: 11, borderRadius: 3, background: on ? x.c : "transparent", border: `1.5px solid ${on ? x.c : THEME.borderLit}` }} />;
                        }))}
                      </span>
                      <span style={{ fontSize: 12, color: allHit ? "#7BC96F" : done ? THEME.textDim : THEME.textFaint }}>{icon} {word}</span>
                    </>
                  );
                })()}
              </button>
            </div>
          </div>
        </div>

        {/* Water */}
        <div style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "#4FA3D1", letterSpacing: "0.1em" }}>💧 WATER</div>
            <div style={{ fontSize: 12, color: THEME.textDim }}>{(waterMl / 1000).toFixed(2)}L / {(waterGoal / 1000).toFixed(1)}L</div>
          </div>
          {/* water-drop shapes — one per 250ml; overflow ones tint deeper */}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {Array.from({ length: shownDrops }, (_, i) => {
              const filled = i < filledDrops;
              const over = i >= goalDrops; // beyond the daily goal
              return (
                <span key={i} title={`${(i + 1) * DROP_ML}ml`} style={{
                  width: 16, height: 20, borderRadius: "3px 3px 8px 8px",
                  border: `1.5px solid ${filled ? (over ? "#2E6FB0" : "#4FA3D1") : THEME.borderLit}`,
                  background: filled ? (over ? "rgba(46,111,176,0.6)" : "rgba(79,163,209,0.45)") : "transparent",
                }} />
              );
            })}
            {filledDrops > 28 && <span style={{ fontSize: 11, color: "#2E6FB0", alignSelf: "center" }}>🌊 +{filledDrops - 28}</span>}
          </div>
          <div style={{ fontSize: 11, color: waterMl >= waterGoal * 2.5 ? THEME.accentDeep : "#4FA3D1", fontWeight: 600 }}>{waterSnark}</div>
          <div style={{ display: "flex", gap: 8, marginTop: 2 }}>
            <button onClick={() => setWater(todayKey, waterMl - WATER_STEP)} disabled={waterMl <= 0} style={btn(waterMl <= 0, isMobile)}>−</button>
            <button onClick={() => setWater(todayKey, waterMl + WATER_STEP)} style={{ ...btn(false, isMobile), flex: 1 }}>+ 100ml</button>
          </div>
        </div>

        {/* Finance */}
        <div style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", gap: 10, gridColumn: isMobile ? "auto" : "1 / -1" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: THEME.accent2, letterSpacing: "0.1em" }}>💰 FINANCE</div>
            <button onClick={() => openPortal("fin-day")} style={{ background: `${THEME.accent}1e`, border: `1px solid ${THEME.accent}55`, borderRadius: 8, color: THEME.accent, fontSize: isMobile ? 13 : 11, fontWeight: 700, fontFamily: "inherit", padding: isMobile ? "8px 14px" : "5px 11px", cursor: "pointer", touchAction: "manipulation" }}>
              ＋ Add expense
            </button>
          </div>
          <div style={{ display: "flex", gap: 18, alignItems: "flex-start" }}>
            <div>
              <div style={{ fontSize: 10, color: THEME.textFaint, fontWeight: 700, letterSpacing: "0.08em" }}>SPENT TODAY</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: THEME.text, marginTop: 2, fontVariantNumeric: "tabular-nums" }}>{fmtSgd(spentToday)}</div>
            </div>
            <div>
              <div style={{ fontSize: 10, color: THEME.textFaint, fontWeight: 700, letterSpacing: "0.08em" }}>THIS MONTH</div>
              <div style={{ fontSize: 18, fontWeight: 700, color: THEME.textDim, marginTop: 2, fontVariantNumeric: "tabular-nums" }}>{fmtSgd(spentMonth)}</div>
            </div>
            {budget && (
              <div style={{ marginLeft: "auto", textAlign: "right", maxWidth: "55%" }}>
                <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 10, color: THEME.textFaint, fontWeight: 700, letterSpacing: "0.08em" }}>
                  <span style={{ width: 9, height: 9, borderRadius: "50%", background: budget.color, boxShadow: `0 0 7px ${budget.color}99` }} />BUDGET
                </div>
                <div style={{ fontSize: 11, color: budget.color, marginTop: 3, fontWeight: 600, lineHeight: 1.3 }}>{budget.label}</div>
              </div>
            )}
          </div>
          {/* quick-log: amount + a category tap → straight into today's log */}
          <QuickExpense finance={finance} todayKey={todayKey} addExpense={addExpense} isMobile={isMobile} />
        </div>
      </div>

      {/* today's schedule */}
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.12em", marginBottom: 8 }}>
          {CAT.paw} TODAY'S SCHEDULE
        </div>
        <DailyView
          data={data}
          calendarEvents={calendarEvents}
          setTaskStatus={setTaskStatus}
          onEditTask={onEditTask}
          isMobile={isMobile}
          showHeading={false}
        />
      </div>
    </div>
  );
}

// Inline quick-add expense: type an amount, tap a category, done. No leaving Home.
function QuickExpense({ finance, todayKey, addExpense, isMobile }) {
  const [amt, setAmt] = useState("");
  const [cat, setCat] = useState("Food");
  if (!addExpense) return null;
  const cats = (finance?.categories?.expense || ["Food", "Transport", "Shopping", "Groceries", "Other"]).slice(0, 6);
  const method = finance?.methods?.[0] || "Cash";
  const valid = num(amt, { min: 0.01, max: 1_000_000 }) !== null;

  function add() {
    const v = num(amt, { min: 0.01, max: 1_000_000 });
    if (v == null) return;
    addExpense({
      id: `q-${Date.now()}`, ts: new Date().toISOString(), dateKey: todayKey,
      flow: "expense", category: cat, method, note: "", amountSgd: money(v),
      tz: null, fx: null, photo: null,
    });
    setAmt("");
    toast(`Logged ${fmtSgd(money(v))} · ${cat} 🐾`, { type: "success" });
  }

  return (
    <div style={{ borderTop: `1px solid ${THEME.border}`, paddingTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {cats.map((c) => (
          <button key={c} onClick={() => setCat(c)} style={{ background: cat === c ? `${THEME.accent}22` : "transparent", border: `1px solid ${cat === c ? THEME.accent : THEME.border}`, borderRadius: 999, color: cat === c ? THEME.accent : THEME.textDim, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "5px 11px", cursor: "pointer", touchAction: "manipulation" }}>{c}</button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        <div style={{ position: "relative", flex: 1 }}>
          <span style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", fontSize: 14, color: THEME.textFaint }}>$</span>
          <input
            inputMode="decimal" value={amt} placeholder="0.00"
            onChange={(e) => setAmt(e.target.value.replace(/[^\d.]/g, ""))}
            onKeyDown={(e) => { if (e.key === "Enter") add(); }}
            style={{ width: "100%", boxSizing: "border-box", background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 10, color: THEME.text, fontSize: isMobile ? 16 : 14, fontFamily: "inherit", padding: "10px 12px 10px 24px", outline: "none" }}
          />
        </div>
        <button onClick={add} disabled={!valid} style={{ background: valid ? `${THEME.accent}26` : "transparent", border: `1px solid ${valid ? THEME.accent : THEME.border}`, borderRadius: 10, color: valid ? THEME.accent : THEME.textFaint, fontSize: 13, fontWeight: 700, fontFamily: "inherit", padding: "0 18px", cursor: valid ? "pointer" : "not-allowed", touchAction: "manipulation" }}>Log</button>
      </div>
    </div>
  );
}

function btn(disabled, isMobile) {
  return {
    background: disabled ? "transparent" : "rgba(79,163,209,0.16)",
    border: `1px solid ${disabled ? THEME.border : "rgba(79,163,209,0.5)"}`,
    borderRadius: 10, color: disabled ? THEME.textFaint : "#7CC2E6",
    fontSize: isMobile ? 16 : 13, fontWeight: 700, fontFamily: "inherit",
    // ≥44px tall on mobile for comfortable thumb taps (Android touch-target guidance)
    padding: isMobile ? "11px 18px" : "6px 14px", minWidth: isMobile ? 52 : 0,
    cursor: disabled ? "not-allowed" : "pointer", touchAction: "manipulation",
  };
}

// simple SVG progress ring
function Ring({ pct, color, label, sub }) {
  const size = 64, stroke = 7, r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} style={{ flexShrink: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={THEME.border} strokeWidth={stroke} />
      <circle
        cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round"
        strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text x="50%" y="47%" textAnchor="middle" dominantBaseline="middle" fontSize="15" fontWeight="700" fill={THEME.text} fontFamily={THEME.font}>{label}</text>
      <text x="50%" y="64%" textAnchor="middle" dominantBaseline="middle" fontSize="8" fill={THEME.textFaint} fontFamily={THEME.font}>{sub}</text>
    </svg>
  );
}
