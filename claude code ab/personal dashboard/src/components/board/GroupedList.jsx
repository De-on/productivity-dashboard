import { useState, useRef } from "react";
import TaskCard from "./TaskCard.jsx";
import { DragHandle, inputStyle } from "../ui/ui.jsx";
import { THEME, CAT } from "../../constants.js";

// Grouped-by-section layout with task + section drag-and-drop and inline add forms.
export default function GroupedList({
  company, sections, accentColor, sortItems,
  cycleStatus, deleteItem, addItem, deleteSection,
  moveTask, moveSection, onEditTask, onEditSection,
  addSection,
}) {
  const dragItem = useRef(null);
  const dragOverItem = useRef(null);
  const dragSection = useRef(null);
  const dragOverSection = useRef(null);

  const [addingTo, setAddingTo] = useState(null); // sectionId
  const [newTask, setNewTask] = useState({ task: "", duration: "", note: "", status: "todo", dueDate: "" });
  const [addingSection, setAddingSection] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState("");

  // ── task drag ──
  function onDropTask() {
    if (!dragItem.current || !dragOverItem.current) return;
    moveTask(dragItem.current, dragOverItem.current);
    dragItem.current = null;
    dragOverItem.current = null;
  }
  // ── section drag ──
  function onDropSection() {
    if (!dragSection.current || !dragOverSection.current) return;
    moveSection(dragSection.current, dragOverSection.current);
    dragSection.current = null;
    dragOverSection.current = null;
  }

  function submitTask(sectionId) {
    if (!newTask.task.trim()) return;
    addItem(company, sectionId, newTask);
    setAddingTo(null);
    setNewTask({ task: "", duration: "", note: "", status: "todo", dueDate: "" });
  }
  function submitSection() {
    if (!newSectionTitle.trim()) return;
    addSection(company, newSectionTitle.trim());
    setAddingSection(false);
    setNewSectionTitle("");
  }

  return (
    <>
      {sections.map((section, secIdx) => (
        <div
          key={section.id}
          style={{ marginBottom: 24 }}
          draggable
          onDragStart={(e) => { dragSection.current = { company, index: secIdx }; e.dataTransfer.effectAllowed = "move"; e.stopPropagation(); }}
          onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); dragOverSection.current = { company, index: secIdx }; }}
          onDrop={(e) => { e.preventDefault(); onDropSection(); }}
        >
          {/* section header */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <DragHandle />
            <span style={{ fontSize: 11, fontWeight: 700, color: accentColor, letterSpacing: "0.12em", opacity: 0.9, flex: 1 }}>
              {CAT.paw} {section.title.toUpperCase()}
            </span>
            <button onClick={() => onEditSection({ companyKey: company, sectionId: section.id, title: section.title })} style={hdrBtn}>✏️</button>
            <button onClick={() => deleteSection(company, section.id)} style={hdrBtn}>🗑️</button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {sortItems(section.items).map((item, idx) => (
              <TaskCard
                key={item.id}
                item={item}
                accentColor={accentColor}
                onCycle={() => cycleStatus(company, section.id, item.id)}
                onEdit={() => onEditTask({ company, sectionId: section.id, itemId: item.id, ...item })}
                onDelete={() => deleteItem(company, section.id, item.id)}
                dragProps={{
                  draggable: true,
                  onDragStart: (e) => { e.stopPropagation(); dragItem.current = { company, sectionId: section.id, index: idx }; e.dataTransfer.effectAllowed = "move"; },
                  onDragOver: (e) => { e.preventDefault(); e.stopPropagation(); dragOverItem.current = { company, sectionId: section.id, index: idx }; },
                  onDrop: (e) => { e.preventDefault(); e.stopPropagation(); onDropTask(); },
                }}
              />
            ))}

            {section.items.length === 0 && (
              <div style={{ color: THEME.textFaint, fontSize: 12, padding: "6px 2px", fontStyle: "italic" }}>
                {CAT.nap} empty — the cat napped through this one
              </div>
            )}

            {/* drop zone at the bottom of the section */}
            <div
              onDragOver={(e) => { e.preventDefault(); dragOverItem.current = { company, sectionId: section.id, index: section.items.length }; }}
              onDrop={(e) => { e.preventDefault(); e.stopPropagation(); onDropTask(); }}
              style={{ height: 8 }}
            />

            {/* add task */}
            {addingTo === section.id ? (
              <div style={{ background: THEME.surface, border: `1px solid ${accentColor}35`, borderRadius: 12, padding: "12px 14px", display: "flex", flexDirection: "column", gap: 8 }}>
                <input placeholder="Task description" value={newTask.task} autoFocus
                  onChange={(e) => setNewTask((f) => ({ ...f, task: e.target.value }))}
                  onKeyDown={(e) => e.key === "Enter" && submitTask(section.id)}
                  style={inputStyle()} />
                <div style={{ display: "flex", gap: 8 }}>
                  <input placeholder="Duration" value={newTask.duration} onChange={(e) => setNewTask((f) => ({ ...f, duration: e.target.value }))} style={{ ...inputStyle(), flex: 1 }} />
                  <input placeholder="Note" value={newTask.note} onChange={(e) => setNewTask((f) => ({ ...f, note: e.target.value }))} style={{ ...inputStyle(), flex: 2 }} />
                </div>
                <input type="date" title="Due date (Planner / Calendar)" value={newTask.dueDate} onChange={(e) => setNewTask((f) => ({ ...f, dueDate: e.target.value }))} style={{ ...inputStyle(), colorScheme: "dark" }} />
                <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
                  <button onClick={() => setAddingTo(null)} style={cancelBtn}>Cancel</button>
                  <button onClick={() => submitTask(section.id)} style={addBtn(accentColor)}>Add</button>
                </div>
              </div>
            ) : (
              <button onClick={() => setAddingTo(section.id)} style={{ background: "transparent", border: `1px dashed ${THEME.border}`, borderRadius: 12, color: THEME.textFaint, padding: "9px", fontSize: 12, fontFamily: "inherit", cursor: "pointer", width: "100%" }}>
                {CAT.paw} add task
              </button>
            )}
          </div>
        </div>
      ))}

      {/* add section */}
      {addingSection ? (
        <div style={{ background: THEME.surface, border: `1px solid ${accentColor}35`, borderRadius: 12, padding: "14px", display: "flex", gap: 8, marginTop: 8 }}>
          <input placeholder="Category name" value={newSectionTitle} autoFocus
            onChange={(e) => setNewSectionTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && submitSection()}
            style={{ ...inputStyle(), flex: 1 }} />
          <button onClick={() => setAddingSection(false)} style={cancelBtn}>✕</button>
          <button onClick={submitSection} style={addBtn(accentColor)}>Add</button>
        </div>
      ) : (
        <button onClick={() => setAddingSection(true)} style={{ background: "transparent", border: `1px dashed ${THEME.border}`, borderRadius: 12, color: THEME.textFaint, padding: "10px", fontSize: 11, fontFamily: "inherit", cursor: "pointer", width: "100%", letterSpacing: "0.05em", marginTop: 4 }}>
          {CAT.paw} add category
        </button>
      )}
    </>
  );
}

const hdrBtn = { background: "none", border: "none", color: THEME.borderLit, cursor: "pointer", fontSize: 12, padding: 2 };
const cancelBtn = { background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, padding: "6px 14px", fontSize: 12, fontFamily: "inherit", cursor: "pointer" };
const addBtn = (c) => ({ background: `${c}20`, border: `1px solid ${c}50`, borderRadius: 8, color: c, padding: "6px 14px", fontSize: 12, fontFamily: "inherit", fontWeight: 700, cursor: "pointer" });
