import { useState, useEffect } from "react";
import { THEME } from "../../constants.js";

// Tiny event-based toast bus — call toast(msg) from anywhere; <Toaster/> (mounted
// once in App) renders them. Supports an optional action button (e.g. Undo).
const listeners = new Set();
let seq = 0;
export function toast(message, { type = "ok", duration = 4000, action } = {}) {
  const t = { id: ++seq, message, type, duration, action };
  listeners.forEach((l) => l(t));
  return t.id;
}

export function Toaster() {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const add = (t) => {
      setItems((x) => [...x, t]);
      if (t.duration) setTimeout(() => setItems((x) => x.filter((i) => i.id !== t.id)), t.duration);
    };
    listeners.add(add);
    return () => listeners.delete(add);
  }, []);
  const dismiss = (id) => setItems((x) => x.filter((i) => i.id !== id));

  const color = (type) => (type === "error" ? THEME.accentDeep : type === "warn" ? THEME.accent2 : "#7BC96F");
  return (
    <div style={{ position: "fixed", left: 0, right: 0, bottom: 20, zIndex: 400, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, pointerEvents: "none", padding: "0 16px" }}>
      {items.map((t) => (
        <div key={t.id} style={{
          pointerEvents: "auto", background: THEME.surface, border: `1px solid ${color(t.type)}66`,
          borderLeft: `4px solid ${color(t.type)}`, borderRadius: 12, padding: "12px 14px", maxWidth: "min(440px, 94vw)",
          boxShadow: "0 8px 28px rgba(0,0,0,0.4)", display: "flex", alignItems: "center", gap: 12, fontSize: 13, color: THEME.text,
          fontFamily: "inherit", animation: "none",
        }}>
          <span style={{ flex: 1, lineHeight: 1.4 }}>{t.message}</span>
          {t.action && (
            <button onClick={() => { t.action.onClick(); dismiss(t.id); }} style={{ background: `${color(t.type)}22`, border: `1px solid ${color(t.type)}`, borderRadius: 8, color: color(t.type), fontSize: 12, fontWeight: 700, fontFamily: "inherit", padding: "6px 12px", cursor: "pointer", whiteSpace: "nowrap" }}>{t.action.label}</button>
          )}
          <button onClick={() => dismiss(t.id)} title="Dismiss" style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 15, lineHeight: 1 }}>✕</button>
        </div>
      ))}
    </div>
  );
}
