import { useState, useEffect } from "react";
import { HEALTH, THEME, MEAL_SLOTS, DEFAULT_LIMITS, WATER, STRETCHES, CAT, SLOT_HOUR } from "../../constants.js";
import { NumberInput } from "../ui/ui.jsx";
import PhotoAttach from "../ui/PhotoAttach.jsx";
import { toast } from "../ui/Toaster.jsx";
import { num, money, cleanText } from "../../lib/validate.js";
import { basis, unitWord, perLabel } from "./FoodDatabase.jsx";
import { dayScore } from "../../lib/dayScore.js";

// 🍱 Meal Log — distinct light "health app" look (Singapore-style: tracks
// Calories / Sugar / Sodium vs daily limits, food grouped by time-of-day slot).
// Self-contained light palette so it reads as its own app regardless of the
// global light/dark setting.
const uid = () => `${Date.now()}-${Math.floor(performance.now() * 1000) % 1000}`;

const pad2 = (n) => String(n).padStart(2, "0");
const keyOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const prettyDate = (key) => {
  const d = new Date(key + "T00:00:00");
  return d.toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
};

export default function MealLog({ nutrition, water, profile, fitness, todayKey, focusDate, isMobile, addFoodItem, deleteFoodItem, setWater, setProfile, setTargetOverrides, resetTargetOverrides, addExpense, presets = [], onOpenBodyLog }) {
  const [viewDate, setViewDate] = useState(focusDate || todayKey);
  // when arriving from the progress calendar, jump to that day
  useEffect(() => { if (focusDate) setViewDate(focusDate); }, [focusDate]);
  const shiftDay = (n) => { const d = new Date(viewDate + "T00:00:00"); d.setDate(d.getDate() + n); setViewDate(keyOf(d)); };
  const isToday = viewDate === todayKey;
  const isFuture = viewDate > todayKey;
  const [adding, setAdding] = useState(null);   // slot key being added to
  const [summary, setSummary] = useState(false);

  const items = nutrition?.[viewDate]?.items || [];
  const limits = { ...DEFAULT_LIMITS, ...(profile?.targets || {}) };
  const totals = items.reduce((a, it) => ({
    calories: a.calories + (Number(it.kcal) || 0),
    sugar: a.sugar + (Number(it.sugar) || 0),
    sodium: a.sodium + (Number(it.sodium) || 0),
    protein: a.protein + (Number(it.protein) || 0),   // older items have no protein/fibre → count as 0
    fibre: a.fibre + (Number(it.fibre) || 0),
  }), { calories: 0, sugar: 0, sodium: 0, protein: 0, fibre: 0 });

  const ml = water?.[viewDate] || 0;
  const waterGoal = profile?.waterGoal || WATER.optimal;
  const STEP = WATER.step;

  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 18, padding: isMobile ? 16 : 20 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, color: THEME.text }}>
      {/* date bar — ◀ / ▶ jump a day, tap calendar to pick */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <button onClick={() => shiftDay(-1)} title="Previous day" style={navBtn}>‹</button>
        <div style={{ display: "flex", alignItems: "center", gap: 8, position: "relative" }}>
          <div style={{ fontSize: 16, fontWeight: 800, textAlign: "center" }}>{isToday ? "Today" : prettyDate(viewDate)}{isFuture && <span style={{ marginLeft: 8, fontSize: 10, fontWeight: 800, color: HEALTH.primary, background: `${HEALTH.primary}18`, borderRadius: 999, padding: "2px 8px", verticalAlign: "middle" }}>PLANNING</span>}</div>
          <label style={{ cursor: "pointer", fontSize: 17 }} title="Pick a date">
            🗓️
            <input type="date" value={viewDate} max="2100-12-31" onChange={(e) => setViewDate(e.target.value)} style={{ position: "absolute", inset: 0, opacity: 0, cursor: "pointer", width: "100%" }} />
          </label>
        </div>
        <button onClick={() => shiftDay(1)} title="Next day" style={navBtn}>›</button>
      </div>
      {!isToday && <button onClick={() => setViewDate(todayKey)} style={{ alignSelf: "center", background: `${HEALTH.primary}14`, border: "none", borderRadius: 999, color: HEALTH.primary, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "4px 14px", cursor: "pointer", marginTop: -4 }}>↩ back to today</button>}

      {/* nutrients intake */}
      <div style={card}>
        <div style={{ fontSize: 19, fontWeight: 800, marginBottom: 16 }}>Nutrients intake</div>
        <NutrientRow icon="🍽️" label="Calories (kcal)" value={totals.calories} limit={limits.calories} color={HEALTH.primary} />
        <NutrientRow icon="🍗" label="Protein (g)" value={totals.protein} limit={limits.protein} color={HEALTH.green} goal />
        <div style={{ height: 1, background: THEME.border, margin: "16px 0" }} />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
          {onOpenBodyLog && (
            <div style={{ display: "flex", gap: 6 }}>
              <button onClick={() => onOpenBodyLog("poop")} title="Log poop" style={{ background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 10, fontSize: 13, padding: "6px 10px", cursor: "pointer", fontFamily: "inherit", color: THEME.text }}>💩 Log</button>
              <button onClick={() => onOpenBodyLog("period")} title="Period tracker" style={{ background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 10, fontSize: 13, padding: "6px 10px", cursor: "pointer", fontFamily: "inherit", color: THEME.text }}>🩸 Period</button>
            </div>
          )}
          <button onClick={() => setSummary(true)} style={softBtn}>View daily summary</button>
        </div>
      </div>

      {/* water */}
      <div style={{ ...card, padding: isMobile ? 14 : 16, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 20 }}>💧</span>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700 }}>Water</div>
            <div style={{ fontSize: 12, color: THEME.textDim }}>{(ml / 1000).toFixed(1)}L / {(waterGoal / 1000).toFixed(1)}L</div>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button onClick={() => setWater(viewDate, ml - STEP)} disabled={ml <= 0} style={roundBtn(ml <= 0)}>−</button>
          <span style={{ fontSize: 11, color: THEME.textFaint }}>100ml</span>
          <button onClick={() => setWater(viewDate, ml + STEP)} style={roundBtn(false)}>+</button>
        </div>
      </div>

      {/* consumed */}
      <div style={{ fontSize: 12, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.08em", marginTop: 4 }}>
        {isFuture ? "WHAT I PLAN TO EAT" : "WHAT I HAVE CONSUMED"} {CAT.paw}
      </div>
      {MEAL_SLOTS.map((slot) => {
        const slotItems = items.filter((it) => (it.slot || "morning") === slot.key);
        const slotKcal = slotItems.reduce((s, it) => s + (Number(it.kcal) || 0), 0);
        return (
          <div key={slot.key} style={{ ...card, padding: 0, overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 14, padding: isMobile ? "14px 16px" : "16px 18px" }}>
              <div style={{ width: 44, height: 44, borderRadius: 12, background: THEME.surfaceAlt, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 24, flexShrink: 0 }}>{slot.emoji}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, color: THEME.textDim }}>{slot.time}</div>
                <div style={{ fontSize: 16, fontWeight: 800 }}>{slot.label}</div>
              </div>
              {slotKcal > 0 && <div style={{ fontSize: 13, color: THEME.textDim, fontWeight: 700 }}>{Math.round(slotKcal)} kcal</div>}
              <button onClick={() => setAdding(slot.key)} title={`Add to ${slot.label}`} style={{ width: 38, height: 38, borderRadius: "50%", border: "none", background: `${HEALTH.primary}1a`, color: HEALTH.primary, fontSize: 22, fontWeight: 700, cursor: "pointer", flexShrink: 0, lineHeight: 1, touchAction: "manipulation" }}>+</button>
            </div>
            {slotItems.length > 0 && (
              <div style={{ borderTop: `1px solid ${THEME.border}`, padding: "6px 18px 10px" }}>
                {slotItems.map((it) => (
                  <div key={it.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "7px 0" }}>
                    <span style={{ flex: 1, fontSize: 14 }}>{it.name}</span>
                    <span style={{ fontSize: 13, color: THEME.textDim, fontWeight: 600 }}>{Math.round(it.kcal)} kcal</span>
                    <button onClick={() => deleteFoodItem(viewDate, it.id)} title="Remove" style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 15, lineHeight: 1, padding: "2px 4px" }}>✕</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {adding && (
        <AddFoodModal
          slot={MEAL_SLOTS.find((s) => s.key === adding)}
          allowExpense={!!addExpense}
          presets={presets}
          onClose={() => setAdding(null)}
          onAdd={(item, expense) => {
            addFoodItem(viewDate, { id: uid(), slot: adding, ...item });
            // optional: also drop it into the finance log as a Food expense
            if (expense && addExpense) {
              const hh = SLOT_HOUR[adding] ?? 12;
              addExpense({
                id: `mf-${Date.now()}`, dateKey: viewDate,
                ts: new Date(`${viewDate}T${String(hh).padStart(2, "0")}:00:00`).toISOString(),
                flow: "expense", category: "Food", method: expense.method || "Cash",
                note: item.name, amountSgd: money(expense.amount), tz: null, fx: null,
              });
              toast(`🍱→💸 Logged ${item.name} as a $${money(expense.amount).toFixed(2)} Food expense too`, { type: "success" });
            }
            setAdding(null);
          }}
        />
      )}
      {summary && <SummaryModal items={items} totals={totals} limits={limits} fit={fitness?.log?.[viewDate]} score={dayScore(viewDate, { nutrition, water, fitness, profile, waterGoal })} onClose={() => setSummary(false)} />}
    </div>
  );
}

// ── nutrient row ──
// `goal` rows (protein, fibre) are targets to REACH, so going past them is good, not red.
function NutrientRow({ icon, label, value, limit, color, goal }) {
  const pct = limit ? Math.min(1, value / limit) : 0;
  const over = !goal && limit && value > limit;
  const hit = goal && limit && value >= limit;
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 15, fontWeight: 600 }}>
          <span style={{ fontSize: 18 }}>{icon}</span> {label}
        </span>
        <span style={{ fontSize: 15, fontVariantNumeric: "tabular-nums" }}>
          <b style={{ color: over ? HEALTH.red : THEME.text }}>{Number.isInteger(value) ? value : Math.round(value * 10) / 10}</b>
          <span style={{ color: THEME.textFaint }}> / {limit}</span>{hit && " ✓"}
        </span>
      </div>
      <div style={{ height: 8, background: THEME.surfaceAlt, borderRadius: 5, overflow: "hidden" }}>
        <div style={{ width: `${Math.max(value ? 3 : 0, pct * 100)}%`, height: "100%", background: over ? HEALTH.red : color, borderRadius: 5, transition: "width 0.3s" }} />
      </div>
    </div>
  );
}

// ── light modal shell ──
function LightModal({ title, onClose, children }) {
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(20,24,30,0.45)", zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: THEME.surface, color: THEME.text, borderRadius: 18, padding: 22, width: "100%", maxWidth: "min(440px, 94vw)", maxHeight: "90vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: 14, boxShadow: "0 20px 60px rgba(0,0,0,0.25)" }}>
        <div style={{ fontSize: 17, fontWeight: 800 }}>{title}</div>
        {children}
      </div>
    </div>
  );
}

function lightInput(err) {
  return { background: THEME.surfaceAlt, border: `1px solid ${err ? HEALTH.red : THEME.border}`, borderRadius: 10, color: THEME.text, fontSize: 15, fontFamily: "inherit", padding: "11px 13px", width: "100%", boxSizing: "border-box", outline: "none" };
}
const lbl = { fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.06em", marginBottom: 6 };

function AddFoodModal({ slot, onClose, onAdd, allowExpense, presets = [] }) {
  const [name, setName] = useState("");
  const [kcal, setKcal] = useState("");
  const [sugar, setSugar] = useState("");
  const [sodium, setSodium] = useState("");
  const [protein, setProtein] = useState("");
  const [fibre, setFibre] = useState("");
  const [photoId, setPhotoId] = useState(null);
  // preset auto-fill: COPIES the preset's numbers (scaled by how much you ate) into the form.
  // Editing the form afterwards only changes this log entry, never the preset.
  const [presetId, setPresetId] = useState("");
  const [query, setQuery] = useState("");        // type to search the database
  const [showList, setShowList] = useState(false);
  const [servings, setServings] = useState("");  // amount eaten, in the preset's own unit (g / ml / pieces...)
  const picked = presets.find((x) => x.id === presetId);
  const pb = picked ? basis(picked) : null;
  const amountMax = pb?.measured ? 10000 : 1000;
  const matches = (() => {
    const toks = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (!toks.length) return [];
    return presets.filter((p) => toks.every((t) => `${p.name} ${p.brand || ""}`.toLowerCase().includes(t))).slice(0, 8);
  })();
  // k = amount ÷ what the preset's numbers are for (e.g. numbers for 4 pieces, you ate 1 → k = 0.25)
  const fillFrom = (id, amt) => {
    const p = presets.find((x) => x.id === id);
    if (!p) return;
    const bb = basis(p);
    const a = num(amt, { min: 0.1, max: bb.measured ? 10000 : 1000 }) ?? bb.per;
    const k = a / bb.per;
    const r = (v, d = 1) => String(Math.round((Number(v) || 0) * k * 10 ** d) / 10 ** d);
    setName(bb.measured ? `${p.name} ${a}${bb.label}` : a === bb.per ? p.name : `${p.name} · ${a} ${unitWord(bb, a)}`);
    setKcal(r(p.kcal, 0)); setSugar(r(p.sugar)); setSodium(r(p.sodium, 0)); setProtein(r(p.protein)); setFibre(r(p.fibre));
  };
  const choose = (p) => {
    const amt = String(basis(p).per); // start at the amount the preset's numbers are for
    setPresetId(p.id); setQuery(p.name); setShowList(false); setServings(amt); fillFrom(p.id, amt);
  };
  const [alsoExpense, setAlsoExpense] = useState(false);
  const [cost, setCost] = useState("");
  const nameN = cleanText(name, 60);
  const kcalN = num(kcal, { min: 0, max: 20000 });
  const costN = num(cost, { min: 0.01, max: 1_000_000 });
  const expenseReady = !alsoExpense || costN !== null; // if toggled on, need a valid cost
  const ok = !!nameN && kcalN !== null && expenseReady;
  const add = () => {
    if (!ok) return;
    const presetScale = presetId && pb ? (num(servings, { min: 0.1, max: amountMax }) ?? pb.per) / pb.per : undefined;
    onAdd(
      { name: nameN, kcal: kcalN, sugar: num(sugar, { min: 0, max: 10000 }) ?? 0, sodium: num(sodium, { min: 0, max: 100000 }) ?? 0, protein: num(protein, { min: 0, max: 1000 }) ?? 0, fibre: num(fibre, { min: 0, max: 1000 }) ?? 0, ...(photoId ? { photoId } : {}), ...(presetId ? { presetId, presetScale } : {}) },
      alsoExpense && costN !== null ? { amount: costN } : null,
    );
  };
  return (
    <LightModal title={`Add to ${slot.label} ${slot.emoji}`} onClose={onClose}>
      {presets.length > 0 && (
        <div style={{ background: THEME.surfaceAlt, borderRadius: 12, padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={lbl}>📚 AUTO-FILL FROM DATABASE</div>
          <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <input
                value={query}
                onChange={(e) => { setQuery(e.target.value); setShowList(true); if (presetId && e.target.value !== picked?.name) setPresetId(""); }}
                onFocus={() => setShowList(true)}
                onBlur={() => setTimeout(() => setShowList(false), 150)}
                placeholder="Type to search your saved foods…"
                style={lightInput(false)}
              />
              {showList && query.trim() && (
                <div style={{ marginTop: 6, border: `1px solid ${THEME.border}`, borderRadius: 10, overflow: "hidden", background: THEME.surface }}>
                  {matches.length === 0 ? (
                    <div style={{ padding: "9px 12px", fontSize: 12.5, color: THEME.textFaint }}>No saved food matches “{query.trim()}”. Fill it in below instead.</div>
                  ) : matches.map((p) => (
                    <div key={p.id} onMouseDown={(e) => { e.preventDefault(); choose(p); }}
                      style={{ padding: "9px 12px", fontSize: 14, cursor: "pointer", borderBottom: `1px solid ${THEME.border}`, display: "flex", justifyContent: "space-between", gap: 10 }}>
                      <span style={{ fontWeight: 700, minWidth: 0 }}>{p.name}{p.brand && <span style={{ marginLeft: 7, fontSize: 10.5, fontWeight: 700, color: HEALTH.primary, background: `${HEALTH.primary}18`, borderRadius: 999, padding: "1px 8px" }}>{p.brand}</span>}</span>
                      <span style={{ fontSize: 11.5, color: THEME.textDim, textAlign: "right" }}>{Math.round(p.kcal || 0)} kcal {perLabel(p)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            {picked && (
              <div style={{ width: 104, position: "relative", flexShrink: 0 }} title={pb.measured ? `How many ${pb.label} you had` : `How many ${unitWord(pb, 2)} you had`}>
                <NumberInput min="0" value={servings} onChange={(v) => { setServings(v); fillFrom(presetId, v); }} placeholder={String(pb.per)} style={{ ...lightInput(servings !== "" && num(servings, { min: 0.1, max: amountMax }) === null), paddingRight: 44 }} />
                <span style={{ position: "absolute", right: 9, top: "50%", transform: "translateY(-50%)", fontSize: 11, color: THEME.textFaint, pointerEvents: "none", maxWidth: 36, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{pb.measured ? pb.label : unitWord(pb, servings)}</span>
              </div>
            )}
          </div>
          <div style={{ fontSize: 10.5, color: THEME.textFaint }}>
            {picked
              ? `The saved numbers are ${perLabel(picked)}. Type how many ${pb.measured ? pb.label : unitWord(pb, 2)} you had in the box on the right. You can still change any number below; the saved food won't change.`
              : "Start typing a name, then tap a match. You can still change every number after it fills in."}
          </div>
        </div>
      )}
      <div>
        <div style={lbl}>FOOD</div>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. chicken rice" style={lightInput(false)} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
        <div><div style={lbl}>CALORIES</div><NumberInput min="0" value={kcal} onChange={setKcal} placeholder="kcal" style={lightInput(kcal !== "" && kcalN === null)} /></div>
        <div><div style={lbl}>PROTEIN (g)</div><NumberInput min="0" step="0.1" value={protein} onChange={setProtein} placeholder="0" style={lightInput(false)} /></div>
        <div><div style={lbl}>FIBRE (g)</div><NumberInput min="0" step="0.1" value={fibre} onChange={setFibre} placeholder="0" style={lightInput(false)} /></div>
        <div><div style={lbl}>SUGAR (g)</div><NumberInput min="0" value={sugar} onChange={setSugar} placeholder="0" style={lightInput(false)} /></div>
        <div><div style={lbl}>SODIUM (mg)</div><NumberInput min="0" value={sodium} onChange={setSodium} placeholder="0" style={lightInput(false)} /></div>
      </div>
      <div>
        <div style={lbl}>MEAL PHOTO (optional)</div>
        <PhotoAttach photoId={photoId} onChange={setPhotoId} kind="meal" accent={HEALTH.primary} />
      </div>
      {/* also log as a Food expense */}
      {allowExpense && (
        <div style={{ background: THEME.surfaceAlt, borderRadius: 12, padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", fontSize: 13, fontWeight: 700 }}>
            <input type="checkbox" checked={alsoExpense} onChange={(e) => setAlsoExpense(e.target.checked)} style={{ width: 18, height: 18, accentColor: HEALTH.primary }} />
            💸 Also log this as a Food expense
          </label>
          {alsoExpense && (
            <div>
              <div style={lbl}>COST (SGD)</div>
              <NumberInput min="0" value={cost} onChange={setCost} placeholder="0.00" style={lightInput(cost !== "" && costN === null)} />
              <div style={{ fontSize: 10.5, color: THEME.textFaint, marginTop: 5 }}>Adds to Finance → Day-to-day as a “{nameN || "food"}” Food expense.</div>
            </div>
          )}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
        <button onClick={onClose} style={softBtn}>Cancel</button>
        <button onClick={add} disabled={!ok} style={primaryBtn(ok)}>Add food{alsoExpense && costN !== null ? " + expense" : ""}</button>
      </div>
    </LightModal>
  );
}

export function EditLimitsModal({ limits, onClose, onSave, onReset, hasOverrides }) {
  const [cal, setCal] = useState(String(limits.calories));
  const [sugar, setSugar] = useState(String(limits.sugar));
  const [sodium, setSodium] = useState(String(limits.sodium));
  const [protein, setProtein] = useState(String(limits.protein));
  const [fibre, setFibre] = useState(String(limits.fibre));
  const calN = num(cal, { min: 0, max: 20000 });
  const sugarN = num(sugar, { min: 0, max: 1000 });
  const sodN = num(sodium, { min: 0, max: 100000 });
  const protN = num(protein, { min: 0, max: 1000 });
  const fibN = num(fibre, { min: 0, max: 1000 });
  const ok = calN !== null && sugarN !== null && sodN !== null && protN !== null && fibN !== null;
  return (
    <LightModal title="Edit daily limits" onClose={onClose}>
      <div><div style={lbl}>CALORIES (kcal)</div><NumberInput min="0" value={cal} onChange={setCal} style={lightInput(calN === null)} /></div>
      <div><div style={lbl}>PROTEIN GOAL (g)</div><NumberInput min="0" value={protein} onChange={setProtein} style={lightInput(protN === null)} /></div>
      <div><div style={lbl}>FIBRE GOAL (g)</div><NumberInput min="0" value={fibre} onChange={setFibre} style={lightInput(fibN === null)} /></div>
      <div><div style={lbl}>SUGAR LIMIT (g)</div><NumberInput min="0" value={sugar} onChange={setSugar} style={lightInput(sugarN === null)} /></div>
      <div><div style={lbl}>SODIUM LIMIT (mg)</div><NumberInput min="0" value={sodium} onChange={setSodium} style={lightInput(sodN === null)} /></div>
      <div style={{ fontSize: 11, color: THEME.textFaint }}>Your numbers stick: saving your profile or a new body scan won't overwrite them.</div>
      {hasOverrides && <button onClick={onReset} style={{ ...linkBtn, alignSelf: "flex-start", fontSize: 12 }}>↺ Reset to recommended</button>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
        <button onClick={onClose} style={softBtn}>Cancel</button>
        <button onClick={() => ok && onSave({ calories: calN, sugar: sugarN, sodium: sodN, protein: protN, fibre: fibN })} disabled={!ok} style={primaryBtn(ok)}>Save limits</button>
      </div>
    </LightModal>
  );
}

function SummaryModal({ items, totals, limits, fit, score, onClose }) {
  const exercises = fit?.exercises || [];
  const burned = exercises.reduce((s, e) => s + (Number(e.kcal) || 0), 0);
  const stretchesDone = (fit?.stretchesDone || []).length;
  const net = Math.round(totals.calories - burned);
  return (
    <LightModal title="Daily summary" onClose={onClose}>
      <NutrientRow icon="🍽️" label="Calories (kcal)" value={totals.calories} limit={limits.calories} color={HEALTH.primary} />
      <NutrientRow icon="🍗" label="Protein (g)" value={totals.protein} limit={limits.protein} color={HEALTH.green} goal />
      <NutrientRow icon="🥦" label="Fibre (g)" value={totals.fibre} limit={limits.fibre} color={HEALTH.leaf} goal />
      <NutrientRow icon="🧊" label="Sugar (g)" value={totals.sugar} limit={limits.sugar} color={HEALTH.amber} />
      <NutrientRow icon="🧂" label="Sodium (mg)" value={totals.sodium} limit={limits.sodium} color={HEALTH.red} />

      {/* exercise vs daily activity targets */}
      {score && (
        <div style={{ borderTop: `1px solid ${THEME.border}`, paddingTop: 12, marginTop: 4 }}>
          <NutrientRow icon="🏃" label="Cardios" value={score.v.exercises} limit={score.target.exercises} color={HEALTH.green} goal />
          {score.target.strength > 0 && <NutrientRow icon="🏋️" label="Strength" value={score.v.strength} limit={score.target.strength} color="#E5604D" goal />}
          <NutrientRow icon="🧘" label="Stretches" value={score.v.stretches} limit={score.target.stretches} color={HEALTH.amber} goal />
          {score.target.physio > 0 && <NutrientRow icon="🩺" label="Physio" value={score.v.physio} limit={score.target.physio} color="#A07CFE" goal />}
          <div style={{ fontSize: 12, fontWeight: 700, color: score.status === "met" ? HEALTH.green : score.status === "partial" ? HEALTH.amber : THEME.textDim }}>
            {score.status === "met" ? "😺 Good day" : score.status === "partial" ? "😐 Partial" : "🙀 Not there yet"}: {score.hits}/{score.active.length} goals hit
          </div>
        </div>
      )}

      {/* fitness */}
      <div style={{ borderTop: `1px solid ${THEME.border}`, paddingTop: 12, marginTop: 4 }}>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
          <span style={{ color: THEME.text, fontWeight: 700 }}>🏃 Burned</span>
          <span style={{ color: HEALTH.green, fontWeight: 700 }}>{burned} kcal</span>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, marginBottom: 6 }}>
          <span style={{ color: THEME.text }}>Net (eaten − burned)</span>
          <span style={{ color: THEME.text, fontWeight: 700 }}>{net} kcal</span>
        </div>
        <div style={{ fontSize: 12, color: THEME.textDim }}>
          {exercises.length} workout{exercises.length === 1 ? "" : "s"} · {stretchesDone} stretch/physio moves done
        </div>
        {exercises.length > 0 && (
          <div style={{ fontSize: 11, color: THEME.textFaint, marginTop: 4 }}>{exercises.map((e) => `${e.name} ${e.minutes}m`).join(" · ")}</div>
        )}
      </div>

      <div style={{ fontSize: 12, color: THEME.textDim, marginTop: 4 }}>{items.length} food item{items.length === 1 ? "" : "s"} logged.</div>
      <button onClick={onClose} style={{ ...primaryBtn(true), alignSelf: "flex-end" }}>Done</button>
    </LightModal>
  );
}

// ── light buttons ──
const navBtn = { width: 40, height: 40, borderRadius: 12, border: `1px solid ${THEME.border}`, background: THEME.surface, color: THEME.text, fontSize: 22, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", lineHeight: 1, flexShrink: 0, touchAction: "manipulation" };
const linkBtn = { background: "transparent", border: "none", color: HEALTH.primary, fontSize: 14, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", padding: 0 };
const softBtn = { background: `${HEALTH.primary}14`, border: "none", borderRadius: 12, color: HEALTH.primary, fontSize: 14, fontWeight: 700, fontFamily: "inherit", padding: "12px 18px", cursor: "pointer", touchAction: "manipulation" };
function primaryBtn(on) { return { background: on ? HEALTH.primary : THEME.border, border: "none", borderRadius: 12, color: "#fff", fontSize: 14, fontWeight: 700, fontFamily: "inherit", padding: "12px 20px", cursor: on ? "pointer" : "not-allowed", opacity: on ? 1 : 0.7, touchAction: "manipulation" }; }
function roundBtn(disabled) { return { width: 40, height: 40, borderRadius: "50%", border: `1px solid ${disabled ? THEME.border : HEALTH.primary}`, background: disabled ? "transparent" : `${HEALTH.primary}12`, color: disabled ? THEME.textFaint : HEALTH.primary, fontSize: 20, fontWeight: 700, fontFamily: "inherit", cursor: disabled ? "not-allowed" : "pointer", lineHeight: 1, touchAction: "manipulation" }; }
