import { useState } from "react";
import { THEME, CAT } from "../constants.js";
import { setPasscode, clearPasscode, verifyPasscode, AuthError } from "../lib/cloudStore.js";

// Local preview (`npm run dev`) has no backend, so the passcode can't be verified
// against the server. Accept any non-empty passcode there so the gate can still be
// demoed (lock → re-enter). Production keeps the real server check.
const PREVIEW = import.meta.env.DEV;

// Passcode lock shown before the app loads. On success, calls onUnlock().
export default function PasscodeGate({ onUnlock }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e?.preventDefault();
    const pass = value.trim();
    if (!pass || busy) return;
    setBusy(true);
    setError("");
    setPasscode(pass);
    if (PREVIEW) { onUnlock(); return; } // no backend locally — accept and continue
    try {
      await verifyPasscode();
      onUnlock();
    } catch (err) {
      clearPasscode();
      setError(err instanceof AuthError ? "Wrong passcode — try again." : (err.message || "Couldn't reach the server."));
      setBusy(false);
    }
  }

  return (
    <div style={{ minHeight: "100vh", background: THEME.bg, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: THEME.font, padding: 20 }}>
      <form onSubmit={submit} style={{ width: "100%", maxWidth: 340, display: "flex", flexDirection: "column", gap: 16, textAlign: "center" }}>
        <div style={{ fontSize: 48 }}>{CAT.mascot}</div>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: THEME.text }}>Personal Dashboard</div>
          <div style={{ fontSize: 12, color: THEME.textFaint, marginTop: 4 }}>enter your passcode to continue</div>
        </div>
        <input
          type="password"
          inputMode="text"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="passcode"
          style={{ background: THEME.surface, border: `1px solid ${error ? THEME.accentDeep : THEME.border}`, borderRadius: 12, color: THEME.text, fontSize: 16, fontFamily: "inherit", padding: "12px 14px", textAlign: "center", outline: "none" }}
        />
        <button
          type="submit"
          disabled={busy || !value.trim()}
          style={{ background: `${THEME.accent}22`, border: `1px solid ${THEME.accent}66`, borderRadius: 12, color: THEME.accent, fontWeight: 700, fontSize: 15, fontFamily: "inherit", padding: "12px", cursor: busy || !value.trim() ? "not-allowed" : "pointer", opacity: busy || !value.trim() ? 0.5 : 1 }}
        >
          {busy ? "checking…" : "Unlock"}
        </button>
        {error && <div style={{ fontSize: 12, color: THEME.accentDeep }}>{error}</div>}
      </form>
    </div>
  );
}
