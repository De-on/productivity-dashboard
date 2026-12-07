// Shared input validation + sanitisation.
//
// Security note: this app has NO SQL anywhere. State is stored as a single JSONB
// blob in Supabase via the official client (fully parameterised) behind a
// passcode-gated serverless function — user text is never concatenated into a
// query, so classic SQL injection is not possible. React escapes all rendered
// text (no dangerouslySetInnerHTML), so stored strings can't execute as HTML/JS.
// These helpers add defence-in-depth: cap lengths, strip control characters, and
// keep numbers in sane ranges so a malformed/oversized value can't corrupt state
// or bloat storage.

// Strip control chars (keep tab=9 and newline=10) and clamp length. Keeps plain text.
export function cleanText(s, max = 200) {
  let out = "";
  for (const ch of String(s ?? "")) {
    const c = ch.codePointAt(0);
    if (c < 32 && c !== 9 && c !== 10) continue; // drop other control chars
    if (c === 127) continue;                     // drop DEL
    out += ch;
  }
  return out.slice(0, max).trim();
}

// Parse a money/number input → finite number within [min, max], or null if invalid.
export function num(v, { min = -Infinity, max = Infinity } = {}) {
  if (v === "" || v == null) return null;
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  if (n < min || n > max) return null;
  return n;
}

// Round to 2 dp (money).
export const money = (n) => Math.round((Number(n) || 0) * 100) / 100;

// "YYYY-MM-DD" within a reasonable window (no year-9999 junk).
export function validDateKey(k) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(k))) return false;
  const d = new Date(k);
  if (isNaN(d)) return false;
  const y = d.getFullYear();
  return y >= 2000 && y <= 2100;
}

// Guard a CSV cell against spreadsheet formula injection (=, +, -, @, tab, CR).
// A leading formula char is neutralised with a single quote so Sheets/Excel
// treats the cell as text instead of executing it.
export function csvCell(v) {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
