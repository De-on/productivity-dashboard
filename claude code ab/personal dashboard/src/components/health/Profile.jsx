import { useState } from "react";
import { THEME, HEALTH, WATER, DEFAULT_LIMITS } from "../../constants.js";
import { dailyTargets } from "../../lib/dayScore.js";
import { inputStyle, NumberInput } from "../ui/ui.jsx";
import { num } from "../../lib/validate.js";
import { GOALS, goalOf, targetsFor, scanFor } from "../../lib/bodyComp.js";
import BodyScans from "./BodyScans.jsx";
import { EditLimitsModal } from "./MealLog.jsx";
import { toast } from "../ui/Toaster.jsx";

// Profile & goals. Targets come from your body-composition scan (lean mass → BMR
// → maintenance baseline). Activity level no longer changes calories: the
// baseline is maintenance, workouts are counted from what you log. The goal
// colours the targets, sets protein, and drives the Fitness activity plan.
// (Weekly summary + progress calendar moved to the Progress tab.)

const ETHNICITIES = ["Chinese", "Malay", "Indian", "Eurasian", "Caucasian", "Other"];
const COUNTRIES = ["Singapore", "Malaysia", "Indonesia", "Japan", "South Korea", "China", "Thailand", "Vietnam", "Philippines", "Australia", "United Kingdom", "United States", "Other"];

export default function Profile({ profile, todayKey, isMobile, accent, setProfile, saveScan, deleteScan, recalcScan, setTargetOverrides, resetTargetOverrides }) {
  const [age, setAge] = useState(profile?.age || "");
  const [sex, setSex] = useState(profile?.sex || "male");
  const [ethnicity, setEthnicity] = useState(profile?.ethnicity || "Chinese");
  const [country, setCountry] = useState(profile?.country || "Singapore");
  const [height, setHeight] = useState(profile?.height || "");
  const [weight, setWeight] = useState(profile?.weight || "");
  const [goal, setGoal] = useState(profile?.goal || "recomp");
  const [waterGoal, setWaterGoal] = useState(profile?.waterGoal ?? WATER.optimal);
  const [saved, setSaved] = useState(false);
  const [editLimits, setEditLimits] = useState(false);

  const ageN = num(age, { min: 10, max: 120 });
  const heightN = num(height, { min: 80, max: 250 });
  const weightN = num(weight, { min: 25, max: 400 });
  const waterN = num(waterGoal, { min: 250, max: 8000 });
  const errAge = age !== "" && ageN === null;
  const errHeight = height !== "" && heightN === null;
  const errWeight = weight !== "" && weightN === null;
  const scans = profile?.scans || [];
  const scan = scanFor(scans, todayKey);
  // with a scan, only age/height are needed for the fallback; without one we need weight too
  const complete = ageN !== null && heightN !== null && (weightN !== null || !!scan);
  const eq = (a, b) => String(a ?? "") === String(b ?? "");
  const dirty = complete && !(eq(ageN, profile?.age) && eq(sex, profile?.sex || "male") && eq(ethnicity, profile?.ethnicity || "Chinese")
    && eq(country, profile?.country || "Singapore") && eq(heightN, profile?.height) && eq(weightN, profile?.weight)
    && eq(goal, profile?.goal || "recomp") && eq(waterN, profile?.waterGoal));

  const formProfile = { age: ageN, sex, height: heightN, weight: weightN ?? scan?.weight };
  const targets = complete || scan ? targetsFor(scan, formProfile, goal) : null;
  const g = goalOf(goal);

  function save() {
    if (!complete) return;
    setProfile({
      age: ageN, sex, ethnicity, country, height: heightN, weight: weightN ?? profile?.weight ?? null, goal,
      waterGoal: waterN ?? WATER.optimal,
      targets: { ...(profile?.targets || {}), ...(targets || {}), ...(profile?.targetOverrides || {}) },
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  }

  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 18, padding: isMobile ? 16 : 20 };
  const label = { fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.06em", marginBottom: 6 };
  const errInput = (on) => ({ ...inputStyle(), borderColor: on ? HEALTH.red : THEME.border });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <BodyScans scans={scans} profile={formProfile} todayKey={todayKey} isMobile={isMobile} accent={accent} onSave={saveScan} onDelete={deleteScan} onRecalc={recalcScan} />

      {/* computed targets, coloured by goal */}
      {targets && (
        <div style={{ ...card, border: `1px solid ${g.color}66`, background: `linear-gradient(160deg, ${g.color}12, transparent 60%), ${THEME.surface}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: THEME.textDim, letterSpacing: "0.1em" }}>YOUR DAILY TARGETS</div>
            <span style={{ fontSize: 11, fontWeight: 800, color: g.color, border: `1px solid ${g.color}`, borderRadius: 999, padding: "3px 10px" }}>{g.label.toUpperCase()}</span>
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
            <span style={{ fontSize: 30, fontWeight: 900, color: g.color, fontVariantNumeric: "tabular-nums" }}>{targets.calories}</span>
            <span style={{ fontSize: 13, color: THEME.textDim }}>kcal maintenance baseline</span>
          </div>
          <div style={{ fontSize: 12.5, color: THEME.text, marginBottom: 14 }}>
            {g.adj ? <>For your goal: <b style={{ color: g.color }}>{targets.goalCalories} kcal</b> ({g.hint}).</> : <>For your goal: {g.hint}.</>} Workouts you log are on top of this.
          </div>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr 1fr" : "repeat(6, 1fr)", gap: 10 }}>
            <Stat label="PROTEIN" value={targets.protein} sub="g" color={HEALTH.green} />
            <Stat label="CARBS" value={targets.carbs} sub="g" color={HEALTH.leaf} />
            <Stat label="FAT" value={targets.fat} sub="g" color="#FFB627" />
            <Stat label="FIBRE" value={targets.fibre} sub="g" color={HEALTH.leaf} />
            <Stat label="SUGAR" value={targets.sugar} sub="g max" color={HEALTH.amber} />
            <Stat label="SODIUM" value={targets.sodium} sub="mg max" color={HEALTH.red} />
          </div>
          <div style={{ fontSize: 11, color: THEME.textFaint, marginTop: 12, lineHeight: 1.6 }}>
            BMR {targets.bmr} kcal ({targets.bmrSource}) × 1.2 for daily life = baseline. {scan ? `Protein is based on your lean mass from the ${scan.date} scan.` : "Add a scan for lean-mass-based numbers."} Press Save below to use these in the meal log.
          </div>
          <button onClick={() => setEditLimits(true)} style={{ alignSelf: "flex-start", background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 9, color: THEME.textDim, fontSize: 12, fontWeight: 700, fontFamily: "inherit", padding: "7px 12px", cursor: "pointer", marginTop: 4 }}>✎ Edit daily limits</button>
        </div>
      )}

      {/* Edit daily limits modal */}
      {editLimits && (() => {
        const limits = { ...DEFAULT_LIMITS, ...(profile?.targets || {}) };
        return (
          <EditLimitsModal
            limits={limits}
            onClose={() => setEditLimits(false)}
            hasOverrides={Object.keys(profile?.targetOverrides || {}).length > 0}
            onReset={() => { resetTargetOverrides?.(); setEditLimits(false); toast("↺ Back to the recommended targets", { type: "success" }); }}
            onSave={(all) => { const t = Object.fromEntries(Object.entries(all).filter(([k, v]) => v !== limits[k])); if (!Object.keys(t).length) return setEditLimits(false); if (setTargetOverrides) setTargetOverrides(t); else setProfile({ targets: { ...(profile?.targets || {}), ...t } }); setEditLimits(false); }}
          />
        );
      })()}

      <DailyActivityCard profile={profile} todayKey={todayKey} onChange={(d) => setProfile({ dailyActivity: d })} card={card} accent={accent} />

      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: accent }}>🥗 Your profile</div>
        <div>
          <div style={label}>GOAL</div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {GOALS.map((x) => (
              <button key={x.key} onClick={() => setGoal(x.key)} style={{ background: goal === x.key ? `${x.color}26` : THEME.surfaceAlt, border: `1px solid ${goal === x.key ? x.color : THEME.border}`, borderRadius: 10, color: goal === x.key ? x.color : THEME.textDim, fontSize: 13, fontWeight: 700, fontFamily: "inherit", padding: "10px 16px", cursor: "pointer", touchAction: "manipulation" }}>{x.label}</button>
            ))}
          </div>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "1fr 1fr 1fr", gap: 12 }}>
          <div>
            <div style={label}>AGE (years)</div>
            <NumberInput min="0" value={age} onChange={setAge} placeholder="e.g. 25" style={errInput(errAge)} />
            {errAge && <Err>10–120</Err>}
          </div>
          <div>
            <div style={label}>SEX</div>
            <select value={sex} onChange={(e) => setSex(e.target.value)} style={inputStyle()}>
              <option value="male">Male</option>
              <option value="female">Female</option>
            </select>
          </div>
          <div>
            <div style={label}>WATER GOAL (ml)</div>
            <NumberInput min="0" value={waterGoal} onChange={setWaterGoal} placeholder="e.g. 2500" style={inputStyle()} />
          </div>
          <div>
            <div style={label}>HEIGHT (cm)</div>
            <NumberInput min="0" value={height} onChange={setHeight} placeholder="e.g. 170" style={errInput(errHeight)} />
            {errHeight && <Err>80–250</Err>}
          </div>
          <div>
            <div style={label}>WEIGHT (kg){scan ? " · scan wins" : ""}</div>
            <NumberInput min="0" value={weight} onChange={setWeight} placeholder={scan ? `${scan.weight} (scan)` : "e.g. 65"} style={errInput(errWeight)} />
            {errWeight && <Err>25–400</Err>}
          </div>
          <div>
            <div style={label}>ETHNICITY</div>
            <select value={ethnicity} onChange={(e) => setEthnicity(e.target.value)} style={inputStyle()}>
              {ETHNICITIES.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
          <div>
            <div style={label}>COUNTRY</div>
            <select value={country} onChange={(e) => setCountry(e.target.value)} style={inputStyle()}>
              {COUNTRIES.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <button onClick={save} disabled={!complete} style={{ background: complete ? accent : THEME.border, border: "none", borderRadius: 12, color: "#fff", fontSize: 14, fontWeight: 800, fontFamily: "inherit", padding: "12px 22px", cursor: complete ? "pointer" : "not-allowed", opacity: complete ? 1 : 0.7, touchAction: "manipulation" }}>
            {saved ? "✓ Saved" : "Save & use these targets"}
          </button>
          {dirty && !saved && <span style={{ fontSize: 12, color: HEALTH.amber, fontWeight: 700 }}>● unsaved changes</span>}
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, color }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontSize: 9, fontWeight: 800, color: THEME.textFaint, letterSpacing: "0.06em" }}>{label}</div>
      <div style={{ fontSize: 17, fontWeight: 800, color, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      <div style={{ fontSize: 9, color: THEME.textFaint }}>{sub}</div>
    </div>
  );
}
function Err({ children }) { return <div style={{ fontSize: 11, color: HEALTH.red, marginTop: 4 }}>{children}</div>; }

// 🎯 How many of each to do per day. Type any number (0 turns a category off). An empty
// box follows the recommendation: cardios = 1, the rest = what your weekly plan schedules
// that weekday. Saves as you type.
function DailyActivityCard({ profile, todayKey, onChange, card, accent }) {
  const rows = [
    { key: "exercises", label: "Cardios", emoji: "🏃", color: HEALTH.green },
    { key: "strength", label: "Strength", emoji: "🏋️", color: "#E5604D" },
    { key: "stretches", label: "Stretches", emoji: "🧘", color: HEALTH.amber },
    { key: "physio", label: "Physio", emoji: "🩺", color: "#A07CFE" },
  ];
  const stored = profile?.dailyActivity || {};
  const { recommended } = dailyTargets(profile, todayKey);
  function set(key, raw) {
    const next = { ...stored };
    const n = Number.parseInt(raw, 10);
    if (raw === "" || Number.isNaN(n)) delete next[key]; else next[key] = Math.max(0, Math.min(20, n));
    onChange(next);
  }
  const anySet = Object.keys(stored).length > 0;
  return (
    <div style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: accent }}>🎯 Daily activity targets</div>
        {anySet && <button onClick={() => onChange({})} style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "5px 9px", cursor: "pointer" }}>↺ use recommended</button>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        {rows.map((r) => (
          <div key={r.key} style={{ background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 14, padding: "10px 12px", minWidth: 0 }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: r.color, letterSpacing: "0.04em" }}>{r.emoji} {r.label.toUpperCase()}</div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
              <input
                type="number" inputMode="numeric" min="0" max="20"
                value={stored[r.key] ?? ""} placeholder={String(recommended[r.key])}
                onChange={(e) => set(r.key, e.target.value)}
                style={{ ...inputStyle(), width: "100%", minWidth: 0, fontSize: 18, fontWeight: 800, textAlign: "center", padding: "8px 6px", borderColor: stored[r.key] !== undefined ? r.color : THEME.border }}
              />
              <span style={{ fontSize: 11, color: THEME.textFaint, whiteSpace: "nowrap" }}>a day</span>
            </div>
          </div>
        ))}
      </div>
      <div style={{ fontSize: 11, color: THEME.textFaint, lineHeight: 1.5 }}>
        Type your own number, or leave a box empty to use the recommended value shown in grey (strength, stretches and physio follow what your weekly plan schedules that day). 0 switches that category off. These count toward a good day in Progress.
      </div>
    </div>
  );
}
