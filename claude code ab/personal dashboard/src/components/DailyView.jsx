import { useMemo } from "react";
import StatusPill from "./StatusPill.jsx";
import { STATUS, CAT, parseDuration } from "../constants.js";

// Reusable Daily calendar (light theme). Used by Planner's DAILY mode and by Home.
// Shows: overdue tasks, an all-day strip, and a 24h hour grid where timed tasks +
// read-only Google Calendar events render as blocks spanning their duration.

const pad = (n) => String(n).padStart(2, "0");
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const DAY_START = 0;
const DAY_END = 23;
const HOURS = Array.from({ length: DAY_END - DAY_START + 1 }, (_, i) => DAY_START + i);
const HOUR_H = 48; // px per hour
const timeToMin = (t) => { const [h, m] = String(t).split(":").map(Number); return (h - DAY_START) * 60 + (m || 0); };

// Assign overlapping blocks to side-by-side lanes so they don't cover each other.
function layoutBlocks(blocks) {
  const sorted = [...blocks].sort((a, b) => a.start - b.start || a.end - b.end);
  const laneEnds = [];
  sorted.forEach((b) => {
    let lane = laneEnds.findIndex((end) => end <= b.start);
    if (lane === -1) { lane = laneEnds.length; laneEnds.push(b.end); } else { laneEnds[lane] = b.end; }
    b.lane = lane;
  });
  const cols = Math.max(1, laneEnds.length);
  sorted.forEach((b) => { b.cols = cols; });
  return sorted;
}
function blockPos(b) {
  const w = 100 / (b.cols || 1);
  return {
    top: (b.start / 60) * HOUR_H + 1,
    height: Math.max(((b.end - b.start) / 60) * HOUR_H - 2, 20),
    left: `${b.lane * w}%`,
    width: `calc(${w}% - 3px)`,
  };
}

// Light palette — the Daily view intentionally uses a light base for readability.
const LIGHT = {
  base:       "#FBF6EE",
  surface:    "#FFFFFF",
  surfaceAlt: "#F4ECDD",
  border:     "#E6D9C4",
  borderLit:  "#D2BE9F",
  text:       "#2A2118",
  textDim:    "#7A6A52",
  textFaint:  "#A99878",
  accent:     "#C2410C",
  nowTint:    "rgba(255,138,61,0.14)",
};

export default function DailyView({ data, calendarEvents = [], setTaskStatus, onEditTask, isMobile, showHeading = true }) {
  const now = new Date();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayKey = toKey(today);

  // Flatten the whole task tree + lay out blocks once per data/calendar change,
  // not on every parent re-render (e.g. a water tap on Home).
  const { overdue, allDay, calToday, calAllDay, dayBlocks } = useMemo(() => {
    const flat = Object.entries(data).flatMap(([cKey, c]) =>
      c.sections.flatMap((s) => s.items.map((it) => ({ ...it, company: cKey, companyColor: c.color, sectionId: s.id, sectionTitle: s.title })))
    );
    const scheduled = flat.filter((i) => i.dueDate);
    const overdue = scheduled.filter((i) => i.status !== "done" && i.dueDate < todayKey);
    const dueToday = scheduled.filter((i) => i.dueDate === todayKey);
    const allDay = dueToday.filter((i) => !i.time);
    const calToday = calendarEvents.filter((e) => e.date === todayKey);
    const calAllDay = calToday.filter((e) => e.allDay || !e.time);
    const taskBlocks = dueToday.filter((i) => i.time).map((it) => {
      const start = timeToMin(it.time);
      return { kind: "task", id: it.id, it, start, end: start + (parseDuration(it.duration) || 60) };
    });
    const calBlocks = calToday.filter((e) => !e.allDay && e.time).map((ev) => {
      const start = timeToMin(ev.time);
      const end = ev.end ? timeToMin(ev.end) : start + 60;
      return { kind: "cal", id: ev.id, ev, start, end: end > start ? end : start + 60 };
    });
    return { overdue, allDay, calToday, calAllDay, dayBlocks: layoutBlocks([...taskBlocks, ...calBlocks]) };
  }, [data, calendarEvents, todayKey]);

  function toggleDone(it) { setTaskStatus(it.company, it.sectionId, it.id, it.status === "done" ? "todo" : "done"); }
  function openEdit(it) { onEditTask({ company: it.company, sectionId: it.sectionId, itemId: it.id, ...it }); }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, background: LIGHT.base, border: `1px solid ${LIGHT.border}`, borderRadius: 16, padding: isMobile ? 12 : 16 }}>
      {showHeading && (
        <DateHeading>{today.toLocaleDateString("en-SG", { weekday: "long", day: "numeric", month: "long" })}</DateHeading>
      )}
      {calToday.length > 0 && (
        <div style={{ fontSize: 10, color: LIGHT.textFaint, marginTop: showHeading ? -8 : 0 }}>📅 = Google Calendar (read-only)</div>
      )}

      {overdue.length > 0 && (
        <Bucket title={`⚠️ OVERDUE · ${overdue.length}`} color={STATUS.todo.color}>
          {overdue.map((it) => <Row key={it.id} it={it} onToggle={toggleDone} onEdit={openEdit} showDate />)}
        </Bucket>
      )}

      {/* All-day strip — due today, no time set (+ all-day calendar events) */}
      <div>
        <div style={{ fontSize: 11, fontWeight: 700, color: LIGHT.accent, letterSpacing: "0.1em", marginBottom: 8 }}>
          {CAT.paw} TODAY · ALL-DAY · {allDay.length + calAllDay.length}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, minHeight: 36, background: LIGHT.surface, border: `1px solid ${LIGHT.border}`, borderRadius: 12, padding: 10 }}>
          {allDay.length + calAllDay.length === 0
            ? <span style={{ color: LIGHT.textFaint, fontSize: 12, fontStyle: "italic" }}>nothing all-day {CAT.nap} · set a time to slot it below</span>
            : <>
                {allDay.map((it) => <Chip key={it.id} it={it} onToggle={toggleDone} onEdit={openEdit} />)}
                {calAllDay.map((e) => <GcalChip key={`g${e.id}`} ev={e} />)}
              </>}
        </div>
      </div>

      {/* Hour grid — timed blocks span their duration */}
      <div style={{ position: "relative", background: LIGHT.surface, border: `1px solid ${LIGHT.border}`, borderRadius: 14, overflow: "hidden" }}>
        {HOURS.map((h, i) => {
          const isNow = now.getHours() === h;
          return (
            <div key={h} style={{ display: "flex", height: HOUR_H, borderBottom: i === HOURS.length - 1 ? "none" : `1px solid ${LIGHT.border}`, background: isNow ? LIGHT.nowTint : "transparent" }}>
              <div style={{ width: 56, flexShrink: 0, padding: "3px 10px", textAlign: "right", fontSize: 11, color: isNow ? LIGHT.accent : LIGHT.textFaint, fontVariantNumeric: "tabular-nums", borderRight: `1px solid ${LIGHT.border}`, fontWeight: isNow ? 700 : 400 }}>
                {pad(h)}:00
              </div>
              <div style={{ flex: 1 }} />
            </div>
          );
        })}
        <div style={{ position: "absolute", left: 56, right: 4, top: 0, bottom: 0 }}>
          {dayBlocks.map((b) => b.kind === "task"
            ? <TaskBlock key={`t${b.id}`} it={b.it} onToggle={toggleDone} onEdit={openEdit} style={blockPos(b)} />
            : <CalBlock key={`c${b.id}`} ev={b.ev} style={blockPos(b)} />)}
          {dayBlocks.length === 0 && <div style={{ padding: "10px 12px", fontSize: 12, color: LIGHT.textFaint, fontStyle: "italic" }}>no timed tasks today {CAT.nap} · give a task a time to see it here</div>}
        </div>
      </div>
    </div>
  );
}

// ── light-theme pieces (daily-only) ──────────────────────────────
function DateHeading({ children }) {
  return <div style={{ fontSize: 16, fontWeight: 700, color: LIGHT.text }}>{children}</div>;
}
function Bucket({ title, color, children }) {
  return (
    <div>
      <div style={{ fontSize: 11, fontWeight: 700, color, letterSpacing: "0.1em", marginBottom: 8 }}>{title}</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>{children}</div>
    </div>
  );
}
function Row({ it, onToggle, onEdit, showDate }) {
  const done = it.status === "done";
  return (
    <div style={{ background: LIGHT.surface, border: `1px solid ${LIGHT.border}`, borderRadius: 10, padding: "9px 12px", display: "flex", alignItems: "center", gap: 10, opacity: done ? 0.55 : 1 }}>
      <button onClick={() => onToggle(it)} title="Toggle done" style={{ width: 18, height: 18, borderRadius: 5, border: `1.5px solid ${done ? STATUS.done.color : LIGHT.borderLit}`, background: done ? STATUS.done.color : "transparent", color: "#fff", cursor: "pointer", fontSize: 12, lineHeight: 1, padding: 0, flexShrink: 0 }}>{done ? "✓" : ""}</button>
      <span style={{ width: 9, height: 9, borderRadius: 3, background: it.companyColor, flexShrink: 0 }} />
      <span onClick={() => onEdit(it)} style={{ flex: 1, fontSize: 13, color: done ? LIGHT.textFaint : LIGHT.text, cursor: "pointer", textDecoration: done ? "line-through" : "none" }}>{it.task}</span>
      {showDate && it.dueDate && <span style={{ fontSize: 11, color: STATUS.todo.color }}>{it.dueDate}</span>}
      <StatusPill status={it.status} onClick={() => onEdit(it)} />
    </div>
  );
}
function TaskBlock({ it, onToggle, onEdit, style }) {
  const done = it.status === "done";
  return (
    <div onClick={() => onEdit(it)} title={it.task} style={{ position: "absolute", boxSizing: "border-box", background: LIGHT.surfaceAlt, border: `1px solid ${LIGHT.borderLit}`, borderRadius: 8, padding: "3px 6px", overflow: "hidden", cursor: "pointer", opacity: done ? 0.6 : 1, ...style }}>
      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
        <button onClick={(e) => { e.stopPropagation(); onToggle(it); }} title="Toggle done" style={{ width: 14, height: 14, borderRadius: 4, border: `1.5px solid ${done ? STATUS.done.color : LIGHT.borderLit}`, background: done ? STATUS.done.color : "transparent", color: "#fff", cursor: "pointer", fontSize: 9, lineHeight: 1, padding: 0, flexShrink: 0 }}>{done ? "✓" : ""}</button>
        <span style={{ width: 7, height: 7, borderRadius: 2, background: it.companyColor, flexShrink: 0 }} />
        <span style={{ fontSize: 10, color: LIGHT.accent, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{it.time}</span>
        <span style={{ fontSize: 11, color: done ? LIGHT.textFaint : LIGHT.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", textDecoration: done ? "line-through" : "none" }}>{it.task}</span>
        {it.duration && <span style={{ fontSize: 9, color: LIGHT.textFaint, marginLeft: "auto", flexShrink: 0 }}>· {it.duration}</span>}
      </div>
    </div>
  );
}
// Mini Google-Calendar-style logo.
function GcalLogo({ size = 12 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ flexShrink: 0 }} aria-hidden>
      <rect x="3.5" y="4.5" width="17" height="16" rx="3" fill="#fff" stroke="#dadce0" strokeWidth="1" />
      <path d="M3.5 7.5a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v1.2h-17z" fill="#4285F4" />
      <text x="12" y="17.5" textAnchor="middle" fontSize="8.5" fontWeight="700" fill="#1a73e8" fontFamily="Arial, sans-serif">31</text>
    </svg>
  );
}
// Blue→green gradient border via the padding-box/border-box trick.
const gcalBorder = (inner) => ({
  background: `linear-gradient(${inner}, ${inner}) padding-box, linear-gradient(135deg, #3B82F6, #22B07D) border-box`,
  border: "1.5px solid transparent",
});

function CalBlock({ ev, style }) {
  return (
    <div title={`${ev.title} — Google Calendar (read-only)`} style={{ position: "absolute", boxSizing: "border-box", ...gcalBorder("#EAF1FB"), borderRadius: 8, padding: "3px 6px", overflow: "hidden", ...style }}>
      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
        <GcalLogo size={11} />
        <span style={{ fontSize: 10, color: "#3267AD", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{ev.time}</span>
        <span style={{ fontSize: 11, color: "#23375A", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{ev.title}</span>
      </div>
    </div>
  );
}
function GcalChip({ ev, showTime }) {
  return (
    <div title="From Google Calendar (read-only)" style={{ ...gcalBorder("#EAF1FB"), borderRadius: 9, padding: "5px 9px", display: "flex", alignItems: "center", gap: 6 }}>
      <GcalLogo size={12} />
      {showTime && ev.time && <span style={{ fontSize: 10, color: "#3267AD", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{ev.time}</span>}
      <span style={{ fontSize: 12, color: "#23375A" }}>{ev.title}</span>
    </div>
  );
}
function Chip({ it, onToggle, onEdit, showTime }) {
  const done = it.status === "done";
  return (
    <div style={{ background: LIGHT.surfaceAlt, border: `1px solid ${LIGHT.border}`, borderRadius: 9, padding: "5px 9px", display: "flex", alignItems: "center", gap: 8, opacity: done ? 0.55 : 1 }}>
      <button onClick={() => onToggle(it)} title="Toggle done" style={{ width: 15, height: 15, borderRadius: 4, border: `1.5px solid ${done ? STATUS.done.color : LIGHT.borderLit}`, background: done ? STATUS.done.color : "transparent", color: "#fff", cursor: "pointer", fontSize: 10, lineHeight: 1, padding: 0, flexShrink: 0 }}>{done ? "✓" : ""}</button>
      <span style={{ width: 8, height: 8, borderRadius: 2, background: it.companyColor, flexShrink: 0 }} />
      {showTime && it.time && <span style={{ fontSize: 10, color: LIGHT.accent, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{it.time}</span>}
      <span onClick={() => onEdit(it)} style={{ fontSize: 12, color: done ? LIGHT.textFaint : LIGHT.text, cursor: "pointer", textDecoration: done ? "line-through" : "none" }}>{it.task}</span>
    </div>
  );
}
