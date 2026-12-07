import { useState } from "react";
import { THEME, HEALTH, COMMON_EXERCISES, STRETCHES, CAT, dowMon, DOW_LABELS, CUSTOM_INTENSITY, metFromSpeed, exerciseEmoji, moveType, movesForDay, MOVE_TYPES } from "../../constants.js";
import { NumberInput, inputStyle, Stat } from "../ui/ui.jsx";
import { num, cleanText } from "../../lib/validate.js";
import { scanFor, workoutKcal, activityPlan, fitnessEgg, goalOf } from "../../lib/bodyComp.js";
import { dailyTargets, activityCounts, libraryOf } from "../../lib/dayScore.js";

// 🏃 Fitness — log exercises (calories burned, MET-based) + a weekly stretch plan
// (a 14-move library, 2 per weekday; the app auto-shows today's pair). All
// editable + addable — saved in profile.stretches. Feeds Home + the daily summary.
const uid = () => `${Date.now()}-${Math.floor(performance.now() * 1000) % 1000}`;
const sid = () => `st-${Date.now()}-${Math.floor(performance.now() * 1000) % 1000}`;
const CYCLE = ["#2FA56A", "#3B82F6", "#F2A33C", "#9C5BD4", "#E5604D", "#14B8A6", "#EC4899"];
const pad2 = (n) => String(n).padStart(2, "0");
const keyOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const prettyDate = (key) => new Date(key + "T00:00:00").toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short" });

export default function Fitness({ fitness, profile, todayKey, isMobile, accent, logExercise, deleteExercise, toggleStretch, setProfile }) {
  // which day we're logging for (defaults to today; ◀ ▶ moves it)
  const [viewDate, setViewDate] = useState(todayKey);
  const isToday = viewDate === todayKey;
  const shiftDay = (n) => { const d = new Date(viewDate + "T00:00:00"); d.setDate(d.getDate() + n); setViewDate(keyOf(d)); };
  const day = fitness?.log?.[viewDate] || { exercises: [], stretchesDone: [] };
  const weight = profile?.weight || 68;
  // burn is calculated from the body scan in force on the viewed day
  const scan = scanFor(profile?.scans || [], viewDate);
  const burned = day.exercises.reduce((s, e) => s + (Number(e.kcal) || 0), 0);
  const doneSet = new Set(day.stretchesDone);
  // the weekly plan (user's own if customised, else defaults). Today's plan is what it schedules for this weekday.
  const library = libraryOf(profile);
  const dowView = dowMon(new Date(viewDate + "T00:00:00"));
  const planToday = movesForDay(library, dowView);
  const counts = activityCounts(day, profile);
  const { target: daily } = dailyTargets(profile, viewDate);
  const [editing, setEditing] = useState(false);

  const baseLib = () => (profile?.stretches?.length ? profile.stretches : STRETCHES);
  function editStretch(id, patch) { setProfile({ stretches: baseLib().map((s) => (s.id === id ? { ...s, ...patch } : s)) }); }
  function addStretch(dayIdx, type = "stretch") {
    const lib = baseLib();
    const t = MOVE_TYPES.find((x) => x.key === type);
    const name = { strength: "New strength move", physio: "New physio exercise", stretch: "New stretch" }[type];
    setProfile({ stretches: [...lib, { id: sid(), name, type, mins: 5, color: type === "stretch" ? CYCLE[lib.length % CYCLE.length] : t.color, day: dayIdx, url: "" }] });
  }
  // Name box keeps spaces exactly as typed. Pasting a link into it moves the link to the URL field.
  function onNameChange(m, v) {
    const link = v.match(/https?:\/\/\S+/);
    if (link) editStretch(m.id, { name: v.replace(link[0], "").replace(/\s+$/, "").slice(0, 80), url: link[0].slice(0, 500) });
    else editStretch(m.id, { name: v.slice(0, 80) });
  }
  function removeStretch(id) { setProfile({ stretches: baseLib().filter((s) => s.id !== id) }); }
  function resetStretches() { setProfile({ stretches: null }); }

  const OTHER = "__other";
  const [exName, setExName] = useState(COMMON_EXERCISES[0].name);
  const [mins, setMins] = useState("");
  const [speed, setSpeed] = useState("");          // km/h (walking / cycling)
  const [customName, setCustomName] = useState(""); // "Other"
  const [intensity, setIntensity] = useState("moderate");
  const [category, setCategory] = useState("cardio"); // cardio | strength | physio
  const minsN = num(mins, { min: 1, max: 600 });
  const isOther = exName === OTHER;
  const ex = COMMON_EXERCISES.find((e) => e.name === exName);
  const speedN = ex?.speed && speed !== "" ? num(speed, { min: 1, max: 80 }) : null;
  const met = isOther
    ? CUSTOM_INTENSITY.find((i) => i.key === intensity)?.met || 5
    : (speedN && metFromSpeed(ex.speed, speedN)) || ex?.met || 4;
  const nameOut = isOther ? cleanText(customName, 40) : speedN ? `${exName} · ${speedN} km/h` : exName;
  const canAdd = !!minsN && !!nameOut && !(speed !== "" && ex?.speed && speedN === null);
  const previewKcal = minsN ? workoutKcal(met, minsN, scan, weight) : 0;

  function add() {
    if (!canAdd) return;
    logExercise(viewDate, { id: uid(), name: nameOut, minutes: minsN, met, category, ...(speedN ? { speed: speedN } : {}), ...(isOther ? { custom: true, intensity } : {}), kcal: workoutKcal(met, minsN, scan, weight) });
    setMins(""); setSpeed(""); setCustomName("");
  }

  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 18, padding: isMobile ? 16 : 20, color: THEME.text };
  const label = { fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 6 };
  const inp = { background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 10, color: THEME.text, padding: "11px 12px", fontSize: 14, fontFamily: "inherit", width: "100%", boxSizing: "border-box" };

  const navBtn = { width: 40, height: 40, borderRadius: 12, border: `1px solid ${THEME.border}`, background: THEME.surface, color: THEME.text, fontSize: 22, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", lineHeight: 1, flexShrink: 0, touchAction: "manipulation" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* date bar — which day am I logging? ◀ ▶ to move */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <button onClick={() => shiftDay(-1)} title="Previous day" style={navBtn}>‹</button>
        <div style={{ textAlign: "center" }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: THEME.text }}>{isToday ? "Today" : prettyDate(viewDate)}</div>
          <div style={{ fontSize: 11, color: THEME.textFaint }}>logging for {isToday ? prettyDate(viewDate) : "this day"}</div>
        </div>
        <button onClick={() => shiftDay(1)} disabled={isToday} title={isToday ? "That's today" : "Next day"} style={{ ...navBtn, opacity: isToday ? 0.35 : 1, cursor: isToday ? "not-allowed" : "pointer" }}>›</button>
      </div>
      {!isToday && <button onClick={() => setViewDate(todayKey)} style={{ alignSelf: "center", background: `${accent}18`, border: "none", borderRadius: 999, color: accent, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "4px 14px", cursor: "pointer", marginTop: -6 }}>↩ back to today</button>}

      {/* summary vs daily targets */}
      <div style={{ ...card, display: "grid", gridTemplateColumns: isMobile ? "repeat(3, 1fr)" : "repeat(5, 1fr)", gap: 8 }}>
        <Stat label="BURNED" value={burned} sub="kcal" color={accent} size={18} weight={800} letterSpacing="0.06em" labelWeight={800} />
        <Stat label="CARDIOS" value={`${counts.exercises}/${daily.exercises}`} sub="daily target" color={HEALTH.green} size={18} weight={800} letterSpacing="0.06em" labelWeight={800} />
        <Stat label="STRENGTH" value={`${counts.strength}/${daily.strength}`} sub="daily target" color="#E5604D" size={18} weight={800} letterSpacing="0.06em" labelWeight={800} />
        <Stat label="STRETCHES" value={`${counts.stretches}/${daily.stretches}`} sub="daily target" color={HEALTH.amber} size={18} weight={800} letterSpacing="0.06em" labelWeight={800} />
        <Stat label="PHYSIO" value={`${counts.physio}/${daily.physio}`} sub="daily target" color="#A07CFE" size={18} weight={800} letterSpacing="0.06em" labelWeight={800} />
      </div>

      {/* today's plan = whatever the weekly plan below schedules for this weekday */}
      {(() => {
        const goal = goalOf(profile?.goal || "recomp");
        const doneCount = planToday.filter((m) => doneSet.has(m.id)).length;
        // streak: consecutive days up to the viewed day with any workout
        let streak = 0;
        for (let d = new Date(viewDate + "T00:00:00"); ; d.setDate(d.getDate() - 1)) {
          if (fitness?.log?.[keyOf(d)]?.exercises?.length) streak++; else break;
          if (streak > 60) break;
        }
        const egg = fitnessEgg({ dateKey: viewDate, done: doneCount, total: planToday.length, burned, streak });
        const plan = activityPlan(scan, profile || {}, goal.key, dowView);
        const strengthDays = new Set(library.filter((m) => moveType(m) === "strength").map((m) => m.day ?? 0)).size;
        return (
          <div style={{ ...card, border: `1px solid ${goal.color}66`, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={{ fontSize: 16, fontWeight: 800, color: goal.color }}>🎯 {isToday ? "Today's" : DOW_LABELS[dowView] + "'s"} plan: {planToday.length} to do</div>
              <span style={{ fontSize: 12, fontWeight: 800, color: planToday.length && doneCount === planToday.length ? HEALTH.green : THEME.textDim }}>{doneCount}/{planToday.length} done</span>
            </div>
            {planToday.length === 0 && (
              <div style={{ fontSize: 12.5, color: THEME.textDim, fontStyle: "italic" }}>Nothing scheduled for {DOW_LABELS[dowView]}. Add moves in the weekly plan below ↓</div>
            )}
            {planToday.map((m) => {
              const done = doneSet.has(m.id);
              const t = MOVE_TYPES.find((x) => x.key === moveType(m));
              return (
                <div key={m.id} onClick={() => toggleStretch(viewDate, m.id)} title={done ? "Tap to untick" : "Tap to tick off"}
                  style={{ display: "flex", alignItems: "center", gap: 10, background: THEME.surfaceAlt, border: `1px solid ${done ? HEALTH.green : THEME.border}`, borderRadius: 11, padding: "10px 12px", cursor: "pointer", touchAction: "manipulation", userSelect: "none" }}>
                  <span style={{ width: 24, height: 24, borderRadius: 7, background: done ? HEALTH.green : "transparent", border: `2px solid ${done ? HEALTH.green : THEME.borderLit}`, color: "#fff", fontSize: 14, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{done ? "✓" : ""}</span>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>
                    {m.url ? (
                      <a href={m.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}
                        style={{ color: done ? THEME.textDim : THEME.text, textDecoration: done ? "line-through" : "underline", textDecorationColor: `${t.color}aa`, textUnderlineOffset: 3 }}>{m.name} <span style={{ color: t.color, fontSize: 12 }}>▶</span></a>
                    ) : (
                      <span style={{ color: done ? THEME.textDim : THEME.text, textDecoration: done ? "line-through" : "none" }}>{m.name}</span>
                    )}
                  </span>
                  <span style={{ fontSize: 10.5, fontWeight: 700, color: t.color, border: `1px solid ${t.color}66`, borderRadius: 6, padding: "1px 6px", whiteSpace: "nowrap" }}>{t.emoji} {t.label}</span>
                  <span style={{ fontSize: 11, color: THEME.textFaint, whiteSpace: "nowrap" }}>{m.mins} min</span>
                </div>
              );
            })}
            <div style={{ fontSize: 13, color: THEME.text, background: `${goal.color}14`, borderRadius: 10, padding: "8px 11px" }}>{egg}</div>
            <div style={{ fontSize: 10.5, color: THEME.textFaint, lineHeight: 1.5 }}>
              This list comes from your weekly plan below. {goal.label} suggests about {plan.strengthPerWeek} strength days a week and {plan.cardioMin} min of movement a day; your plan has strength on {strengthDays} day{strengthDays === 1 ? "" : "s"}.{plan.reasons.length ? ` Why: ${plan.reasons.join("; ")}.` : ""} Burn uses {scan ? `your ${scan.date} scan (BMR-based)` : "body weight (add a scan for better numbers)"}.
            </div>
          </div>
        );
      })()}

      {/* log exercise */}
      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: accent }}>💪 Log a workout</div>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "2fr 1fr 1fr", gap: 10, alignItems: "end" }}>
          <div>
            <div style={label}>EXERCISE</div>
            <select value={exName} onChange={(e) => { setExName(e.target.value); setSpeed(""); }} style={inp}>
              {COMMON_EXERCISES.map((e) => <option key={e.name} value={e.name}>{e.emoji} {e.name}</option>)}
              <option value={OTHER}>✏️ Other (type your own)</option>
            </select>
          </div>
          <div>
            <div style={label}>MINUTES</div>
            <NumberInput min="0" value={mins} onChange={setMins} placeholder="30" style={inp} />
          </div>
          <div>
            <div style={label}>CATEGORY</div>
            <select value={category} onChange={(e) => setCategory(e.target.value)} style={inp}>
              <option value="cardio">🏃 Cardio</option>
              <option value="strength">🏋️ Strength</option>
              <option value="physio">🩺 Physio</option>
            </select>
          </div>
        </div>
        <button onClick={add} disabled={!canAdd} style={{ background: canAdd ? accent : THEME.border, border: "none", borderRadius: 10, color: "#fff", fontSize: 14, fontWeight: 800, fontFamily: "inherit", padding: "12px", cursor: canAdd ? "pointer" : "not-allowed", opacity: canAdd ? 1 : 0.7, alignSelf: "flex-start" }}>
          {previewKcal ? `Add · ${previewKcal} kcal` : "Add"}
        </button>
        {ex?.speed && (
          <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 10, alignItems: "end" }}>
            <div>
              <div style={label}>SPEED (km/h, optional)</div>
              <NumberInput min="0" value={speed} onChange={setSpeed} placeholder={ex.speed === "walk" ? "e.g. 5" : "e.g. 18"} style={inp} />
            </div>
            <div style={{ fontSize: 11, color: THEME.textFaint, paddingBottom: 10 }}>{speedN ? `${speedN} km/h ≈ ${met} MET` : "Add your speed for a more exact burn."}</div>
          </div>
        )}
        {isOther && (
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 10 }}>
            <div>
              <div style={label}>WHAT DID YOU DO?</div>
              <input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="e.g. bouldering" style={inp} />
            </div>
            <div>
              <div style={label}>HOW HARD?</div>
              <select value={intensity} onChange={(e) => setIntensity(e.target.value)} style={inp}>
                {CUSTOM_INTENSITY.map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}
              </select>
            </div>
          </div>
        )}
        <div style={{ fontSize: 10.5, color: THEME.textFaint }}>🧬 Burn uses {scan ? `your ${scan.date} body scan (${met} MET × your own BMR)` : "body weight. Add a body scan for numbers matched to you"}.</div>

        {day.exercises.length > 0 && (
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {day.exercises.map((e) => {
              const em = e.custom ? "✏️" : exerciseEmoji(e.name);
              return (
                <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 10, background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "9px 11px" }}>
                  <span style={{ fontSize: 18 }}>{em}</span>
                  <span style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>{e.name}</span>
                  {e.category && e.category !== "cardio" && <span style={{ fontSize: 10, fontWeight: 700, color: e.category === "strength" ? "#E5604D" : "#A07CFE", border: `1px solid ${e.category === "strength" ? "#E5604D66" : "#A07CFE66"}`, borderRadius: 6, padding: "1px 6px" }}>{e.category === "strength" ? "🏋️" : "🩺"}</span>}
                  <span style={{ fontSize: 12, color: THEME.textDim }}>{e.minutes} min</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: accent }}>{e.kcal} kcal</span>
                  <button onClick={() => deleteExercise(viewDate, e.id)} title="Remove" style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 15 }}>✕</button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* weekly plan: this is where Today's plan comes from */}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4, gap: 8, flexWrap: "wrap" }}>
          <div style={{ fontSize: 16, fontWeight: 800, color: accent }}>🗓️ Weekly plan</div>
          <button onClick={() => setEditing((e) => !e)} style={{ background: editing ? `${accent}22` : "transparent", border: `1px solid ${editing ? accent : THEME.border}`, borderRadius: 8, color: editing ? accent : THEME.textDim, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "6px 10px", cursor: "pointer" }}>{editing ? "✓ Done" : "✎ Edit plan"}</button>
        </div>
        <div style={{ fontSize: 11, color: THEME.textFaint, marginBottom: 12 }}>{library.length} moves across the week: strength, stretches and physio. Each day's moves show up in Today's plan.</div>

        {!editing ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {DOW_LABELS.map((dl, di) => {
              const items = movesForDay(library, di);
              const on = di === dowView;
              return (
                <div key={di} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "7px 10px", borderRadius: 10, background: on ? `${accent}12` : "transparent", border: `1px solid ${on ? `${accent}55` : "transparent"}` }}>
                  <div style={{ width: 34, fontSize: 12, fontWeight: 800, color: on ? accent : THEME.textDim, paddingTop: 3, flexShrink: 0 }}>{dl}</div>
                  <div style={{ flex: 1, display: "flex", flexWrap: "wrap", gap: 6, minWidth: 0 }}>
                    {items.length === 0 ? <span style={{ fontSize: 11.5, color: THEME.textFaint, fontStyle: "italic", paddingTop: 3 }}>rest day</span> : items.map((m) => {
                      const t = MOVE_TYPES.find((x) => x.key === moveType(m));
                      const chip = { fontSize: 11.5, background: `${t.color}1c`, border: `1px solid ${t.color}55`, color: THEME.text, borderRadius: 8, padding: "3px 8px", textDecoration: "none" };
                      return m.url
                        ? <a key={m.id} href={m.url} target="_blank" rel="noreferrer" style={chip}>{t.emoji} {m.name} ↗</a>
                        : <span key={m.id} style={chip}>{t.emoji} {m.name}</span>;
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          // edit mode: the whole plan grouped by weekday; add / rename / re-type / re-day / link / delete
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {DOW_LABELS.map((dl, di) => {
              const items = movesForDay(library, di);
              return (
                <div key={di}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, gap: 6, flexWrap: "wrap" }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: accent }}>{dl}</div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {MOVE_TYPES.map((t) => (
                        <button key={t.key} onClick={() => addStretch(di, t.key)} style={{ background: `${t.color}1e`, border: `1px solid ${t.color}66`, borderRadius: 7, color: t.color, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "4px 9px", cursor: "pointer" }}>＋ {t.label.replace("Stretches", "stretch").toLowerCase()}</button>
                      ))}
                    </div>
                  </div>
                  {items.length === 0 ? <div style={{ fontSize: 11, color: THEME.textFaint, fontStyle: "italic" }}>rest day. Add a move ↑</div> : items.map((m) => (
                    <div key={m.id} style={{ display: "flex", flexDirection: "column", gap: 5, padding: "8px 0", borderBottom: `1px solid ${THEME.border}` }}>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <input value={m.name} onChange={(e) => onNameChange(m, e.target.value)} placeholder="Name (you can paste the video link here too)" style={{ ...inputStyle(), fontSize: 13, padding: "7px 10px", flex: 1, minWidth: 0 }} />
                        <button onClick={() => removeStretch(m.id)} title="Delete" style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 15 }}>✕</button>
                      </div>
                      <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                        <select value={moveType(m)} onChange={(e) => editStretch(m.id, { type: e.target.value })} title="Type" style={{ ...inputStyle(), width: "auto", fontSize: 12, padding: "7px 6px" }}>{MOVE_TYPES.map((t) => <option key={t.key} value={t.key}>{t.emoji} {t.label.replace("Stretches", "Stretch")}</option>)}</select>
                        <select value={m.day ?? 0} onChange={(e) => editStretch(m.id, { day: Number(e.target.value) })} title="Day" style={{ ...inputStyle(), width: "auto", fontSize: 12, padding: "7px 6px" }}>{DOW_LABELS.map((l, i) => <option key={i} value={i}>{l}</option>)}</select>
                        <input type="number" inputMode="numeric" min="1" max="120" value={m.mins ?? ""} onChange={(e) => editStretch(m.id, { mins: e.target.value === "" ? "" : Math.max(1, Math.min(120, Number(e.target.value))) })} title="Minutes" placeholder="min" style={{ ...inputStyle(), width: 64, fontSize: 12, padding: "7px 6px" }} />
                        <span style={{ fontSize: 11, color: THEME.textFaint }}>min</span>
                      </div>
                      <input value={m.url || ""} onChange={(e) => editStretch(m.id, { url: e.target.value.slice(0, 500) })} placeholder="Paste video / YouTube link" style={{ ...inputStyle(), fontSize: 12, padding: "7px 10px" }} />
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          <span style={{ fontSize: 11, color: THEME.textFaint }}>{CAT.paw} {editing ? "Add your own moves + links per day, then Done." : "Tap a name to open its video."}</span>
          {editing && profile?.stretches?.length ? <button onClick={resetStretches} style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "5px 10px", cursor: "pointer" }}>Reset to defaults</button> : null}
        </div>
      </div>
    </div>
  );
}
