import { useRef, useState } from "react";
import DailyView from "./DailyView.jsx";
import { THEME, CAT } from "../constants.js";

// ── date helpers (local time) ───────────────────────────────────
const pad = (n) => String(n).padStart(2, "0");
const toKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function startOfWeek(d) { const x = new Date(d); const day = (x.getDay() + 6) % 7; x.setDate(x.getDate() - day); x.setHours(0, 0, 0, 0); return x; } // Monday
const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function Planner({ data, setTaskStatus, patchTask, addItem, onEditTask, isMobile, calendarEvents = [], notes = {}, setNote }) {
  const [mode, setMode] = useState("daily");
  const dragged = useRef(null); // { company, sectionId, id }
  const [overDay, setOverDay] = useState(null);

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const todayKey = toKey(today);

  // flatten every task, remembering where it lives (Weekly needs this)
  const flat = Object.entries(data).flatMap(([cKey, c]) =>
    c.sections.flatMap((s) => s.items.map((it) => ({ ...it, company: cKey, companyColor: c.color, sectionId: s.id, sectionTitle: s.title })))
  );
  const scheduled = flat.filter((i) => i.dueDate);

  const weekStart = startOfWeek(today);
  const weekDays = Array.from({ length: 7 }, (_, n) => { const d = new Date(weekStart); d.setDate(d.getDate() + n); return d; });

  function openEdit(it) {
    onEditTask({ company: it.company, sectionId: it.sectionId, itemId: it.id, ...it });
  }
  function scheduleOn(dayKey) {
    const d = dragged.current;
    setOverDay(null);
    dragged.current = null;
    if (!d) return;
    patchTask(d.company, d.sectionId, d.id, { dueDate: dayKey }, `Scheduled task → ${dayKey}`);
  }

  return (
    <div>
      {/* mode toggle */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
        {["daily", "weekly"].map((m) => (
          <button key={m} onClick={() => setMode(m)} style={{
            background: mode === m ? `${THEME.accent}1e` : "transparent",
            border: `1px solid ${mode === m ? THEME.accent : THEME.border}`,
            borderRadius: 10, padding: "6px 18px", fontSize: 12, fontFamily: "inherit", fontWeight: 700,
            color: mode === m ? THEME.accent : THEME.textDim, cursor: "pointer", letterSpacing: "0.05em",
          }}>{m.toUpperCase()}</button>
        ))}
      </div>

      {mode === "daily" ? (
        <>
          <DayNote notes={notes} setNote={setNote} todayKey={todayKey} />
          <DailyView data={data} calendarEvents={calendarEvents} setTaskStatus={setTaskStatus} onEditTask={onEditTask} isMobile={isMobile} />
        </>
      ) : (
        <WeeklyView
          weekDays={weekDays}
          todayKey={todayKey}
          scheduled={scheduled}
          poolTasks={flat.filter((i) => i.status !== "done")}
          companies={Object.entries(data)}
          dragged={dragged}
          overDay={overDay}
          setOverDay={setOverDay}
          scheduleOn={scheduleOn}
          onEdit={openEdit}
          addItem={addItem}
          isMobile={isMobile}
          calendarEvents={calendarEvents}
          notes={notes}
          setNote={setNote}
        />
      )}
    </div>
  );
}

// ── Daily note: pick any date (defaults to today), type, auto-saves on blur ──
function DayNote({ notes, setNote, todayKey }) {
  const [day, setDay] = useState(todayKey);
  const shift = (n) => { const d = new Date(day + "T00:00:00"); d.setDate(d.getDate() + n); setDay(toKey(d)); };
  const pretty = day === todayKey ? "Today" : new Date(day + "T00:00:00").toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const nav = { width: 30, height: 30, borderRadius: 8, border: `1px solid ${THEME.border}`, background: THEME.surface, color: THEME.text, fontSize: 16, cursor: "pointer", fontFamily: "inherit" };
  return (
    <div style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 14, padding: 12, marginBottom: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, flexWrap: "wrap" }}>
        <span style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em" }}>📝 NOTES</span>
        <button onClick={() => shift(-1)} style={nav}>‹</button>
        <span style={{ fontSize: 13, fontWeight: 700 }}>{pretty}</span>
        <button onClick={() => shift(1)} style={nav}>›</button>
        <input type="date" value={day} onChange={(e) => e.target.value && setDay(e.target.value)} style={{ background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, fontSize: 11, fontFamily: "inherit", padding: "4px 6px" }} />
        {day !== todayKey && <button onClick={() => setDay(todayKey)} style={{ ...nav, width: "auto", padding: "0 10px", fontSize: 11 }}>today</button>}
      </div>
      <NoteField key={day} value={notes[day] || ""} onSave={(t) => setNote(day, t)} rows={3} placeholder="Notes for this day…" />
    </div>
  );
}

// textarea that commits on blur (keyed by day so it resets when the date changes)
function NoteField({ value, onSave, rows = 3, placeholder, small }) {
  const [text, setText] = useState(value);
  return (
    <textarea value={text} rows={rows} placeholder={placeholder}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => text !== value && onSave(text)}
      style={{ width: "100%", boxSizing: "border-box", resize: "vertical", background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.text, fontFamily: "inherit", fontSize: small ? 11 : 13, lineHeight: 1.4, padding: small ? "5px 6px" : "8px 10px", outline: "none" }} />
  );
}

// ── Weekly view: drop-to-schedule grid + draggable task pool ─────
function WeeklyView({ weekDays, todayKey, scheduled, poolTasks, companies, dragged, overDay, setOverDay, scheduleOn, onEdit, addItem, isMobile, calendarEvents = [], notes = {}, setNote }) {
  const [newTask, setNewTask] = useState("");
  const [target, setTarget] = useState(companies[0]?.[0] || "");
  const [picked, setPicked] = useState(null); // mobile: task tapped, awaiting a day

  function startDrag(it) { dragged.current = { company: it.company, sectionId: it.sectionId, id: it.id }; }

  // Tap behaviour: desktop opens the editor; mobile (no drag) selects a task,
  // then tapping a day schedules it there.
  function tapTask(it, e) {
    if (!isMobile) return onEdit(it);
    e?.stopPropagation?.();
    setPicked((p) => (p && p.id === it.id ? null : it));
  }
  function tapDay(dayKey) {
    if (!isMobile || !picked) return;
    dragged.current = { company: picked.company, sectionId: picked.sectionId, id: picked.id };
    scheduleOn(dayKey);
    setPicked(null);
  }

  function submitNew() {
    const text = newTask.trim();
    const cKey = target || companies[0]?.[0];
    const sectionId = cKey && companies.find(([k]) => k === cKey)?.[1].sections[0]?.id;
    if (!text || !sectionId) { setNewTask(""); return; }
    addItem(cKey, sectionId, { task: text, duration: "", note: "", dueDate: "", time: "", status: "todo" });
    setNewTask("");
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* week grid — horizontally scrollable on mobile */}
      {isMobile && (
        picked ? (
          <div style={{ display: "flex", alignItems: "center", gap: 8, background: `${THEME.accent}1a`, border: `1px solid ${THEME.accent}66`, borderRadius: 10, padding: "8px 10px", fontSize: 12, color: THEME.text }}>
            <span style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>📌 Tap a day to schedule <b>{picked.task}</b></span>
            <button onClick={() => onEdit(picked)} style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 7, color: THEME.textDim, fontSize: 11, fontFamily: "inherit", padding: "3px 9px", cursor: "pointer" }}>Edit</button>
            <button onClick={() => setPicked(null)} style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 7, color: THEME.textDim, fontSize: 11, fontFamily: "inherit", padding: "3px 9px", cursor: "pointer" }}>✕</button>
          </div>
        ) : (
          <div style={{ fontSize: 10, color: THEME.textFaint, letterSpacing: "0.06em" }}>← swipe the week · tap a task, then tap a day to schedule →</div>
        )
      )}
      <div style={{ overflowX: isMobile ? "auto" : "visible", WebkitOverflowScrolling: "touch", margin: isMobile ? "0 -10px" : 0, padding: isMobile ? "0 10px 4px" : 0 }}>
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(7, 118px)" : "repeat(7, minmax(0,1fr))", gap: 8, alignItems: "start" }}>
          {weekDays.map((d, i) => {
          const k = toKey(d);
          const isToday = k === todayKey;
          const isOver = overDay === k;
          const dayItems = scheduled.filter((it) => it.dueDate === k).sort((a, b) => (a.time || "~").localeCompare(b.time || "~"));
          const calDay = calendarEvents.filter((e) => e.date === k).sort((a, b) => (a.time || "~").localeCompare(b.time || "~"));
          return (
            <div
              key={k}
              onDragOver={(e) => { e.preventDefault(); setOverDay(k); }}
              onDragLeave={() => setOverDay((c) => (c === k ? null : c))}
              onDrop={(e) => { e.preventDefault(); scheduleOn(k); }}
              onClick={() => tapDay(k)}
              style={{ background: THEME.surfaceAlt, border: `1px solid ${isOver || (picked && isMobile) ? THEME.accent : isToday ? THEME.accent : THEME.border}`, outline: isOver ? `2px solid ${THEME.accent}` : "none", borderRadius: 12, padding: 8, minHeight: 130, display: "flex", flexDirection: "column", gap: 6, transition: "outline 0.12s", cursor: picked && isMobile ? "pointer" : "default" }}
            >
              <div style={{ textAlign: "center", paddingBottom: 4, borderBottom: `1px solid ${THEME.border}` }}>
                <div style={{ fontSize: 10, color: isToday ? THEME.accent : THEME.textFaint, fontWeight: 700, letterSpacing: "0.06em" }}>{DAY_NAMES[i]}</div>
                <div style={{ fontSize: 16, fontWeight: 700, color: isToday ? THEME.accent : THEME.text }}>{d.getDate()}</div>
              </div>
              {dayItems.map((it) => (
                <div key={it.id} draggable onDragStart={() => startDrag(it)} onClick={(e) => tapTask(it, e)}
                  style={{ background: THEME.surface, border: `1px solid ${picked?.id === it.id ? THEME.accent : THEME.border}`, borderRadius: 8, padding: "6px 7px", cursor: isMobile ? "pointer" : "grab", display: "flex", gap: 5, alignItems: "flex-start", opacity: it.status === "done" ? 0.5 : 1 }}>
                  <span style={{ width: 7, height: 7, borderRadius: 2, background: it.companyColor, marginTop: 4, flexShrink: 0 }} />
                  <span style={{ fontSize: 11, color: THEME.text, lineHeight: 1.3, textDecoration: it.status === "done" ? "line-through" : "none" }}>
                    {it.time && <b style={{ color: THEME.accent, fontWeight: 700 }}>{it.time} </b>}{it.task}
                  </span>
                </div>
              ))}
              {calDay.map((e) => <GcalDayItem key={`g${e.id}`} ev={e} />)}
              {setNote && (
                <div onClick={(e) => e.stopPropagation()} style={{ marginTop: "auto", paddingTop: 4 }}>
                  <NoteField key={k} value={notes[k] || ""} onSave={(t) => setNote(k, t)} rows={notes[k] ? 3 : 1} placeholder="📝 note" small />
                </div>
              )}
              {isOver && <div style={{ border: `1px dashed ${THEME.accent}`, borderRadius: 8, padding: "8px 6px", fontSize: 10, color: THEME.accent, textAlign: "center" }}>drop to schedule</div>}
              {dayItems.length === 0 && calDay.length === 0 && !isOver && <div style={{ flex: 1 }} />}
            </div>
          );
          })}
        </div>
      </div>

      {/* task pool */}
      <div style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 14, padding: 14 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10, flexWrap: "wrap", gap: 8 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em" }}>
            {CAT.paw} ALL TASKS · {poolTasks.length} · {isMobile ? "tap one, then tap a day" : "drag onto a day to (re)schedule"}
          </div>
          {/* add task */}
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            {companies.length > 1 && (
              <select value={target} onChange={(e) => setTarget(e.target.value)}
                style={{ background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, fontSize: 11, fontFamily: "inherit", padding: "5px 8px", cursor: "pointer" }}>
                {companies.map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
              </select>
            )}
            <input
              value={newTask}
              placeholder="add a task…"
              onChange={(e) => setNewTask(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") submitNew(); }}
              style={{ background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.text, fontSize: 12, fontFamily: "inherit", padding: "6px 10px", width: 180 }}
            />
            <button onClick={submitNew} style={{ background: `${THEME.accent}20`, border: `1px solid ${THEME.accent}60`, borderRadius: 8, color: THEME.accent, fontWeight: 700, fontSize: 12, fontFamily: "inherit", padding: "6px 12px", cursor: "pointer" }}>+ Add</button>
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {poolTasks.length === 0
            ? <span style={{ color: THEME.textFaint, fontSize: 12, fontStyle: "italic" }}>all done — the cat is proud {CAT.love}</span>
            : poolTasks.map((it) => (
              <div key={it.id} draggable onDragStart={() => startDrag(it)} onClick={(e) => tapTask(it, e)}
                style={{ background: THEME.surfaceAlt, border: `1px solid ${picked?.id === it.id ? THEME.accent : THEME.border}`, borderRadius: 10, padding: "7px 11px", cursor: isMobile ? "pointer" : "grab", display: "flex", alignItems: "center", gap: 8, maxWidth: "100%" }}>
                <span style={{ width: 8, height: 8, borderRadius: 3, background: it.companyColor, flexShrink: 0 }} />
                <span style={{ fontSize: 12, color: THEME.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 240 }}>{it.task}</span>
                {it.dueDate && <span style={{ fontSize: 10, color: THEME.textFaint, flexShrink: 0 }}>· {it.dueDate.slice(5)}</span>}
              </div>
            ))}
        </div>
      </div>
    </div>
  );
}

// read-only Google Calendar event — Weekly view (dark theme)
function GcalDayItem({ ev }) {
  return (
    <div title="From Google Calendar (read-only)" style={{ background: "rgba(108,155,214,0.12)", border: "1px solid #35517d", borderRadius: 8, padding: "6px 7px", display: "flex", gap: 5, alignItems: "flex-start" }}>
      <span style={{ fontSize: 10, marginTop: 1 }}>📅</span>
      <span style={{ fontSize: 11, color: THEME.textDim, lineHeight: 1.3 }}>
        {ev.time && <b style={{ color: "#7ea6da", fontWeight: 700 }}>{ev.time} </b>}{ev.title}
      </span>
    </div>
  );
}
