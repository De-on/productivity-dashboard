import { useState } from "react";
import GroupedList from "./GroupedList.jsx";
import { SORT_OPTIONS, THEME, parseDuration } from "../../constants.js";

export default function BoardView({
  data, activeTab, setActiveTab,
  cycleStatus, deleteItem, addItem, addSection, deleteSection,
  moveTask, moveSection, setTaskStatus, onEditTask, onEditSection,
}) {
  const [sortBy, setSortBy] = useState("manual");

  const co = data[activeTab];
  const accentColor = co.color;

  function sortItems(items) {
    if (sortBy === "status") {
      const order = ["wip", "todo", "blocked", "done"];
      return [...items].sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
    }
    if (sortBy === "duration") {
      return [...items].sort((a, b) => (parseDuration(a.duration) ?? 1e9) - (parseDuration(b.duration) ?? 1e9));
    }
    return items;
  }

  return (
    <>
      {/* tabs + controls */}
      <div style={{ display: "flex", gap: 8, marginBottom: 20, alignItems: "center", flexWrap: "wrap" }}>
        {Object.entries(data).map(([key, val]) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              style={{
                background: active ? `${val.color}18` : "transparent",
                border: `1px solid ${active ? val.color : THEME.border}`,
                borderRadius: 10, padding: "6px 18px", fontSize: 12, fontFamily: "inherit",
                fontWeight: 700, color: active ? val.color : THEME.textDim,
                cursor: "pointer", letterSpacing: "0.05em", transition: "all 0.15s",
              }}
            >
              {val.label.toUpperCase()}
            </button>
          );
        })}

        <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
          <span style={{ fontSize: 10, color: THEME.textFaint, letterSpacing: "0.06em" }}>SORT</span>
          {SORT_OPTIONS.map((o) => (
            <button key={o.value} onClick={() => setSortBy(o.value)} style={pill(sortBy === o.value, accentColor, true)}>{o.label}</button>
          ))}
        </div>
      </div>

      <GroupedList
        company={activeTab}
        sections={co.sections}
        accentColor={accentColor}
        sortItems={sortItems}
        cycleStatus={cycleStatus}
        deleteItem={deleteItem}
        addItem={addItem}
        addSection={addSection}
        deleteSection={deleteSection}
        moveTask={moveTask}
        moveSection={moveSection}
        onEditTask={onEditTask}
        onEditSection={onEditSection}
      />
    </>
  );
}

const pill = (active, accent, small) => ({
  background: active ? `${accent}18` : "transparent",
  border: `1px solid ${active ? accent : THEME.border}`,
  borderRadius: 8, padding: small ? "4px 10px" : "5px 12px",
  fontSize: small ? 10 : 11, fontFamily: "inherit", fontWeight: 600,
  color: active ? accent : THEME.textDim, cursor: "pointer", transition: "all 0.15s",
});
