// Lightweight local notifications (PWA). True background push needs a push
// server; this fires nudges while the app is open (or recently backgrounded),
// which covers daily reminders without any backend. Uses the service worker's
// showNotification when available (nicer on Android), else the Notification API.

export function notifyState() {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission; // "granted" | "denied" | "default"
}

export async function requestNotify() {
  if (typeof Notification === "undefined") return "unsupported";
  if (Notification.permission === "granted") return "granted";
  try { return await Notification.requestPermission(); } catch { return "denied"; }
}

export async function pushNote(title, body, { tag = "spuds", icon = "/icon-192.png" } = {}) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
  try {
    if ("serviceWorker" in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.showNotification) { reg.showNotification(title, { body, tag, icon, badge: icon }); return true; }
    }
    new Notification(title, { body, tag, icon });
    return true;
  } catch { return false; }
}

// Fire a nudge at most once per local day per key (so reminders don't spam).
const DK = "spuds-nudges";
function fired() { try { return JSON.parse(localStorage.getItem(DK)) || {}; } catch { return {}; } }
export function nudgeOncePerDay(key, title, body) {
  const today = new Date().toISOString().slice(0, 10);
  const log = fired();
  if (log[key] === today) return false;
  pushNote(title, body);
  log[key] = today;
  try { localStorage.setItem(DK, JSON.stringify(log)); } catch { /* quota */ }
  return true;
}
