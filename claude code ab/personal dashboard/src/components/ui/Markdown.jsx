import { THEME } from "../../constants.js";

// Minimal, dependency-free markdown for task notes. Supports:
//   - [ ] / - [x]  → interactive checkboxes      • / -  → bullets
//   **bold**       → bold                         blank line → spacing
// checklistProgress() + toggleChecklistLine() let callers show progress + persist ticks.

const CB = /^(\s*)[-*]\s*\[( |x|X)\]\s*(.*)$/;

export function checklistProgress(text) {
  let total = 0, done = 0;
  for (const l of String(text || "").split(/\r?\n/)) {
    const m = l.match(CB);
    if (m) { total++; if (m[2].toLowerCase() === "x") done++; }
  }
  return { total, done };
}

// Flip the checkbox on a given line index; returns the new note text.
export function toggleChecklistLine(text, lineIndex) {
  const lines = String(text || "").split(/\r?\n/);
  if (lines[lineIndex] == null) return text;
  lines[lineIndex] = lines[lineIndex].replace(/^(\s*[-*]\s*\[)( |x|X)(\])/, (m, a, c, b) => a + (c.toLowerCase() === "x" ? " " : "x") + b);
  return lines.join("\n");
}

function inline(s) {
  return String(s).split(/(\*\*[^*]+\*\*)/g).map((p, i) =>
    p.startsWith("**") && p.endsWith("**") ? <b key={i}>{p.slice(2, -2)}</b> : <span key={i}>{p}</span>);
}

export default function MarkdownNote({ text, onToggle, accent = THEME.accent, size = 12, max }) {
  let lines = String(text || "").split(/\r?\n/);
  let clipped = 0;
  if (max && lines.length > max) { clipped = lines.length - max; lines = lines.slice(0, max); }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: size, color: THEME.textDim, lineHeight: 1.5 }}>
      {lines.map((l, i) => {
        const cb = l.match(CB);
        if (cb) {
          const checked = cb[2].toLowerCase() === "x";
          return (
            <div key={i} onClick={onToggle ? (e) => { e.stopPropagation(); onToggle(i); } : undefined}
              style={{ display: "flex", gap: 7, alignItems: "flex-start", cursor: onToggle ? "pointer" : "default", padding: "1px 0" }}>
              <span style={{ width: 15, height: 15, flexShrink: 0, borderRadius: 4, border: `1.5px solid ${checked ? accent : THEME.borderLit}`, background: checked ? accent : "transparent", color: "#fff", fontSize: 11, lineHeight: "13px", textAlign: "center", marginTop: 1 }}>{checked ? "✓" : ""}</span>
              <span style={{ color: checked ? THEME.textFaint : THEME.text, textDecoration: checked ? "line-through" : "none" }}>{inline(cb[3])}</span>
            </div>
          );
        }
        const bullet = l.match(/^(\s*)[-*]\s+(.*)$/);
        if (bullet) return <div key={i} style={{ display: "flex", gap: 6, paddingLeft: 2 }}><span style={{ color: accent }}>•</span><span style={{ color: THEME.text }}>{inline(bullet[2])}</span></div>;
        if (!l.trim()) return <div key={i} style={{ height: 4 }} />;
        return <div key={i} style={{ color: THEME.text }}>{inline(l)}</div>;
      })}
      {clipped > 0 && <div style={{ fontSize: size - 1, color: THEME.textFaint }}>+{clipped} more…</div>}
    </div>
  );
}
