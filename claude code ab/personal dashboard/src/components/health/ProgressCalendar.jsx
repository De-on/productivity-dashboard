import { useState } from "react";
import { THEME, HEALTH, CAT } from "../../constants.js";
import { dayScore, CATEGORIES, GOOD_DAY_MIN, PARTIAL_MIN } from "../../lib/dayScore.js";

// Progress calendar — each day is coloured by whether targets were met.
// Hovering a day (desktop) shows a summary; tapping opens a day modal with
// score breakdown, daily notes, and a link to that day's food log.
const pad = (n) => String(n).padStart(2, "0");
const keyOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

const FILTERS = [{ key: "good", label: "Good day" }, ...CATEGORIES.map((c) => ({ key: c.key, label: c.label }))];

export default function ProgressCalendar({ nutrition, water, fitness, profile, waterGoal, isMobile, accent, notes = {}, setNote, poop = {}, period = {}, onPickDate }) {
  const today = new Date();
  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth());
  const [filter, setFilter] = useState("good");
  const [hover, setHover] = useState(null);  // { key, x, y } — desktop only
  const [modal, setModal] = useState(null);  // dateKey — tapped day modal

  const dayDetail = (k) => dayScore(k, { nutrition, water, fitness, profile, waterGoal });

  function dayStatus(k) {
    const d = dayDetail(k);
    if (!d.has) return "none";
    if (filter !== "good") {
      if (!d.active.includes(filter)) return "none";
      return d.met[filter] ? "met" : "miss";
    }
    return d.status;
  }

  const COLORS = { met: HEALTH.primary, partial: HEALTH.amber, miss: HEALTH.red, none: THEME.surfaceAlt };
  const firstDow = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthName = new Date(year, month, 1).toLocaleDateString("en-SG", { month: "long", year: "numeric" });
  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  function prev() { if (year <= 2026 && month === 0) return; if (month === 0) { setMonth(11); setYear(year - 1); } else setMonth(month - 1); }
  function next() {
    if (year === today.getFullYear() && month === today.getMonth()) return;
    if (month === 11) { setMonth(0); setYear(year + 1); } else setMonth(month + 1);
  }
  const atNow = year === today.getFullYear() && month === today.getMonth();
  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 18, padding: isMobile ? 16 : 20 };

  return (
    <div style={card}>
      <div style={{ fontSize: 16, fontWeight: 800, color: accent, marginBottom: 12 }}>📅 Progress</div>

      {/* filter chips */}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }}>
        {FILTERS.map((f) => (
          <button key={f.key} onClick={() => setFilter(f.key)} style={{ background: filter === f.key ? `${accent}22` : THEME.surfaceAlt, border: `1px solid ${filter === f.key ? accent : THEME.border}`, borderRadius: 9, color: filter === f.key ? accent : THEME.textDim, fontSize: 12, fontWeight: 700, fontFamily: "inherit", padding: "7px 12px", cursor: "pointer", touchAction: "manipulation" }}>{f.label}</button>
        ))}
      </div>

      {/* month nav */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <button onClick={prev} style={navBtn(accent)}>‹</button>
        <div style={{ fontSize: 14, fontWeight: 700, color: THEME.text }}>{monthName}</div>
        <button onClick={next} disabled={atNow} style={navBtn(accent, atNow)}>›</button>
      </div>

      {/* weekday header */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 5, marginBottom: 5 }}>
        {WEEKDAYS.map((w, i) => <div key={i} style={{ textAlign: "center", fontSize: 10, fontWeight: 700, color: THEME.textFaint }}>{w}</div>)}
      </div>

      {/* day grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 5 }}>
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const k = keyOf(year, month, d);
          const st = dayStatus(k);
          const isToday = k === keyOf(today.getFullYear(), today.getMonth(), today.getDate());
          const filled = st !== "none";
          const hasNote = !!notes[k];
          const hasPoop = (poop[k] || []).length > 0;
          const hasPeriod = !!period[k];
          return (
            <button
              key={i}
              onClick={() => setModal(k)}
              onMouseEnter={(e) => !isMobile && setHover({ key: k, x: e.clientX, y: e.clientY })}
              onMouseMove={(e) => !isMobile && setHover((h) => (h && h.key === k ? { key: k, x: e.clientX, y: e.clientY } : h))}
              onMouseLeave={() => setHover(null)}
              style={{
                aspectRatio: "1", borderRadius: 9, display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 12, fontWeight: 700, fontFamily: "inherit", cursor: "pointer",
                background: filled ? COLORS[st] : THEME.surfaceAlt,
                color: filled ? "#fff" : THEME.textFaint,
                border: isToday ? `2px solid ${accent}` : `1px solid ${THEME.border}`,
                position: "relative",
              }}
            >
              {d}
              {hasNote && <span style={{ position: "absolute", top: 2, right: 3, width: 5, height: 5, borderRadius: "50%", background: filled ? "rgba(255,255,255,0.8)" : accent }} />}
              {(hasPoop || hasPeriod) && <span style={{ position: "absolute", bottom: 1, left: 0, right: 0, display: "flex", justifyContent: "center", gap: 1, fontSize: 7, lineHeight: 1 }}>{hasPoop && "💩"}{hasPeriod && "🩸"}</span>}
            </button>
          );
        })}
      </div>

      {/* legend */}
      <div style={{ display: "flex", gap: 14, marginTop: 14, fontSize: 10, color: THEME.textDim, flexWrap: "wrap" }}>
        <Legend color={HEALTH.primary} label={filter === "good" ? `${GOOD_DAY_MIN}+ of 7 hit` : "met"} />
        {filter === "good" && <Legend color={HEALTH.amber} label={`${PARTIAL_MIN} hit`} />}
        <Legend color={HEALTH.red} label={filter === "good" ? `${PARTIAL_MIN - 1} or fewer` : "missed"} />
        <Legend color={THEME.surfaceAlt} label="no data" />
        <span style={{ marginLeft: "auto", color: THEME.textFaint }}>{CAT.paw} tap a day for details + notes</span>
      </div>

      {/* rich hover card (desktop only) */}
      {hover && !isMobile && (() => { const dd = dayDetail(hover.key); return <HoverCard k={hover.key} x={hover.x} y={hover.y} detail={dd} />; })()}

      {/* day modal — score + notes (mobile + desktop tap) */}
      {modal && (
        <DayModal
          k={modal}
          detail={dayDetail(modal)}
          note={notes[modal] || ""}
          onSaveNote={setNote ? (txt) => setNote(modal, txt) : null}
          onOpenLog={onPickDate ? () => { onPickDate(modal); setModal(null); } : null}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}

// ── day detail modal ──
function DayModal({ k, detail, note, onSaveNote, onOpenLog, onClose }) {
  const { v, target, met, active, hits, need, status, has } = detail;
  const [draft, setDraft] = useState(note);
  const date = new Date(k + "T00:00:00").toLocaleDateString("en-SG", { weekday: "long", day: "numeric", month: "short", year: "numeric" });
  const verdict = !has
    ? { e: "💤", t: "no log yet", c: THEME.textFaint }
    : status === "met" ? { e: "😺", t: `good day — ${hits}/${active.length} goals hit`, c: HEALTH.primary }
      : status === "partial" ? { e: "😐", t: `partial — ${hits}/${active.length}`, c: HEALTH.amber }
        : { e: "🙀", t: `${hits}/${active.length} goals — not there yet`, c: HEALTH.red };

  function saveNote(txt) {
    if (onSaveNote) onSaveNote(txt);
  }

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(20,24,30,0.5)", zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: THEME.surface, color: THEME.text, borderRadius: 18, padding: 20, width: "100%", maxWidth: "min(420px, 94vw)", maxHeight: "88vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: 14, boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 800, color: THEME.text }}>{date}</div>
            <div style={{ fontSize: 13, fontWeight: 700, color: verdict.c, marginTop: 3 }}>{verdict.e} {verdict.t}</div>
          </div>
          <button onClick={onClose} style={{ background: "transparent", border: "none", color: THEME.textDim, fontSize: 20, cursor: "pointer", lineHeight: 1, flexShrink: 0 }}>✕</button>
        </div>

        {/* score breakdown */}
        {has && (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {CATEGORIES.filter((c) => active.includes(c.key)).map((c) => {
              const val = c.key === "water" ? (v[c.key] / 1000).toFixed(1) : v[c.key];
              const lim = c.key === "water" ? (target[c.key] / 1000).toFixed(1) : target[c.key];
              const unit = c.key === "water" ? "L" : c.key === "protein" || c.key === "fibre" ? "g" : "";
              const good = met[c.key];
              const pct = Math.min(1, Number(v[c.key]) / (Number(target[c.key]) || 1));
              return (
                <div key={c.key}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 3 }}>
                    <span>{c.emoji} {c.label}</span>
                    <span style={{ color: good ? HEALTH.primary : HEALTH.amber, fontWeight: 700 }}>{val}{unit} / {lim}{unit} {good ? "✓" : ""}</span>
                  </div>
                  <div style={{ height: 6, background: THEME.surfaceAlt, borderRadius: 4, overflow: "hidden" }}>
                    <div style={{ width: `${Math.max(3, pct * 100)}%`, height: "100%", background: good ? HEALTH.primary : HEALTH.amber, borderRadius: 4 }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* daily notes */}
        {onSaveNote && (
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: THEME.textDim, letterSpacing: "0.06em", marginBottom: 6 }}>📝 NOTES FOR THIS DAY</div>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onBlur={() => saveNote(draft)}
              placeholder="Add a note for this day…"
              rows={3}
              style={{ width: "100%", boxSizing: "border-box", background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 10, color: THEME.text, fontSize: 13, fontFamily: "inherit", padding: "10px 12px", resize: "vertical", outline: "none" }}
            />
            <div style={{ fontSize: 10.5, color: THEME.textFaint, marginTop: 4 }}>Saved automatically when you leave the box.</div>
          </div>
        )}

        {/* action buttons */}
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 4 }}>
          <button onClick={onClose} style={{ background: `${HEALTH.primary}14`, border: "none", borderRadius: 12, color: HEALTH.primary, fontSize: 13, fontWeight: 700, fontFamily: "inherit", padding: "10px 16px", cursor: "pointer" }}>Close</button>
          {onOpenLog && <button onClick={onOpenLog} style={{ background: HEALTH.primary, border: "none", borderRadius: 12, color: "#fff", fontSize: 13, fontWeight: 700, fontFamily: "inherit", padding: "10px 16px", cursor: "pointer" }}>Open food log →</button>}
        </div>
      </div>
    </div>
  );
}

function HoverCard({ k, x, y, detail }) {
  const { v, target, met, active, hits, need, status, has } = detail;
  const date = new Date(k + "T00:00:00").toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short" });
  const W = 256;
  const left = Math.min(x + 16, (typeof window !== "undefined" ? window.innerWidth : 1200) - W - 12);
  const top = Math.max(12, Math.min(y - 12, (typeof window !== "undefined" ? window.innerHeight : 900) - 380));
  const verdict = !has
    ? { e: "💤", t: "no log yet", c: THEME.textFaint }
    : status === "met" ? { e: "😺", t: `good day! ${hits}/${active.length}`, c: HEALTH.primary }
      : status === "partial" ? { e: "😐", t: `partial ${hits}/${active.length} · need ${need}`, c: HEALTH.amber }
        : { e: "🙀", t: `${hits}/${active.length} · missed`, c: HEALTH.red };
  const show = (key) => {
    if (key === "water") return { value: (v.water / 1000).toFixed(1), limit: (target.water / 1000).toFixed(1), unit: "L", pct: Math.min(1, v.water / (target.water || 1)) };
    const unit = key === "protein" || key === "fibre" ? "g" : "";
    return { value: v[key], limit: target[key], unit, pct: key === "calories" ? null : Math.min(1, v[key] / (target[key] || 1)) };
  };
  return (
    <div style={{ position: "fixed", left, top, width: W, zIndex: 300, pointerEvents: "none", background: THEME.surface, border: `1px solid ${THEME.borderLit}`, borderRadius: 14, boxShadow: "0 12px 32px rgba(0,0,0,0.35)", padding: 14, color: THEME.text }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 800 }}>📅 {date}</span>
        <span style={{ fontSize: 12, fontWeight: 700, color: verdict.c }}>{verdict.e} {verdict.t}</span>
      </div>
      {!has ? (
        <div style={{ fontSize: 12, color: THEME.textDim }}>Nothing logged. Tap to open. 🐾</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {CATEGORIES.filter((c) => active.includes(c.key)).map((c) => {
            const m = show(c.key);
            return <MetricBar key={c.key} emoji={c.emoji} label={c.label} value={m.value} limit={m.limit} unit={m.unit} good={met[c.key]} pct={m.pct} />;
          })}
        </div>
      )}
      <div style={{ fontSize: 10, color: THEME.textFaint, marginTop: 8 }}>👆 tap for notes + detail</div>
    </div>
  );
}

function MetricBar({ emoji, label, value, limit, unit, good, pct }) {
  const ratio = pct != null ? pct : Math.min(1.3, limit ? Number(value) / Number(limit) : 0);
  const over = pct == null && Number(value) > Number(limit);
  const color = good ? HEALTH.primary : over ? HEALTH.red : HEALTH.amber;
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11.5, marginBottom: 3 }}>
        <span>{emoji} {label}</span>
        <span style={{ fontVariantNumeric: "tabular-nums", color: good ? HEALTH.primary : over ? HEALTH.red : THEME.textDim }}>
          {value}{unit} / {limit}{unit} {good ? "✅" : over ? "⚠️" : ""}
        </span>
      </div>
      <div style={{ height: 6, background: THEME.surfaceAlt, borderRadius: 4, overflow: "hidden" }}>
        <div style={{ width: `${Math.max(3, Math.min(1, ratio) * 100)}%`, height: "100%", background: color, borderRadius: 4 }} />
      </div>
    </div>
  );
}

function navBtn(accent, disabled) {
  return { background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 10, color: disabled ? THEME.textFaint : accent, fontSize: 18, fontWeight: 700, fontFamily: "inherit", padding: "2px 16px", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.4 : 1, touchAction: "manipulation" };
}
function Legend({ color, label }) {
  return <span style={{ display: "flex", alignItems: "center", gap: 5 }}><span style={{ width: 11, height: 11, borderRadius: 3, background: color, display: "inline-block" }} />{label}</span>;
}
