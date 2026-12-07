import StatsBar from "./StatsBar.jsx";
import { useNow } from "./ui/ui.jsx";
import { LOG_TYPES, relativeTime } from "../lib/changelog.js";
import { THEME, STATUS, CAT } from "../constants.js";

function catReaction(pct) {
  if (pct >= 100) return `purrfect ${CAT.love}`;
  if (pct >= 75) return `almost there ${CAT.love}`;
  if (pct >= 40) return `good progress ${CAT.mascot}`;
  if (pct > 0) return `just getting started ${CAT.paw}`;
  return `the cat is waiting ${CAT.nap}`;
}

function Card({ children, style }) {
  return (
    <div style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 14, padding: 18, ...style }}>
      {children}
    </div>
  );
}

export default function Overview({ data, changelog }) {
  const now = useNow(30000);
  const allItems = Object.values(data).flatMap((c) => c.sections.flatMap((s) => s.items));
  const total = allItems.length;
  const counts = { todo: 0, wip: 0, done: 0, blocked: 0 };
  allItems.forEach((i) => counts[i.status]++);
  const pct = total ? Math.round((counts.done / total) * 100) : 0;

  const completed = changelog.filter((e) => e.type === "complete").slice(0, 5);
  const recent = changelog.slice(0, 8);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* headline */}
      <Card>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: 12 }}>
          <div>
            <div style={{ fontSize: 11, color: THEME.textFaint, letterSpacing: "0.1em" }}>COMPLETION</div>
            <div style={{ fontSize: 44, fontWeight: 700, color: STATUS.done.color, lineHeight: 1 }}>{pct}%</div>
            <div style={{ fontSize: 12, color: THEME.textDim, marginTop: 4 }}>{catReaction(pct)}</div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 30, fontWeight: 700, color: THEME.text }}>{counts.done}<span style={{ color: THEME.textFaint, fontSize: 18 }}> / {total}</span></div>
            <div style={{ fontSize: 11, color: THEME.textFaint, letterSpacing: "0.08em" }}>TASKS DONE</div>
          </div>
        </div>
        {/* progress bar */}
        <div style={{ height: 10, background: THEME.bg, borderRadius: 6, marginTop: 14, overflow: "hidden", border: `1px solid ${THEME.border}` }}>
          <div style={{ width: `${pct}%`, height: "100%", background: `linear-gradient(90deg, ${THEME.accent}, ${STATUS.done.color})`, transition: "width 0.4s" }} />
        </div>
      </Card>

      {/* status breakdown */}
      <div>
        <SectionLabel>STATUS BREAKDOWN</SectionLabel>
        <StatsBar counts={counts} />
      </div>

      {/* per-company progress */}
      <div>
        <SectionLabel>BY COMPANY</SectionLabel>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {Object.entries(data).map(([key, c]) => {
            const items = c.sections.flatMap((s) => s.items);
            const done = items.filter((i) => i.status === "done").length;
            const p = items.length ? Math.round((done / items.length) * 100) : 0;
            return (
              <Card key={key} style={{ padding: 14 }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 8 }}>
                  <span style={{ fontWeight: 700, color: c.color, fontSize: 13 }}>{c.label}</span>
                  <span style={{ fontSize: 12, color: THEME.textDim }}>{done}/{items.length} · {p}%</span>
                </div>
                <div style={{ height: 8, background: THEME.bg, borderRadius: 5, overflow: "hidden", border: `1px solid ${THEME.border}` }}>
                  <div style={{ width: `${p}%`, height: "100%", background: c.color, transition: "width 0.4s" }} />
                </div>
              </Card>
            );
          })}
        </div>
      </div>

      {/* recently completed */}
      <div>
        <SectionLabel>{CAT.love} RECENTLY COMPLETED</SectionLabel>
        <Card style={{ padding: 14 }}>
          {completed.length === 0 ? (
            <Empty>no completed tasks logged yet</Empty>
          ) : (
            completed.map((e) => (
              <Row key={e.id}>
                <span style={{ color: STATUS.done.color }}>✅</span>
                <span style={{ flex: 1, color: THEME.text, fontSize: 12.5 }}>{e.summary}</span>
                <span style={{ color: THEME.textFaint, fontSize: 11 }}>{relativeTime(e.ts, now)}</span>
              </Row>
            ))
          )}
        </Card>
      </div>

      {/* recent activity */}
      <div>
        <SectionLabel>RECENT ACTIVITY</SectionLabel>
        <Card style={{ padding: 14 }}>
          {recent.length === 0 ? (
            <Empty>nothing yet — make a move {CAT.paw}</Empty>
          ) : (
            recent.map((e) => {
              const t = LOG_TYPES[e.type] || {};
              return (
                <Row key={e.id}>
                  <span>{t.icon}</span>
                  <span style={{ color: t.color, fontSize: 10, fontWeight: 700, width: 64, flexShrink: 0 }}>{(t.label || e.type).toUpperCase()}</span>
                  <span style={{ flex: 1, color: THEME.textDim, fontSize: 12 }}>{e.summary}</span>
                  <span style={{ color: THEME.textFaint, fontSize: 11 }}>{relativeTime(e.ts, now)}</span>
                </Row>
              );
            })
          )}
        </Card>
      </div>
    </div>
  );
}

function SectionLabel({ children }) {
  return <div style={{ fontSize: 11, fontWeight: 700, color: THEME.accent, letterSpacing: "0.12em", opacity: 0.9, marginBottom: 8 }}>{children}</div>;
}
function Row({ children }) {
  return <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 2px", borderBottom: `1px solid ${THEME.bg}` }}>{children}</div>;
}
function Empty({ children }) {
  return <div style={{ color: THEME.textFaint, fontSize: 12, fontStyle: "italic", padding: "4px 2px" }}>{children}</div>;
}
