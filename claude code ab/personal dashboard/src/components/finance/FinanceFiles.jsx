import { useState, useEffect } from "react";
import { THEME, CAT } from "../../constants.js";
import { Seg } from "../ui/ui.jsx";
import { listPhotos, getPhotoURL, deletePhoto, downloadPhoto } from "../../lib/photoStore.js";

// 📁 Files — a gallery of everything saved on this device: receipt photos, meal
// photos and uploaded statements. Device-only (never synced). View / download /
// delete. Images show a thumbnail; other files (PDF) show an icon.
const KINDS = [
  { key: "all", label: "All" },
  { key: "statement", label: "📄 Statements" },
  { key: "receipt", label: "🧾 Receipts" },
  { key: "meal", label: "🍱 Meals" },
];
const isImg = (type) => String(type || "").startsWith("image/");
const niceDate = (ts) => { try { return new Date(ts).toLocaleDateString("en-SG", { day: "numeric", month: "short", year: "numeric" }); } catch { return ""; } };

export default function FinanceFiles({ isMobile, accent }) {
  const [files, setFiles] = useState(null);
  const [filter, setFilter] = useState("all");
  const [thumbs, setThumbs] = useState({}); // id → objectURL (images only)
  const [preview, setPreview] = useState(null);

  const refresh = () => listPhotos().then(setFiles);
  useEffect(() => { refresh(); }, []);

  // lazily build image thumbnails; revoke them all on unmount
  useEffect(() => {
    if (!files) return;
    let alive = true; const made = [];
    (async () => {
      const next = {};
      for (const f of files) {
        if (isImg(f.type) && !thumbs[f.id]) {
          const url = await getPhotoURL(f.id);
          if (url) { next[f.id] = url; made.push(url); }
        }
      }
      if (alive && Object.keys(next).length) setThumbs((t) => ({ ...t, ...next }));
    })();
    return () => { alive = false; };
  }, [files]); // eslint-disable-line
  useEffect(() => () => { Object.values(thumbs).forEach((u) => URL.revokeObjectURL(u)); }, []); // eslint-disable-line

  const shown = (files || []).filter((f) => filter === "all" || f.kind === filter);

  async function view(f) {
    const url = await getPhotoURL(f.id);
    if (url) setPreview({ ...f, url });
  }
  async function del(id) {
    await deletePhoto(id);
    if (preview?.id === id) { URL.revokeObjectURL(preview.url); setPreview(null); }
    if (thumbs[id]) { URL.revokeObjectURL(thumbs[id]); setThumbs((t) => { const n = { ...t }; delete n[id]; return n; }); }
    refresh();
  }

  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: isMobile ? 14 : 16 };
  const icon = (f) => f.kind === "statement" ? "📄" : f.kind === "meal" ? "🍱" : f.kind === "receipt" ? "🧾" : "📎";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={card}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 4 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: accent }}>📁 My files</div>
          <button onClick={refresh} title="Refresh" style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "5px 10px", cursor: "pointer" }}>🔄 Refresh</button>
        </div>
        <div style={{ fontSize: 10.5, color: THEME.textFaint, marginBottom: 12, lineHeight: 1.5 }}>
          Meal photos, receipts &amp; uploaded statements live here — <b style={{ color: THEME.textDim }}>saved on THIS device only</b> (never synced to the cloud, for privacy). {files ? `${files.length} file${files.length === 1 ? "" : "s"}.` : ""}
          <br />So a photo you added on your phone won't show up here on your laptop — check the same device you saved it on.
        </div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {KINDS.map((k) => <Seg key={k.key} active={filter === k.key} onClick={() => setFilter(k.key)} accent={accent}>{k.label}</Seg>)}
        </div>
      </div>

      {files == null ? (
        <div style={{ ...card, fontSize: 12, color: THEME.textFaint }}>loading…</div>
      ) : shown.length === 0 ? (
        <div style={{ ...card, fontSize: 12, color: THEME.textFaint }}>
          <div style={{ fontStyle: "italic", marginBottom: 6 }}>nothing here yet {CAT.nap}</div>
          Add one by attaching a 📷 photo when logging food (Health → Food) or an expense (Finance → Day-to-day), or by uploading a 📄 statement in Investments.
        </div>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(3, 1fr)", gap: 12 }}>
          {shown.map((f) => (
            <div key={f.id} style={{ ...card, padding: 0, overflow: "hidden", display: "flex", flexDirection: "column" }}>
              <div onClick={() => view(f)} style={{ height: 110, background: THEME.bg, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", overflow: "hidden" }}>
                {thumbs[f.id] ? <img src={thumbs[f.id]} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <span style={{ fontSize: 38 }}>{icon(f)}</span>}
              </div>
              <div style={{ padding: "8px 10px", display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: THEME.text, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{icon(f)} {f.label || f.kind}</div>
                <div style={{ fontSize: 10, color: THEME.textFaint }}>{niceDate(f.ts)}{f.name ? ` · ${f.name}` : ""}</div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button onClick={() => view(f)} style={miniBtn}>View</button>
                  <button onClick={() => downloadPhoto(f.id, f.name || `${f.kind}-${f.id}`)} style={miniBtn}>⬇</button>
                  <button onClick={() => del(f.id)} style={{ ...miniBtn, color: THEME.accentDeep, borderColor: `${THEME.accentDeep}55` }}>✕</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {preview && (
        <div onClick={() => { URL.revokeObjectURL(preview.url); setPreview(null); }} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.82)", zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
          {isImg(preview.type)
            ? <img src={preview.url} alt="" style={{ maxWidth: "94vw", maxHeight: "88vh", borderRadius: 12, border: `1px solid ${accent}66` }} />
            : <div onClick={(e) => e.stopPropagation()} style={{ background: THEME.surface, borderRadius: 14, padding: 22, textAlign: "center", maxWidth: "min(420px,92vw)" }}>
                <div style={{ fontSize: 44, marginBottom: 10 }}>📄</div>
                <div style={{ fontSize: 13, color: THEME.text, marginBottom: 14, overflowWrap: "anywhere" }}>{preview.name || "Statement"}</div>
                <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
                  <a href={preview.url} target="_blank" rel="noreferrer" style={{ ...miniBtn, textDecoration: "none", padding: "9px 14px" }}>Open in new tab ↗</a>
                  <button onClick={() => downloadPhoto(preview.id, preview.name || `${preview.kind}-${preview.id}`)} style={{ ...miniBtn, padding: "9px 14px" }}>⬇ Download</button>
                </div>
              </div>}
        </div>
      )}
    </div>
  );
}

const miniBtn = { background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "6px 9px", cursor: "pointer", flex: 1, touchAction: "manipulation" };
