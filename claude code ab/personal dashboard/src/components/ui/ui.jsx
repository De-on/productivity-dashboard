import { useState, useEffect } from "react";
import { THEME } from "../../constants.js";

export function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

// True on narrow (phone) viewports. Drives mobile layout switches.
export function useIsMobile(maxWidth = 640) {
  const query = `(max-width: ${maxWidth}px)`;
  const [mobile, setMobile] = useState(() =>
    typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query).matches : false
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const mql = window.matchMedia(query);
    const onChange = (e) => setMobile(e.matches);
    mql.addEventListener ? mql.addEventListener("change", onChange) : mql.addListener(onChange);
    setMobile(mql.matches);
    return () => { mql.removeEventListener ? mql.removeEventListener("change", onChange) : mql.removeListener(onChange); };
  }, [query]);
  return mobile;
}

// Number input that blocks the junk `type=number` normally allows: the letter
// "e"/"E" (scientific notation), "+", and (when allowNegative is false) "-".
// Also stops the mouse wheel from silently changing the value.
export function NumberInput({ value, onChange, allowNegative = false, style, ...rest }) {
  const blocked = allowNegative ? ["e", "E", "+"] : ["e", "E", "+", "-"];
  return (
    <input
      type="number"
      inputMode={allowNegative ? "text" : "decimal"}
      value={value}
      onChange={(e) => {
        let v = e.target.value;
        if (!allowNegative && v.startsWith("-")) v = v.replace(/-/g, "");
        onChange(v);
      }}
      onKeyDown={(e) => { if (blocked.includes(e.key)) e.preventDefault(); }}
      onWheel={(e) => e.currentTarget.blur()}
      style={style}
      {...rest}
    />
  );
}

export function inputStyle() {
  return {
    background: THEME.bg,
    border: `1px solid ${THEME.border}`,
    borderRadius: 8,
    color: THEME.text,
    padding: "8px 12px",
    fontSize: 13,
    fontFamily: "inherit",
    width: "100%",
    boxSizing: "border-box",
  };
}

// Shared centred label/value stat (used across finance + health views).
export function Stat({ label, value, sub, color, size = 16, weight = 700, letterSpacing = "0.08em", labelWeight = 700 }) {
  return (
    <div style={{ textAlign: "center" }}>
      <div style={{ fontSize: 9, fontWeight: labelWeight, color: THEME.textFaint, letterSpacing }}>{label}</div>
      <div style={{ fontSize: size, fontWeight: weight, color, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>{value}</div>
      {sub != null && <div style={{ fontSize: 9, color: THEME.textFaint }}>{sub}</div>}
    </div>
  );
}

// Shared segmented toggle. `flex` makes it stretch (period/summary style).
export function Seg({ active, onClick, accent, flex, children }) {
  return (
    <button onClick={onClick} style={{
      flex: flex ? 1 : undefined, background: active ? `${accent}22` : "transparent",
      border: `1px solid ${active ? accent : THEME.border}`, borderRadius: 9,
      color: active ? accent : THEME.textDim, fontSize: 12, fontWeight: 700,
      fontFamily: "inherit", padding: flex ? "9px 0" : "6px 12px", cursor: "pointer", touchAction: "manipulation",
    }}>{children}</button>
  );
}

export function DragHandle() {
  return (
    <div style={{ cursor: "grab", color: THEME.borderLit, fontSize: 14, padding: "0 4px", userSelect: "none", lineHeight: 1 }}>
      ⠿
    </div>
  );
}
