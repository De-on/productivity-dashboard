// Change-log helpers. Each entry: { id, ts, type, summary, company?, taskId? }

export const LOG_TYPES = {
  add:            { label: "Added",     color: "#7BC96F", icon: "➕" },
  edit:           { label: "Edited",    color: "#FFB627", icon: "✏️" },
  move:           { label: "Moved",     color: "#FF8A3D", icon: "↔️" },
  status:         { label: "Status",    color: "#FF8A3D", icon: "🔄" },
  complete:       { label: "Completed", color: "#7BC96F", icon: "✅" },
  delete:         { label: "Deleted",   color: "#FF7A59", icon: "🗑️" },
  section_add:    { label: "New list",  color: "#7BC96F", icon: "📂" },
  section_edit:   { label: "List edit", color: "#FFB627", icon: "📁" },
  section_delete: { label: "List del",  color: "#FF7A59", icon: "🗑️" },
  undo:           { label: "Undo",      color: "#9C5BD4", icon: "↩️" },
  redo:           { label: "Redo",      color: "#9C5BD4", icon: "↪️" },
};

let _seq = 0;
function genId() {
  _seq += 1;
  return `${Date.now()}-${_seq}`;
}

export function makeEntry(type, summary, extra = {}) {
  return { id: genId(), ts: new Date().toISOString(), type, summary, ...extra };
}

// "3m ago", "2h ago", "yesterday", or a date
export function relativeTime(iso, now = new Date()) {
  const then = new Date(iso);
  const s = Math.floor((now - then) / 1000);
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d === 1) return "yesterday";
  if (d < 7) return `${d}d ago`;
  return then.toLocaleDateString("en-SG", { day: "numeric", month: "short" });
}
