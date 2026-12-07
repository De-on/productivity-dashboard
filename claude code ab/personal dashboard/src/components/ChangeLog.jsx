import { useNow } from "./ui/ui.jsx";
import { LOG_TYPES, relativeTime } from "../lib/changelog.js";
import { THEME, CAT } from "../constants.js";

export default function ChangeLog({ changelog, onClear, onDelete, onUndo, onRedo, canUndo, canRedo }) {
  const now = useNow(30000);
  const navBtn = (on) => ({ background: on ? `${THEME.accent}1e` : "transparent", border: `1px solid ${on ? THEME.accent + "66" : THEME.border}`, borderRadius: 8, color: on ? THEME.accent : THEME.textFaint, padding: "5px 12px", fontSize: 11, fontWeight: 700, fontFamily: "inherit", cursor: on ? "pointer" : "not-allowed", touchAction: "manipulation" });

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.accent, letterSpacing: "0.12em" }}>
          {CAT.paw} ACTIVITY · {changelog.length} ENTRIES
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          {onUndo && <button onClick={() => canUndo && onUndo()} disabled={!canUndo} style={navBtn(canUndo)}>↩️ Undo</button>}
          {onRedo && <button onClick={() => canRedo && onRedo()} disabled={!canRedo} style={navBtn(canRedo)}>↪️ Redo</button>}
          {changelog.length > 0 && (
            <button
              onClick={() => { if (confirm("Clear the entire change log?")) onClear(); }}
              style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, padding: "5px 12px", fontSize: 11, fontFamily: "inherit", cursor: "pointer" }}
            >
              Clear log
            </button>
          )}
        </div>
      </div>

      {changelog.length === 0 ? (
        <div style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 14, padding: 40, textAlign: "center", color: THEME.textFaint }}>
          <div style={{ fontSize: 32, marginBottom: 8 }}>{CAT.nap}</div>
          no activity yet — the cat is still snoozing
        </div>
      ) : (
        <div style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 14, overflow: "hidden" }}>
          {changelog.map((e) => {
            const t = LOG_TYPES[e.type] || { label: e.type, color: THEME.textDim, icon: "•" };
            return (
              <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 16px", borderBottom: `1px solid ${THEME.bg}` }}>
                <span style={{ fontSize: 14 }}>{t.icon}</span>
                <span style={{ color: t.color, fontSize: 10, fontWeight: 700, width: 72, flexShrink: 0, letterSpacing: "0.04em" }}>{t.label.toUpperCase()}</span>
                <span style={{ flex: 1, color: THEME.text, fontSize: 13 }}>{e.summary}</span>
                <span style={{ color: THEME.textFaint, fontSize: 11, flexShrink: 0 }}>{relativeTime(e.ts, now)}</span>
                {onDelete && (
                  <button
                    onClick={() => onDelete(e.id)}
                    title="Delete this entry"
                    aria-label="Delete this entry"
                    style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 14, lineHeight: 1, padding: "0 2px", flexShrink: 0 }}
                    onMouseEnter={(ev) => (ev.currentTarget.style.color = THEME.accent)}
                    onMouseLeave={(ev) => (ev.currentTarget.style.color = THEME.textFaint)}
                  >
                    ✕
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
