// Local receipt / meal photo store — IndexedDB, device-only.
//
// Photos are NEVER put in the synced app state (they're huge and would bloat
// Supabase + the localStorage cache). Instead we keep them here, on the device,
// keyed by a short id. An entry/food item only stores that id (`photoId`); the
// bytes live here until the AI receipt-scan feature is wired in (then we can
// read the blob back, send it once, and keep or drop it).
//
// All functions degrade gracefully if IndexedDB is unavailable (private mode,
// old browsers) — they resolve to null/empty rather than throwing.

const DB_NAME = "spuds-photos";
const STORE = "photos";
const MAX_PHOTOS = 60;          // keep the most recent N; older auto-pruned
const VERSION = 1;

let dbPromise = null;
function db() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("no-idb"));
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const d = req.result;
      if (!d.objectStoreNames.contains(STORE)) {
        const os = d.createObjectStore(STORE, { keyPath: "id" });
        os.createIndex("ts", "ts");
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error("idb-open-failed"));
  }).catch(() => null);
  return dbPromise;
}

function tx(mode) {
  return db().then((d) => {
    if (!d) return null;
    return d.transaction(STORE, mode).objectStore(STORE);
  });
}

export const photoId = () => `ph_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;

// Downscale + recompress an image File/Blob so it's small to store now and cheap
// to send to the vision model later. Returns { blob, w, h } (JPEG), or the
// original wrapped if anything fails.
export function downscaleImage(file, maxEdge = 1280, quality = 0.72) {
  return new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width: w, height: h } = img;
        const scale = Math.min(1, maxEdge / Math.max(w, h));
        w = Math.round(w * scale); h = Math.round(h * scale);
        const canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => resolve(blob ? { blob, w, h } : { blob: file, w, h }),
          "image/jpeg",
          quality
        );
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve({ blob: file, w: 0, h: 0 }); };
      img.src = url;
    } catch { resolve({ blob: file, w: 0, h: 0 }); }
  });
}

// Save a photo File/Blob. Downscales first, prunes old ones, returns the id
// (or null if storage is unavailable — caller should keep working anyway).
export async function savePhoto(file, { kind = "receipt", label = "" } = {}) {
  const store = await tx("readwrite");
  if (!store) return null;
  const { blob, w, h } = await downscaleImage(file);
  const id = photoId();
  const rec = { id, blob, type: blob.type || "image/jpeg", w, h, kind, label, name: file.name || "", ts: Date.now() };
  await new Promise((res, rej) => {
    const r = store.put(rec); r.onsuccess = res; r.onerror = () => rej(r.error);
  }).catch(() => {});
  trimPhotos().catch(() => {});
  return id;
}

// Save ANY file (statements/PDFs/images). Images are downscaled; other files
// (PDF, etc.) are stored as-is. Used by investment statement upload + Files tab.
export async function saveFile(file, { kind = "doc", label = "" } = {}) {
  const store = await tx("readwrite");
  if (!store) return null;
  const isImg = (file.type || "").startsWith("image/");
  let blob = file, w = 0, h = 0;
  if (isImg) { const d = await downscaleImage(file); blob = d.blob; w = d.w; h = d.h; }
  const id = photoId();
  const rec = { id, blob, type: file.type || blob.type || "application/octet-stream", w, h, kind, label, name: file.name || "", ts: Date.now() };
  await new Promise((res) => { const r = store.put(rec); r.onsuccess = res; r.onerror = res; }).catch(() => {});
  trimPhotos().catch(() => {});
  return id;
}

// Object URL for a stored photo (remember to revoke when done). null if missing.
export async function getPhotoURL(id) {
  if (!id) return null;
  const store = await tx("readonly");
  if (!store) return null;
  const rec = await new Promise((res) => { const r = store.get(id); r.onsuccess = () => res(r.result); r.onerror = () => res(null); });
  return rec?.blob ? URL.createObjectURL(rec.blob) : null;
}

// Lightweight list (no blobs) for the manager UI: [{ id, kind, label, ts, w, h }].
export async function listPhotos() {
  const store = await tx("readonly");
  if (!store) return [];
  const all = await new Promise((res) => { const r = store.getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); });
  return all
    .map(({ id, kind, label, ts, w, h, name, type }) => ({ id, kind, label, ts, w, h, name, type }))
    .sort((a, b) => b.ts - a.ts);
}

export async function deletePhoto(id) {
  const store = await tx("readwrite");
  if (!store || !id) return;
  await new Promise((res) => { const r = store.delete(id); r.onsuccess = res; r.onerror = res; });
}

// Trigger a device download of a stored photo.
export async function downloadPhoto(id, filename) {
  const url = await getPhotoURL(id);
  if (!url) return;
  const a = document.createElement("a");
  a.href = url; a.download = filename || `${id}.jpg`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// Keep only the most recent MAX_PHOTOS images/receipts (oldest pruned first).
// Statement docs are never auto-pruned (they're records you may need to keep).
async function trimPhotos() {
  const store = await tx("readwrite");
  if (!store) return;
  const all = await new Promise((res) => { const r = store.getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); });
  const prunable = all.filter((r) => r.kind !== "statement" && r.kind !== "scan"); // never auto-delete statements or body scans
  if (prunable.length <= MAX_PHOTOS) return;
  prunable.sort((a, b) => a.ts - b.ts);
  for (const rec of prunable.slice(0, prunable.length - MAX_PHOTOS)) {
    await new Promise((res) => { const r = store.delete(rec.id); r.onsuccess = res; r.onerror = res; });
  }
}
