import { useNow, useIsMobile } from "./ui/ui.jsx";
import { clearPasscode } from "../lib/cloudStore.js";
import { THEME, CAT, STATUS } from "../constants.js";

const SAVE_TEXT = {
  saving: "syncing…",
  saved: `${CAT.paw} synced`,
  error: "sync failed",
  idle: CAT.paw,
};
const SAVE_COLOR = {
  saving: STATUS.wip.color,
  saved: STATUS.done.color,
  error: STATUS.todo.color,
  idle: THEME.borderLit,
};

export default function Header({ accentColor, saveStatus, onRefresh, calStatus = "idle", onLock, title = "Spuds Portal", section = "PORTAL", travelMode = false, onToggleTravel }) {
  const now = useNow();
  const isMobile = useIsMobile();
  const timeStr = now.toLocaleTimeString("en-SG", { hour: "2-digit", minute: "2-digit", second: isMobile ? undefined : "2-digit", hour12: false });
  const dateStr = now.toLocaleDateString("en-SG", isMobile
    ? { weekday: "short", day: "numeric", month: "short" }
    : { weekday: "long", day: "numeric", month: "long", year: "numeric" }).toUpperCase();

  function lock() {
    clearPasscode();
    // App owns auth state — let it drop to the passcode gate. (A hard reload would
    // re-bypass the gate in local preview, where the gate is auto-skipped.)
    if (onLock) onLock();
    else window.location.reload();
  }

  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 4, gap: 12 }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11, color: THEME.textFaint, letterSpacing: "0.1em", marginBottom: 2 }}>
          {CAT.paw} {section} · {dateStr}
        </div>
        <div style={{ fontSize: isMobile ? 18 : 22, fontWeight: 700, color: THEME.text, letterSpacing: "-0.02em", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: isMobile ? 20 : 24 }}>{CAT.mascot}</span> {title}
        </div>
      </div>
      <div style={{ textAlign: "right", flexShrink: 0 }}>
        <div style={{ fontSize: isMobile ? 18 : 22, fontWeight: 700, color: accentColor, letterSpacing: "0.04em", fontVariantNumeric: "tabular-nums" }}>{timeStr}</div>
        {onToggleTravel && (
          <button
            onClick={onToggleTravel}
            role="switch" aria-checked={travelMode}
            title={travelMode ? "Travel mode ON — tap to turn off" : "Turn on travel mode"}
            style={{ margin: "4px 0 4px auto", display: "flex", alignItems: "center", gap: 7, background: travelMode ? "#4EA8DE22" : "transparent", border: `1px solid ${travelMode ? "#4EA8DE" : THEME.border}`, borderRadius: 999, padding: "4px 6px 4px 10px", fontFamily: "inherit", fontSize: 11, fontWeight: 700, color: travelMode ? "#4EA8DE" : THEME.textDim, cursor: "pointer", touchAction: "manipulation" }}
          >
            ✈️ Travel
            <span style={{ width: 28, height: 16, borderRadius: 999, background: travelMode ? "#4EA8DE" : THEME.border, position: "relative", transition: "background 0.2s" }}>
              <span style={{ position: "absolute", top: 2, left: travelMode ? 14 : 2, width: 12, height: 12, borderRadius: "50%", background: "#fff", transition: "left 0.2s" }} />
            </span>
          </button>
        )}
        <div style={{ display: "flex", alignItems: "center", gap: 8, justifyContent: "flex-end" }}>
          <span style={{ fontSize: 10, color: SAVE_COLOR[saveStatus] || SAVE_COLOR.idle, transition: "color 0.3s" }}>
            {SAVE_TEXT[saveStatus] || SAVE_TEXT.idle}
          </span>
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={calStatus === "loading"}
              title={calStatus === "error" ? "Calendar sync failed — tap to retry" : "Refresh (pull Google Calendar)"}
              style={{ background: "transparent", border: "none", color: calStatus === "error" ? STATUS.todo.color : calStatus === "done" ? STATUS.done.color : THEME.textFaint, cursor: calStatus === "loading" ? "wait" : "pointer", fontSize: 13, padding: 0, lineHeight: 1, opacity: calStatus === "loading" ? 0.5 : 1, transition: "color 0.3s" }}
            >🔄</button>
          )}
          <button onClick={lock} title="Lock (sign out)" style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 13, padding: 0, lineHeight: 1 }}>🔒</button>
        </div>
      </div>
    </div>
  );
}
