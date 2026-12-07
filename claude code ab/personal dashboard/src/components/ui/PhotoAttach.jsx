import { useEffect, useRef, useState } from "react";
import { THEME } from "../../constants.js";
import { savePhoto, getPhotoURL, deletePhoto } from "../../lib/photoStore.js";
import { toast } from "./Toaster.jsx";

// 📷 Attach a receipt / meal photo. Two affordances:
//   • Camera  — <input capture="environment"> opens the rear camera on phones
//               (the browser handles the permission prompt the first time).
//   • Upload  — pick from the gallery / files.
// The image is downscaled and saved to IndexedDB (device-only, never synced);
// the parent receives just the photo id via onChange. AI receipt/meal parsing
// is gated until the API key is wired — the photo is kept so it can be scanned
// then, and downloaded any time so nothing is lost.
export default function PhotoAttach({ photoId, onChange, kind = "receipt", label = "", accent = THEME.accent, compact = false }) {
  const [url, setUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  const camRef = useRef(null);
  const fileRef = useRef(null);

  // load (and clean up) the preview whenever the id changes
  useEffect(() => {
    let live = true; let made = null;
    if (photoId) {
      getPhotoURL(photoId).then((u) => { if (live) { setUrl(u); made = u; } else if (u) URL.revokeObjectURL(u); });
    } else setUrl(null);
    return () => { live = false; if (made) URL.revokeObjectURL(made); };
  }, [photoId]);

  async function onPick(e) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-picking the same file
    if (!file) return;
    setBusy(true);
    if (photoId) deletePhoto(photoId).catch(() => {}); // replace previous
    const id = await savePhoto(file, { kind, label });
    setBusy(false);
    if (id) { onChange(id); toast("📁 Saved to Finance → Files (this device only) 🐾", { type: "success" }); }
    else alert("Couldn't save the photo on this device (storage blocked). It wasn't attached.");
  }

  function remove() {
    if (photoId) deletePhoto(photoId).catch(() => {});
    onChange(null);
  }

  const btn = {
    background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 10,
    color: THEME.textDim, fontSize: compact ? 12 : 13, fontWeight: 700, fontFamily: "inherit",
    padding: compact ? "8px 12px" : "10px 14px", cursor: "pointer", touchAction: "manipulation",
    display: "inline-flex", alignItems: "center", gap: 6,
  };

  return (
    <div>
      <input ref={camRef} type="file" accept="image/*" capture="environment" onChange={onPick} style={{ display: "none" }} />
      <input ref={fileRef} type="file" accept="image/*" onChange={onPick} style={{ display: "none" }} />

      {url ? (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <a href={url} target="_blank" rel="noreferrer" title="Tap to view full size">
            <img src={url} alt="receipt" style={{ width: 54, height: 54, objectFit: "cover", borderRadius: 10, border: `1px solid ${accent}66` }} />
          </a>
          <div style={{ fontSize: 11, color: THEME.textFaint, lineHeight: 1.5 }}>
            ✓ Photo saved on this device.<br />
            <span style={{ color: accent, fontWeight: 700 }}>✨ AI scan unlocks with the API key.</span>
          </div>
          <button onClick={() => fileRef.current?.click()} style={{ ...btn, padding: "6px 10px", fontSize: 11 }}>Replace</button>
          <button onClick={remove} style={{ ...btn, padding: "6px 10px", fontSize: 11, color: THEME.accentDeep, borderColor: `${THEME.accentDeep}66` }}>Remove</button>
        </div>
      ) : (
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <button onClick={() => camRef.current?.click()} disabled={busy} style={btn}>📷 {busy ? "Saving…" : "Camera"}</button>
          <button onClick={() => fileRef.current?.click()} disabled={busy} style={btn}>🖼️ Upload</button>
          <span style={{ fontSize: 11, color: THEME.textFaint }}>saved for AI scan (coming soon)</span>
        </div>
      )}
    </div>
  );
}
