import { useState, useMemo } from "react";
import { THEME, CAT, MIN_DATE, slotForHour, MEAL_SLOTS } from "../constants.js";
import { inputStyle, NumberInput } from "./ui/ui.jsx";
import PhotoAttach from "./ui/PhotoAttach.jsx";
import { toast } from "./ui/Toaster.jsx";
import { entryVibe } from "../lib/vibes.js";
import {
  dualTime, fmtSgd, dayTotals, monthTotals, monthKey,
  nowTime, makeInstant, periodBudget,
} from "../lib/finance.js";
import { num, money, cleanText, validDateKey } from "../lib/validate.js";
import EditExpenseModal from "./finance/EditExpenseModal.jsx";

// 💰 Finance tab — day-to-day expense/income logging in SGD. Foreign-currency
// spending + bill-splitting now live in their own ✈️ Travel tab. Attach a
// receipt photo (saved on-device) for the AI scan once the API key is wired in.

const round2 = money;
const uid = () => `${Date.now()}-${Math.floor(performance.now() * 1000) % 1000}`;
const MAX_AMT = 10_000_000; // sane upper bound for a single entry

export default function Finance({ finance, todayKey, isMobile, accent = THEME.accent, addExpense, updateExpense, deleteExpense, setFinanceConfig, addFoodItem }) {
  const { log, categories, methods } = finance;
  const [foodPrompt, setFoodPrompt] = useState(null); // { name, dateKey, hour } after a Food expense

  const [flow, setFlow] = useState("expense");
  const [amount, setAmount] = useState("");           // SGD entry
  const [category, setCategory] = useState(categories.expense[0] || "Other");
  const [method, setMethod] = useState(methods[0] || "Cash");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayKey);
  const [time, setTime] = useState(nowTime());
  const [photoId, setPhotoId] = useState(null);
  const [viewDate, setViewDate] = useState(todayKey);
  const [editing, setEditing] = useState(null); // { entry, oldKey }
  const [vibe, setVibe] = useState(""); // genz reaction after logging a pricey expense

  const catList = categories[flow] || [];
  const mKey = monthKey(todayKey);
  const month = monthTotals(log, mKey);
  const todaySpent = dayTotals(log[todayKey] || []).spent;
  // raw trip expenses are hidden here; in "Travel only"/"Both" views they arrive flattened (_travel)
  const dayEntries = (log[viewDate] || []).filter((e) => !e.tripId);

  // ── validation ──
  const amountN = num(amount, { min: 0.01, max: MAX_AMT });
  const errAmount = amount !== "" && amountN === null;
  const errDate = !validDateKey(date);

  const sgdComputed = amountN !== null ? round2(amountN) : 0;
  const canAdd = sgdComputed > 0 && !!category && !errDate && amountN !== null;

  function pickFlow(f) {
    setFlow(f);
    if (!(categories[f] || []).includes(category)) setCategory((categories[f] || [])[0] || "Other");
  }

  function submit() {
    if (!canAdd) return;
    const entry = {
      id: uid(),
      ts: makeInstant(date, time, null),
      dateKey: date,
      flow, category, method, note: cleanText(note, 200),
      amountSgd: sgdComputed,
    };
    if (photoId) entry.photoId = photoId;
    addExpense(entry);
    // genz reaction for a pricey single expense (deterministic, no API)
    if (flow === "expense") {
      const v = entryVibe(category, sgdComputed);
      if (v) { setVibe(v); setTimeout(() => setVibe(""), 4500); }
      // logged a Food expense → offer to also log it in the food diary
      if (category === "Food" && addFoodItem) {
        setFoodPrompt({ name: cleanText(note, 60) || "Food", dateKey: date, hour: Number((time || "12:00").slice(0, 2)) || 12 });
      }
    }
    // reset the amount + note + photo; keep flow/category/method for fast repeat entry
    setAmount(""); setNote(""); setPhotoId(null);
    setViewDate(date);
  }

  // "also log as food?" → drop a food-diary item (name + time auto-filled, kcal left to fill in).
  function confirmLogFood() {
    if (!foodPrompt || !addFoodItem) return setFoodPrompt(null);
    const slot = slotForHour(foodPrompt.hour);
    addFoodItem(foodPrompt.dateKey, { id: uid(), name: foodPrompt.name, kcal: 0, sugar: 0, sodium: 0, slot });
    const slotLabel = MEAL_SLOTS.find((s) => s.key === slot)?.label || "";
    toast(`🍱 Added “${foodPrompt.name}” to your food log (${slotLabel}) — pop in the calories anytime`, { type: "success" });
    setFoodPrompt(null);
  }

  // Re-log a past entry as today (keeps category/method/amount/fx/tz).
  function repeatEntry(e) {
    const { id, ts, dateKey, ...rest } = e;
    addExpense({ ...rest, id: uid(), dateKey: todayKey, ts: makeInstant(todayKey, nowTime(rest.tz || undefined), rest.tz || null) });
    setViewDate(todayKey);
  }

  // Quick-amount chips: the most recent distinct amounts for the chosen category.
  const quickAmounts = useMemo(() => {
    const seen = new Set(); const out = [];
    for (const d of Object.keys(log).sort().reverse()) {
      for (const e of log[d] || []) {
        if (e.flow === "expense" && !e.tripId && e.category === category) {
          const a = round2(e.amountSgd);
          if (a > 0 && !seen.has(a)) { seen.add(a); out.push(a); }
        }
        if (out.length >= 3) break;
      }
      if (out.length >= 3) break;
    }
    return out;
  }, [log, category]);

  // Save an edit; if the date changed, move the entry between day buckets.
  function saveEdit(oldKey, entry, patch) {
    const newKey = patch.dateKey || oldKey;
    if (newKey === oldKey) {
      updateExpense(oldKey, entry.id, patch);
    } else {
      deleteExpense(oldKey, entry.id);
      addExpense({ ...entry, ...patch });
      setViewDate(newKey);
    }
  }

  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: isMobile ? 14 : 16 };
  const label = { fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 6 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* ── hero balance card (finance-app style) ── */}
      <div style={{ ...card, background: `linear-gradient(135deg, ${accent}14, ${THEME.surface} 60%)`, border: `1px solid ${accent}3a` }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.12em" }}>NET THIS MONTH · {mKey}</div>
        <div style={{ fontSize: isMobile ? 32 : 38, fontWeight: 700, color: month.net >= 0 ? accent : THEME.accentDeep, marginTop: 4, letterSpacing: "-0.02em" }}>
          {month.net < 0 ? "–" : ""}{fmtSgd(Math.abs(month.net))}
        </div>
        <div style={{ display: "flex", gap: 22, marginTop: 16, flexWrap: "wrap" }}>
          <MiniStat label="Spent" value={fmtSgd(month.spent)} dot={THEME.accentDeep} />
          <MiniStat label="Earned" value={fmtSgd(month.earned)} dot="#7BC96F" />
          <MiniStat label="Spent today" value={fmtSgd(todaySpent)} dot={accent} />
        </div>
        {(() => {
          const daily = periodBudget(finance.goals?.monthlyBudget, "day");
          if (!daily) return null;
          const over = todaySpent > daily;
          return (
            <div style={{ marginTop: 12, fontSize: 11.5, fontWeight: 600, color: over ? THEME.accentDeep : THEME.textDim }}>
              {over ? `⚠️ over today's budget (${fmtSgd(daily)}) by ${fmtSgd(todaySpent - daily)} 💀` : `daily budget: ${fmtSgd(todaySpent)} / ${fmtSgd(daily)} ✅`}
            </div>
          );
        })()}
      </div>

      {/* ── add entry ── */}
      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 12 }}>
        {/* flow row */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 6 }}>
            <Seg active={flow === "expense"} onClick={() => pickFlow("expense")} color={THEME.accentDeep}>– Expense</Seg>
            <Seg active={flow === "income"} onClick={() => pickFlow("income")} color="#7BC96F">+ Income</Seg>
          </div>
          <span style={{ fontSize: 11, color: THEME.textFaint }}>✈️ Travelling? Flip the Travel switch (top right)</span>
        </div>

        {/* amount */}
        <div>
          <div style={label}>AMOUNT (SGD)</div>
          <NumberInput min="0" value={amount} onChange={setAmount} placeholder="0.00" style={errInput(errAmount)} />
          {errAmount && <Err>Enter an amount &gt; 0</Err>}
          {quickAmounts.length > 0 && (
            <div style={{ display: "flex", gap: 6, marginTop: 7, flexWrap: "wrap" }}>
              {quickAmounts.map((a) => (
                <button key={a} onClick={() => setAmount(String(a))} style={{ background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 7, color: THEME.textDim, fontSize: 11, fontWeight: 600, fontFamily: "inherit", padding: "4px 9px", cursor: "pointer" }}>{fmtSgd(a)}</button>
              ))}
            </div>
          )}
        </div>

        {/* category chips */}
        <div>
          <div style={label}>CATEGORY</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {catList.map((c) => (
              <Chip key={c} active={category === c} accent={accent} onClick={() => setCategory(c)}>{c}</Chip>
            ))}
          </div>
        </div>

        {/* method + date + time */}
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "1fr 1fr 1fr", gap: 10 }}>
          <div>
            <div style={label}>METHOD</div>
            <select value={method} onChange={(e) => setMethod(e.target.value)} style={inputStyle()}>
              {methods.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div>
            <div style={label}>DATE</div>
            <input type="date" value={date} min={MIN_DATE} max="2100-12-31" onChange={(e) => setDate(e.target.value)} style={errInput(errDate)} />
            {errDate && <Err>Invalid date</Err>}
          </div>
          <div>
            <div style={label}>TIME</div>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} style={inputStyle()} />
          </div>
        </div>

        {/* note */}
        <div>
          <div style={label}>NOTE (optional)</div>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. lunch with team" style={inputStyle()} />
        </div>

        {/* receipt photo */}
        <div>
          <div style={label}>RECEIPT PHOTO (optional)</div>
          <PhotoAttach photoId={photoId} onChange={setPhotoId} kind="receipt" accent={accent} />
        </div>

        {/* actions */}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button onClick={submit} disabled={!canAdd} style={{ ...primaryBtn(canAdd, accent), flex: isMobile ? 1 : "0 0 auto" }}>
            Add {flow === "income" ? "income" : "expense"} {canAdd ? `· ${fmtSgd(sgdComputed)}` : ""}
          </button>
        </div>
        {vibe && <div style={{ fontSize: 13, color: accent, fontWeight: 700 }}>{vibe}</div>}
      </div>

      {/* ── day log ── */}
      <div style={card}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <span style={{ ...label, marginBottom: 0 }}>{CAT.paw} LOG</span>
            <input type="date" value={viewDate} onChange={(e) => setViewDate(e.target.value)} style={{ ...inputStyle(), width: "auto", padding: "5px 8px", fontSize: 12 }} />
          </div>
          <div style={{ fontSize: 12, color: THEME.textDim }}>
            {(() => { const t = dayTotals(dayEntries); return `−${fmtSgd(t.spent)}${t.earned ? ` · +${fmtSgd(t.earned)}` : ""}`; })()}
          </div>
        </div>

        {dayEntries.length === 0 ? (
          <div style={{ fontSize: 12, color: THEME.textFaint, fontStyle: "italic", padding: "8px 2px" }}>nothing logged this day {CAT.nap}</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {dayEntries.map((e) => (
              <Entry key={e.id} e={e}
                onEdit={() => (e._travel ? toast("✈️ Travel expense: switch on travel mode to edit it") : setEditing({ entry: e, oldKey: viewDate }))}
                onRepeat={() => (e._travel ? toast("✈️ Travel expense: switch on travel mode to repeat it") : repeatEntry(e))}
                onDelete={() => deleteExpense(viewDate, e.id)} />
            ))}
          </div>
        )}
      </div>

      {editing && (
        <EditExpenseModal
          entry={editing.entry}
          oldKey={editing.oldKey}
          categories={categories}
          methods={methods}
          accent={accent}
          onSave={saveEdit}
          onDelete={deleteExpense}
          onClose={() => setEditing(null)}
        />
      )}

      {foodPrompt && (
        <div onClick={() => setFoodPrompt(null)} style={{ position: "fixed", inset: 0, background: "rgba(15,13,10,0.6)", zIndex: 250, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: 22, width: "100%", maxWidth: "min(380px, 92vw)", display: "flex", flexDirection: "column", gap: 12, boxShadow: "0 20px 60px rgba(0,0,0,0.4)" }}>
            <div style={{ fontSize: 30 }}>🍱</div>
            <div style={{ fontSize: 15, fontWeight: 800, color: THEME.text }}>Also log this as food?</div>
            <div style={{ fontSize: 12.5, color: THEME.textDim, lineHeight: 1.5 }}>
              Drop <b style={{ color: THEME.text }}>“{foodPrompt.name}”</b> into your food diary for {foodPrompt.dateKey === todayKey ? "today" : foodPrompt.dateKey} too. I'll fill in the name &amp; time — you just add the calories when you know them. 🐾
            </div>
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
              <button onClick={() => setFoodPrompt(null)} style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 10, color: THEME.textDim, fontSize: 13, fontWeight: 700, fontFamily: "inherit", padding: "10px 16px", cursor: "pointer" }}>No thanks</button>
              <button onClick={confirmLogFood} style={{ background: `${accent}26`, border: `1px solid ${accent}`, borderRadius: 10, color: accent, fontSize: 13, fontWeight: 700, fontFamily: "inherit", padding: "10px 18px", cursor: "pointer" }}>Yes, log it 🍱</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── small pieces ──
function MiniStat({ label, value, dot }) {
  return (
    <div>
      <div style={{ fontSize: 10, fontWeight: 700, color: THEME.textFaint, letterSpacing: "0.06em", display: "flex", alignItems: "center", gap: 5 }}>
        <span style={{ width: 7, height: 7, borderRadius: "50%", background: dot, display: "inline-block" }} />{label.toUpperCase()}
      </div>
      <div style={{ fontSize: 16, fontWeight: 700, color: THEME.text, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{value}</div>
    </div>
  );
}
function Seg({ active, onClick, color, children }) {
  return (
    <button onClick={onClick} style={{
      background: active ? `${color}22` : "transparent", border: `1px solid ${active ? color : THEME.border}`,
      borderRadius: 9, color: active ? color : THEME.textDim, fontSize: 12, fontWeight: 700, fontFamily: "inherit",
      padding: "8px 14px", cursor: "pointer", touchAction: "manipulation",
    }}>{children}</button>
  );
}
function Chip({ active, onClick, accent = THEME.accent, children }) {
  return (
    <button onClick={onClick} style={{
      background: active ? `${accent}26` : THEME.bg, border: `1px solid ${active ? accent : THEME.border}`,
      borderRadius: 8, color: active ? accent : THEME.textDim, fontSize: 12, fontWeight: 600, fontFamily: "inherit",
      padding: "7px 11px", cursor: "pointer", touchAction: "manipulation",
    }}>{children}</button>
  );
}
function Err({ children }) { return <div style={{ fontSize: 11, color: THEME.accentDeep, marginTop: 4 }}>{children}</div>; }
function errInput(on) { return { ...inputStyle(), borderColor: on ? THEME.accentDeep : THEME.border }; }
function Entry({ e, onEdit, onRepeat, onDelete }) {
  const income = e.flow === "income";
  return (
    <div style={{ background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "9px 11px", display: "flex", alignItems: "center", gap: 10 }}>
      <div onClick={onEdit} title="Tap to edit" style={{ minWidth: 0, flex: 1, cursor: "pointer" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: THEME.text }}>{e.category}</span>
          <span style={{ fontSize: 10, color: THEME.textFaint, border: `1px solid ${THEME.border}`, borderRadius: 5, padding: "1px 6px" }}>{e.method}</span>
          {e.photoId && <span title="receipt photo saved on device">📎</span>}
          {(e.tripId || e._travel) && <span title="travel expense" style={{ fontSize: 11 }}>✈️</span>}
        </div>
        <div style={{ fontSize: 11, color: THEME.textFaint, marginTop: 3 }}>
          {dualTime(e)}{e.note ? ` · ${e.note}` : ""}
        </div>
        {e.fx && (
          <div style={{ fontSize: 10, color: THEME.textFaint, marginTop: 2 }}>
            {e.fx.amount} {e.fx.currency} @ {e.fx.rate}
          </div>
        )}
      </div>
      <div style={{ fontSize: 14, fontWeight: 700, color: income ? "#7BC96F" : THEME.text, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>
        {income ? "+" : "−"}{fmtSgd(e.amountSgd)}
      </div>
      <button onClick={onRepeat} title="Repeat as today" style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 13, padding: "2px 4px", lineHeight: 1 }}>↻</button>
      <button onClick={onDelete} title="Delete" style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 14, padding: "2px 4px", lineHeight: 1 }}>✕</button>
    </div>
  );
}
function primaryBtn(on, accent = THEME.accent) {
  return { background: on ? `${accent}26` : "transparent", border: `1px solid ${on ? accent : THEME.border}`, borderRadius: 10, color: on ? accent : THEME.textFaint, fontSize: 13, fontWeight: 700, fontFamily: "inherit", padding: "11px 18px", cursor: on ? "pointer" : "not-allowed", touchAction: "manipulation" };
}
