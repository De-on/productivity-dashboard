import { useState, useMemo, useEffect } from "react";
import { THEME, CAT, INVEST_TYPES, CURRENCIES } from "../../constants.js";
import { inputStyle, NumberInput, Seg, Stat } from "../ui/ui.jsx";
import Modal from "../modals/Modal.jsx";
import { fmtSgd, investTotals, INVEST_SHEET_HEADER, toInvestSheetRows } from "../../lib/finance.js";
import { num, money, cleanText } from "../../lib/validate.js";
import { syncSheet } from "../../lib/cloudStore.js";
import { saveFile, listPhotos, getPhotoURL, deletePhoto, downloadPhoto } from "../../lib/photoStore.js";
import { toast } from "../ui/Toaster.jsx";

// 📈 Investments — lightweight: holdings (the IPL fund + future forex/stocks/options),
// monthly value snapshots (growth), an invest-rate target (from Budget), monthly
// statement upload (saved on-device; AI parse arrives with the key), and a one-way
// sync to its OWN tab in a Google Sheet. Portfolio value feeds Net Worth.
const uid = () => `iv-${Date.now()}-${Math.floor(performance.now() * 1000) % 1000}`;
const MAX = 100_000_000;
const SA_EMAIL = "spuds-portal@spuds-portal.iam.gserviceaccount.com";
const cleanId = (v) => { const m = String(v || "").match(/\/d\/([a-zA-Z0-9-_]+)/); return m ? m[1] : String(v || "").trim(); };

export default function FinanceInvest({ finance, todayKey, isMobile, accent, setFinanceConfig }) {
  const inv = finance.investments || { holdings: [], snapshots: [], sheetId: "" };
  const holdings = inv.holdings || [];
  const snapshots = useMemo(() => (inv.snapshots || []).slice().sort((a, b) => (a.month || "").localeCompare(b.month || "")), [inv.snapshots]);
  const totals = investTotals(inv);
  const setInv = (patch) => setFinanceConfig({ investments: { ...inv, ...patch } });

  const [editing, setEditing] = useState(null); // holding being edited (or "new")
  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: isMobile ? 14 : 16 };
  const label = { fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 6 };

  // invest-rate target from Budget
  const incomeMo = Number(finance.goals?.monthlyIncome) || 0;
  const investPct = Number(finance.goals?.investRatePct) || 0;
  const investTarget = money(incomeMo * investPct / 100);
  const thisMonth = todayKey.slice(0, 7);
  const contributedThisMo = (inv.snapshots || []).filter((s) => s.month === thisMonth).reduce((s, x) => s + (Number(x.contribution) || 0), 0);

  // holdings CRUD
  function saveHolding(h) {
    const exists = holdings.some((x) => x.id === h.id);
    setInv({ holdings: exists ? holdings.map((x) => (x.id === h.id ? h : x)) : [...holdings, h] });
    setEditing(null);
  }
  const removeHolding = (id) => setInv({ holdings: holdings.filter((h) => h.id !== id) });

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* hero */}
      <div style={{ ...card, background: `linear-gradient(135deg, ${accent}16, ${THEME.surface} 60%)`, border: `1px solid ${accent}3a` }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.12em" }}>PORTFOLIO VALUE</div>
        <div style={{ fontSize: isMobile ? 30 : 38, fontWeight: 800, color: accent, marginTop: 4, letterSpacing: "-0.02em" }}>{fmtSgd(totals.value)}</div>
        <div style={{ display: "flex", gap: 22, marginTop: 14, flexWrap: "wrap" }}>
          <Mini label="Invested" value={fmtSgd(totals.invested)} dot={THEME.textDim} />
          <Mini label={totals.returnAbs >= 0 ? "Gain" : "Loss"} value={fmtSgd(Math.abs(totals.returnAbs))} dot={totals.returnAbs >= 0 ? "#7BC96F" : THEME.accentDeep} />
          {totals.returnPct != null && <Mini label="Return" value={`${totals.returnPct > 0 ? "+" : ""}${totals.returnPct}%`} dot={totals.returnAbs >= 0 ? "#7BC96F" : THEME.accentDeep} />}
        </div>
        <div style={{ fontSize: 10.5, color: THEME.textFaint, marginTop: 10 }}>Feeds your Net Worth 💎 · not financial advice 🐾</div>
      </div>

      {/* invest-rate target */}
      {investTarget > 0 && (
        <div style={card}>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, color: THEME.textDim, marginBottom: 8 }}>
            <span>INVEST TARGET ({investPct}% of income)</span>
            <span style={{ color: contributedThisMo >= investTarget ? "#7BC96F" : THEME.textDim }}>{fmtSgd(contributedThisMo)} / {fmtSgd(investTarget)} this month</span>
          </div>
          <Bar pct={investTarget ? contributedThisMo / investTarget : 0} color={contributedThisMo >= investTarget ? "#7BC96F" : accent} />
        </div>
      )}

      {/* holdings */}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: accent }}>Holdings</div>
          <button onClick={() => setEditing("new")} style={addBtn(accent)}>＋ Add</button>
        </div>
        {holdings.length === 0 ? (
          <div style={{ fontSize: 12, color: THEME.textFaint, fontStyle: "italic" }}>add your IPL fund (or any holding) to start {CAT.nap}</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {holdings.map((h) => (
              <div key={h.id} onClick={() => setEditing(h)} style={{ display: "flex", alignItems: "center", gap: 10, background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "9px 11px", cursor: "pointer" }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: THEME.text, overflowWrap: "anywhere" }}>{h.name} <span style={{ fontSize: 10, color: accent, border: `1px solid ${accent}55`, borderRadius: 5, padding: "1px 6px", fontWeight: 600 }}>{h.type}</span></div>
                  <div style={{ fontSize: 11, color: THEME.textFaint, marginTop: 2 }}>
                    {h.units ? `${h.units} units` : ""}{h.unitsSold ? ` · ${h.unitsSold} sold` : ""}{h.currency && h.currency !== "SGD" ? ` · ${h.currency}` : ""}{h.note ? ` · ${h.note}` : ""}
                  </div>
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, color: THEME.text, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{fmtSgd(h.valueSgd)}</div>
                <button onClick={(e) => { e.stopPropagation(); removeHolding(h.id); }} title="Remove" style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 14, lineHeight: 1 }}>✕</button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* monthly snapshots + growth */}
      <Snapshots snapshots={snapshots} todayKey={todayKey} accent={accent} isMobile={isMobile} card={card} label={label}
        onAdd={(s) => setInv({ snapshots: [...(inv.snapshots || []).filter((x) => x.month !== s.month), s] })}
        onRemove={(month) => setInv({ snapshots: (inv.snapshots || []).filter((x) => x.month !== month) })} />

      {/* statement upload */}
      <Statements accent={accent} card={card} label={label} thisMonth={thisMonth} />

      {/* sync to own sheet tab */}
      <SyncCard inv={inv} holdings={holdings} setInv={setInv} accent={accent} card={card} label={label} />

      {editing && (
        <HoldingModal holding={editing === "new" ? null : editing} accent={accent} onClose={() => setEditing(null)} onSave={saveHolding} />
      )}
    </div>
  );
}

// ── monthly value snapshots + growth bars ──
function Snapshots({ snapshots, todayKey, accent, isMobile, card, label, onAdd, onRemove }) {
  const [month, setMonth] = useState(todayKey.slice(0, 7));
  const [value, setValue] = useState("");
  const [contrib, setContrib] = useState("");
  const valN = num(value, { min: 0, max: MAX });
  const ok = /^\d{4}-\d{2}$/.test(month) && valN !== null;
  const max = Math.max(1, ...snapshots.map((s) => Number(s.totalValue) || 0));

  function add() {
    if (!ok) return;
    onAdd({ id: uid(), month, totalValue: money(valN), contribution: money(num(contrib, { min: 0, max: MAX }) ?? 0) });
    setValue(""); setContrib("");
  }

  return (
    <div style={card}>
      <div style={{ fontSize: 13, fontWeight: 700, color: accent, marginBottom: 12 }}>Monthly value</div>

      {snapshots.length > 0 && (
        <>
          <div style={{ display: "flex", alignItems: "flex-end", gap: isMobile ? 4 : 8, height: 110, marginBottom: 6 }}>
            {snapshots.slice(-12).map((s) => (
              <div key={s.id} title={`${s.month} · ${fmtSgd(s.totalValue)}`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%", gap: 3 }}>
                <div style={{ width: "100%", maxWidth: 26, height: `${((Number(s.totalValue) || 0) / max) * 88}%`, minHeight: 3, background: `linear-gradient(180deg, ${accent}, ${accent}bb)`, borderRadius: "5px 5px 0 0", boxShadow: `0 2px 6px ${accent}44` }} />
                <span style={{ fontSize: 8, color: THEME.textFaint }}>{s.month.slice(5)}</span>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 12 }}>
            {snapshots.slice(-6).reverse().map((s) => (
              <div key={s.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: THEME.text }}>
                <span style={{ flex: 1 }}>{s.month}</span>
                {s.contribution > 0 && <span style={{ fontSize: 11, color: THEME.textFaint }}>+{fmtSgd(s.contribution)} in</span>}
                <b style={{ fontVariantNumeric: "tabular-nums" }}>{fmtSgd(s.totalValue)}</b>
                <button onClick={() => onRemove(s.month)} title="Remove" style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 13 }}>✕</button>
              </div>
            ))}
          </div>
        </>
      )}

      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "1fr 1fr 1fr auto", gap: 8, alignItems: "end" }}>
        <div><div style={label}>MONTH</div><input type="month" value={month} max="2100-12" onChange={(e) => setMonth(e.target.value)} style={inputStyle()} /></div>
        <div><div style={label}>TOTAL VALUE</div><NumberInput min="0" value={value} onChange={setValue} placeholder="$" style={inputStyle()} /></div>
        <div><div style={label}>ADDED THIS MONTH</div><NumberInput min="0" value={contrib} onChange={setContrib} placeholder="$ (optional)" style={inputStyle()} /></div>
        <button onClick={add} disabled={!ok} style={primaryBtn(ok, accent)}>Save</button>
      </div>
    </div>
  );
}

// ── monthly statement upload (saved on-device; AI parse gated) ──
function Statements({ accent, card, label, thisMonth }) {
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const refresh = () => listPhotos().then((all) => setFiles(all.filter((f) => f.kind === "statement")));
  useEffect(() => { refresh(); }, []);

  async function onPick(e) {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setBusy(true);
    await saveFile(file, { kind: "statement", label: thisMonth });
    setBusy(false); refresh();
  }

  return (
    <div style={card}>
      <div style={{ fontSize: 13, fontWeight: 700, color: accent, marginBottom: 8 }}>📄 Monthly statements (IPL etc.)</div>
      <div style={{ fontSize: 10.5, color: THEME.textFaint, lineHeight: 1.6, marginBottom: 10 }}>
        Upload each month's statement — saved <b>on this device</b> (PDF or photo), browsable in the <b>Files</b> tab.
        AI auto-extraction of units/value unlocks with the API key.
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <label style={{ ...ghostBtn, display: "inline-flex", alignItems: "center", gap: 6 }}>
          {busy ? "Saving…" : "⬆ Upload statement"}
          <input type="file" accept="application/pdf,image/*" onChange={onPick} style={{ display: "none" }} />
        </label>
        <button disabled title="AI statement scan — unlocks once the API key is added" style={{ ...ghostBtn, borderStyle: "dashed", color: THEME.textFaint, cursor: "not-allowed" }}>✨ AI scan (soon)</button>
        <span style={{ fontSize: 11, color: THEME.textFaint }}>{files.length} saved</span>
      </div>
    </div>
  );
}

// ── sync holdings to their own sheet tab ──
function SyncCard({ inv, holdings, setInv, accent, card, label }) {
  const [sheet, setSheet] = useState(inv.sheetId || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => setSheet(inv.sheetId || ""), [inv.sheetId]);

  async function doSync() {
    const id = cleanId(sheet);
    if (!id) { setMsg("paste a sheet link first"); setTimeout(() => setMsg(""), 3500); return; }
    if (id !== inv.sheetId) setInv({ sheetId: id });
    setBusy(true); setMsg("");
    try {
      const r = await syncSheet(toInvestSheetRows(holdings), { sheetId: id, header: INVEST_SHEET_HEADER, tab: "Investments" });
      setMsg(`✓ ${r.added || 0} added · ${r.updated || 0} updated`);
      toast(`✓ Investments synced to its tab · ${r.added || 0} added · ${r.updated || 0} edited`, { type: "ok", duration: 6000 });
    } catch (e) {
      setMsg(e?.message?.includes("not configured") ? "share the sheet with the service account" : (e?.message || "sync failed"));
      toast(`Investment sync failed: ${e?.message || "unknown error"}`, { type: "error", duration: 7000 });
    }
    setBusy(false); setTimeout(() => setMsg(""), 6000);
  }

  return (
    <div style={card}>
      <div style={{ fontSize: 13, fontWeight: 700, color: accent, marginBottom: 8 }}>↗ Sync to Google Sheet</div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 6 }}>
        <input value={sheet} onChange={(e) => setSheet(e.target.value)} onBlur={() => cleanId(sheet) !== cleanId(inv.sheetId) && setInv({ sheetId: cleanId(sheet) })} placeholder="paste sheet link…" style={{ ...inputStyle(), flex: 1, minWidth: 160 }} />
        <button onClick={doSync} disabled={busy} style={primaryBtn(true, accent)}>{busy ? "↻…" : "Sync"}</button>
      </div>
      <div style={{ fontSize: 10.5, color: THEME.textFaint, lineHeight: 1.6 }}>
        Writes holdings to an <b>"Investments"</b> tab (created if missing) — your expenses stay on their own tab.
        Share the sheet with <span style={{ color: accent }}>{SA_EMAIL}</span> (Editor). {msg && <span style={{ color: msg.startsWith("✓") ? "#7BC96F" : THEME.accentDeep, fontWeight: 700 }}>· {msg}</span>}
      </div>
    </div>
  );
}

// ── add / edit a holding ──
function HoldingModal({ holding, accent, onClose, onSave }) {
  const [name, setName] = useState(holding?.name || "");
  const [type, setType] = useState(holding?.type || "Fund");
  const [units, setUnits] = useState(holding?.units != null ? String(holding.units) : "");
  const [unitsSold, setUnitsSold] = useState(holding?.unitsSold != null ? String(holding.unitsSold) : "");
  const [currency, setCurrency] = useState(holding?.currency || "SGD");
  const [valueSgd, setValueSgd] = useState(holding?.valueSgd != null ? String(holding.valueSgd) : "");
  const [note, setNote] = useState(holding?.note || "");
  const nameN = cleanText(name, 50);
  const valN = num(valueSgd, { min: 0, max: MAX });
  const ok = !!nameN && valN !== null;
  const label = { fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 6 };

  function save() {
    if (!ok) return;
    onSave({
      id: holding?.id || uid(), name: nameN, type,
      units: num(units, { min: 0, max: MAX }) ?? "", unitsSold: num(unitsSold, { min: 0, max: MAX }) ?? "",
      currency, valueSgd: money(valN), note: cleanText(note, 120),
    });
  }

  return (
    <Modal title={holding ? "Edit holding" : "Add holding"} onClose={onClose} accentColor={accent}>
      <div><div style={label}>NAME</div><input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. IPL Fund" style={inputStyle()} /></div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div><div style={label}>TYPE</div><select value={type} onChange={(e) => setType(e.target.value)} style={inputStyle()}>{INVEST_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}</select></div>
        <div><div style={label}>CURRENCY</div><select value={currency} onChange={(e) => setCurrency(e.target.value)} style={inputStyle()}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}</select></div>
        <div><div style={label}>UNITS HELD</div><NumberInput min="0" value={units} onChange={setUnits} placeholder="optional" style={inputStyle()} /></div>
        <div><div style={label}>UNITS SOLD</div><NumberInput min="0" value={unitsSold} onChange={setUnitsSold} placeholder="optional" style={inputStyle()} /></div>
      </div>
      <div><div style={label}>CURRENT VALUE (SGD)</div><NumberInput min="0" value={valueSgd} onChange={setValueSgd} placeholder="$" style={inputStyle()} /></div>
      <div><div style={label}>NOTE</div><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="optional" style={inputStyle()} /></div>
      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
        <button onClick={onClose} style={ghostBtn}>Cancel</button>
        <button onClick={save} disabled={!ok} style={primaryBtn(ok, accent)}>Save</button>
      </div>
    </Modal>
  );
}

// ── shared bits ──
function Mini({ label, value, dot }) {
  return (
    <div>
      <div style={{ fontSize: 10, fontWeight: 700, color: THEME.textFaint, letterSpacing: "0.06em", display: "flex", alignItems: "center", gap: 5 }}>
        <span style={{ width: 7, height: 7, borderRadius: "50%", background: dot }} />{label.toUpperCase()}
      </div>
      <div style={{ fontSize: 15, fontWeight: 700, color: THEME.text, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{value}</div>
    </div>
  );
}
function Bar({ pct, color }) {
  return <div style={{ height: 9, background: THEME.bg, borderRadius: 5, overflow: "hidden", boxShadow: "inset 0 1px 3px rgba(0,0,0,0.3)" }}><div style={{ width: `${Math.min(100, Math.max(2, pct * 100))}%`, height: "100%", background: `linear-gradient(180deg, ${color}, ${color}cc)`, borderRadius: 5, boxShadow: `0 0 8px ${color}66` }} /></div>;
}
const addBtn = (accent) => ({ background: `${accent}1e`, border: `1px solid ${accent}66`, borderRadius: 8, color: accent, fontSize: 12, fontWeight: 700, fontFamily: "inherit", padding: "6px 12px", cursor: "pointer", touchAction: "manipulation" });
const ghostBtn = { background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 10, color: THEME.textDim, fontSize: 12.5, fontWeight: 700, fontFamily: "inherit", padding: "9px 13px", cursor: "pointer", touchAction: "manipulation" };
function primaryBtn(on, accent = THEME.accent) { return { background: on ? `${accent}26` : "transparent", border: `1px solid ${on ? accent : THEME.border}`, borderRadius: 10, color: on ? accent : THEME.textFaint, fontSize: 13, fontWeight: 700, fontFamily: "inherit", padding: "10px 16px", cursor: on ? "pointer" : "not-allowed", touchAction: "manipulation" }; }
