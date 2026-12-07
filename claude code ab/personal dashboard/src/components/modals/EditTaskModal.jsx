import { useState } from "react";
import Modal from "./Modal.jsx";
import { inputStyle } from "../ui/ui.jsx";
import MarkdownNote, { toggleChecklistLine, checklistProgress } from "../ui/Markdown.jsx";
import { STATUS, THEME, DURATION_OPTIONS, isValidDuration } from "../../constants.js";

export default function EditTaskModal({ item, data, onSave, onClose, accentColor }) {
  const [form, setForm] = useState({ ...item });
  const durationOk = isValidDuration(form.duration);
  const prog = checklistProgress(form.note);

  // build list of all sections across all companies for the "move to" dropdown
  const allSections = Object.entries(data).flatMap(([cKey, c]) =>
    c.sections.map((s) => ({ label: `${c.label} › ${s.title}`, companyKey: cKey, sectionId: s.id }))
  );

  const labelStyle = { fontSize: 11, color: THEME.textDim, fontWeight: 600, letterSpacing: "0.05em" };

  return (
    <Modal title="Edit Task" onClose={onClose} accentColor={accentColor}>
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <label style={labelStyle}>TASK</label>
        <textarea value={form.task || ""} onChange={(e) => setForm((f) => ({ ...f, task: e.target.value }))} rows={2} style={{ ...inputStyle(), resize: "vertical" }} />
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <label style={labelStyle}>NOTE <span style={{ color: THEME.textFaint, fontWeight: 400 }}>(markdown · - [ ] for checkboxes)</span></label>
          <button onClick={() => setForm((f) => ({ ...f, note: (f.note ? f.note.replace(/\s*$/, "") + "\n" : "") + "- [ ] " }))} style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 7, color: THEME.textDim, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "3px 9px", cursor: "pointer" }}>＋ checkbox</button>
        </div>
        <textarea value={form.note || ""} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} rows={3} placeholder={"- [ ] step one\n- [x] done step\n**bold** text"} style={{ ...inputStyle(), resize: "vertical", fontFamily: "inherit" }} />
        {form.note && form.note.trim() && (
          <div style={{ background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "9px 11px" }}>
            <div style={{ fontSize: 9, fontWeight: 700, color: THEME.textFaint, letterSpacing: "0.1em", marginBottom: 6 }}>PREVIEW{prog.total ? ` · ${prog.done}/${prog.total} done` : ""} — tap a box to tick</div>
            <MarkdownNote text={form.note} accent={accentColor} onToggle={(i) => setForm((f) => ({ ...f, note: toggleChecklistLine(f.note, i) }))} />
          </div>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <label style={labelStyle}>DURATION <span style={{ color: THEME.textFaint, fontWeight: 400 }}>(how long it'll take)</span></label>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {DURATION_OPTIONS.filter(Boolean).map((d) => (
            <button
              key={d}
              onClick={() => setForm((f) => ({ ...f, duration: f.duration === d ? "" : d }))}
              style={{
                background: form.duration === d ? `${THEME.accent}22` : "transparent",
                color: form.duration === d ? THEME.accent : THEME.textDim,
                border: `1px solid ${form.duration === d ? THEME.accent + "80" : THEME.border}`,
                borderRadius: 20, padding: "3px 12px", fontSize: 11, fontFamily: "inherit", fontWeight: 600, cursor: "pointer",
              }}
            >{d}</button>
          ))}
          <input
            value={DURATION_OPTIONS.includes(form.duration) ? "" : (form.duration || "")}
            onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value }))}
            placeholder="2 h 30 min"
            style={{ ...inputStyle(), width: 110, padding: "3px 10px", fontSize: 11, borderColor: durationOk ? undefined : STATUS.todo.color }}
          />
        </div>
        {!durationOk && (
          <span style={{ fontSize: 10, color: STATUS.todo.color }}>Use the format <b>2 h 30 min</b> (hours or minutes — at least one).</span>
        )}
      </div>

      <div style={{ display: "flex", gap: 12 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 5, flex: 1 }}>
          <label style={labelStyle}>DUE DATE <span style={{ color: THEME.textFaint, fontWeight: 400 }}>(Planner)</span></label>
          <div style={{ display: "flex", gap: 8 }}>
            <input type="date" value={form.dueDate || ""} onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))} style={{ ...inputStyle(), colorScheme: "dark", flex: 1 }} />
            {form.dueDate && (
              <button onClick={() => setForm((f) => ({ ...f, dueDate: "", time: "" }))} style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, padding: "0 12px", fontSize: 12, fontFamily: "inherit", cursor: "pointer" }}>Clear</button>
            )}
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 5, width: 130 }}>
          <label style={labelStyle}>TIME <span style={{ color: THEME.textFaint, fontWeight: 400 }}>(optional)</span></label>
          <input type="time" value={form.time || ""} onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))} style={{ ...inputStyle(), colorScheme: "dark" }} />
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <label style={labelStyle}>STATUS</label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {Object.keys(STATUS).map((s) => (
            <button
              key={s}
              onClick={() => setForm((f) => ({ ...f, status: s }))}
              style={{
                background: form.status === s ? STATUS[s].bg : "transparent",
                color: STATUS[s].color, border: `1px solid ${STATUS[s].color}${form.status === s ? "80" : "30"}`,
                borderRadius: 20, padding: "3px 12px", fontSize: 11, fontFamily: "inherit", fontWeight: 600, cursor: "pointer",
              }}
            >
              {STATUS[s].label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <label style={labelStyle}>MOVE TO SECTION</label>
        <select
          value={`${form._targetCompany || item.company}||${form._targetSection || item.sectionId}`}
          onChange={(e) => {
            const [c, s] = e.target.value.split("||");
            setForm((f) => ({ ...f, _targetCompany: c, _targetSection: s }));
          }}
          style={{ ...inputStyle(), cursor: "pointer" }}
        >
          {allSections.map((sec) => (
            <option key={sec.companyKey + sec.sectionId} value={`${sec.companyKey}||${sec.sectionId}`}>
              {sec.label}
            </option>
          ))}
        </select>
      </div>

      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 4 }}>
        <button onClick={onClose} style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, padding: "7px 18px", fontSize: 13, fontFamily: "inherit", cursor: "pointer" }}>Cancel</button>
        <button onClick={() => durationOk && onSave(form)} disabled={!durationOk} style={{ background: `${accentColor}20`, border: `1px solid ${accentColor}60`, borderRadius: 8, color: accentColor, padding: "7px 18px", fontSize: 13, fontFamily: "inherit", fontWeight: 700, cursor: durationOk ? "pointer" : "not-allowed", opacity: durationOk ? 1 : 0.5 }}>Save</button>
      </div>
    </Modal>
  );
}
