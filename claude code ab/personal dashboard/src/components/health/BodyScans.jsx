import { useState } from "react";
import { THEME, HEALTH } from "../../constants.js";
import { NumberInput } from "../ui/ui.jsx";
import { num, cleanText } from "../../lib/validate.js";
import { saveFile, getPhotoURL, deletePhoto } from "../../lib/photoStore.js";
import { toast } from "../ui/Toaster.jsx";
import { sortScans, scanFor, leanMass, bmrFor, BASELINE_FACTOR, scanRange } from "../../lib/bodyComp.js";

// 🧬 Body scans: upload the scan (photo / PDF, kept on this device), key in the
// numbers, review + confirm. Each scan can apply from any date, and past logs
// in its date range can be recalculated with it.
const uid = () => `scan-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
const pretty = (k) => (k && k > "0000-01-02" && k < "9999" ? new Date(k + "T00:00:00").toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" }) : null);

const FIELDS = [
  { key: "weight",     label: "WEIGHT",            unit: "kg",   min: 25, max: 400, req: true },
  { key: "bodyFatPct", label: "BODY FAT",          unit: "%",    min: 2,  max: 75,  req: true },
  { key: "smm",        label: "SKELETAL MUSCLE",   unit: "kg",   min: 5,  max: 150 },
  { key: "ffm",        label: "FAT-FREE MASS",     unit: "kg",   min: 10, max: 300 },
  { key: "bmr",        label: "BMR (if printed)",  unit: "kcal", min: 600, max: 5000 },
  { key: "visceral",   label: "VISCERAL FAT LVL",  unit: "",     min: 1,  max: 30 },
];

export default function BodyScans({ scans = [], profile, todayKey, isMobile, accent, onSave, onDelete, onRecalc }) {
  const [adding, setAdding] = useState(null); // null | {} (new) | scan (edit)
  const list = sortScans(scans).reverse();
  const current = scanFor(scans, todayKey);
  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 18, padding: isMobile ? 16 : 20 };

  return (
    <div style={{ ...card, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 16, fontWeight: 800, color: accent }}>🧬 Body composition scans</div>
        <button onClick={() => setAdding({})} style={{ background: `${accent}1e`, border: `1px solid ${accent}66`, borderRadius: 10, color: accent, fontSize: 12, fontWeight: 800, fontFamily: "inherit", padding: "8px 12px", cursor: "pointer", touchAction: "manipulation" }}>＋ Add scan</button>
      </div>
      {list.length === 0 ? (
        <div style={{ fontSize: 13, color: THEME.textDim, lineHeight: 1.6 }}>
          No scans yet. Add your body composition analysis (a photo, a PDF, or just type the numbers). Your calories, protein, workout burn and daily activity plan will all be based on it.
        </div>
      ) : list.map((s) => {
        const r = scanRange(scans, s);
        const isCur = current?.id === s.id;
        return (
          <div key={s.id} style={{ border: `1px solid ${isCur ? accent : THEME.border}`, borderRadius: 14, padding: 12, background: THEME.surfaceAlt, display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={{ fontSize: 14, fontWeight: 800 }}>Scan · {pretty(s.date)} {isCur && <span style={{ fontSize: 10, color: accent, border: `1px solid ${accent}`, borderRadius: 6, padding: "1px 6px", marginLeft: 4 }}>IN USE</span>}</div>
              <div style={{ display: "flex", gap: 10 }}>
                {s.fileId && <button onClick={() => openFile(s.fileId)} style={link(accent)}>📎 view file</button>}
                <button onClick={() => setAdding(s)} style={link(accent)}>edit</button>
              </div>
            </div>
            <div style={{ fontSize: 12.5, color: THEME.text }}>
              {s.weight} kg · {s.bodyFatPct}% fat{s.smm ? ` · ${s.smm} kg muscle` : ""} · lean {Math.round(leanMass(s) * 10) / 10} kg · BMR {bmrFor(s)?.bmr}
            </div>
            {s.notes && <div style={{ fontSize: 12, color: THEME.textDim, fontStyle: "italic", whiteSpace: "pre-wrap" }}>📝 {s.notes}</div>}
            <div style={{ fontSize: 11, color: THEME.textFaint }}>
              Used for {pretty(r.from) ? `${pretty(r.from)}` : "all earlier days"} → {pretty(r.to) || "today onwards"}
            </div>
            <button
              onClick={() => { const res = onRecalc(s); toast(`🧮 Recalculated ${res.workouts} workout${res.workouts === 1 ? "" : "s"} and ${res.days} day${res.days === 1 ? "" : "s"} of targets with this scan`, { type: "success", duration: 5000 }); }}
              style={{ alignSelf: "flex-start", background: "transparent", border: `1px dashed ${accent}88`, borderRadius: 9, color: accent, fontSize: 11.5, fontWeight: 700, fontFamily: "inherit", padding: "6px 10px", cursor: "pointer" }}
            >🧮 Recalculate past logs in this range</button>
          </div>
        );
      })}

      {adding && (
        <ScanModal
          scan={adding} todayKey={todayKey} accent={accent} profile={profile}
          onClose={() => setAdding(null)}
          onSave={(s) => { onSave(s); setAdding(null); toast("🧬 Scan saved. Targets updated.", { type: "success" }); }}
          onDelete={adding.id ? () => { if (adding.fileId) deletePhoto(adding.fileId).catch(() => {}); onDelete(adding.id); setAdding(null); } : null}
        />
      )}
    </div>
  );
}

async function openFile(id) {
  const url = await getPhotoURL(id);
  if (url) window.open(url, "_blank");
  else toast("That file isn't on this device (files stay on the phone/laptop they were added on).");
}

// Two steps: 1) file + numbers  2) review & confirm
function ScanModal({ scan, todayKey, accent, profile, onClose, onSave, onDelete }) {
  const [step, setStep] = useState(1);
  const [date, setDate] = useState(scan.date || todayKey);
  const [appliesFrom, setAppliesFrom] = useState(scan.appliesFrom || scan.date || todayKey);
  const [fromTouched, setFromTouched] = useState(!!scan.appliesFrom && scan.appliesFrom !== scan.date);
  const [vals, setVals] = useState(() => Object.fromEntries(FIELDS.map((f) => [f.key, scan[f.key] != null ? String(scan[f.key]) : ""])));
  const [fileId, setFileId] = useState(scan.fileId || null);
  const [fileName, setFileName] = useState(scan.fileName || "");
  const [notes, setNotes] = useState(scan.notes || "");
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState(false);

  const parsed = Object.fromEntries(FIELDS.map((f) => [f.key, vals[f.key] === "" ? null : num(vals[f.key], { min: f.min, max: f.max })]));
  const bad = FIELDS.filter((f) => vals[f.key] !== "" && parsed[f.key] === null);
  const ok = FIELDS.every((f) => !f.req || parsed[f.key] != null) && bad.length === 0 && /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{4}-\d{2}-\d{2}$/.test(appliesFrom);
  const draft = { id: scan.id || uid(), date, appliesFrom, fileId, fileName, notes: cleanText(notes, 500), ...Object.fromEntries(FIELDS.map((f) => [f.key, parsed[f.key]])) };
  const lean = ok ? leanMass(draft) : null;
  const bmr = ok ? bmrFor(draft, profile) : null;

  async function pickFile(e) {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setBusy(true);
    const id = await saveFile(file, { kind: "scan", label: "body scan" });
    setBusy(false);
    if (!id) return toast("Couldn't save the file on this device.", { type: "error" });
    if (fileId) deletePhoto(fileId).catch(() => {});
    setFileId(id); setFileName(file.name || "scan");
  }

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(10,12,16,0.55)", zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: THEME.surface, color: THEME.text, borderRadius: 18, padding: 20, width: "100%", maxWidth: "min(480px, 96vw)", maxHeight: "92vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: 13 }}>
        <div style={{ fontSize: 17, fontWeight: 800 }}>{step === 1 ? (scan.id ? "Edit scan" : "Add body scan") : "Check these details"} <span style={{ fontSize: 11, color: THEME.textFaint, fontWeight: 600 }}>· step {step}/2</span></div>

        {step === 1 ? (
          <>
            <div>
              <div style={lbl}>SCAN FILE (photo or PDF, optional)</div>
              <label style={{ display: "flex", alignItems: "center", gap: 10, border: `1px dashed ${THEME.borderLit}`, borderRadius: 12, padding: "12px 14px", cursor: "pointer", fontSize: 13, color: fileId ? accent : THEME.textDim, fontWeight: 700 }}>
                {busy ? "saving…" : fileId ? `📎 ${fileName || "file attached"} (tap to replace)` : "📷 Take photo / choose photo or PDF"}
                <input type="file" accept="image/*,application/pdf" onChange={pickFile} style={{ display: "none" }} />
              </label>
              <div style={{ fontSize: 10.5, color: THEME.textFaint, marginTop: 5 }}>Kept on this device for reference. Type the numbers from it below (auto-reading the scan needs the AI key, which isn't switched on yet).</div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <div style={lbl}>SCAN DATE</div>
                <input type="date" value={date} max={todayKey} onChange={(e) => { setDate(e.target.value); if (!fromTouched) setAppliesFrom(e.target.value); }} style={inp(false)} />
              </div>
              <div>
                <div style={lbl}>USE FROM DATE</div>
                <input type="date" value={appliesFrom} onChange={(e) => { setAppliesFrom(e.target.value); setFromTouched(true); }} style={inp(false)} />
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {FIELDS.map((f) => (
                <div key={f.key}>
                  <div style={lbl}>{f.label}{f.unit ? ` (${f.unit})` : ""}{f.req ? " *" : ""}</div>
                  <NumberInput min="0" value={vals[f.key]} onChange={(v) => setVals((s) => ({ ...s, [f.key]: v }))} placeholder={f.req ? "required" : "optional"} style={inp(vals[f.key] !== "" && parsed[f.key] === null)} />
                </div>
              ))}
            </div>
            <div>
              <div style={lbl}>NOTES (optional)</div>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="e.g. scanned after breakfast, InBody 570 at the gym, felt bloated" style={{ ...inp(false), resize: "vertical", lineHeight: 1.5 }} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              {onDelete ? <button onClick={() => (confirmDel ? onDelete() : setConfirmDel(true))} style={{ ...link(HEALTH.red), fontSize: 13 }}>{confirmDel ? "Tap again to delete" : "Delete scan"}</button> : <span />}
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={onClose} style={soft(accent)}>Cancel</button>
                <button onClick={() => ok && setStep(2)} disabled={!ok} style={primary(ok, accent)}>Review →</button>
              </div>
            </div>
          </>
        ) : (
          <>
            <div style={{ background: THEME.surfaceAlt, borderRadius: 12, padding: 14, display: "flex", flexDirection: "column", gap: 7, fontSize: 13 }}>
              <Line k="Scan date" v={pretty(date)} />
              <Line k="Used from" v={pretty(appliesFrom)} />
              {FIELDS.map((f) => parsed[f.key] != null && <Line key={f.key} k={f.label.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())} v={`${parsed[f.key]} ${f.unit}`} />)}
              <div style={{ height: 1, background: THEME.border, margin: "4px 0" }} />
              <Line k="Lean mass" v={`${Math.round(lean * 10) / 10} kg`} strong />
              <Line k="BMR" v={`${bmr?.bmr} kcal · ${bmr?.source}`} strong />
              <Line k="Maintenance baseline" v={`${Math.round((bmr?.bmr * BASELINE_FACTOR) / 10) * 10} kcal`} strong />
              {fileId && <Line k="File" v={`📎 ${fileName || "attached"}`} />}
              {notes.trim() && <Line k="Notes" v={notes.trim()} />}
            </div>
            <div style={{ fontSize: 11.5, color: THEME.textDim }}>Check these against your printout. If something's off, go back and fix it.</div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button onClick={() => setStep(1)} style={soft(accent)}>← Back</button>
              <button onClick={() => onSave(draft)} style={primary(true, accent)}>✓ Confirm scan</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Line({ k, v, strong }) {
  return <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><span style={{ color: THEME.textDim }}>{k}</span><span style={{ fontWeight: strong ? 800 : 600, textAlign: "right" }}>{v}</span></div>;
}
const lbl = { fontSize: 10.5, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.06em", marginBottom: 5 };
function inp(err) { return { background: THEME.surfaceAlt, border: `1px solid ${err ? HEALTH.red : THEME.border}`, borderRadius: 10, color: THEME.text, fontSize: 14, fontFamily: "inherit", padding: "10px 12px", width: "100%", boxSizing: "border-box", outline: "none" }; }
const link = (c) => ({ background: "transparent", border: "none", color: c, fontSize: 12, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", padding: 0 });
const soft = (c) => ({ background: `${c}14`, border: "none", borderRadius: 12, color: c, fontSize: 14, fontWeight: 700, fontFamily: "inherit", padding: "11px 16px", cursor: "pointer" });
const primary = (on, c) => ({ background: on ? c : THEME.border, border: "none", borderRadius: 12, color: "#fff", fontSize: 14, fontWeight: 800, fontFamily: "inherit", padding: "11px 18px", cursor: on ? "pointer" : "not-allowed", opacity: on ? 1 : 0.7 });
