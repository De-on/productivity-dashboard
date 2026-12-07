import { useState } from "react";
import Modal from "../modals/Modal.jsx";
import { THEME, CURRENCIES } from "../../constants.js";
import { inputStyle, NumberInput } from "../ui/ui.jsx";
import { timeIn, makeInstant, fmtSgd, dateKey as dk } from "../../lib/finance.js";
import { num, money, cleanText, validDateKey } from "../../lib/validate.js";

// Edit an existing finance entry. Saving produces a patch; if the date changes
// the parent moves it between day buckets. Travel entries keep their timezone.
const MAX_AMT = 10_000_000;

export default function EditExpenseModal({ entry, oldKey, categories, methods, accent, onSave, onDelete, onClose }) {
  const isTravel = !!entry.fx;
  const [flow, setFlow] = useState(entry.flow);
  const [category, setCategory] = useState(entry.category);
  const [method, setMethod] = useState(entry.method || (methods[0] || "Cash"));
  const [note, setNote] = useState(entry.note || "");
  const [amount, setAmount] = useState(String(entry.amountSgd ?? ""));
  const [fxAmount, setFxAmount] = useState(isTravel ? String(entry.fx.amount ?? "") : "");
  const [fxCurrency, setFxCurrency] = useState(isTravel ? entry.fx.currency : "USD");
  const [fxRate, setFxRate] = useState(isTravel ? String(entry.fx.rate ?? "") : "");
  const [date, setDate] = useState(entry.dateKey || oldKey);
  const [time, setTime] = useState(timeIn(entry.ts, entry.tz || "Asia/Singapore"));

  const catList = categories[flow] || [];
  const amountN = num(amount, { min: 0.01, max: MAX_AMT });
  const fxAmountN = num(fxAmount, { min: 0.01, max: MAX_AMT });
  const fxRateN = num(fxRate, { min: 0.000001, max: 1_000_000 });
  const errDate = !validDateKey(date);

  const sgd = isTravel
    ? (fxAmountN !== null && fxRateN !== null ? money(fxAmountN * fxRateN) : 0)
    : (amountN !== null ? money(amountN) : 0);
  const valid = sgd > 0 && !!category && !errDate;

  function pickFlow(f) {
    setFlow(f);
    if (!(categories[f] || []).includes(category)) setCategory((categories[f] || [])[0] || "Other");
  }

  function save() {
    if (!valid) return;
    onSave(oldKey, entry, {
      flow, category, method, note: cleanText(note, 200),
      amountSgd: sgd,
      dateKey: date,
      ts: makeInstant(date, time, entry.tz || null),
      fx: isTravel ? { ...entry.fx, currency: fxCurrency, amount: money(fxAmountN), rate: fxRateN } : null,
    });
    onClose();
  }

  const label = { fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 6 };

  return (
    <Modal title="Edit entry" onClose={onClose} accentColor={accent}>
      <div style={{ display: "flex", gap: 6 }}>
        <Seg active={flow === "expense"} onClick={() => pickFlow("expense")} color={THEME.accentDeep}>– Expense</Seg>
        <Seg active={flow === "income"} onClick={() => pickFlow("income")} color="#7BC96F">+ Income</Seg>
      </div>

      {isTravel ? (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
          <div>
            <div style={label}>AMOUNT ({fxCurrency})</div>
            <NumberInput min="0" value={fxAmount} onChange={setFxAmount} style={inputStyle()} />
          </div>
          <div>
            <div style={label}>CURRENCY</div>
            <select value={fxCurrency} onChange={(e) => setFxCurrency(e.target.value)} style={inputStyle()}>
              {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
            </select>
          </div>
          <div>
            <div style={label}>RATE → SGD</div>
            <NumberInput min="0" value={fxRate} onChange={setFxRate} style={inputStyle()} />
          </div>
          <div style={{ gridColumn: "1 / -1", fontSize: 12, color: accent, fontWeight: 700 }}>= {fmtSgd(sgd)} SGD</div>
        </div>
      ) : (
        <div>
          <div style={label}>AMOUNT (SGD)</div>
          <NumberInput min="0" value={amount} onChange={setAmount} style={inputStyle()} />
        </div>
      )}

      <div>
        <div style={label}>CATEGORY</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {catList.map((c) => (
            <button key={c} onClick={() => setCategory(c)} style={{ background: category === c ? `${accent}26` : THEME.bg, border: `1px solid ${category === c ? accent : THEME.border}`, borderRadius: 8, color: category === c ? accent : THEME.textDim, fontSize: 12, fontWeight: 600, fontFamily: "inherit", padding: "7px 11px", cursor: "pointer" }}>{c}</button>
          ))}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
        <div>
          <div style={label}>METHOD</div>
          <select value={method} onChange={(e) => setMethod(e.target.value)} style={inputStyle()}>
            {methods.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div>
          <div style={label}>DATE</div>
          <input type="date" min="2000-01-01" max="2100-12-31" value={date} onChange={(e) => setDate(e.target.value)} style={{ ...inputStyle(), borderColor: errDate ? THEME.accentDeep : THEME.border }} />
        </div>
        <div>
          <div style={label}>{entry.tz ? "TIME (LOCAL)" : "TIME"}</div>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} style={inputStyle()} />
        </div>
      </div>

      <div>
        <div style={label}>NOTE</div>
        <input value={note} onChange={(e) => setNote(e.target.value)} style={inputStyle()} />
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
        <button onClick={() => { onDelete(oldKey, entry.id); onClose(); }} style={{ background: "transparent", border: `1px solid ${THEME.accentDeep}66`, borderRadius: 10, color: THEME.accentDeep, fontSize: 12, fontWeight: 700, fontFamily: "inherit", padding: "10px 16px", cursor: "pointer" }}>Delete</button>
        <button onClick={save} disabled={!valid} style={{ background: valid ? `${accent}26` : "transparent", border: `1px solid ${valid ? accent : THEME.border}`, borderRadius: 10, color: valid ? accent : THEME.textFaint, fontSize: 13, fontWeight: 700, fontFamily: "inherit", padding: "10px 22px", cursor: valid ? "pointer" : "not-allowed" }}>Save</button>
      </div>
    </Modal>
  );
}

function Seg({ active, onClick, color, children }) {
  return (
    <button onClick={onClick} style={{ flex: 1, background: active ? `${color}22` : "transparent", border: `1px solid ${active ? color : THEME.border}`, borderRadius: 9, color: active ? color : THEME.textDim, fontSize: 12, fontWeight: 700, fontFamily: "inherit", padding: "8px 0", cursor: "pointer" }}>{children}</button>
  );
}
