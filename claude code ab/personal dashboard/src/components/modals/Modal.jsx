import { THEME } from "../../constants.js";

export default function Modal({ title, onClose, children, accentColor = THEME.accent }) {
  return (
    <div
      style={{
        position: "fixed", inset: 0, background: "rgba(0,0,0,0.78)", zIndex: 200,
        display: "flex", alignItems: "center", justifyContent: "center", padding: 20,
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: THEME.surface, border: `1px solid ${accentColor}40`, borderRadius: 16,
          padding: 24, width: "100%", maxWidth: "min(480px, 94vw)", maxHeight: "90vh", overflowY: "auto",
          display: "flex", flexDirection: "column", gap: 16, boxShadow: `0 0 40px ${accentColor}20`,
        }}
      >
        <div style={{ fontWeight: 700, fontSize: 15, color: THEME.text }}>{title}</div>
        {children}
      </div>
    </div>
  );
}
