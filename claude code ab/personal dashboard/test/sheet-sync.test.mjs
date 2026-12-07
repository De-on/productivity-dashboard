// Proves the Google Sheets upsert can never duplicate rows or grow columns.
// Run: node test/sheet-sync.test.mjs   (no network / no Google needed)
import { planSheetSync } from "../netlify/functions/finance-sheet.js";

const HEADER = ["ID", "Date", "Category", "Amount", "Note"];

// Emulate how Google Sheets applies our plan to a 2D array of cells.
function applyPlan(sheet, plan, header) {
  if (plan.writeHeader) sheet[0] = header.slice();
  for (const u of plan.updates) sheet[u.row - 1] = u.values.slice(); // row is 1-based
  for (const r of plan.appends) sheet.push(r.slice());
  return sheet;
}
const width = (sheet) => Math.max(0, ...sheet.map((r) => r.length));
const dataRows = (sheet) => sheet.filter((r) => String(r[0] ?? "").toUpperCase() !== "ID" && r[0] !== "" && r[0] != null);

let failures = 0;
const check = (name, cond) => { console.log(`${cond ? "✓" : "✗ FAIL"}  ${name}`); if (!cond) failures++; };

// ── 1. fresh sheet: first sync writes header + appends all, second sync is a no-op ──
{
  let sheet = []; // empty sheet
  const rows = [
    ["a1", "2026-06-01", "Food", "12.00", "lunch"],
    ["a2", "2026-06-02", "Transport", "3.50", "mrt"],
  ];
  const p1 = planSheetSync(sheet, rows, HEADER);
  applyPlan(sheet, p1, HEADER);
  check("fresh: header written + 2 appended", p1.writeHeader && p1.appends.length === 2 && p1.updates.length === 0);
  check("fresh: sheet now header + 2 rows", sheet.length === 3 && dataRows(sheet).length === 2);

  const p2 = planSheetSync(sheet, rows, HEADER);
  check("re-sync identical data: 0 appends, 0 updates (IDEMPOTENT)", p2.appends.length === 0 && p2.updates.length === 0 && !p2.writeHeader);
  applyPlan(sheet, p2, HEADER);
  check("re-sync: still 2 data rows (no duplicates)", dataRows(sheet).length === 2);
  check("re-sync: column count unchanged (no new columns)", width(sheet) === HEADER.length);
}

// ── 2. editing a row updates IN PLACE (no new row) ──
{
  let sheet = [];
  const rows = [["b1", "2026-06-01", "Food", "12.00", "lunch"]];
  applyPlan(sheet, planSheetSync(sheet, rows, HEADER), HEADER);
  const edited = [["b1", "2026-06-01", "Food", "18.00", "lunch + drinks"]]; // amount + note changed, same ID
  const p = planSheetSync(sheet, edited, HEADER);
  check("edit: exactly 1 update, 0 appends", p.updates.length === 1 && p.appends.length === 0);
  applyPlan(sheet, p, HEADER);
  check("edit: still 1 data row (updated in place)", dataRows(sheet).length === 1);
  check("edit: value actually changed", dataRows(sheet)[0][3] === "18.00");
  const p2 = planSheetSync(sheet, edited, HEADER);
  check("edit then re-sync: idempotent", p2.updates.length === 0 && p2.appends.length === 0);
}

// ── 3. adding a NEW row appends once, then stabilises ──
{
  let sheet = [];
  const base = [["c1", "2026-06-01", "Food", "12.00", ""]];
  applyPlan(sheet, planSheetSync(sheet, base, HEADER), HEADER);
  const grown = [...base, ["c2", "2026-06-03", "Shopping", "40.00", "shoes"]];
  const p = planSheetSync(sheet, grown, HEADER);
  check("add: 1 append, 0 updates", p.appends.length === 1 && p.updates.length === 0);
  applyPlan(sheet, p, HEADER);
  check("add: 2 data rows", dataRows(sheet).length === 2);
  const p2 = planSheetSync(sheet, grown, HEADER);
  check("add then re-sync: idempotent (no dup)", p2.appends.length === 0 && p2.updates.length === 0);
}

// ── 4. many re-syncs never grow the sheet (the user's exact worry) ──
{
  let sheet = [];
  const rows = Array.from({ length: 25 }, (_, i) => [`r${i}`, "2026-06-10", "Food", String(i + ".00"), `n${i}`]);
  applyPlan(sheet, planSheetSync(sheet, rows, HEADER), HEADER);
  const startRows = sheet.length, startCols = width(sheet);
  for (let i = 0; i < 10; i++) applyPlan(sheet, planSheetSync(sheet, rows, HEADER), HEADER);
  check("10× re-sync: row count unchanged", sheet.length === startRows);
  check("10× re-sync: column count unchanged", width(sheet) === startCols && startCols === HEADER.length);
  check("10× re-sync: exactly 25 data rows", dataRows(sheet).length === 25);
}

// ── 5. foreign pre-filled sheet (user's own header) is NOT clobbered + no dup on re-sync ──
{
  let sheet = [["My header", "stuff"], ["x", "y"]]; // sheet that isn't ours
  const rows = [["d1", "2026-06-01", "Food", "9.00", ""]];
  const p = planSheetSync(sheet, rows, HEADER);
  check("foreign sheet: header NOT overwritten", p.writeHeader === false);
  applyPlan(sheet, p, HEADER);
  check("foreign sheet: row 1 (user header) intact", sheet[0][0] === "My header");
  const p2 = planSheetSync(sheet, rows, HEADER);
  check("foreign sheet: re-sync idempotent (no dup append)", p2.appends.length === 0 && p2.updates.length === 0);
}

// ── 6. duplicate IDs within one incoming batch are de-duped ──
{
  let sheet = [];
  const dupes = [["e1", "2026-06-01", "Food", "5.00", ""], ["e1", "2026-06-01", "Food", "5.00", ""]];
  const p = planSheetSync(sheet, dupes, HEADER);
  check("dup incoming IDs: only 1 append", p.appends.length === 1);
}

console.log(failures === 0 ? "\nALL SHEET-SYNC TESTS PASSED ✅" : `\n${failures} TEST(S) FAILED ❌`);
process.exit(failures === 0 ? 0 : 1);
