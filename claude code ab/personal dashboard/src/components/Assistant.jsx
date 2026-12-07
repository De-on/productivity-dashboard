import { useState, useRef, useEffect } from "react";
import { THEME, CAT, STATUS } from "../constants.js";
import { assistantChat } from "../lib/cloudStore.js";

const SUGGESTIONS = [
  "What should I focus on today?",
  "Plan my week in order.",
  "Break my biggest task into steps.",
  "What am I avoiding?",
];

const FIELD_LABELS = { task: "Title", status: "Status", duration: "Duration", dueDate: "Due date", time: "Time", note: "Note" };
const localDateKey = () => { const d = new Date(); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

export default function Assistant({ data, onApplyChange, messages, setMessages, resolved, setResolved, onClear }) {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading]);

  // compact JSON snapshot — includes id + company key so the AI can target tasks
  function buildContext() {
    const flat = Object.entries(data).flatMap(([cKey, c]) =>
      c.sections.flatMap((s) => s.items.map((it) => ({
        id: String(it.id), company: cKey, area: c.label, section: s.title,
        task: it.task, status: it.status, duration: it.duration || "",
        dueDate: it.dueDate || "", time: it.time || "", note: it.note || "",
      })))
    );
    return JSON.stringify(flat);
  }

  // find a task's current title by id (for displaying update proposals)
  function titleFor(taskId) {
    for (const c of Object.values(data)) for (const s of c.sections) {
      const it = s.items.find((i) => String(i.id) === String(taskId));
      if (it) return it.task;
    }
    return null;
  }

  async function send(text) {
    const content = (text ?? input).trim();
    if (!content || loading) return;
    const next = [...messages, { role: "user", content }];
    setMessages(next);
    setInput("");
    setError("");
    setLoading(true);
    try {
      const sendable = next.map(({ role, content }) => ({ role, content }));
      const { reply, proposals } = await assistantChat(sendable, buildContext(), localDateKey());
      setMessages([...next, { role: "assistant", content: reply || "(no response)", proposals: proposals || [] }]);
    } catch (e) {
      setError(e.message || "Request failed");
    } finally {
      setLoading(false);
    }
  }

  function applyChange(mi, ci, change) {
    const ok = onApplyChange?.(change);
    setResolved((r) => ({ ...r, [`${mi}:${ci}`]: ok === false ? "error" : "applied" }));
  }
  function dismiss(mi, ci) {
    setResolved((r) => ({ ...r, [`${mi}:${ci}`]: "dismissed" }));
  }
  function applyAll(mi, proposals) {
    proposals.forEach((ch, ci) => { if (!resolved[`${mi}:${ci}`]) applyChange(mi, ci, ch); });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: THEME.accent, letterSpacing: "0.12em" }}>
          {CAT.mascot} PLANNING COACH
        </div>
        {messages.length > 0 && (
          <button
            onClick={() => { onClear?.(); setError(""); }}
            title="Clear the conversation"
            style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, fontSize: 11, fontFamily: "inherit", padding: "4px 10px", cursor: "pointer" }}
          >
            ✕ Clear chat
          </button>
        )}
      </div>

      {/* conversation */}
      <div style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 14, padding: 14, minHeight: 280, display: "flex", flexDirection: "column", gap: 12 }}>
        {messages.length === 0 && (
          <div style={{ color: THEME.textFaint, fontSize: 13, lineHeight: 1.5 }}>
            I'll help you decide what to do, in what order, and how long it'll really take — and I'll keep you honest. {CAT.paw}
            <div style={{ marginTop: 6, fontSize: 11 }}>I can propose changes to your tasks (schedule them, add step-by-step notes). You approve before anything changes.</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14 }}>
              {SUGGESTIONS.map((s) => (
                <button key={s} onClick={() => send(s)} style={{ background: THEME.surfaceAlt, border: `1px solid ${THEME.border}`, borderRadius: 16, color: THEME.textDim, fontSize: 12, fontFamily: "inherit", padding: "6px 12px", cursor: "pointer" }}>{s}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, mi) => (
          <div key={mi} style={{ alignSelf: m.role === "user" ? "flex-end" : "flex-start", maxWidth: "92%", display: "flex", flexDirection: "column", gap: 8 }}>
            <div style={{
              alignSelf: m.role === "user" ? "flex-end" : "flex-start",
              background: m.role === "user" ? `${THEME.accent}22` : THEME.surfaceAlt,
              border: `1px solid ${m.role === "user" ? `${THEME.accent}55` : THEME.border}`,
              borderRadius: 12, padding: "9px 13px", fontSize: 13, color: THEME.text, whiteSpace: "pre-wrap", lineHeight: 1.5,
            }}>{m.content}</div>

            {/* proposed changes */}
            {m.proposals?.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {m.proposals.map((ch, ci) => {
                  const key = `${mi}:${ci}`;
                  const state = resolved[key];
                  const isCreate = ch.action === "create";
                  const title = isCreate ? (ch.fields?.task || "new task") : (titleFor(ch.taskId) || ch.fields?.task || "task");
                  return (
                    <ProposalCard
                      key={ci} change={ch} title={title} isCreate={isCreate} state={state}
                      onApply={() => applyChange(mi, ci, ch)} onDismiss={() => dismiss(mi, ci)}
                    />
                  );
                })}
                {m.proposals.length > 1 && m.proposals.some((_, ci) => !resolved[`${mi}:${ci}`]) && (
                  <button onClick={() => applyAll(mi, m.proposals)} style={{ alignSelf: "flex-start", background: `${STATUS.done.color}22`, border: `1px solid ${STATUS.done.color}66`, borderRadius: 9, color: STATUS.done.color, fontWeight: 700, fontSize: 12, fontFamily: "inherit", padding: "6px 12px", cursor: "pointer" }}>
                    ✓ Approve all
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
        {loading && <div style={{ color: THEME.textFaint, fontSize: 12, fontStyle: "italic" }}>{CAT.paw} thinking…</div>}
        <div ref={endRef} />
      </div>

      {error && (
        <div style={{ background: "rgba(255,94,58,0.12)", border: `1px solid ${THEME.accentDeep}55`, borderRadius: 10, padding: "8px 12px", fontSize: 12, color: THEME.text }}>
          {error}
        </div>
      )}

      {/* composer */}
      <div style={{ display: "flex", gap: 8 }}>
        <textarea
          value={input}
          rows={2}
          placeholder="Ask the coach…  (Enter to send, Shift+Enter for newline)"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          style={{ flex: 1, background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 10, color: THEME.text, fontSize: 13, fontFamily: "inherit", padding: "10px 12px", resize: "vertical", boxSizing: "border-box" }}
        />
        <button
          onClick={() => send()}
          disabled={loading || !input.trim()}
          style={{ background: `${THEME.accent}20`, border: `1px solid ${THEME.accent}60`, borderRadius: 10, color: THEME.accent, fontWeight: 700, fontSize: 13, fontFamily: "inherit", padding: "0 20px", cursor: loading || !input.trim() ? "not-allowed" : "pointer", opacity: loading || !input.trim() ? 0.5 : 1 }}
        >Send</button>
      </div>
      <div style={{ fontSize: 10, color: THEME.textFaint }}>
        Powered by Claude (Sonnet). Proposed changes only apply after you approve them. {CAT.paw}
      </div>
    </div>
  );
}

// ── a single proposed change, with approve / dismiss ──────────────
function ProposalCard({ change, title, isCreate, state, onApply, onDismiss }) {
  const fields = change.fields || {};
  const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
  const done = state === "applied";
  const dismissed = state === "dismissed";
  const errored = state === "error";

  return (
    <div style={{
      background: THEME.bg, border: `1px solid ${done ? STATUS.done.color + "66" : THEME.borderLit}`,
      borderRadius: 11, padding: "10px 12px", opacity: dismissed ? 0.45 : 1,
    }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
        <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", color: isCreate ? THEME.accent2 : THEME.accent, textTransform: "uppercase" }}>
          {isCreate ? "＋ New task" : "✎ Update"}
        </span>
        <span style={{ fontSize: 13, fontWeight: 700, color: THEME.text }}>{title}</span>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 3, marginBottom: change.why ? 6 : 8 }}>
        {entries.map(([k, v]) => (
          <div key={k} style={{ fontSize: 12, color: THEME.textDim, display: "flex", gap: 6 }}>
            <span style={{ color: THEME.textFaint, minWidth: 64, flexShrink: 0 }}>{FIELD_LABELS[k] || k}</span>
            <span style={{ color: THEME.text, whiteSpace: "pre-wrap" }}>{String(v) === "" ? "—" : String(v)}</span>
          </div>
        ))}
      </div>
      {change.why && <div style={{ fontSize: 11, color: THEME.textFaint, fontStyle: "italic", marginBottom: 8 }}>{change.why}</div>}

      {done ? (
        <div style={{ fontSize: 11, fontWeight: 700, color: STATUS.done.color }}>✓ Applied</div>
      ) : dismissed ? (
        <div style={{ fontSize: 11, color: THEME.textFaint }}>dismissed</div>
      ) : (
        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={onApply} style={{ background: `${STATUS.done.color}22`, border: `1px solid ${STATUS.done.color}66`, borderRadius: 8, color: STATUS.done.color, fontWeight: 700, fontSize: 12, fontFamily: "inherit", padding: "5px 14px", cursor: "pointer" }}>Approve</button>
          <button onClick={onDismiss} style={{ background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 8, color: THEME.textDim, fontSize: 12, fontFamily: "inherit", padding: "5px 14px", cursor: "pointer" }}>Dismiss</button>
          {errored && <span style={{ fontSize: 11, color: THEME.accentDeep, alignSelf: "center" }}>couldn't apply</span>}
        </div>
      )}
    </div>
  );
}
