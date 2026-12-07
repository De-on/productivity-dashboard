import { useState } from "react";
import { THEME } from "../constants.js";

// 💩🩸 Body log — one small tab on the screen edge that opens a side drawer with a
// poop counter (+ Bristol type) and a period tracker. Hidden until tapped so it
// never clutters the main screens.
const pad = (n) => String(n).padStart(2, "0");
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (key, n) => { const d = new Date(key + "T00:00:00"); d.setDate(d.getDate() + n); return toKey(d); };
const BLOOD = "#D7263D";

// Bristol stool scale
const BRISTOL = [
  { t: 1, name: "Hard lumps", note: "very constipated" },
  { t: 2, name: "Lumpy sausage", note: "constipated" },
  { t: 3, name: "Cracked sausage", note: "normal" },
  { t: 4, name: "Smooth snake", note: "ideal" },
  { t: 5, name: "Soft blobs", note: "lacking fibre" },
  { t: 6, name: "Mushy", note: "mild diarrhoea" },
  { t: 7, name: "Liquid", note: "diarrhoea" },
];
const typeColor = (t) => (t === 3 || t === 4 ? "#34B97D" : t === 2 || t === 5 ? "#F2A33C" : "#E5604D");

// Start dates of each run of consecutive period days, then average gap between starts.
function cycleInfo(period) {
  const days = Object.keys(period).filter((k) => period[k]).sort();
  const starts = days.filter((k) => !period[addDays(k, -1)]);
  if (!starts.length) return null;
  const gaps = [];
  for (let i = 1; i < starts.length; i++) gaps.push(Math.round((new Date(starts[i]) - new Date(starts[i - 1])) / 86400000));
  const recent = gaps.slice(-4);
  const avg = recent.length ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length) : null;
  const last = starts[starts.length - 1];
  return { last, avg, next: avg ? addDays(last, avg) : null };
}

// open/setOpen/tabOverride/setTabOverride are lifted to App so MealLog can open the drawer.
export default function BodyLog({ poop = {}, period = {}, todayKey, addPoop, deletePoop, updatePoop, togglePeriod, isMobile, open, setOpen, tabOverride, setTabOverride }) {
  const [tab, setTab] = useState("poop");
  const [day, setDay] = useState(todayKey);
  const [type, setType] = useState(4);
  const [month, setMonth] = useState(() => todayKey.slice(0, 7));

  const activeTab = tabOverride || tab;
  const setActiveTab = (t) => { setTab(t); if (setTabOverride) setTabOverride(t); };

  return (
    <>
      {open && <div onClick={() => setOpen(false)} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.25)", zIndex: 190 }} />}
      <div style={{ position: "fixed", top: 0, right: 0, bottom: 0, width: isMobile ? "88vw" : 360, maxWidth: 400, zIndex: 200, background: THEME.surface, color: THEME.text, borderLeft: `1px solid ${THEME.border}`, boxShadow: "-8px 0 30px rgba(0,0,0,0.2)", transform: open ? "translateX(0)" : "translateX(105%)", transition: "transform 0.22s ease", display: "flex", flexDirection: "column", visibility: open ? "visible" : "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: `1px solid ${THEME.border}` }}>
          <div style={{ display: "flex", gap: 6 }}>
            {[["poop", "💩 Poop"], ["period", "🩸 Period"]].map(([k, l]) => (
              <button key={k} onClick={() => setActiveTab(k)} style={{ background: activeTab === k ? `${THEME.accent}1e` : "transparent", border: `1px solid ${activeTab === k ? THEME.accent : THEME.border}`, borderRadius: 10, color: activeTab === k ? THEME.accent : THEME.textDim, fontSize: 13, fontWeight: 700, fontFamily: "inherit", padding: "6px 14px", cursor: "pointer" }}>{l}</button>
            ))}
          </div>
          <button onClick={() => setOpen(false)} aria-label="Close" style={{ background: "transparent", border: "none", color: THEME.textDim, fontSize: 20, cursor: "pointer", lineHeight: 1 }}>✕</button>
        </div>

        <div style={{ flex: 1, overflowY: "auto", padding: 16 }}>
          {activeTab === "poop" ? (
            <PoopTab poop={poop} day={day} setDay={setDay} todayKey={todayKey} type={type} setType={setType} addPoop={addPoop} deletePoop={deletePoop} updatePoop={updatePoop} />
          ) : (
            <PeriodTab period={period} month={month} setMonth={setMonth} todayKey={todayKey} togglePeriod={togglePeriod} />
          )}
        </div>
      </div>
    </>
  );
}

function PoopTab({ poop, day, setDay, todayKey, type, setType, addPoop, deletePoop, updatePoop }) {
  const list = poop[day] || [];
  const isToday = day === todayKey;
  const pretty = isToday ? "Today" : new Date(day + "T00:00:00").toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short" });
  const [editingId, setEditingId] = useState(null); // id of entry whose time is being edited
  const strip = Array.from({ length: 7 }, (_, i) => addDays(todayKey, i - 6));
  const nav = { width: 34, height: 34, borderRadius: 10, border: `1px solid ${THEME.border}`, background: THEME.surface, color: THEME.text, fontSize: 18, cursor: "pointer", fontFamily: "inherit" };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <button onClick={() => setDay(addDays(day, -1))} style={nav}>‹</button>
        <div style={{ fontSize: 15, fontWeight: 800 }}>{pretty}</div>
        <button onClick={() => setDay(addDays(day, 1))} disabled={isToday} style={{ ...nav, opacity: isToday ? 0.35 : 1 }}>›</button>
      </div>

      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 44, fontWeight: 900, lineHeight: 1 }}>{list.length}</div>
        <div style={{ fontSize: 11, color: THEME.textFaint, letterSpacing: "0.1em", marginTop: 4 }}>{list.length === 1 ? "POOP" : "POOPS"} {isToday ? "TODAY" : "THAT DAY"}</div>
      </div>

      <div>
        <div style={{ fontSize: 10, fontWeight: 800, color: THEME.textFaint, letterSpacing: "0.1em", marginBottom: 6 }}>TYPE (BRISTOL SCALE)</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
          {BRISTOL.map((b) => (
            <button key={b.t} onClick={() => setType(b.t)} style={{ display: "flex", alignItems: "center", gap: 10, textAlign: "left", background: type === b.t ? `${typeColor(b.t)}22` : "transparent", border: `1px solid ${type === b.t ? typeColor(b.t) : THEME.border}`, borderRadius: 10, padding: "7px 10px", cursor: "pointer", fontFamily: "inherit", color: THEME.text }}>
              <span style={{ width: 22, height: 22, borderRadius: "50%", background: typeColor(b.t), color: "#fff", fontSize: 12, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{b.t}</span>
              <span style={{ flex: 1, fontSize: 13, fontWeight: 700 }}>{b.name}</span>
              <span style={{ fontSize: 11, color: THEME.textDim }}>{b.note}</span>
            </button>
          ))}
        </div>
        <button onClick={() => addPoop(day, type)} style={{ marginTop: 10, width: "100%", background: THEME.accent, border: "none", borderRadius: 12, color: "#fff", fontSize: 15, fontWeight: 800, fontFamily: "inherit", padding: "12px 0", cursor: "pointer", touchAction: "manipulation" }}>💩 + Log one (type {type})</button>
      </div>

      {list.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {list.map((p) => (
            <div key={p.id} style={{ borderBottom: `1px solid ${THEME.border}` }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 2px" }}>
                <span>💩</span>
                <button onClick={() => setEditingId(editingId === p.id ? null : p.id)} title="Tap to edit time"
                  style={{ fontSize: 13, fontWeight: 700, background: "transparent", border: `1px solid ${editingId === p.id ? THEME.accent : "transparent"}`, borderRadius: 6, padding: "2px 6px", cursor: "pointer", color: THEME.text, fontFamily: "inherit" }}>
                  {p.time} ✎
                </button>
                <span style={{ width: 18, height: 18, borderRadius: "50%", background: typeColor(p.type), color: "#fff", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>{p.type}</span>
                <span style={{ flex: 1, fontSize: 12, color: THEME.textDim }}>{BRISTOL[p.type - 1]?.name}</span>
                <button onClick={() => deletePoop(day, p.id)} title="Remove" style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 14 }}>✕</button>
              </div>
              {editingId === p.id && (
                <div style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 2px 8px 32px" }}>
                  <input type="time" defaultValue={p.time}
                    onChange={(e) => updatePoop && updatePoop(day, p.id, { time: e.target.value })}
                    style={{ background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.text, fontSize: 13, fontFamily: "inherit", padding: "5px 8px" }} />
                  <span style={{ fontSize: 11, color: THEME.textFaint }}>tap time to edit</span>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div>
        <div style={{ fontSize: 10, fontWeight: 800, color: THEME.textFaint, letterSpacing: "0.1em", marginBottom: 6 }}>LAST 7 DAYS</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
          {strip.map((k) => (
            <button key={k} onClick={() => setDay(k)} style={{ background: k === day ? `${THEME.accent}1e` : THEME.surfaceAlt, border: `1px solid ${k === day ? THEME.accent : THEME.border}`, borderRadius: 8, padding: "6px 0", cursor: "pointer", fontFamily: "inherit", color: THEME.text }}>
              <div style={{ fontSize: 9, color: THEME.textFaint }}>{new Date(k + "T00:00:00").toLocaleDateString("en-SG", { weekday: "narrow" })}</div>
              <div style={{ fontSize: 14, fontWeight: 800 }}>{(poop[k] || []).length}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function PeriodTab({ period, month, setMonth, todayKey, togglePeriod }) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7; // Monday-first
  const nDays = new Date(y, m, 0).getDate();
  const shift = (n) => { const d = new Date(y, m - 1 + n, 1); setMonth(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`); };
  const info = cycleInfo(period);
  const fmt = (k) => new Date(k + "T00:00:00").toLocaleDateString("en-SG", { day: "numeric", month: "short" });
  const cells = [...Array(lead).fill(null), ...Array.from({ length: nDays }, (_, i) => `${month}-${pad(i + 1)}`)];
  const predicted = (k) => info?.next && k >= info.next && k < addDays(info.next, 5) && !period[k];
  const nav = { width: 34, height: 34, borderRadius: 10, border: `1px solid ${THEME.border}`, background: THEME.surface, color: THEME.text, fontSize: 18, cursor: "pointer", fontFamily: "inherit" };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <button onClick={() => togglePeriod(todayKey)} style={{ background: period[todayKey] ? `${BLOOD}1c` : BLOOD, border: `1px solid ${BLOOD}`, borderRadius: 12, color: period[todayKey] ? BLOOD : "#fff", fontSize: 14, fontWeight: 800, fontFamily: "inherit", padding: "11px 0", cursor: "pointer", touchAction: "manipulation" }}>
        {period[todayKey] ? "🩸 Today is marked · tap to undo" : "🩸 Mark today as a period day"}
      </button>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <button onClick={() => shift(-1)} style={nav}>‹</button>
        <div style={{ fontSize: 15, fontWeight: 800 }}>{first.toLocaleDateString("en-SG", { month: "long", year: "numeric" })}</div>
        <button onClick={() => shift(1)} style={nav}>›</button>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <div key={i} style={{ textAlign: "center", fontSize: 10, color: THEME.textFaint, fontWeight: 700 }}>{d}</div>)}
        {cells.map((k, i) => {
          if (!k) return <div key={`e${i}`} />;
          const on = !!period[k], pred = predicted(k), isToday = k === todayKey;
          return (
            <button key={k} onClick={() => togglePeriod(k)} title={k}
              style={{ aspectRatio: "1", background: on ? `${BLOOD}22` : THEME.surfaceAlt, border: `1px solid ${on ? BLOOD : isToday ? THEME.accent : pred ? `${BLOOD}88` : THEME.border}`, borderStyle: pred ? "dashed" : "solid", borderRadius: 8, cursor: "pointer", fontFamily: "inherit", color: THEME.text, padding: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 1, touchAction: "manipulation" }}>
              <span style={{ fontSize: 11, fontWeight: isToday ? 800 : 600 }}>{Number(k.slice(8))}</span>
              <span style={{ fontSize: 12, lineHeight: 1, opacity: on ? 1 : pred ? 0.35 : 0 }}>🩸</span>
            </button>
          );
        })}
      </div>
      <div style={{ fontSize: 11, color: THEME.textFaint }}>Tap any day to mark or unmark it. Dashed = predicted.</div>

      <div style={{ background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 12, fontSize: 13, display: "flex", flexDirection: "column", gap: 4 }}>
        {info ? (
          <>
            <div>Last started: <b>{fmt(info.last)}</b></div>
            <div>{info.avg ? <>Average cycle: <b>{info.avg} days</b></> : "Log another cycle to see your average."}</div>
            {info.next && <div>Next expected: <b style={{ color: BLOOD }}>{fmt(info.next)}</b></div>}
          </>
        ) : <div style={{ color: THEME.textDim }}>No period days logged yet.</div>}
      </div>
    </div>
  );
}
