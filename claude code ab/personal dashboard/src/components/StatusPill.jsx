import { STATUS } from "../constants.js";

export default function StatusPill({ status, onClick }) {
  const s = STATUS[status];
  return (
    <button
      onClick={onClick}
      title="Click to cycle status"
      style={{
        background: s.bg, color: s.color, border: `1px solid ${s.color}40`,
        borderRadius: 20, padding: "2px 10px", fontSize: 11, fontFamily: "inherit",
        fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap",
        transition: "all 0.15s", letterSpacing: "0.03em",
      }}
    >
      {s.label}
    </button>
  );
}
