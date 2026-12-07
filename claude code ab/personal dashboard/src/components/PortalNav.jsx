import { THEME, PORTALS } from "../constants.js";

// Sub-navigation shown INSIDE a portal. Lists only that portal's tabs plus a
// single "Home" button (the only cross-portal exit). Themed with the portal's
// accent so each section feels distinct.
export default function PortalNav({ portalKey, view, setView, goHome, accent }) {
  const portal = PORTALS[portalKey];
  if (!portal) return null;
  return (
    <div style={{ margin: "16px 0", display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <button
          onClick={goHome}
          title="Back to Home"
          style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "7px 14px", fontSize: 12, fontFamily: "inherit", fontWeight: 700, color: THEME.textDim, cursor: "pointer", display: "flex", alignItems: "center", gap: 6, touchAction: "manipulation" }}
        >
          🏠 Home
        </button>
      </div>

      {portal.groups ? (
        // grouped layout: small cluster label + that group's chips on one row
        <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
          {portal.groups.map((g) => {
            const tabs = g.keys.map((k) => portal.tabs.find((t) => t.key === k)).filter(Boolean);
            return (
              <div key={g.label} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 9.5, fontWeight: 800, color: THEME.textFaint, letterSpacing: "0.14em", width: 60, flexShrink: 0 }}>{g.label.toUpperCase()}</span>
                {tabs.map((t) => <TabChip key={t.key} t={t} active={view === t.key} accent={accent} onClick={() => setView(t.key)} />)}
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {portal.tabs.map((t) => <TabChip key={t.key} t={t} active={view === t.key} accent={accent} onClick={() => setView(t.key)} />)}
        </div>
      )}
    </div>
  );
}

function TabChip({ t, active, accent, onClick }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: active ? `${accent}1e` : "transparent",
        border: `1px solid ${active ? accent : THEME.border}`,
        borderRadius: 10, padding: "7px 14px", fontSize: 12, fontFamily: "inherit",
        fontWeight: 700, color: active ? accent : THEME.textDim,
        cursor: "pointer", letterSpacing: "0.04em", transition: "all 0.15s",
        display: "flex", alignItems: "center", gap: 6, touchAction: "manipulation",
      }}
    >
      <span>{t.icon}</span> {t.label.toUpperCase()}
    </button>
  );
}
