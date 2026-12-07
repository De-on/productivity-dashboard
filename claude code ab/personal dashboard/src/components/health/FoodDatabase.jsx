import { useState } from "react";
import { HEALTH, THEME } from "../../constants.js";
import { NumberInput } from "../ui/ui.jsx";
import { num, cleanText } from "../../lib/validate.js";

// 📚 Food database — saved presets (meals, snacks, single ingredients).
// The Food log's "Add food" form can auto-fill from these. Auto-filling COPIES
// the numbers into the form, so editing a logged item never changes the preset.
const uid = () => `fp-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

// Every preset says what its numbers are FOR:
//   unit "g" / "ml"  → "per 100 g", "per 250 ml"      (per = the amount)
//   unit "serving"   → "per 4 pieces", "per 1 plate"  (per = how many, `serving` = what they're called)
// Older presets stored a free-text serving like "4" or "4 pieces"; basis() reads the
// leading number out of that, so "4" now means "the numbers are for 4 servings".
export const isMeasured = (p) => p?.unit === "g" || p?.unit === "ml";
export function basis(p) {
  if (isMeasured(p)) return { per: Number(p.per) > 0 ? Number(p.per) : 100, label: p.unit, measured: true };
  const raw = String(p?.serving ?? "").trim();
  const m = raw.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
  const hasPer = Number(p?.per) > 0;
  const per = hasPer ? Number(p.per) : m ? Number(m[1]) : 1;
  const label = hasPer ? raw : m ? m[2] : raw;
  return { per: per > 0 ? per : 1, label: label || "serving", measured: false };
}
// "serving" reads better plural when you have more than one
export const unitWord = (b, amount) => (b.measured ? b.label : b.label === "serving" && Number(amount) !== 1 ? "servings" : b.label);
export const perLabel = (p) => {
  const b = basis(p);
  return b.measured ? `per ${b.per} ${b.label}` : b.per === 1 ? `per ${b.label}` : `per ${b.per} ${unitWord(b, b.per)}`;
};

export const PRESET_KINDS = [
  { key: "meal",       label: "Meals",       emoji: "🍱" },
  { key: "snack",      label: "Snacks",      emoji: "🍿" },
  { key: "drink",      label: "Drinks",      emoji: "🥤" },
  { key: "sauce",      label: "Sauces",      emoji: "🥫" },
  { key: "ingredient", label: "Ingredients", emoji: "🥚" },
];
const FIELDS = [
  { key: "kcal",    label: "CALORIES", short: "kcal", unit: "kcal", max: 20000 },
  { key: "protein", label: "PROTEIN",  short: "P",    unit: "g",    max: 1000, step: "0.1" },
  { key: "fibre",   label: "FIBRE",    short: "Fb",   unit: "g",    max: 1000, step: "0.1" },
  { key: "sugar",   label: "SUGAR",    short: "S",    unit: "g",    max: 10000 },
  { key: "sodium",  label: "SODIUM",   short: "Na",   unit: "mg",   max: 100000 },
];

// Standardised to 100 g/ml. Needs a weight: grams/ml presets already have one; a serving
// preset only if you told it what the portion weighs. Otherwise null (can't compare).
export function per100(p) {
  const b = basis(p);
  const w = b.measured ? b.per : Number(p?.weight) || 0;
  if (!w) return null;
  const f = 100 / w;
  return Object.fromEntries(FIELDS.map((x) => [x.key, (Number(p[x.key]) || 0) * f]));
}
const fmt = (v, key) => { const n = Number(v) || 0; return key === "kcal" || key === "sodium" ? Math.round(n) : Math.round(n * 10) / 10; };

export default function FoodDatabase({ presets = [], isMobile, savePreset, deletePreset, movePreset }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState("manual");   // manual | name | kcal | protein | fibre | sugar | sodium
  const [dir, setDir] = useState("desc");
  const [std, setStd] = useState(false);        // false = as keyed in · true = standardised per 100 g/ml
  const [editing, setEditing] = useState(null); // preset object, or { kind } for a new one
  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 18, padding: isMobile ? 16 : 20 };
  const match = (p) => `${p.name} ${p.brand || ""}`.toLowerCase().includes(q.trim().toLowerCase());
  const valueOf = (p, key) => (std ? per100(p)?.[key] ?? null : Number(p[key]) || 0);
  const canReorder = sort === "manual" && !q.trim();
  const chip = (on) => ({ background: on ? `${HEALTH.primary}1e` : "transparent", border: `1px solid ${on ? HEALTH.primary : THEME.border}`, color: on ? HEALTH.primary : THEME.textDim, borderRadius: 999, padding: "6px 12px", fontSize: 12, fontWeight: 700, fontFamily: "inherit", cursor: "pointer", touchAction: "manipulation" });

  function ordered(kind) {
    const list = presets.filter((p) => (p.kind || "meal") === kind && match(p));
    if (sort === "manual") return list;                       // your own order
    if (sort === "name") return [...list].sort((a, b) => a.name.localeCompare(b.name));
    return [...list].sort((a, b) => {
      const va = valueOf(a, sort), vb = valueOf(b, sort);
      if (va === null && vb === null) return 0;
      if (va === null) return 1;                              // can't be standardised → bottom
      if (vb === null) return -1;
      return dir === "asc" ? va - vb : vb - va;
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, color: THEME.text }}>
      <div style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
        <div style={{ fontSize: 19, fontWeight: 800 }}>Food database 📚</div>
        <div style={{ fontSize: 13, color: THEME.textDim, lineHeight: 1.5 }}>
          Save meals, snacks and ingredients. Each one says what its numbers are for (per 100 g, per 250 ml, per 4 pieces...). In the Food log, type a name to auto-fill, then change any number without touching the preset.
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="🔍 Search name or brand" style={input(false)} />

        {/* sort / filter */}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <select value={sort} onChange={(e) => setSort(e.target.value)} style={{ ...input(false), flex: 1, cursor: "pointer" }}>
              <option value="manual">↕ My order</option>
              <option value="name">A–Z</option>
              {FIELDS.map((f) => <option key={f.key} value={f.key}>Sort by {f.label.toLowerCase()}</option>)}
            </select>
            {sort !== "manual" && sort !== "name" && (
              <button onClick={() => setDir(dir === "desc" ? "asc" : "desc")} title="Flip order" style={{ ...chip(false), padding: "10px 14px", fontSize: 13 }}>{dir === "desc" ? "High → low" : "Low → high"}</button>
            )}
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
            <button onClick={() => setStd(false)} style={chip(!std)}>As keyed in</button>
            <button onClick={() => setStd(true)} style={chip(std)}>Per 100 g / ml</button>
            {std && <span style={{ fontSize: 10.5, color: THEME.textFaint }}>Servings need a weight to compare.</span>}
          </div>
        </div>
      </div>

      {PRESET_KINDS.map((k) => {
        const list = ordered(k.key);
        return (
          <div key={k.key} style={{ ...card, padding: 0, overflow: "hidden" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, padding: isMobile ? "14px 16px" : "16px 18px" }}>
              <span style={{ fontSize: 22 }}>{k.emoji}</span>
              <div style={{ flex: 1, fontSize: 16, fontWeight: 800 }}>{k.label} <span style={{ fontSize: 12, color: THEME.textFaint, fontWeight: 600 }}>({list.length})</span></div>
              <button onClick={() => setEditing({ kind: k.key })} title={`Add ${k.label.toLowerCase()}`} style={plusBtn}>+</button>
            </div>
            {list.length > 0 && (
              <div style={{ borderTop: `1px solid ${THEME.border}`, padding: "4px 14px 8px 18px" }}>
                {list.map((p, i) => {
                  const std100 = std ? per100(p) : null;
                  const shown = std ? std100 : p;
                  return (
                    <div key={p.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "9px 0", borderBottom: `1px dashed ${THEME.border}` }}>
                      <div onClick={() => setEditing(p)} style={{ flex: 1, minWidth: 0, cursor: "pointer" }}>
                        <div style={{ fontSize: 14, fontWeight: 700 }}>{p.name} <span style={{ fontWeight: 500, color: THEME.textFaint }}>· {std ? "per 100 g/ml" : perLabel(p)}</span></div>
                        <div style={{ fontSize: 11.5, color: THEME.textDim, marginTop: 2 }}>
                          {shown
                            ? `${fmt(shown.kcal, "kcal")} kcal · P ${fmt(shown.protein, "protein")}g · Fb ${fmt(shown.fibre, "fibre")}g · S ${fmt(shown.sugar, "sugar")}g · Na ${fmt(shown.sodium, "sodium")}mg`
                            : "add what one portion weighs (tap to edit) to compare per 100 g"}
                        </div>
                      </div>
                      {p.brand && <span title="Brand" style={brandTag}>{p.brand}</span>}
                      {canReorder ? (
                        <div style={{ display: "flex", flexDirection: "column", gap: 2, flexShrink: 0 }}>
                          <button onClick={() => movePreset?.(p.id, -1)} disabled={i === 0} title="Move up" style={arrow(i === 0)}>▲</button>
                          <button onClick={() => movePreset?.(p.id, 1)} disabled={i === list.length - 1} title="Move down" style={arrow(i === list.length - 1)}>▼</button>
                        </div>
                      ) : (
                        <span onClick={() => setEditing(p)} style={{ fontSize: 12, color: HEALTH.primary, fontWeight: 700, cursor: "pointer" }}>Edit</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
      {!canReorder && <div style={{ fontSize: 11, color: THEME.textFaint, textAlign: "center" }}>Pick "↕ My order" and clear the search to move items up and down.</div>}

      {editing && (
        <PresetModal
          preset={editing}
          onClose={() => setEditing(null)}
          onSave={(p) => { savePreset(p); setEditing(null); }}
          onDelete={editing.id ? () => { deletePreset(editing.id); setEditing(null); } : null}
        />
      )}
    </div>
  );
}

function PresetModal({ preset, onClose, onSave, onDelete }) {
  const b0 = basis(preset);
  const [name, setName] = useState(preset.name || "");
  const [brand, setBrand] = useState(preset.brand || "");
  const [kind, setKind] = useState(preset.kind || "meal");
  // new ingredients default to grams; drinks to ml; meals/snacks to servings
  const [unit, setUnit] = useState(preset.unit || (preset.id ? "serving" : preset.kind === "ingredient" ? "g" : preset.kind === "drink" ? "ml" : "serving"));
  const [per, setPer] = useState(String(preset.id || preset.unit ? b0.per : unit === "g" ? 100 : 1));
  const [label, setLabel] = useState(preset.id && !isMeasured(preset) && b0.label !== "serving" ? b0.label : "");
  const [weight, setWeight] = useState(preset.weight ? String(preset.weight) : "");
  const [vals, setVals] = useState(() => Object.fromEntries(FIELDS.map((f) => [f.key, preset[f.key] != null ? String(preset[f.key]) : ""])));
  const [confirmDel, setConfirmDel] = useState(false);
  const measured = unit === "g" || unit === "ml";
  const nameN = cleanText(name, 60);
  const perN = num(per, { min: 0.1, max: 100000 });
  const weightN = weight === "" ? 0 : num(weight, { min: 1, max: 100000 });
  const parsed = Object.fromEntries(FIELDS.map((f) => [f.key, vals[f.key] === "" ? 0 : num(vals[f.key], { min: 0, max: f.max })]));
  const ok = !!nameN && vals.kcal !== "" && FIELDS.every((f) => parsed[f.key] !== null) && perN !== null && weightN !== null;
  const save = () => ok && onSave({
    id: preset.id || uid(), name: nameN, kind, unit, per: perN,
    ...(cleanText(brand, 30) ? { brand: cleanText(brand, 30) } : {}),
    serving: measured ? "" : cleanText(label, 20),
    ...(!measured && weightN ? { weight: weightN } : {}),
    ...parsed,
  });
  const pickUnit = (u) => {
    setUnit(u);
    // swap the sensible default when switching between "per 100 g" and "per 1 serving"
    if (u !== "serving" && (per === "" || per === "1")) setPer("100");
    if (u === "serving" && per === "100") setPer("1");
  };
  const seg = (on) => ({ flex: "1 1 auto", padding: "9px 10px", borderRadius: 10, fontFamily: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer", border: `1px solid ${on ? HEALTH.primary : THEME.border}`, background: on ? `${HEALTH.primary}1e` : "transparent", color: on ? HEALTH.primary : THEME.textDim });

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(20,24,30,0.45)", zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ background: THEME.surface, color: THEME.text, borderRadius: 18, padding: 22, width: "100%", maxWidth: "min(440px, 94vw)", maxHeight: "90vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: 14, boxShadow: "0 20px 60px rgba(0,0,0,0.25)" }}>
        <div style={{ fontSize: 17, fontWeight: 800 }}>{preset.id ? "Edit preset" : "New preset"}</div>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {PRESET_KINDS.map((k) => (
            <button key={k.key} onClick={() => setKind(k.key)} style={seg(kind === k.key)}>{k.emoji} {k.label.slice(0, -1)}</button>
          ))}
        </div>
        <div><div style={lbl}>NAME</div><input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "ingredient" ? "e.g. sweet potato" : kind === "sauce" ? "e.g. sriracha" : kind === "drink" ? "e.g. oat milk latte" : "e.g. chicken rice"} style={input(false)} /></div>
        <div><div style={lbl}>BRAND (optional)</div><input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="e.g. Huy Fong, Nissin, homemade" style={input(false)} /></div>

        <div>
          <div style={lbl}>MEASURED IN</div>
          <div style={{ display: "flex", gap: 6 }}>
            <button onClick={() => pickUnit("g")} style={seg(unit === "g")}>⚖️ Grams</button>
            <button onClick={() => pickUnit("ml")} style={seg(unit === "ml")}>🧃 ml</button>
            <button onClick={() => pickUnit("serving")} style={seg(unit === "serving")}>🍽️ Servings</button>
          </div>
        </div>
        {measured ? (
          <div><div style={lbl}>THE NUMBERS BELOW ARE PER … {unit.toUpperCase()}</div><NumberInput min="0" value={per} onChange={setPer} placeholder="100" style={input(perN === null)} /></div>
        ) : (
          <>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 2fr", gap: 10 }}>
              <div><div style={lbl}>NUMBERS ARE FOR</div><NumberInput min="0" value={per} onChange={setPer} placeholder="1" style={input(perN === null)} /></div>
              <div><div style={lbl}>WHAT IS ONE? (optional)</div><input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. piece, plate, packet" style={input(false)} /></div>
            </div>
            <div>
              <div style={lbl}>THAT PORTION WEIGHS (g or ml, optional)</div>
              <NumberInput min="0" value={weight} onChange={setWeight} placeholder="lets you compare per 100 g" style={input(weightN === null)} />
            </div>
          </>
        )}
        <div style={{ fontSize: 11, color: THEME.textFaint, marginTop: -6 }}>
          {measured ? `Example: 80 kcal per 100 ${unit}. In the Food log you type how many ${unit} you had.` : `Example: numbers for 4 pieces → type 4 and "piece". In the Food log you type how many pieces you had (1 = a quarter of what's below).`}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
          {FIELDS.map((f) => (
            <div key={f.key}>
              <div style={lbl}>{f.label} ({f.unit})</div>
              <NumberInput min="0" step={f.step} value={vals[f.key]} onChange={(v) => setVals((s) => ({ ...s, [f.key]: v }))} placeholder="0" style={input(parsed[f.key] === null)} />
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
          {onDelete ? (
            <button onClick={() => (confirmDel ? onDelete() : setConfirmDel(true))} style={{ background: "transparent", border: "none", color: HEALTH.red, fontFamily: "inherit", fontSize: 13, fontWeight: 700, cursor: "pointer", padding: 0 }}>
              {confirmDel ? "Tap again to delete" : "Delete"}
            </button>
          ) : <span />}
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={onClose} style={softBtn}>Cancel</button>
            <button onClick={save} disabled={!ok} style={primaryBtn(ok)}>Save</button>
          </div>
        </div>
      </div>
    </div>
  );
}

function input(err) {
  return { background: THEME.surfaceAlt, border: `1px solid ${err ? HEALTH.red : THEME.border}`, borderRadius: 10, color: THEME.text, fontSize: 15, fontFamily: "inherit", padding: "11px 13px", width: "100%", boxSizing: "border-box", outline: "none" };
}
const lbl = { fontSize: 11, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.06em", marginBottom: 6 };
const plusBtn = { width: 38, height: 38, borderRadius: "50%", border: "none", background: `${HEALTH.primary}1a`, color: HEALTH.primary, fontSize: 22, fontWeight: 700, cursor: "pointer", flexShrink: 0, lineHeight: 1, touchAction: "manipulation" };
const brandTag = { fontSize: 10.5, fontWeight: 700, color: HEALTH.primary, background: `${HEALTH.primary}18`, border: `1px solid ${HEALTH.primary}44`, borderRadius: 999, padding: "2px 9px", whiteSpace: "nowrap", maxWidth: 110, overflow: "hidden", textOverflow: "ellipsis", flexShrink: 0 };
const arrow = (off) => ({ width: 30, height: 22, border: `1px solid ${THEME.border}`, borderRadius: 6, background: "transparent", color: off ? THEME.textFaint : HEALTH.primary, opacity: off ? 0.35 : 1, fontSize: 10, cursor: off ? "default" : "pointer", lineHeight: 1, padding: 0, touchAction: "manipulation" });
const softBtn = { background: `${HEALTH.primary}14`, border: "none", borderRadius: 12, color: HEALTH.primary, fontSize: 14, fontWeight: 700, fontFamily: "inherit", padding: "12px 18px", cursor: "pointer", touchAction: "manipulation" };
function primaryBtn(on) { return { background: on ? HEALTH.primary : THEME.border, border: "none", borderRadius: 12, color: "#fff", fontSize: 14, fontWeight: 700, fontFamily: "inherit", padding: "12px 20px", cursor: on ? "pointer" : "not-allowed", opacity: on ? 1 : 0.7, touchAction: "manipulation" }; }
