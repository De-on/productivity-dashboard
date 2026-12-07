// End-to-end smoke test for the DEPLOYED Netlify functions. Costs $0 — it never
// calls Anthropic, only the free data/calendar/sheets endpoints. Run after deploy:
//
//   SITE=https://spuds-portal.netlify.app APP_PASSCODE=yourpass node test/smoke.mjs
//   # optional sheet idempotency check (use a THROWAWAY sheet, shared w/ the service account):
//   TEST_SHEET_ID=<sheetUrlOrId> SITE=... APP_PASSCODE=... node test/smoke.mjs
//
// Verifies: passcode auth works, /api/data + /api/calendar respond, and (if a
// test sheet is given) syncing the same row twice adds 0 the second time.
const SITE = (process.env.SITE || "https://spuds-portal.netlify.app").replace(/\/$/, "");
const PASS = process.env.APP_PASSCODE;
const TEST_SHEET = process.env.TEST_SHEET_ID;
let fail = 0;
const ck = (name, ok, extra = "") => { console.log(`${ok ? "✓" : "✗ FAIL"}  ${name}${extra ? " — " + extra : ""}`); if (!ok) fail++; };
const H = { "Content-Type": "application/json", "x-app-passcode": PASS || "" };

if (!PASS) { console.log("Set APP_PASSCODE (and SITE) env vars first."); process.exit(2); }

// 1. wrong passcode is rejected
{
  const r = await fetch(`${SITE}/api/data`, { headers: { "x-app-passcode": "definitely-wrong" } });
  ck("wrong passcode → 401", r.status === 401, `got ${r.status}`);
}
// 2. data endpoint with the real passcode
{
  const r = await fetch(`${SITE}/api/data`, { headers: H });
  const d = await r.json().catch(() => ({}));
  ck("/api/data → 200 with state", r.ok && (d.state !== undefined || d.unchanged), `status ${r.status}`);
}
// 3. calendar endpoint
{
  const r = await fetch(`${SITE}/api/calendar`, { headers: H });
  const d = await r.json().catch(() => ({}));
  ck("/api/calendar → 200 + events array", r.ok && Array.isArray(d.events), `status ${r.status}, ${d.events?.length ?? "?"} events`);
}
// 4. (optional) sheet upsert idempotency against a throwaway sheet
if (TEST_SHEET) {
  const row = ["smoke-1", "2026-01-01", "00:00", "", "expense", "Test", "1.00", "Cash", "", "", "", "smoke test"];
  const sync = () => fetch(`${SITE}/api/finance-sheet`, { method: "POST", headers: H, body: JSON.stringify({ rows: [row], sheetId: TEST_SHEET }) }).then((r) => r.json());
  const a = await sync();
  const b = await sync();
  ck("sheet sync #1 succeeds", a && (a.added >= 0), JSON.stringify(a));
  ck("sheet sync #2 adds 0 (idempotent — no duplicate row)", b && b.added === 0, JSON.stringify(b));
} else {
  console.log("ℹ︎  (skipped sheet test — set TEST_SHEET_ID with a throwaway sheet to include it)");
}

console.log(fail === 0 ? "\nSMOKE TEST PASSED ✅ (deployed functions healthy, $0 spent)" : `\n${fail} CHECK(S) FAILED ❌`);
process.exit(fail === 0 ? 0 : 1);
