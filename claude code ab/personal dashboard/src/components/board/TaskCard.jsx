import { useState } from "react";
import StatusPill from "../StatusPill.jsx";
import { DragHandle } from "../ui/ui.jsx";
import MarkdownNote, { checklistProgress } from "../ui/Markdown.jsx";
import { THEME } from "../../constants.js";

// Shared task card used by both the grouped list and the kanban columns.
//  - dragProps: spread onto the outer div (draggable / onDragStart / onDragOver / onDrop)
//  - showHandle: render the drag grip (list view yes, columns optional)
//  - sectionLabel: small context label (used in columns where sections are flattened)
export default function TaskCard({
  item, accentColor, onCycle, onEdit, onDelete,
  dragProps = {}, showHandle = true, sectionLabel,
}) {
  const done = item.status === "done";
  const [confirming, setConfirming] = useState(false);
  const prog = checklistProgress(item.note);
  const hasNote = item.note && item.note.trim();

  return (
    <div
      {...dragProps}
      style={{
        background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 12,
        padding: "11px 13px", display: "flex", flexDirection: "column", gap: 6,
        opacity: done ? 0.5 : 1, transition: "opacity 0.2s", cursor: "default",
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
        {showHandle && <div style={{ paddingTop: 2 }}><DragHandle /></div>}
        <StatusPill status={item.status} onClick={onCycle} />
        <div style={{ flex: 1, fontSize: 13, color: done ? THEME.textFaint : THEME.text, lineHeight: 1.45, textDecoration: done ? "line-through" : "none" }}>
          {item.task}
        </div>
        <div style={{ display: "flex", gap: 4, flexShrink: 0, alignItems: "center" }}>
          {prog.total > 0 && <span title={`${prog.done}/${prog.total} checklist done`} style={{ fontSize: 10, fontWeight: 700, color: prog.done === prog.total ? "#7BC96F" : accentColor, border: `1px solid ${(prog.done === prog.total ? "#7BC96F" : accentColor)}55`, borderRadius: 6, padding: "1px 5px" }}>☑ {prog.done}/{prog.total}</span>}
          {confirming ? (
            <>
              <button onClick={() => { onDelete(); setConfirming(false); }} title="Confirm delete" style={{ ...iconBtn, color: THEME.accentDeep, fontSize: 12, fontWeight: 700 }}>Delete?</button>
              <button onClick={() => setConfirming(false)} title="Cancel" style={iconBtn}>✕</button>
            </>
          ) : (
            <>
              <button onClick={onEdit} style={iconBtn}>✏️</button>
              <button onClick={() => setConfirming(true)} style={iconBtn}>🗑️</button>
            </>
          )}
        </div>
      </div>

      {(item.duration || sectionLabel) && (
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", paddingLeft: showHandle ? 26 : 0 }}>
          {sectionLabel && <span style={{ fontSize: 10, color: accentColor, opacity: 0.7, letterSpacing: "0.04em" }}>🐾 {sectionLabel}</span>}
          {item.duration && <span style={{ fontSize: 11, color: THEME.textDim }}>⏱ {item.duration}</span>}
        </div>
      )}
      {hasNote && (
        <div style={{ paddingLeft: showHandle ? 26 : 0 }}>
          <MarkdownNote text={item.note} accent={accentColor} size={11.5} max={6} />
        </div>
      )}
    </div>
  );
}

const iconBtn = {
  background: "none", border: "none", color: THEME.borderLit,
  cursor: "pointer", fontSize: 13, padding: 2,
};
