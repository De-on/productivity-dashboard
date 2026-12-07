import { useState } from "react";
import Modal from "./Modal.jsx";
import { inputStyle } from "../ui/ui.jsx";
import { THEME } from "../../constants.js";

export default function EditSectionModal({ section, companyColor, allCompanies, onSave, onClose }) {
  const [title, setTitle] = useState(section.title);
  const [targetCompany, setTargetCompany] = useState(section.companyKey);

  const labelStyle = { fontSize: 11, color: THEME.textDim, fontWeight: 600, letterSpacing: "0.05em" };

  return (
    <Modal title="Edit Category" onClose={onClose} accentColor={companyColor}>
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <label style={labelStyle}>CATEGORY NAME</label>
        <input value={title} onChange={(e) => setTitle(e.target.value)} style={inputStyle()} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
        <label style={labelStyle}>MOVE TO COMPANY</label>
        <select value={targetCompany} onChange={(e) => setTargetCompany(e.target.value)} style={{ ...inputStyle(), cursor: "pointer" }}>
          {allCompanies.map(([key, c]) => (
            <option key={key} value={key}>{c.label}</option>
          ))}
        </select>
      </div>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <button onClick={onClose} style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, padding: "7px 18px", fontSize: 13, fontFamily: "inherit", cursor: "pointer" }}>Cancel</button>
        <button onClick={() => onSave({ title, targetCompany })} style={{ background: `${companyColor}20`, border: `1px solid ${companyColor}60`, borderRadius: 8, color: companyColor, padding: "7px 18px", fontSize: 13, fontFamily: "inherit", fontWeight: 700, cursor: "pointer" }}>Save</button>
      </div>
    </Modal>
  );
}
