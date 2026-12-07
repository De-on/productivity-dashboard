import { useState, useEffect } from "react";
import { THEME, CAT, catColor } from "../../constants.js";
import { inputStyle, Seg } from "../ui/ui.jsx";
import { downloadCSV, toSheetRows } from "../../lib/finance.js";
import { syncSheet } from "../../lib/cloudStore.js";
import { cleanText } from "../../lib/validate.js";
import { listPhotos, downloadPhoto, deletePhoto, getPhotoURL } from "../../lib/photoStore.js";
import { toast } from "../ui/Toaster.jsx";

const SA_EMAIL = "spuds-portal@spuds-portal.iam.gserviceaccount.com";
const cleanId = (v) => { const m = String(v || "").match(/\/d\/([a-zA-Z0-9-_]+)/); return m ? m[1] : String(v || "").trim(); };

// Finance → Settings: categories, methods, category colours, income sources,
// personal sheet, saved photos, CSV export, and the Google Sheets sync.
export default function FinanceSettings({ finance, todayKey, isMobile, accent, setFinanceConfig }) {
  const { categories, methods, categoryColors = {}, log, personalSheetId = "" } = finance;
  const [flow, setFlow] = useState("expense");
  const [newCat, setNewCat] = useState("");
  const [newMethod, setNewMethod] = useState("");
  const [syncStatus, setSyncStatus] = useState("idle");
  const [syncMsg, setSyncMsg] = useState("");
  const [sheet, setSheet] = useState(personalSheetId);
  useEffect(() => setSheet(personalSheetId), [personalSheetId]);

  const catList = categories[flow] || [];

  function addCat() {
    const n = cleanText(newCat, 30);
    if (!n || catList.includes(n)) return;
    setFinanceConfig({ categories: { ...categories, [flow]: [...catList, n] } });
    setNewCat("");
  }
  const removeCat = (name) => setFinanceConfig({ categories: { ...categories, [flow]: catList.filter((c) => c !== name) } });
  function addMeth() {
    const n = cleanText(newMethod, 30);
    if (!n || methods.includes(n)) return;
    setFinanceConfig({ methods: [...methods, n] });
    setNewMethod("");
  }
  const removeMeth = (name) => setFinanceConfig({ methods: methods.filter((m) => m !== name) });

  async function doSync() {
    setSyncStatus("syncing"); setSyncMsg("");
    try {
      // skip split-trip group bills — only YOUR share of those syncs (from the Travel tab),
      // so the group total never double-counts in your personal sheet.
      const rows = toSheetRows(log, { skipSplit: true });
      const opts = personalSheetId ? { sheetId: personalSheetId } : {};
      const r = await syncSheet(rows, opts);
      setSyncStatus("done"); setSyncMsg(`✓ ${r.added || 0} added · ${r.updated || 0} updated`);
      toast(`✓ Synced to Google Sheet · ${r.added || 0} added · ${r.updated || 0} edited · ${rows.length} total rows`, { type: "ok", duration: 6000 });
    } catch (e) {
      setSyncStatus("error"); setSyncMsg(e?.message?.includes("not configured") ? "Add a sheet link + share it first" : "Sync failed");
      toast(`Sheet sync failed: ${e?.message || "unknown error"}`, { type: "error", duration: 7000 });
    }
    setTimeout(() => setSyncMsg(""), 4000);
  }
  const savePersonalSheet = () => { const id = cleanId(sheet); if (id !== personalSheetId) setFinanceConfig({ personalSheetId: id }); };

  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: isMobile ? 14 : 16 };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* categories */}
      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 14 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: accent }}>Categories</div>
          <div style={{ display: "flex", gap: 6 }}>
            <Seg active={flow === "expense"} onClick={() => setFlow("expense")} accent={accent}>Expense</Seg>
            <Seg active={flow === "income"} onClick={() => setFlow("income")} accent={accent}>Income</Seg>
          </div>
        </div>
        <Manage items={catList} onRemove={removeCat} value={newCat} setValue={setNewCat} onAdd={addCat} placeholder="New category…" accent={accent} />

        {/* colours — for the active flow (expense OR income source) */}
        <div>
          <div style={lbl}>{flow === "income" ? "INCOME SOURCE COLOURS" : "CATEGORY COLOURS"}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {catList.map((c, i) => (
              <label key={c} style={{ display: "inline-flex", alignItems: "center", gap: 7, background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "5px 10px", fontSize: 12, color: THEME.text, cursor: "pointer" }}>
                <input type="color" value={catColor(c, i, categoryColors)} onChange={(e) => setFinanceConfig({ categoryColors: { ...categoryColors, [c]: e.target.value } })} style={{ width: 20, height: 20, border: "none", background: "transparent", padding: 0, cursor: "pointer" }} />
                {c}
              </label>
            ))}
          </div>
          <div style={{ fontSize: 10, color: THEME.textFaint, marginTop: 6 }}>{flow === "income" ? "Used by the Budget income-source picker." : "Used by the donut + legends."}</div>
        </div>
      </div>

      {/* methods */}
      <div style={card}>
        <div style={{ fontSize: 13, fontWeight: 700, color: accent, marginBottom: 12 }}>Payment methods</div>
        <Manage items={methods} onRemove={removeMeth} value={newMethod} setValue={setNewMethod} onAdd={addMeth} placeholder="New method…" accent={accent} />
      </div>

      {/* export + sync */}
      <div style={card}>
        <div style={{ fontSize: 13, fontWeight: 700, color: accent, marginBottom: 12 }}>Export &amp; sync</div>
        <div style={{ ...lbl, marginBottom: 6 }}>MY PERSONAL EXPENSE SHEET (OPTIONAL)</div>
        <div style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
          <input value={sheet} onChange={(e) => setSheet(e.target.value)} onBlur={savePersonalSheet} placeholder="paste your own Google Sheet link…" style={{ ...inputStyle(), flex: 1, minWidth: 180 }} />
          {personalSheetId && <a href={`https://docs.google.com/spreadsheets/d/${cleanId(personalSheetId)}`} target="_blank" rel="noreferrer" style={{ ...ghostBtn, textDecoration: "none" }}>🔗 Open</a>}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
          <button onClick={() => downloadCSV(log, `finance-${todayKey}.csv`)} style={ghostBtn} title="Download all entries as a spreadsheet">⬇ Export CSV</button>
          <button onClick={doSync} disabled={syncStatus === "syncing"} style={ghostBtn} title="Push entries to your sheet (adds new, updates edited)">
            {syncStatus === "syncing" ? "↻ syncing…" : "↗ Sync to Sheet"}
          </button>
          {syncMsg && <span style={{ fontSize: 11, color: syncStatus === "error" ? THEME.accentDeep : "#7BC96F" }}>{syncMsg}</span>}
        </div>
        <div style={{ fontSize: 10.5, color: THEME.textFaint, lineHeight: 1.6, marginTop: 10 }}>
          {CAT.paw} Share your sheet with <span style={{ color: accent }}>{SA_EMAIL}</span> (Editor). Split travel
          bills sync only <b>your share</b> from travel mode, so totals never double up. Recurring payments are a
          forecast (not exported).
        </div>
      </div>

      {/* saved photos manager */}
      <PhotoManager isMobile={isMobile} accent={accent} />
    </div>
  );
}

// ── saved receipt / meal photos (device-only IndexedDB) ──
function PhotoManager({ isMobile, accent }) {
  const [photos, setPhotos] = useState(null);
  const [preview, setPreview] = useState(null); // {id,url}
  const refresh = () => listPhotos().then(setPhotos);
  useEffect(() => { refresh(); }, []);

  async function view(id) {
    const url = await getPhotoURL(id);
    if (url) setPreview({ id, url });
  }
  async function del(id) {
    await deletePhoto(id);
    if (preview?.id === id) { URL.revokeObjectURL(preview.url); setPreview(null); }
    refresh();
  }

  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: isMobile ? 14 : 16 };
  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: accent }}>📷 Saved photos</div>
        <button onClick={refresh} style={{ ...ghostBtn, padding: "5px 10px", fontSize: 11 }}>↻ Refresh</button>
      </div>
      <div style={{ fontSize: 10.5, color: THEME.textFaint, lineHeight: 1.6, marginBottom: 10 }}>
        Receipt + meal photos live <b>on this device only</b> (never uploaded or synced). The 60 most recent are
        kept; download any you want to keep. When the AI key is added they'll be scanned automatically.
      </div>
      {photos == null ? (
        <div style={{ fontSize: 12, color: THEME.textFaint }}>loading…</div>
      ) : photos.length === 0 ? (
        <div style={{ fontSize: 12, color: THEME.textFaint, fontStyle: "italic" }}>no photos saved yet {CAT.nap}</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
          {photos.map((p) => (
            <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 10, background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "8px 11px" }}>
              <span style={{ fontSize: 16 }}>{p.kind === "meal" ? "🍱" : "🧾"}</span>
              <span style={{ flex: 1, fontSize: 12.5, color: THEME.text }}>{p.kind === "meal" ? "Meal" : "Receipt"} photo{p.label ? ` · ${p.label}` : ""}</span>
              <button onClick={() => view(p.id)} style={{ ...ghostBtn, padding: "5px 9px", fontSize: 11 }}>View</button>
              <button onClick={() => downloadPhoto(p.id, `${p.kind}-${p.id}.jpg`)} style={{ ...ghostBtn, padding: "5px 9px", fontSize: 11 }}>⬇</button>
              <button onClick={() => del(p.id)} style={{ ...ghostBtn, padding: "5px 9px", fontSize: 11, color: THEME.accentDeep, borderColor: `${THEME.accentDeep}66` }}>✕</button>
            </div>
          ))}
        </div>
      )}
      {preview && (
        <div onClick={() => { URL.revokeObjectURL(preview.url); setPreview(null); }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          <img src={preview.url} alt="saved" style={{ maxWidth: "94vw", maxHeight: "88vh", borderRadius: 12, border: `1px solid ${accent}66` }} />
        </div>
      )}
    </div>
  );
}

const lbl = { fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 8 };
const ghostBtn = { background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 9, color: THEME.textDim, fontSize: 12, fontWeight: 700, fontFamily: "inherit", padding: "8px 12px", cursor: "pointer", touchAction: "manipulation" };

function Manage({ items, onRemove, value, setValue, onAdd, placeholder, accent }) {
  return (
    <div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
        {items.map((it) => (
          <span key={it} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "5px 6px 5px 10px", fontSize: 12, color: THEME.text }}>
            {it}
            <button onClick={() => onRemove(it)} title="Remove" style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 12, lineHeight: 1 }}>✕</button>
          </span>
        ))}
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        <input value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === "Enter" && onAdd()} placeholder={placeholder} style={{ ...inputStyle(), fontSize: 12, padding: "7px 10px" }} />
        <button onClick={onAdd} style={{ background: `${accent}1e`, border: `1px solid ${accent}66`, borderRadius: 8, color: accent, fontSize: 14, fontWeight: 700, fontFamily: "inherit", padding: "0 12px", cursor: "pointer" }}>＋</button>
      </div>
    </div>
  );
}
