import { STATUS } from "../constants.js";

export default function StatsBar({ counts }) {
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      {Object.entries(counts).map(([s, n]) => (
        <div
          key={s}
          style={{
            background: STATUS[s].bg, border: `1px solid ${STATUS[s].color}25`, borderRadius: 10,
            padding: "7px 14px", display: "flex", gap: 8, alignItems: "center",
          }}
        >
          <span style={{ fontSize: 17, fontWeight: 700, color: STATUS[s].color }}>{n}</span>
          <span style={{ fontSize: 10, color: STATUS[s].color, opacity: 0.8 }}>{STATUS[s].label.toUpperCase()}</span>
        </div>
      ))}
    </div>
  );
}
