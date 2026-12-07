import { useState } from "react";
import { THEME, CAT, CAT_COLORS, DEFAULT_MILESTONES } from "../../constants.js";
import { inputStyle, NumberInput } from "../ui/ui.jsx";
import { fmtSgd, investTotals, monthKey } from "../../lib/finance.js";
import { toast } from "../ui/Toaster.jsx";
import { num, money, cleanText } from "../../lib/validate.js";

// 💎 Net Worth — editable assets + liabilities, plus a LIVE "Investments" line
// pulled from the Investments tab. Net worth = assets (+ investments) − liabilities.
// Monthly snapshots build a trend; milestones are user-editable goals.
const MAX = 100_000_000;
const uid = () => `nw-${Date.now()}-${Math.floor(performance.now() * 1000) % 1000}`;
const monthLabel = (m) => { const [y, mo] = (m || "").split("-"); return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(mo) - 1] ? `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(mo) - 1]} ${String(y).slice(2)}` : m; };

export default function FinanceNetWorth({ finance, todayKey, isMobile, accent, setFinanceConfig }) {
  const nw = finance.netWorth || { assets: [], liabilities: [], snapshots: [], milestones: DEFAULT_MILESTONES };
  const manualAssets = nw.assets || [];
  const liabilities = nw.liabilities || [];
  const snapshots = nw.snapshots || [];
  const milestones = nw.milestones?.length ? nw.milestones : DEFAULT_MILESTONES;
  const investValue = investTotals(finance.investments).value;

  // the live investments line is shown first and isn't manually editable
  const assets = [
    ...(investValue > 0 ? [{ id: "auto-invest", name: "Investments 📈", valueSgd: investValue, color: "#3B82F6", auto: true }] : []),
    ...manualAssets,
  ];
  const totalAssets = money(assets.reduce((s, a) => s + (Number(a.valueSgd) || 0), 0));
  const totalLiab = money(liabilities.reduce((s, l) => s + (Number(l.valueSgd) || 0), 0));
  const netWorth = money(totalAssets - totalLiab);

  const setNW = (patch) => setFinanceConfig({ netWorth: { ...nw, ...patch } });
  const addAsset = (a) => setNW({ assets: [...manualAssets, a] });
  const removeAsset = (id) => setNW({ assets: manualAssets.filter((a) => a.id !== id) });
  const addLiab = (l) => setNW({ liabilities: [...liabilities, l] });
  const removeLiab = (id) => setNW({ liabilities: liabilities.filter((l) => l.id !== id) });
  const addMilestone = (label, target) => setNW({ milestones: [...milestones, { id: uid(), label, target }] });
  const removeMilestone = (id) => setNW({ milestones: milestones.filter((m) => m.id !== id) });

  // record/overwrite this month's net-worth point so the trend grows over time.
  const thisMonth = monthKey(todayKey || "");
  function snapshotNow() {
    const rest = snapshots.filter((s) => s.month !== thisMonth);
    const next = [...rest, { id: `nws-${thisMonth}`, month: thisMonth, value: netWorth }].sort((a, b) => (a.month || "").localeCompare(b.month || ""));
    setNW({ snapshots: next });
    toast(`📸 Net worth saved for ${monthLabel(thisMonth)} · ${fmtSgd(netWorth)}`, { type: "success" });
  }
  const trend = snapshots.slice().sort((a, b) => (a.month || "").localeCompare(b.month || "")).slice(-12);
  const trendMax = Math.max(1, ...trend.map((s) => Number(s.value) || 0));
  const trendMin = Math.min(0, ...trend.map((s) => Number(s.value) || 0));
  const prevSnap = trend.length >= 2 ? trend[trend.length - 2] : null;
  const delta = prevSnap ? netWorth - (Number(prevSnap.value) || 0) : null;

  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: isMobile ? 14 : 18 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* hero */}
      <div style={{ ...card, background: `linear-gradient(135deg, ${accent}16, ${THEME.surface} 60%)`, border: `1px solid ${accent}3a` }}>
        <div style={{ fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.12em" }}>NET WORTH</div>
        <div style={{ fontSize: isMobile ? 32 : 40, fontWeight: 800, color: netWorth >= 0 ? accent : THEME.accentDeep, marginTop: 4, letterSpacing: "-0.02em" }}>{fmtSgd(netWorth)}</div>
        <div style={{ display: "flex", gap: 22, marginTop: 14, flexWrap: "wrap" }}>
          <Mini label="Assets" value={fmtSgd(totalAssets)} dot="#2FA56A" />
          <Mini label="Liabilities" value={fmtSgd(totalLiab)} dot={THEME.accentDeep} />
          <Mini label="Invested" value={fmtSgd(investValue)} dot="#3B82F6" />
        </div>
        {assets.length === 0 && liabilities.length === 0 && (
          <div style={{ fontSize: 11, color: THEME.textFaint, marginTop: 10 }}>Add your cash, CPF, assets & debts below — your Investments total flows in automatically.</div>
        )}
      </div>

      {/* monthly trend */}
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em" }}>📈 NET WORTH TREND</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {delta != null && (
              <span style={{ fontSize: 11, fontWeight: 700, color: delta >= 0 ? "#2FA56A" : THEME.accentDeep }}>
                {delta >= 0 ? "▲" : "▼"} {fmtSgd(Math.abs(delta))} vs last
              </span>
            )}
            <button onClick={snapshotNow} title="Save this month's net worth" style={{ background: `${accent}22`, border: `1px solid ${accent}`, borderRadius: 9, color: accent, fontSize: 11.5, fontWeight: 700, fontFamily: "inherit", padding: "6px 12px", cursor: "pointer", touchAction: "manipulation" }}>📸 Snapshot</button>
          </div>
        </div>
        {trend.length === 0 ? (
          <div style={{ fontSize: 11.5, color: THEME.textFaint }}>Tap <b style={{ color: accent }}>Snapshot</b> each month to start your net-worth line — it builds a trend you can watch climb. 🐾</div>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "flex-end", gap: isMobile ? 6 : 10, height: 110, paddingTop: 6 }}>
              {trend.map((s) => {
                const v = Number(s.value) || 0;
                const h = Math.max(3, ((v - trendMin) / (trendMax - trendMin || 1)) * 92);
                const isNow = s.month === thisMonth;
                return (
                  <div key={s.id || s.month} title={`${monthLabel(s.month)} · ${fmtSgd(v)}`} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, minWidth: 0 }}>
                    <span style={{ fontSize: 8.5, color: THEME.textFaint, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{fmtSgd(v).replace(".00", "")}</span>
                    <div style={{ width: "100%", maxWidth: 34, height: h, borderRadius: "6px 6px 3px 3px", background: isNow ? `linear-gradient(180deg, ${accent}, ${accent}77)` : `linear-gradient(180deg, ${accent}99, ${accent}33)`, boxShadow: isNow ? `0 0 10px ${accent}66` : "none" }} />
                    <span style={{ fontSize: 8.5, color: isNow ? accent : THEME.textFaint, fontWeight: isNow ? 700 : 600, whiteSpace: "nowrap" }}>{monthLabel(s.month)}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* allocation */}
      {totalAssets > 0 && (
        <div style={card}>
          <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 12 }}>{CAT.paw} ASSET ALLOCATION</div>
          <div style={{ display: "flex", height: 14, borderRadius: 7, overflow: "hidden", marginBottom: 12, boxShadow: "inset 0 1px 3px rgba(0,0,0,0.3)" }}>
            {assets.map((a, i) => <div key={a.id} title={`${a.name} · ${fmtSgd(a.valueSgd)}`} style={{ width: `${(a.valueSgd / totalAssets) * 100}%`, background: a.color || CAT_COLORS[i % CAT_COLORS.length] }} />)}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {assets.map((a, i) => (
              <div key={a.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, color: THEME.text }}>
                <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: a.color || CAT_COLORS[i % CAT_COLORS.length], flexShrink: 0 }} /><span style={{ overflowWrap: "anywhere" }}>{a.name}</span></span>
                <span style={{ display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
                  <span style={{ color: THEME.textDim, fontVariantNumeric: "tabular-nums" }}>{fmtSgd(a.valueSgd)} · {Math.round((a.valueSgd / totalAssets) * 100)}%</span>
                  {!a.auto && <button onClick={() => removeAsset(a.id)} title="Remove" style={xBtn}>✕</button>}
                </span>
              </div>
            ))}
          </div>
          <AddRow placeholder="Asset (e.g. Cash, CPF)" accent={accent} withColor onAdd={(name, val, color) => addAsset({ id: uid(), name, valueSgd: val, color })} />
        </div>
      )}
      {totalAssets === 0 && (
        <div style={card}>
          <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 12 }}>ASSETS</div>
          <AddRow placeholder="Asset (e.g. Cash, CPF)" accent={accent} withColor onAdd={(name, val, color) => addAsset({ id: uid(), name, valueSgd: val, color })} />
        </div>
      )}

      {/* liabilities */}
      <div style={card}>
        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 12 }}>LIABILITIES</div>
        {liabilities.map((l) => (
          <div key={l.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 13, color: THEME.text, padding: "6px 0", borderBottom: `1px solid ${THEME.border}` }}>
            <span style={{ overflowWrap: "anywhere", minWidth: 0 }}>{l.name}</span>
            <span style={{ display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
              <span style={{ color: THEME.accentDeep, fontWeight: 700 }}>−{fmtSgd(l.valueSgd)}</span>
              <button onClick={() => removeLiab(l.id)} title="Remove" style={xBtn}>✕</button>
            </span>
          </div>
        ))}
        <AddRow placeholder="Debt (e.g. Credit card)" accent={accent} onAdd={(name, val) => addLiab({ id: uid(), name, valueSgd: val })} />
      </div>

      {/* milestones (editable) */}
      <div style={card}>
        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 12 }}>🎯 MILESTONES</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {milestones.slice().sort((a, b) => a.target - b.target).map((g) => {
            const pct = Math.min(1, Math.max(0, netWorth) / (g.target || 1));
            return (
              <div key={g.id || g.label}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 12.5, color: THEME.text, marginBottom: 5, gap: 8 }}>
                  <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                    {pct >= 1 && <span title="reached!">🏆</span>}<span style={{ overflowWrap: "anywhere" }}>{g.label}</span>
                  </span>
                  <span style={{ display: "flex", alignItems: "center", gap: 8, whiteSpace: "nowrap" }}>
                    <span style={{ color: THEME.textDim, fontVariantNumeric: "tabular-nums" }}>{Math.round(pct * 100)}% of {fmtSgd(g.target)}</span>
                    <button onClick={() => removeMilestone(g.id)} title="Remove" style={xBtn}>✕</button>
                  </span>
                </div>
                <div style={{ height: 8, background: THEME.bg, borderRadius: 5, overflow: "hidden", boxShadow: "inset 0 1px 3px rgba(0,0,0,0.3)" }}>
                  <div style={{ width: `${Math.max(2, pct * 100)}%`, height: "100%", background: pct >= 1 ? "#2FA56A" : accent, borderRadius: 5, boxShadow: `0 0 8px ${accent}55` }} />
                </div>
              </div>
            );
          })}
        </div>
        <AddRow placeholder="Milestone (e.g. House downpayment)" accent={accent} onAdd={(name, val) => addMilestone(name, val)} />
      </div>
    </div>
  );
}

function AddRow({ placeholder, accent, withColor, onAdd }) {
  const [name, setName] = useState("");
  const [value, setValue] = useState("");
  const [color, setColor] = useState(CAT_COLORS[0]);
  const nameN = cleanText(name, 40);
  const valN = num(value, { min: 0, max: MAX });
  const ok = !!nameN && valN !== null;
  function add() { if (!ok) return; onAdd(nameN, money(valN), color); setName(""); setValue(""); }
  return (
    <div style={{ display: "flex", gap: 6, marginTop: 10, alignItems: "center", flexWrap: "wrap" }}>
      {withColor && <input type="color" value={color} onChange={(e) => setColor(e.target.value)} style={{ width: 28, height: 28, border: "none", background: "transparent", padding: 0, cursor: "pointer", flexShrink: 0 }} />}
      <input value={name} onChange={(e) => setName(e.target.value)} placeholder={placeholder} style={{ ...inputStyle(), flex: 2, minWidth: 110 }} />
      <NumberInput min="0" value={value} onChange={setValue} placeholder="$" style={{ ...inputStyle(), flex: 1, minWidth: 80 }} />
      <button onClick={add} disabled={!ok} style={{ background: ok ? `${accent}26` : "transparent", border: `1px solid ${ok ? accent : THEME.border}`, borderRadius: 8, color: ok ? accent : THEME.textFaint, fontSize: 16, fontWeight: 700, fontFamily: "inherit", padding: "0 13px", height: 36, cursor: ok ? "pointer" : "not-allowed" }}>＋</button>
    </div>
  );
}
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
const xBtn = { background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 13, lineHeight: 1 };
