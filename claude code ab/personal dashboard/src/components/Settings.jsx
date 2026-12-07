import { THEME, CAT, STAGES, DEFAULT_BOARD_COLUMNS, DEFAULT_BOARD_PANEL, DEFAULT_BOARD_COLUMN_BODY, splitColor, joinColor } from "../constants.js";
import { requestNotify, pushNote, notifyState } from "../lib/notify.js";

// Colour customisation. Company colours live in data[key].color; board colours
// live in settings (boardPanel + boardColumns keyed by stage.key + boardColumnBody).
export default function Settings({ data, settings, onCompanyColor, onStageColor, onPanelColor, onColumnBody, onReset, onSetTheme, notifyEnabled, onSetNotify }) {
  const companies = Object.entries(data);
  const boardColumns = settings.boardColumns || DEFAULT_BOARD_COLUMNS;
  const boardPanel = settings.boardPanel || DEFAULT_BOARD_PANEL;
  const boardColumnBody = settings.boardColumnBody || DEFAULT_BOARD_COLUMN_BODY;
  const theme = settings.theme || "dark";

  async function toggleNotify() {
    if (notifyEnabled) { onSetNotify(false); return; }
    const res = await requestNotify();
    if (res === "granted") { onSetNotify(true); pushNote("nyaa~ notifs on! 🐾", "i gotchu bestie — i'll boop you about food, water & lil money things 💛"); }
    else if (res === "denied") alert("notifs are blocked in your browser/phone settings 🥺 flip them on for this site then try again!");
    else alert("aw, notifs aren't supported on this device 🐱");
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      {/* Notifications */}
      {onSetNotify && (
        <Group title="Notifications" hint="lil neko nudges (food, water, monthly statement) while the app is open 🐾">
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <button onClick={toggleNotify} style={{ background: notifyEnabled ? `${THEME.accent}22` : "transparent", border: `1px solid ${notifyEnabled ? THEME.accent : THEME.border}`, borderRadius: 10, color: notifyEnabled ? THEME.accent : THEME.textDim, padding: "10px 16px", fontSize: 13, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", touchAction: "manipulation" }}>
              {notifyEnabled ? "🔔 Notifs ON" : "🔕 Wake up my neko"}
            </button>
            {notifyEnabled && <button onClick={() => pushNote("boop! 🐱", "yep i'm awake n watching over u bestie 💛")} style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 10, color: THEME.textDim, padding: "10px 14px", fontSize: 12, fontFamily: "inherit", cursor: "pointer" }}>Send test</button>}
            <span style={{ fontSize: 10, color: THEME.textFaint }}>{notifyState() === "denied" ? "blocked in browser settings" : ""}</span>
          </div>
        </Group>
      )}

      {/* Appearance */}
      <Group title="Appearance" hint="light / dark applies across the whole app">
        <div style={{ display: "flex", gap: 8 }}>
          {[{ k: "dark", label: "🌙 Dark" }, { k: "light", label: "☀️ Light" }].map((opt) => (
            <button
              key={opt.k}
              onClick={() => onSetTheme(opt.k)}
              style={{
                flex: 1, background: theme === opt.k ? `${THEME.accent}22` : "transparent",
                border: `1px solid ${theme === opt.k ? THEME.accent : THEME.border}`, borderRadius: 10,
                color: theme === opt.k ? THEME.accent : THEME.textDim, fontSize: 13, fontWeight: 700,
                fontFamily: "inherit", padding: "11px 0", cursor: "pointer", touchAction: "manipulation",
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </Group>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.accent, letterSpacing: "0.12em" }}>
          {CAT.paw} COLOURS
        </div>
        <button
          onClick={() => { if (confirm("Reset all board colours to defaults? (company colours are left as-is)")) onReset(); }}
          style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, padding: "5px 12px", fontSize: 11, fontFamily: "inherit", cursor: "pointer" }}
        >
          Reset board colours
        </button>
      </div>

      {/* Companies */}
      <Group title="Companies" hint="used for tabs, dots and progress bars">
        {companies.map(([key, c]) => (
          <Swatch key={key} label={c.label} value={c.color} onChange={(v) => onCompanyColor(key, v)} />
        ))}
      </Group>

      {/* Board columns */}
      <Group title="Board columns" hint="the Kanban column headers — drag opacity for a glassy look">
        {STAGES.map((st) => (
          <Swatch
            key={st.key}
            label={st.label}
            value={boardColumns[st.key] || st.header}
            opacity
            onChange={(v) => onStageColor(st.key, v)}
          />
        ))}
      </Group>

      {/* Board surfaces */}
      <Group title="Board surfaces" hint="panel + column body — go black @ low opacity for a futuristic see-through board 🛸">
        <Swatch label="Board panel" value={boardPanel} opacity onChange={onPanelColor} />
        {onColumnBody && <Swatch label="Column body" value={boardColumnBody} opacity onChange={onColumnBody} />}
      </Group>
    </div>
  );
}

function Group({ title, hint, children }) {
  return (
    <div style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 14, padding: 16 }}>
      <div style={{ marginBottom: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: THEME.text }}>{title}</div>
        {hint && <div style={{ fontSize: 11, color: THEME.textFaint }}>{hint}</div>}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 10 }}>
        {children}
      </div>
    </div>
  );
}

function Swatch({ label, value, onChange, opacity = false }) {
  const { hex, alpha } = splitColor(value);
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 10, background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "8px 10px", cursor: "pointer" }}>
      {/* checkerboard so transparency reads visually behind the swatch */}
      <span style={{ position: "relative", width: 30, height: 30, flexShrink: 0, borderRadius: 8, overflow: "hidden", backgroundImage: "linear-gradient(45deg,#888 25%,transparent 25%),linear-gradient(-45deg,#888 25%,transparent 25%),linear-gradient(45deg,transparent 75%,#888 75%),linear-gradient(-45deg,transparent 75%,#888 75%)", backgroundSize: "8px 8px", backgroundPosition: "0 0,0 4px,4px -4px,-4px 0" }}>
        <span style={{ position: "absolute", inset: 0, background: value || "#000000" }} />
        <input
          type="color"
          value={hex}
          onChange={(e) => onChange(opacity ? joinColor(e.target.value, alpha) : e.target.value)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: "none", background: "transparent", padding: 0, opacity: 0, cursor: "pointer" }}
        />
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", fontSize: 12, color: THEME.text, fontWeight: 600 }}>{label}</span>
        <input
          value={value || ""}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          style={{ width: "100%", boxSizing: "border-box", background: "transparent", border: "none", color: THEME.textDim, fontSize: 11, fontFamily: "inherit", padding: 0, outline: "none" }}
        />
        {opacity && (
          <span style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 3 }}>
            <input
              type="range" min="0" max="100" value={alpha}
              onChange={(e) => onChange(joinColor(hex, Number(e.target.value)))}
              style={{ flex: 1, accentColor: THEME.accent, height: 4, cursor: "pointer" }}
            />
            <span style={{ fontSize: 10, color: THEME.textFaint, fontVariantNumeric: "tabular-nums", width: 30, textAlign: "right" }}>{alpha}%</span>
          </span>
        )}
      </span>
    </label>
  );
}
