import { useRef, useState } from "react";
import { STAGES, STATUS_TO_STAGE, BOARD, THEME, CAT, DEFAULT_BOARD_COLUMN_BODY, isTranslucent } from "../constants.js";

// Trello-style board: one column per stage, all tasks across companies.
// Dragging a card to a column sets the mapped status (kept in sync everywhere).
export default function KanbanBoard({ data, settings, isMobile, setTaskStatus, addItem, deleteItem, onEditTask }) {
  const colColor = (stage) => settings?.boardColumns?.[stage.key] || stage.header;
  const panelColor = settings?.boardPanel || BOARD.panel;
  const columnBody = settings?.boardColumnBody || DEFAULT_BOARD_COLUMN_BODY;
  // when the user makes the board see-through, blur what's behind it + add a faint
  // accent edge so it reads as a futuristic glass panel rather than a flat fill.
  const glass = isTranslucent(panelColor) || isTranslucent(columnBody);
  const dragged = useRef(null); // { company, sectionId, itemId }
  const [overCol, setOverCol] = useState(null);
  const [filter, setFilter] = useState("all");
  const [quickAdd, setQuickAdd] = useState(null); // stageKey
  const [quickText, setQuickText] = useState("");

  const companies = Object.entries(data);

  // flatten every task, remembering where it lives
  const flat = companies.flatMap(([cKey, c]) =>
    c.sections.flatMap((s) =>
      s.items.map((it) => ({ ...it, company: cKey, companyLabel: c.label, companyColor: c.color, sectionId: s.id, sectionTitle: s.title }))
    )
  );
  const visible = filter === "all" ? flat : flat.filter((i) => i.company === filter);
  const byStage = Object.fromEntries(STAGES.map((st) => [st.key, visible.filter((i) => STATUS_TO_STAGE[i.status] === st.key)]));

  function onDrop(stage) {
    const d = dragged.current;
    setOverCol(null);
    dragged.current = null;
    if (!d) return;
    setTaskStatus(d.company, d.sectionId, d.itemId, stage.status);
  }

  function submitQuick(stage) {
    const text = quickText.trim();
    if (!text) { setQuickAdd(null); return; }
    // target: filtered company (or first company), its first section
    const cKey = filter === "all" ? companies[0][0] : filter;
    const sectionId = data[cKey].sections[0]?.id;
    if (sectionId) addItem(cKey, sectionId, { task: text, duration: "", note: "", dueDate: "", status: stage.status });
    setQuickText("");
    setQuickAdd(null);
  }

  return (
    <div style={{ background: panelColor, borderRadius: 16, padding: 16, ...(glass ? { backdropFilter: "blur(10px)", WebkitBackdropFilter: "blur(10px)", border: `1px solid ${THEME.accent}40`, boxShadow: `0 8px 32px rgba(0,0,0,0.35), inset 0 1px 0 ${THEME.accent}22` } : {}) }}>
      {/* company filter */}
      <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
        <FilterChip active={filter === "all"} onClick={() => setFilter("all")} color="#fff">All</FilterChip>
        {companies.map(([key, c]) => (
          <FilterChip key={key} active={filter === key} onClick={() => setFilter(key)} color={c.color}>{c.label}</FilterChip>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: isMobile ? `repeat(${STAGES.length}, 78vw)` : `repeat(${STAGES.length}, minmax(0, 1fr))`, gap: 12, alignItems: "start", overflowX: isMobile ? "auto" : "visible", WebkitOverflowScrolling: "touch", scrollSnapType: isMobile ? "x mandatory" : "none" }}>
        {STAGES.map((stage) => {
          const items = byStage[stage.key];
          const isOver = overCol === stage.key;
          return (
            <div
              key={stage.key}
              onDragOver={(e) => { e.preventDefault(); setOverCol(stage.key); }}
              onDragLeave={() => setOverCol((c) => (c === stage.key ? null : c))}
              onDrop={(e) => { e.preventDefault(); onDrop(stage); }}
              style={{ background: columnBody, borderRadius: 12, padding: 8, display: "flex", flexDirection: "column", gap: 8, minHeight: 160, outline: isOver ? `2px solid ${colColor(stage)}` : "none", transition: "outline 0.12s" }}
            >
              {/* coloured header */}
              <div style={{ background: colColor(stage), borderRadius: 8, padding: "8px 12px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                <span style={{ color: BOARD.cardText, fontWeight: 700, fontSize: 14, letterSpacing: "0.01em" }}>{stage.label}</span>
                <span style={{ color: BOARD.cardText, fontWeight: 700, fontSize: 12, opacity: 0.7 }}>{items.length}</span>
              </div>

              {/* cards */}
              {items.map((item) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={(e) => { dragged.current = { company: item.company, sectionId: item.sectionId, itemId: item.id }; e.dataTransfer.effectAllowed = "move"; }}
                  onClick={() => onEditTask({ company: item.company, sectionId: item.sectionId, itemId: item.id, ...item })}
                  style={{ background: BOARD.card, borderRadius: 8, padding: "10px 11px", boxShadow: "0 1px 2px rgba(9,30,66,0.18)", cursor: "pointer", display: "flex", flexDirection: "column", gap: 6 }}
                >
                  <div style={{ display: "flex", alignItems: "flex-start", gap: 6 }}>
                    <span style={{ width: 9, height: 9, borderRadius: 3, background: item.companyColor, marginTop: 4, flexShrink: 0 }} />
                    <span style={{ flex: 1, color: BOARD.cardText, fontSize: 13, lineHeight: 1.4 }}>{item.task}</span>
                    <button
                      onClick={(e) => { e.stopPropagation(); deleteItem(item.company, item.sectionId, item.id); }}
                      title="Delete"
                      style={{ background: "none", border: "none", color: BOARD.cardSub, cursor: "pointer", fontSize: 12, padding: 0, lineHeight: 1 }}
                    >✕</button>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                    <span style={{ fontSize: 10, color: BOARD.cardSub, background: "#f0f1f4", borderRadius: 4, padding: "1px 6px" }}>{item.sectionTitle}</span>
                    {item.dueDate && <span style={{ fontSize: 10, color: BOARD.cardSub }}>🗓️ {item.dueDate}</span>}
                    {item.duration && <span style={{ fontSize: 10, color: BOARD.cardSub }}>⏱ {item.duration}</span>}
                  </div>
                </div>
              ))}

              {items.length === 0 && (
                <div style={{ color: BOARD.cardSub, fontSize: 11, textAlign: "center", padding: "10px 4px", fontStyle: "italic" }}>
                  {CAT.nap} empty
                </div>
              )}

              {/* quick add */}
              {quickAdd === stage.key ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <textarea
                    autoFocus rows={2} value={quickText}
                    placeholder="Card title…"
                    onChange={(e) => setQuickText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submitQuick(stage); } if (e.key === "Escape") setQuickAdd(null); }}
                    style={{ width: "100%", boxSizing: "border-box", border: "none", borderRadius: 8, padding: "8px 10px", fontSize: 13, fontFamily: "inherit", resize: "vertical", boxShadow: "0 1px 2px rgba(9,30,66,0.25)" }}
                  />
                  <div style={{ display: "flex", gap: 6 }}>
                    <button onClick={() => submitQuick(stage)} style={{ background: colColor(stage), border: "none", borderRadius: 6, color: BOARD.cardText, fontWeight: 700, fontSize: 12, padding: "5px 12px", cursor: "pointer", fontFamily: "inherit" }}>Add</button>
                    <button onClick={() => { setQuickAdd(null); setQuickText(""); }} style={{ background: "transparent", border: "none", color: BOARD.cardSub, fontSize: 12, cursor: "pointer", fontFamily: "inherit" }}>✕</button>
                  </div>
                </div>
              ) : (
                <button onClick={() => { setQuickAdd(stage.key); setQuickText(""); }} style={{ background: "transparent", border: "none", color: BOARD.cardSub, fontSize: 12, fontFamily: "inherit", cursor: "pointer", textAlign: "left", padding: "4px 6px", borderRadius: 6 }}>
                  + add card
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function FilterChip({ active, onClick, color, children }) {
  return (
    <button
      onClick={onClick}
      style={{
        background: active ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.18)",
        color: active ? "#1f2d3d" : "#fff",
        border: `1px solid ${active ? color : "rgba(255,255,255,0.35)"}`,
        borderRadius: 16, padding: "4px 14px", fontSize: 12, fontWeight: 700,
        fontFamily: "inherit", cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
      }}
    >
      <span style={{ width: 8, height: 8, borderRadius: "50%", background: color }} />
      {children}
    </button>
  );
}
