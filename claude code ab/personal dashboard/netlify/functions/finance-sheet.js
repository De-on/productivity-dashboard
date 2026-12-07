// POST — push finance entries to a Google Sheet with UPSERT semantics:
//   • a row whose ID (column A) is not in the sheet  → appended
//   • a row whose ID exists but whose cells changed   → updated in place
//   • an unchanged row                                → left alone (saves quota)
//
// Reuses the same Google service account as the calendar function (just enable
// the Google Sheets API and share the target spreadsheet with the service-account
// email). One-way: the dashboard pushes; it never reads sheet edits back.
//
// The request body may override the spreadsheet + columns so the SAME function
// serves both the main finance sheet (env default) and a separate travel sheet:
//   { rows, sheetId?, header? }   — sheetId/header from the body win over the env.
//
// Env:
//   GOOGLE_SERVICE_ACCOUNT_B64 — base64 of the service-account JSON key
//   GOOGLE_SHEET_ID            — default target spreadsheet ID (from its URL)
//   APP_PASSCODE               — shared passcode gate
import crypto from "crypto";

const PASSCODE = process.env.APP_PASSCODE;
const SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const DEFAULT_HEADER = ["ID", "Date", "Time (SGT)", "Local time", "Flow", "Category", "Amount (SGD)", "Method", "Foreign amount", "Currency", "Rate", "Note"];

// Spreadsheet column letter for a 1-based index (1→A, 26→Z, 27→AA).
const colLetter = (n) => { let s = ""; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };

// A spreadsheet ID can be pasted as a bare id or a full URL — pull the id out.
const cleanSheetId = (v) => { const s = String(v || "").trim(); const m = s.match(/\/d\/([a-zA-Z0-9-_]+)/); return m ? m[1] : s; };

const json = (statusCode, obj) => ({ statusCode, headers: { "Content-Type": "application/json" }, body: JSON.stringify(obj) });
const b64url = (buf) => Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function getAccessToken({ client_email, private_key }) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({ iss: client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 }));
  const signature = b64url(crypto.createSign("RSA-SHA256").update(`${header}.${claim}`).sign(private_key));
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: `${header}.${claim}.${signature}` }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error_description || data.error || "token exchange failed");
  return data.access_token;
}

const api = (id, path) => `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}${path}`;

async function gfetch(url, token, opts = {}) {
  const res = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(opts.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error?.message || `sheets request failed (${res.status})`);
  return data;
}

const rowsEqual = (a = [], b = [], cols) => {
  for (let i = 0; i < cols; i++) if (String(a[i] ?? "") !== String(b[i] ?? "")) return false;
  return true;
};

// PURE upsert planner (no I/O — unit-tested in test/sheet-sync.test.mjs).
// Given the sheet's current values, the incoming rows and the header, decide
// which rows to UPDATE in place (matched by the ID in column A), which to APPEND,
// and whether a header needs writing. Idempotent: re-running with the same data
// after applying the result yields zero updates/appends — so it can never add a
// duplicate row, and the column count is fixed by `header` so it can't grow columns.
export function planSheetSync(values = [], incoming = [], header = DEFAULT_HEADER) {
  const cols = header.length;
  const hasHeader = values.length > 0 && String(values[0]?.[0] ?? "").toUpperCase() === "ID";
  // Index every existing data row by its ID (col A). Works whether or not row 0 is
  // our header — a foreign header in row 0 simply indexes a non-matching key.
  const map = new Map();
  const dataStart = hasHeader ? 1 : 0;
  for (let i = dataStart; i < values.length; i++) {
    const id = values[i]?.[0];
    if (id) map.set(String(id), { row: i + 1, cells: values[i] });
  }
  const updates = [];   // [{ row, values }]
  const appends = [];   // [row]
  const seen = new Set();
  for (const row of incoming) {
    const id = String(row[0] ?? "");
    if (!id || seen.has(id)) { if (id) continue; } // skip blank / de-dupe incoming
    seen.add(id);
    const found = map.get(id);
    if (!found) appends.push(row);
    else if (!rowsEqual(found.cells, row, cols)) updates.push({ row: found.row, values: row });
  }
  // Only write a header when the sheet is COMPLETELY empty — never overwrite an
  // existing row 1 (protects a user's own header / first data row from clobbering).
  const writeHeader = values.length === 0;
  return { updates, appends, writeHeader, hasHeader };
}

export const handler = async (event) => {
  if (!PASSCODE || event.headers["x-app-passcode"] !== PASSCODE) return json(401, { error: "unauthorized" });
  if (event.httpMethod !== "POST") return json(405, { error: "method not allowed" });

  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_B64;

  let incoming, body;
  try {
    body = JSON.parse(event.body || "{}");
    incoming = (body.rows || []).map((r) => r.map((c) => String(c ?? "")));
  } catch { return json(400, { error: "bad request body" }); }

  // sheet + columns: body overrides the env default (lets the travel sheet differ).
  const sheetId = cleanSheetId(body.sheetId) || process.env.GOOGLE_SHEET_ID;
  const HEADER = Array.isArray(body.header) && body.header.length ? body.header.map((h) => String(h)) : DEFAULT_HEADER;
  const LAST_COL = colLetter(HEADER.length);
  if (!raw || !sheetId) return json(503, { error: "Google Sheets is not configured. Add a sheet ID (and share the sheet with the service account)." });

  try {
    const creds = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
    const token = await getAccessToken(creds);

    // Resolve the target tab title. body.tab targets a specific tab (e.g. an
    // "Investments" tab); it's created if missing. Otherwise use the first tab.
    const meta = await gfetch(api(sheetId, "?fields=sheets.properties.title"), token);
    const titles = (meta.sheets || []).map((s) => s.properties?.title).filter(Boolean);
    const wantTab = typeof body.tab === "string" && body.tab.trim() ? body.tab.trim().slice(0, 80) : null;
    let tab = wantTab || titles[0] || "Sheet1";
    if (wantTab && !titles.includes(wantTab)) {
      await gfetch(api(sheetId, ":batchUpdate"), token, { method: "POST", body: JSON.stringify({ requests: [{ addSheet: { properties: { title: wantTab } } }] }) });
      tab = wantTab;
    }
    const q = (a1) => `${tab.includes(" ") ? `'${tab}'` : tab}!${a1}`;

    // Read existing rows, then plan the upsert with the pure (tested) planner.
    const existing = await gfetch(api(sheetId, `/values/${encodeURIComponent(q(`A1:${LAST_COL}`))}`), token);
    const values = existing.values || [];
    const { updates, appends, writeHeader } = planSheetSync(values, incoming, HEADER);

    // Build the batched range-updates (+ header only on a truly empty sheet).
    const data = updates.map((u) => ({ range: q(`A${u.row}:${LAST_COL}${u.row}`), values: [u.values] }));
    if (writeHeader) data.push({ range: q(`A1:${LAST_COL}1`), values: [HEADER] });

    if (data.length) {
      await gfetch(api(sheetId, "/values:batchUpdate"), token, {
        method: "POST",
        body: JSON.stringify({ valueInputOption: "RAW", data }),
      });
    }
    if (appends.length) {
      await gfetch(api(sheetId, `/values/${encodeURIComponent(q("A1"))}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`), token, {
        method: "POST",
        body: JSON.stringify({ values: appends }),
      });
    }

    return json(200, { added: appends.length, updated: updates.length });
  } catch (e) {
    return json(502, { error: e?.message || "sheet sync failed" });
  }
};
