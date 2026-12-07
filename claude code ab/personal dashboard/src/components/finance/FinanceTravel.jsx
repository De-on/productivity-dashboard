import { useState, useMemo, useEffect } from "react";
import { THEME, CAT, CURRENCIES, TRAVEL_ZONES, MIN_DATE } from "../../constants.js";
import { inputStyle, NumberInput, Seg, Stat } from "../ui/ui.jsx";
import PhotoAttach from "../ui/PhotoAttach.jsx";
import Modal from "../modals/Modal.jsx";
import {
  dualTime, fmtSgd, makeInstant, nowTime, fetchRate, timeIn,
  tripEntries, tripBalances, settleUp, splitShares, toTripSheetRows, TRIP_SHEET_HEADER, myShareRow,
} from "../../lib/finance.js";
import { num, money, cleanText, validDateKey } from "../../lib/validate.js";
import { syncSheet } from "../../lib/cloudStore.js";
import { toast } from "../ui/Toaster.jsx";

// ✈️ Travel — its own home for trips: a foreign-currency expense entry, expense
// splitting with friends (who-owes-whom settle-up), a friend-friendly summary,
// PDF export and a one-way push to an existing Google Sheet. Travel expenses are
// stored as normal `log` entries tagged with `tripId`, so they also show up in
// your day-to-day totals — edit them here or there, it stays in sync.
const uid = () => `${Date.now()}-${Math.floor(performance.now() * 1000) % 1000}`;
const mid = () => `m_${Date.now()}_${Math.floor(performance.now() * 1000) % 1000}`;
const MAX_AMT = 10_000_000;
const SA_EMAIL = "spuds-portal@spuds-portal.iam.gserviceaccount.com";

export default function FinanceTravel({ finance, todayKey, isMobile, accent = THEME.accent, addExpense, updateExpense, deleteExpense, setFinanceConfig }) {
  const { trips = [], activeTripId, categories } = finance;
  const trip = trips.find((t) => t.id === activeTripId) || null;
  const [creating, setCreating] = useState(false);
  const [editingTrip, setEditingTrip] = useState(false);
  const [easyView, setEasyView] = useState(false);
  const [editEntry, setEditEntry] = useState(null);

  // auto-open the most recent trip when one exists but none is active
  useEffect(() => {
    if (!trip && trips.length) setFinanceConfig({ activeTripId: trips[trips.length - 1].id });
  }, [trips.length]); // eslint-disable-line

  const setTrips = (next) => setFinanceConfig({ trips: next });
  const updateTrip = (id, patch) => setTrips(trips.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  function createTrip(t, personalSheetId) {
    const cfg = { trips: [...trips, t], activeTripId: t.id };
    // capture the user's personal expense sheet the first time they say they have one
    if (personalSheetId && !finance.personalSheetId) cfg.personalSheetId = personalSheetId;
    setFinanceConfig(cfg);
    setCreating(false);
  }
  function removeTrip(id) {
    if (!confirm("Delete this trip? Its logged expenses stay in your finance history.")) return;
    const next = trips.filter((t) => t.id !== id);
    setFinanceConfig({ trips: next, activeTripId: next.length ? next[next.length - 1].id : null });
  }

  const entries = useMemo(() => tripEntries(finance.log, trip?.id), [finance.log, trip?.id]);
  const total = useMemo(() => money(entries.reduce((s, e) => s + (Number(e.amountSgd) || 0), 0)), [entries]);
  const balances = useMemo(() => tripBalances(entries, trip?.members || []), [entries, trip]);
  const settles = useMemo(() => settleUp(balances), [balances]);

  const card = { background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: isMobile ? 14 : 16 };
  const label = { fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 6 };

  // ── no trips yet ──
  if (!trips.length) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Intro accent={accent} />
        {creating ? (
          <TripForm accent={accent} isMobile={isMobile} todayKey={todayKey} hasPersonalSheet={!!finance.personalSheetId} onCancel={() => setCreating(false)} onSave={createTrip} />
        ) : (
          <button onClick={() => setCreating(true)} style={primaryBtn(true, accent)}>✈️ Plan a new trip</button>
        )}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* trip picker */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        {trips.map((t) => (
          <button key={t.id} onClick={() => setFinanceConfig({ activeTripId: t.id })} style={{
            background: t.id === activeTripId ? `${accent}26` : THEME.bg, border: `1px solid ${t.id === activeTripId ? accent : THEME.border}`,
            borderRadius: 20, color: t.id === activeTripId ? accent : THEME.textDim, fontSize: 12.5, fontWeight: 700, fontFamily: "inherit",
            padding: "7px 14px", cursor: "pointer", touchAction: "manipulation",
          }}>✈️ {t.name}</button>
        ))}
        <button onClick={() => setCreating(true)} style={{ background: "transparent", border: `1px dashed ${THEME.borderLit}`, borderRadius: 20, color: THEME.textDim, fontSize: 12.5, fontWeight: 700, fontFamily: "inherit", padding: "7px 14px", cursor: "pointer" }}>＋ New trip</button>
      </div>

      {creating && <TripForm accent={accent} isMobile={isMobile} todayKey={todayKey} hasPersonalSheet={!!finance.personalSheetId} onCancel={() => setCreating(false)} onSave={createTrip} />}

      {trip && (
        <>
          {/* trip header / overview */}
          <div style={{ ...card, background: `linear-gradient(135deg, ${accent}14, ${THEME.surface} 60%)`, border: `1px solid ${accent}3a` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10, flexWrap: "wrap" }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.12em" }}>TRIP TOTAL · {trip.dest || trip.name}</div>
                <div style={{ fontSize: isMobile ? 30 : 36, fontWeight: 700, color: accent, marginTop: 4, letterSpacing: "-0.02em", overflowWrap: "anywhere" }}>{fmtSgd(total)}</div>
                <div style={{ fontSize: 12, color: THEME.textDim, marginTop: 4 }}>
                  {entries.length} expense{entries.length === 1 ? "" : "s"} · {(trip.members || []).length} {(trip.members || []).length === 1 ? "person" : "people"}{trip.currency ? ` · ${trip.currency}` : ""}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <Seg active={easyView} onClick={() => setEasyView((v) => !v)} accent={accent}>{easyView ? "✎ Editing" : "👀 Easy view"}</Seg>
                <button onClick={() => setEditingTrip(true)} title="Trip settings" style={iconBtn}>⚙️</button>
              </div>
            </div>
          </div>

          {/* split summary + settle-up (always visible) */}
          <SplitSummary trip={trip} balances={balances} settles={settles} total={total} entries={entries} accent={accent} isMobile={isMobile} card={card} />

          {/* share row: PDF + Sheet */}
          <ShareRow trip={trip} entries={entries} balances={balances} settles={settles} total={total} updateTrip={updateTrip} accent={accent} card={card} label={label} />

          {/* entry form (hidden in easy view) */}
          {!easyView && (
            <TravelEntry trip={trip} categories={categories} methods={finance.methods} todayKey={todayKey} isMobile={isMobile} accent={accent} addExpense={addExpense} card={card} label={label} />
          )}

          {/* split tracking: pending → sync my share → confirmed table */}
          {(trip.members || []).length > 1 && (
            <SplitTracker trip={trip} entries={entries} personalSheetId={finance.personalSheetId} isMobile={isMobile} accent={accent} card={card} label={label} updateExpense={updateExpense} setFinanceConfig={setFinanceConfig} />
          )}

          {/* expense list */}
          <div style={card}>
            <div style={{ ...label, marginBottom: 10 }}>{CAT.paw} TRIP EXPENSES</div>
            {entries.length === 0 ? (
              <div style={{ fontSize: 12, color: THEME.textFaint, fontStyle: "italic", padding: "8px 2px" }}>nothing logged for this trip yet {CAT.nap}</div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {entries.map((e) => (
                  <TripRow key={e.id} e={e} members={trip.members || []} accent={accent} readOnly={easyView}
                    onEdit={() => setEditEntry(e)} onDelete={() => deleteExpense(e.dateKey, e.id)} />
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {editingTrip && trip && (
        <TripSettingsModal trip={trip} accent={accent} onClose={() => setEditingTrip(false)}
          onSave={(patch) => { updateTrip(trip.id, patch); setEditingTrip(false); }}
          onDelete={() => { setEditingTrip(false); removeTrip(trip.id); }} />
      )}
      {editEntry && trip && (
        <TravelEditModal entry={editEntry} trip={trip} categories={categories} accent={accent}
          onClose={() => setEditEntry(null)}
          onSave={(patch) => { updateExpense(editEntry.dateKey, editEntry.id, patch); setEditEntry(null); }}
          onDelete={() => { deleteExpense(editEntry.dateKey, editEntry.id); setEditEntry(null); }} />
      )}
    </div>
  );
}

// ── intro (no trips) ──
function Intro({ accent }) {
  return (
    <div style={{ background: THEME.surface, border: `1px solid ${THEME.border}`, borderRadius: 16, padding: 18 }}>
      <div style={{ fontSize: 18, fontWeight: 800, color: accent, marginBottom: 6 }}>✈️ Travel & split expenses</div>
      <div style={{ fontSize: 13, color: THEME.textDim, lineHeight: 1.7 }}>
        Log spending in the local currency, split bills with friends, and see exactly who owes who.
        Everything also flows into your normal finance totals. You can export a clean PDF for the group
        and push it to a Google Sheet to share live.
      </div>
    </div>
  );
}

// ── new-trip form ──
function TripForm({ accent, isMobile, todayKey, hasPersonalSheet, onCancel, onSave }) {
  const [name, setName] = useState("");
  const [zone, setZone] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [members, setMembers] = useState([{ id: "me", name: "You" }]);
  const [newMember, setNewMember] = useState("");
  // "do you already track your own expenses in a Google Sheet?" — capture it once
  const [hasSheet, setHasSheet] = useState(null); // null = unasked, true/false
  const [personalSheet, setPersonalSheet] = useState("");
  const z = TRAVEL_ZONES.find((t) => t.label === zone);
  const nameN = cleanText(name, 40);
  const ok = !!nameN;

  function pickZone(label) {
    setZone(label);
    const found = TRAVEL_ZONES.find((t) => t.label === label);
    if (found) setCurrency(found.currency);
    if (!nameN && found) setName(found.label);
  }
  function addMember() {
    const n = cleanText(newMember, 24);
    if (!n) return;
    setMembers((m) => [...m, { id: mid(), name: n }]);
    setNewMember("");
  }

  const label = { fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 6 };
  return (
    <div style={{ background: THEME.surface, border: `1px solid ${accent}3a`, borderRadius: 16, padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: accent }}>New trip</div>
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: 10 }}>
        <div>
          <div style={label}>DESTINATION</div>
          <select value={zone} onChange={(e) => pickZone(e.target.value)} style={inputStyle()}>
            <option value="">Choose / other…</option>
            {TRAVEL_ZONES.map((t) => <option key={t.label} value={t.label}>{t.label}</option>)}
          </select>
        </div>
        <div>
          <div style={label}>TRIP NAME</div>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tokyo 2026" style={inputStyle()} />
        </div>
        <div>
          <div style={label}>CURRENCY</div>
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} style={inputStyle()}>
            {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
          </select>
        </div>
        <div>
          <div style={label}>TIMEZONE</div>
          <div style={{ ...inputStyle(), color: THEME.textDim, display: "flex", alignItems: "center" }}>{z ? z.tz.replace(/_/g, " ") : "SGT (no destination)"}</div>
        </div>
      </div>
      <div>
        <div style={label}>WHO'S ON THIS TRIP</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 8 }}>
          {members.map((m, i) => (
            <span key={m.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 8, padding: "5px 6px 5px 10px", fontSize: 12, color: THEME.text }}>
              {m.name}
              {i > 0 && <button onClick={() => setMembers((arr) => arr.filter((x) => x.id !== m.id))} style={xBtn}>✕</button>}
            </span>
          ))}
        </div>
        <div style={{ display: "flex", gap: 6 }}>
          <input value={newMember} onChange={(e) => setNewMember(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addMember()} placeholder="Add a friend…" style={{ ...inputStyle(), fontSize: 12 }} />
          <button onClick={addMember} style={addBtn(accent)}>＋</button>
        </div>
      </div>
      {/* personal expense sheet (ask once) */}
      {!hasPersonalSheet && (
        <div style={{ border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 12, background: THEME.bg }}>
          <div style={{ fontSize: 12.5, fontWeight: 700, color: THEME.text, marginBottom: 8 }}>Do you already track your own expenses in a Google Sheet?</div>
          <div style={{ display: "flex", gap: 6, marginBottom: hasSheet ? 10 : 0 }}>
            <Seg active={hasSheet === true} onClick={() => setHasSheet(true)} accent={accent}>Yes</Seg>
            <Seg active={hasSheet === false} onClick={() => setHasSheet(false)} accent={accent}>No / not now</Seg>
          </div>
          {hasSheet && (
            <>
              <input value={personalSheet} onChange={(e) => setPersonalSheet(e.target.value)} placeholder="paste your personal sheet link…" style={inputStyle()} />
              <div style={{ fontSize: 10.5, color: THEME.textFaint, lineHeight: 1.6, marginTop: 6 }}>
                {CAT.paw} Your trip uses the <b>same categories</b> as your day-to-day, so only your share of each split lands here — cleanly, no duplicates. Share it with <span style={{ color: accent }}>{SA_EMAIL}</span> (Editor).
              </div>
            </>
          )}
        </div>
      )}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
        <button onClick={onCancel} style={ghostBtn}>Cancel</button>
        <button onClick={() => ok && onSave({ id: uid(), name: nameN, dest: z?.label || nameN, tz: z?.tz || "", currency, rate: "", members, sheetId: "", createdKey: todayKey }, hasSheet ? personalSheet.trim() : "")} disabled={!ok} style={primaryBtn(ok, accent)}>Create trip</button>
      </div>
    </div>
  );
}

// ── travel expense entry (fx + split) ──
function TravelEntry({ trip, categories, methods = [], todayKey, isMobile, accent, addExpense, card, label }) {
  const members = trip.members || [];
  const [fxAmount, setFxAmount] = useState("");
  const [fxCurrency, setFxCurrency] = useState(trip.currency || "USD");
  // rate can be typed in EITHER direction (people quote rates both ways):
  //   "toSgd"   → 1 foreign = X SGD     "fromSgd" → 1 SGD = X foreign
  const [rateDir, setRateDir] = useState("toSgd");
  const [rateInput, setRateInput] = useState(trip.rate ? String(trip.rate) : "");
  const [rateBusy, setRateBusy] = useState(false);
  const [rateMsg, setRateMsg] = useState("");
  const [category, setCategory] = useState((categories?.expense || [])[0] || "Food");
  const [method, setMethod] = useState(methods[0] || "Cash");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(todayKey);
  const [time, setTime] = useState(nowTime(trip.tz || undefined));
  const [photoId, setPhotoId] = useState(null);
  // split
  const [splitOn, setSplitOn] = useState(members.length > 1);
  const [payerId, setPayerId] = useState(members[0]?.id || "me");
  const [participants, setParticipants] = useState(members.map((m) => m.id));
  const [splitMode, setSplitMode] = useState("equal");
  const [customShares, setCustomShares] = useState({});

  useEffect(() => { setFxCurrency(trip.currency || "USD"); setTime(nowTime(trip.tz || undefined)); }, [trip.id]); // eslint-disable-line

  const fxAmountN = num(fxAmount, { min: 0.01, max: MAX_AMT });
  const rateRaw = num(rateInput, { min: 0.000001, max: 1_000_000 });
  // normalise to "1 foreign = fxRateN SGD" whichever way it was typed
  const fxRateN = rateRaw === null ? null : (rateDir === "toSgd" ? rateRaw : money(1 / rateRaw * 1e6) / 1e6);
  const sgd = fxAmountN !== null && fxRateN !== null ? money(fxAmountN * fxRateN) : 0;
  const errDate = !validDateKey(date);

  const shares = useMemo(() => {
    if (!splitOn || !participants.length) return {};
    return splitShares(sgd, participants, splitMode, numShares(customShares));
  }, [splitOn, participants, splitMode, customShares, sgd]);
  const customSum = money(Object.values(numShares(customShares)).reduce((s, v) => s + v, 0));
  const splitValid = !splitOn || (participants.length > 0 && (splitMode === "equal" || Math.abs(customSum - sgd) < 0.02));

  const canAdd = sgd > 0 && !!category && !errDate && fxAmountN !== null && fxRateN !== null && splitValid;

  async function getRate() {
    setRateBusy(true); setRateMsg("");
    const r = await fetchRate(fxCurrency, "SGD"); // 1 foreign = r SGD
    setRateBusy(false);
    if (r) {
      const val = rateDir === "toSgd" ? r : 1 / r;
      setRateInput(String(Math.round(val * 1e6) / 1e6));
    } else { setRateMsg("rate fetch failed — type it"); setTimeout(() => setRateMsg(""), 4000); }
  }

  function toggleParticipant(id) {
    setParticipants((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  }

  function submit() {
    if (!canAdd) return;
    const entry = {
      id: uid(), ts: makeInstant(date, time, trip.tz || null), dateKey: date,
      flow: "expense", category, method, note: cleanText(note, 200),
      amountSgd: sgd, tripId: trip.id,
      fx: { currency: fxCurrency, amount: money(fxAmountN), rate: fxRateN, place: trip.dest || trip.name },
    };
    if (trip.tz) entry.tz = trip.tz;
    // new splits start "pending" → user syncs their share to their own sheet → "synced"
    if (splitOn && participants.length) entry.split = { payerId, participants: [...participants], mode: splitMode, shares, myStatus: "pending", settled: false };
    if (photoId) entry.photoId = photoId;
    addExpense(entry);
    setFxAmount(""); setNote(""); setPhotoId(null); setCustomShares({});
  }

  return (
    <div style={{ ...card, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: accent }}>Add a travel expense</div>

      {/* amount + currency */}
      <div style={{ display: "grid", gridTemplateColumns: "1.4fr 0.8fr", gap: 10 }}>
        <div>
          <div style={label}>AMOUNT ({fxCurrency})</div>
          <NumberInput min="0" value={fxAmount} onChange={setFxAmount} placeholder="0.00" style={inputStyle()} />
        </div>
        <div>
          <div style={label}>CURRENCY</div>
          <select value={fxCurrency} onChange={(e) => setFxCurrency(e.target.value)} style={inputStyle()}>
            {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
          </select>
        </div>
      </div>

      {/* exchange rate — type it EITHER direction */}
      <div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, marginBottom: 6, flexWrap: "wrap" }}>
          <div style={{ ...label, marginBottom: 0 }}>EXCHANGE RATE</div>
          <div style={{ display: "flex", gap: 6 }}>
            <Seg active={rateDir === "toSgd"} onClick={() => setRateDir("toSgd")} accent={accent}>1 {fxCurrency} → SGD</Seg>
            <Seg active={rateDir === "fromSgd"} onClick={() => setRateDir("fromSgd")} accent={accent}>1 SGD → {fxCurrency}</Seg>
          </div>
        </div>
        <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
          <span style={{ fontSize: 12, color: THEME.textDim, whiteSpace: "nowrap" }}>1 {rateDir === "toSgd" ? fxCurrency : "SGD"} =</span>
          <NumberInput min="0" value={rateInput} onChange={setRateInput} placeholder="rate" style={{ ...inputStyle(), flex: 1 }} />
          <span style={{ fontSize: 12, color: THEME.textDim, whiteSpace: "nowrap" }}>{rateDir === "toSgd" ? "SGD" : fxCurrency}</span>
          <button onClick={getRate} disabled={rateBusy} title="Fetch today's rate" style={miniBtn}>{rateBusy ? "…" : "↻"}</button>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 6, fontSize: 12 }}>
          {rateMsg ? <span style={errTxt}>{rateMsg}</span> : <span style={{ color: THEME.textFaint }}>{fxRateN ? `1 ${fxCurrency} ≈ ${(fxRateN).toFixed(4)} SGD` : "enter or fetch a rate"}</span>}
          <span style={{ color: accent, fontWeight: 700 }}>= {fmtSgd(sgd)}</span>
        </div>
      </div>

      {/* category */}
      <div>
        <div style={label}>CATEGORY</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {(categories?.expense || []).map((c) => (
            <button key={c} onClick={() => setCategory(c)} style={chip(category === c, accent)}>{c}</button>
          ))}
        </div>
      </div>

      {/* method / date / time */}
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "1fr 1fr 1fr", gap: 10 }}>
        <div>
          <div style={label}>METHOD</div>
          <select value={method} onChange={(e) => setMethod(e.target.value)} style={inputStyle()}>
            {methods.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </div>
        <div>
          <div style={label}>DATE</div>
          <input type="date" value={date} min={MIN_DATE} max="2100-12-31" onChange={(e) => setDate(e.target.value)} style={{ ...inputStyle(), borderColor: errDate ? THEME.accentDeep : THEME.border }} />
        </div>
        <div>
          <div style={label}>{trip.tz ? "TIME (LOCAL)" : "TIME"}</div>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} style={inputStyle()} />
        </div>
      </div>

      {/* note */}
      <div>
        <div style={label}>NOTE (optional)</div>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. ramen with the gang" style={inputStyle()} />
      </div>

      {/* split */}
      {members.length > 1 && (
        <div style={{ border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 12, background: THEME.bg }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, color: splitOn ? accent : THEME.textDim, cursor: "pointer" }}>
            <input type="checkbox" checked={splitOn} onChange={(e) => setSplitOn(e.target.checked)} style={{ accentColor: accent }} />
            🧮 Split this expense
          </label>
          {splitOn && (
            <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 10 }}>
              <div>
                <div style={label}>PAID BY</div>
                <select value={payerId} onChange={(e) => setPayerId(e.target.value)} style={inputStyle()}>
                  {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
              <div>
                <div style={label}>SPLIT BETWEEN</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {members.map((m) => (
                    <button key={m.id} onClick={() => toggleParticipant(m.id)} style={chip(participants.includes(m.id), accent)}>
                      {participants.includes(m.id) ? "✓ " : ""}{m.name}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <Seg active={splitMode === "equal"} onClick={() => setSplitMode("equal")} accent={accent}>Equal</Seg>
                <Seg active={splitMode === "custom"} onClick={() => setSplitMode("custom")} accent={accent}>Custom</Seg>
              </div>
              {splitMode === "custom" ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {members.filter((m) => participants.includes(m.id)).map((m) => (
                    <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ flex: 1, fontSize: 13, color: THEME.text }}>{m.name}</span>
                      <NumberInput min="0" value={customShares[m.id] ?? ""} onChange={(v) => setCustomShares((s) => ({ ...s, [m.id]: v }))} placeholder="0.00" style={{ ...inputStyle(), width: 110 }} />
                    </div>
                  ))}
                  <div style={{ fontSize: 11, color: Math.abs(customSum - sgd) < 0.02 ? "#7BC96F" : THEME.accentDeep }}>
                    custom total {fmtSgd(customSum)} / {fmtSgd(sgd)} {Math.abs(customSum - sgd) < 0.02 ? "✓" : "— must match"}
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 12, color: THEME.textDim }}>
                  {participants.length ? `${fmtSgd(money(sgd / participants.length))} each · ${participants.length} people` : "pick at least one person"}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* receipt photo */}
      <div>
        <div style={label}>RECEIPT PHOTO</div>
        <PhotoAttach photoId={photoId} onChange={setPhotoId} kind="receipt" accent={accent} />
      </div>

      <button onClick={submit} disabled={!canAdd} style={primaryBtn(canAdd, accent)}>
        Add expense {canAdd ? `· ${fmtSgd(sgd)}` : ""}
      </button>
    </div>
  );
}

// ── split summary + settle-up ──
function SplitSummary({ trip, balances, settles, total, entries, accent, isMobile, card }) {
  const members = trip.members || [];
  if (members.length <= 1) return null;
  const nameOf = (id) => members.find((m) => m.id === id)?.name || "?";
  return (
    <div style={card}>
      <div style={{ fontSize: 13, fontWeight: 800, color: accent, marginBottom: 12 }}>🧮 Who owes who</div>
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : `repeat(${Math.min(members.length, 4)}, 1fr)`, gap: 10, marginBottom: 12 }}>
        {members.map((m) => {
          const b = balances[m.id] || { paid: 0, net: 0 };
          const color = b.net > 0.005 ? "#7BC96F" : b.net < -0.005 ? THEME.accentDeep : THEME.textDim;
          const sub = b.net > 0.005 ? `gets back ${fmtSgd(b.net)}` : b.net < -0.005 ? `owes ${fmtSgd(-b.net)}` : "settled";
          return <Stat key={m.id} label={m.name.toUpperCase()} value={fmtSgd(b.paid)} sub={sub} color={color} size={16} weight={800} />;
        })}
      </div>
      <div style={{ borderTop: `1px solid ${THEME.border}`, paddingTop: 10 }}>
        {settles.length === 0 ? (
          <div style={{ fontSize: 12.5, color: "#7BC96F", fontWeight: 700 }}>✓ All settled up — nobody owes anything.</div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {settles.map((s, i) => (
              <div key={i} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13 }}>
                <span style={{ fontWeight: 700, color: THEME.accentDeep }}>{nameOf(s.from)}</span>
                <span style={{ color: THEME.textFaint }}>pays</span>
                <span style={{ fontWeight: 700, color: "#7BC96F" }}>{nameOf(s.to)}</span>
                <span style={{ marginLeft: "auto", fontWeight: 800, color: accent }}>{fmtSgd(s.amount)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── PDF + Sheet share row ──
function ShareRow({ trip, entries, balances, settles, total, updateTrip, accent, card, label }) {
  const [sheetId, setSheetId] = useState(trip.sheetId || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => setSheetId(trip.sheetId || ""), [trip.id]); // eslint-disable-line

  async function doSync() {
    const id = sheetId.trim();
    if (!id) { setMsg("paste a sheet link first"); setTimeout(() => setMsg(""), 3500); return; }
    if (id !== trip.sheetId) updateTrip(trip.id, { sheetId: id });
    setBusy(true); setMsg("");
    try {
      const r = await syncSheet(toTripSheetRows(entries, trip.members || []), { sheetId: id, header: TRIP_SHEET_HEADER });
      setMsg(`✓ ${r.added || 0} added · ${r.updated || 0} updated`);
      toast(`✓ Trip synced · ${r.added || 0} added · ${r.updated || 0} edited · ${entries.length} expenses`, { type: "ok", duration: 6000 });
    } catch (e) {
      setMsg(e?.message?.includes("not configured") ? "share the sheet with the service account" : (e?.message || "sync failed"));
      toast(`Trip sync failed: ${e?.message || "unknown error"}`, { type: "error", duration: 7000 });
    }
    setBusy(false);
    setTimeout(() => setMsg(""), 6000);
  }

  const sheetUrl = trip.sheetId ? `https://docs.google.com/spreadsheets/d/${cleanId(trip.sheetId)}` : null;

  return (
    <div style={{ ...card, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button onClick={() => exportTripPDF(trip, entries, balances, settles, total)} style={shareBtn(accent)}>📄 Export PDF</button>
        <button onClick={doSync} disabled={busy} style={shareBtn(accent)}>{busy ? "↻ syncing…" : "↗ Sync to Sheet"}</button>
        {sheetUrl && <a href={sheetUrl} target="_blank" rel="noreferrer" style={{ ...shareBtn(accent), textDecoration: "none", display: "inline-flex", alignItems: "center" }}>🔗 Open sheet</a>}
      </div>
      <div>
        <div style={label}>GOOGLE SHEET LINK (optional)</div>
        <input value={sheetId} onChange={(e) => setSheetId(e.target.value)} onBlur={() => sheetId.trim() !== (trip.sheetId || "") && updateTrip(trip.id, { sheetId: sheetId.trim() })} placeholder="paste your sheet URL…" style={inputStyle()} />
        <div style={{ fontSize: 10.5, color: THEME.textFaint, lineHeight: 1.6, marginTop: 6 }}>
          {CAT.paw} One-time setup: open your sheet → <b>Share</b> → add <span style={{ color: accent }}>{SA_EMAIL}</span> as <b>Editor</b>. Then paste the link here and hit Sync. {msg && <><br /><span style={{ color: msg.startsWith("✓") ? "#7BC96F" : THEME.accentDeep, fontWeight: 700 }}>{msg}</span></>}
        </div>
      </div>
    </div>
  );
}

// ── one trip expense row ──
function TripRow({ e, members, accent, readOnly, onEdit, onDelete }) {
  const nameOf = (id) => members.find((m) => m.id === id)?.name || "?";
  return (
    <div style={{ background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "9px 11px", display: "flex", alignItems: "center", gap: 10 }}>
      <div onClick={readOnly ? undefined : onEdit} title={readOnly ? "" : "Tap to edit"} style={{ minWidth: 0, flex: 1, cursor: readOnly ? "default" : "pointer" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
          <span style={{ fontSize: 13, fontWeight: 700, color: THEME.text }}>{e.category}</span>
          {e.photoId && <span title="receipt photo saved" style={{ fontSize: 11 }}>📎</span>}
          {e.split && <span style={{ fontSize: 10, color: accent, border: `1px solid ${accent}55`, borderRadius: 5, padding: "1px 6px" }}>split · paid {nameOf(e.split.payerId)}</span>}
        </div>
        <div style={{ fontSize: 11, color: THEME.textFaint, marginTop: 3, overflowWrap: "anywhere" }}>
          {dualTime(e)}{e.note ? ` · ${e.note}` : ""}
        </div>
        {e.fx && <div style={{ fontSize: 10, color: THEME.textFaint, marginTop: 2 }}>{e.fx.amount} {e.fx.currency} @ {e.fx.rate}</div>}
      </div>
      <div style={{ fontSize: 14, fontWeight: 700, color: THEME.text, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>−{fmtSgd(e.amountSgd)}</div>
      {!readOnly && <button onClick={onDelete} title="Delete" style={{ background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 14, padding: "2px 4px", lineHeight: 1 }}>✕</button>}
    </div>
  );
}

// ── split tracker: pending my-share sync + confirmed split table ──
function SplitTracker({ trip, entries, personalSheetId, isMobile, accent, card, label, updateExpense, setFinanceConfig }) {
  const meId = (trip.members || [])[0]?.id || "me";
  const splits = entries.filter((e) => e.split && (e.split.participants || []).includes(meId));
  const pending = splits.filter((e) => e.split.myStatus !== "synced");
  const confirmed = splits.filter((e) => e.split.myStatus === "synced");

  const [sheet, setSheet] = useState(personalSheetId || "");
  const [busyId, setBusyId] = useState(null);
  const [msg, setMsg] = useState("");
  const [showTable, setShowTable] = useState(false);
  useEffect(() => setSheet(personalSheetId || ""), [personalSheetId]);

  const myShare = (e) => Number(e.split.shares?.[meId] ?? 0);

  async function syncOne(e) {
    const id = cleanId(sheet);
    if (!id) { setMsg("add your personal sheet link first ↑"); setTimeout(() => setMsg(""), 4000); return; }
    setBusyId(e.id); setMsg("");
    try {
      await syncSheet([myShareRow(e, myShare(e), meId)], { sheetId: id });
      if (id !== personalSheetId) setFinanceConfig({ personalSheetId: id });
      updateExpense(e.dateKey, e.id, { split: { ...e.split, myStatus: "synced" } });
      setMsg("✓ your share synced");
      toast(`✓ Your ${fmtSgd(myShare(e))} share synced to your sheet`, { type: "ok" });
    } catch (err) {
      setMsg(err?.message?.includes("not configured") ? "share the sheet with the service account" : (err?.message || "sync failed"));
      toast(`Share sync failed: ${err?.message || "unknown error"}`, { type: "error", duration: 7000 });
    }
    setBusyId(null);
    setTimeout(() => setMsg(""), 6000);
  }
  async function syncAll() { for (const e of pending) { await syncOne(e); } }
  const toggleSettled = (e) => updateExpense(e.dateKey, e.id, { split: { ...e.split, settled: !e.split.settled } });

  return (
    <div style={{ ...card, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
        <div style={{ fontSize: 13, fontWeight: 800, color: accent }}>🧾 My split expenses</div>
        <button onClick={() => setShowTable((v) => !v)} style={shareBtn(accent)}>{showTable ? "▾ Hide table" : `📊 Split table (${confirmed.length})`}</button>
      </div>

      {/* personal sheet link (where my share goes) */}
      <div>
        <div style={label}>MY PERSONAL EXPENSE SHEET</div>
        <input value={sheet} onChange={(e) => setSheet(e.target.value)} onBlur={() => cleanId(sheet) !== cleanId(personalSheetId) && cleanId(sheet) && setFinanceConfig({ personalSheetId: cleanId(sheet) })} placeholder="paste your own sheet link…" style={inputStyle()} />
        <div style={{ fontSize: 10.5, color: THEME.textFaint, marginTop: 5 }}>Only <b>your share</b> of each split syncs here (same categories as day-to-day) — no duplicated group totals. {msg && <span style={{ color: msg.startsWith("✓") ? "#7BC96F" : THEME.accentDeep, fontWeight: 700 }}>· {msg}</span>}</div>
      </div>

      {/* pending */}
      {pending.length > 0 ? (
        <div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div style={{ ...label, marginBottom: 0, color: THEME.accent2 }}>⏳ PENDING — SYNC YOUR SHARE</div>
            {pending.length > 1 && <button onClick={syncAll} disabled={!!busyId} style={shareBtn(accent)}>↗ Sync all ({pending.length})</button>}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
            {pending.map((e) => (
              <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 10, background: THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "9px 11px", flexWrap: "wrap" }}>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: THEME.text }}>{e.category} <span style={{ fontWeight: 400, color: THEME.textFaint, fontSize: 11 }}>· {e.dateKey}</span></div>
                  <div style={{ fontSize: 11, color: THEME.textFaint }}>your share <b style={{ color: accent }}>{fmtSgd(myShare(e))}</b> of {fmtSgd(e.amountSgd)}</div>
                </div>
                <button onClick={() => syncOne(e)} disabled={busyId === e.id} style={shareBtn(accent)}>{busyId === e.id ? "↻…" : `↗ Sync ${fmtSgd(myShare(e))}`}</button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div style={{ fontSize: 12, color: THEME.textFaint }}>{splits.length ? "✓ all your shares are synced" : "split an expense above to start tracking your share"}</div>
      )}

      {/* confirmed table */}
      {showTable && <SplitTable rows={confirmed} members={trip.members || []} meId={meId} accent={accent} isMobile={isMobile} onToggleSettled={toggleSettled} myShare={myShare} />}
    </div>
  );
}

function SplitTable({ rows, members, meId, accent, isMobile, onToggleSettled, myShare }) {
  const [sortKey, setSortKey] = useState("date"); // date | amount
  const [dir, setDir] = useState("desc");
  const [filter, setFilter] = useState("all"); // all | unsettled | settled
  const nameOf = (id) => members.find((m) => m.id === id)?.name || "?";

  const view = useMemo(() => {
    let r = rows.slice();
    if (filter === "settled") r = r.filter((e) => e.split.settled);
    if (filter === "unsettled") r = r.filter((e) => !e.split.settled);
    r.sort((a, b) => {
      const v = sortKey === "amount" ? myShare(a) - myShare(b) : (a.dateKey || "").localeCompare(b.dateKey || "");
      return dir === "asc" ? v : -v;
    });
    return r;
  }, [rows, filter, sortKey, dir]); // eslint-disable-line

  const sortBtn = (key, txt) => (
    <button onClick={() => { if (sortKey === key) setDir((d) => (d === "asc" ? "desc" : "asc")); else { setSortKey(key); setDir("desc"); } }}
      style={{ background: sortKey === key ? `${accent}22` : "transparent", border: `1px solid ${sortKey === key ? accent : THEME.border}`, borderRadius: 8, color: sortKey === key ? accent : THEME.textDim, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "5px 9px", cursor: "pointer" }}>
      {txt}{sortKey === key ? (dir === "asc" ? " ↑" : " ↓") : ""}
    </button>
  );

  return (
    <div style={{ borderTop: `1px solid ${THEME.border}`, paddingTop: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
        <div style={{ display: "flex", gap: 6 }}>
          {["all", "unsettled", "settled"].map((f) => (
            <button key={f} onClick={() => setFilter(f)} style={{ background: filter === f ? `${accent}22` : "transparent", border: `1px solid ${filter === f ? accent : THEME.border}`, borderRadius: 8, color: filter === f ? accent : THEME.textDim, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "5px 9px", cursor: "pointer", textTransform: "capitalize" }}>{f}</button>
          ))}
        </div>
        <div style={{ display: "flex", gap: 6 }}>{sortBtn("date", "Date")}{sortBtn("amount", "Amount")}</div>
      </div>

      {view.length === 0 ? (
        <div style={{ fontSize: 12, color: THEME.textFaint, fontStyle: "italic", padding: "6px 2px" }}>nothing here yet 😺</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {view.map((e) => {
            const settled = e.split.settled;
            return (
              <div key={e.id} style={{ display: "flex", alignItems: "center", gap: 10, background: settled ? "transparent" : THEME.bg, border: `1px solid ${THEME.border}`, borderRadius: 10, padding: "9px 11px", opacity: settled ? 0.6 : 1 }}>
                <div style={{ minWidth: 0, flex: 1, fontStyle: settled ? "italic" : "normal" }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: THEME.text, textDecoration: settled ? "line-through" : "none" }}>{e.category}</div>
                  <div style={{ fontSize: 11, color: THEME.textFaint }}>{e.dateKey} · paid {nameOf(e.split.payerId)} · split {(e.split.participants || []).length} ways</div>
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, color: settled ? THEME.textDim : accent, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{fmtSgd(myShare(e))}</div>
                <button onClick={() => onToggleSettled(e)} title={settled ? "Mark unsettled" : "Mark settled"} style={{ background: settled ? "transparent" : `${accent}1a`, border: `1px solid ${settled ? THEME.border : accent}55`, borderRadius: 8, color: settled ? THEME.textFaint : accent, fontSize: 11, fontWeight: 700, fontFamily: "inherit", padding: "6px 10px", cursor: "pointer", whiteSpace: "nowrap" }}>{settled ? "✓ settled" : "settle"}</button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── trip settings modal (members, currency, default rate, delete) ──
function TripSettingsModal({ trip, accent, onClose, onSave, onDelete }) {
  const [name, setName] = useState(trip.name);
  const [currency, setCurrency] = useState(trip.currency || "USD");
  const [rate, setRate] = useState(trip.rate ? String(trip.rate) : "");
  const [members, setMembers] = useState(trip.members || [{ id: "me", name: "You" }]);
  const [newMember, setNewMember] = useState("");
  const label = { fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 6 };

  function addMember() {
    const n = cleanText(newMember, 24);
    if (!n) return;
    setMembers((m) => [...m, { id: mid(), name: n }]);
    setNewMember("");
  }
  function rename(id, v) { setMembers((m) => m.map((x) => (x.id === id ? { ...x, name: cleanText(v, 24) } : x))); }

  return (
    <Modal title="Trip settings" onClose={onClose} accentColor={accent}>
      <div><div style={label}>TRIP NAME</div><input value={name} onChange={(e) => setName(e.target.value)} style={inputStyle()} /></div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div><div style={label}>CURRENCY</div>
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} style={inputStyle()}>
            {CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}
          </select>
        </div>
        <div><div style={label}>DEFAULT RATE → SGD</div><NumberInput min="0" value={rate} onChange={setRate} placeholder="optional" style={inputStyle()} /></div>
      </div>
      <div>
        <div style={label}>PEOPLE</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {members.map((m, i) => (
            <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input value={m.name} onChange={(e) => rename(m.id, e.target.value)} style={{ ...inputStyle(), flex: 1 }} />
              {i > 0 && <button onClick={() => setMembers((arr) => arr.filter((x) => x.id !== m.id))} style={xBtn}>✕</button>}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
          <input value={newMember} onChange={(e) => setNewMember(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addMember()} placeholder="Add a friend…" style={{ ...inputStyle(), fontSize: 12 }} />
          <button onClick={addMember} style={addBtn(accent)}>＋</button>
        </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
        <button onClick={onDelete} style={{ ...ghostBtn, color: THEME.accentDeep, borderColor: `${THEME.accentDeep}66` }}>Delete trip</button>
        <button onClick={() => onSave({ name: cleanText(name, 40), currency, rate: num(rate, { min: 0, max: 1e6 }) ?? "", members })} style={primaryBtn(true, accent)}>Save</button>
      </div>
    </Modal>
  );
}

// ── edit a single travel expense (amount, fx, category, split) ──
function TravelEditModal({ entry, trip, categories, accent, onClose, onSave, onDelete }) {
  const members = trip.members || [];
  const isFx = !!entry.fx;
  const [category, setCategory] = useState(entry.category);
  const [note, setNote] = useState(entry.note || "");
  const [fxAmount, setFxAmount] = useState(isFx ? String(entry.fx.amount ?? "") : "");
  const [fxCurrency, setFxCurrency] = useState(isFx ? entry.fx.currency : trip.currency || "USD");
  const [fxRate, setFxRate] = useState(isFx ? String(entry.fx.rate ?? "") : "");
  const [amount, setAmount] = useState(String(entry.amountSgd ?? ""));
  const [date, setDate] = useState(entry.dateKey);
  const [time, setTime] = useState(timeIn(entry.ts, entry.tz || "Asia/Singapore"));
  const [splitOn, setSplitOn] = useState(!!entry.split);
  const [payerId, setPayerId] = useState(entry.split?.payerId || members[0]?.id || "me");
  const [participants, setParticipants] = useState(entry.split?.participants || members.map((m) => m.id));
  const [splitMode, setSplitMode] = useState(entry.split?.mode || "equal");
  const [customShares, setCustomShares] = useState(entry.split?.mode === "custom" ? entry.split.shares || {} : {});
  const label = { fontSize: 10, fontWeight: 700, color: THEME.textDim, letterSpacing: "0.1em", marginBottom: 6 };

  const fxAmountN = num(fxAmount, { min: 0.01, max: MAX_AMT });
  const fxRateN = num(fxRate, { min: 0.000001, max: 1e6 });
  const amountN = num(amount, { min: 0.01, max: MAX_AMT });
  const sgd = isFx ? (fxAmountN !== null && fxRateN !== null ? money(fxAmountN * fxRateN) : 0) : (amountN ?? 0);
  const shares = splitOn && participants.length ? splitShares(sgd, participants, splitMode, numShares(customShares)) : {};
  const customSum = money(Object.values(numShares(customShares)).reduce((s, v) => s + v, 0));
  const splitValid = !splitOn || (participants.length > 0 && (splitMode === "equal" || Math.abs(customSum - sgd) < 0.02));
  const valid = sgd > 0 && !!category && validDateKey(date) && splitValid;

  function save() {
    if (!valid) return;
    const patch = {
      category, note: cleanText(note, 200), amountSgd: sgd, dateKey: date,
      ts: makeInstant(date, time, entry.tz || null),
      fx: isFx ? { ...entry.fx, currency: fxCurrency, amount: money(fxAmountN), rate: fxRateN } : entry.fx,
      split: splitOn && participants.length ? { payerId, participants: [...participants], mode: splitMode, shares } : null,
    };
    onSave(patch);
  }

  return (
    <Modal title="Edit trip expense" onClose={onClose} accentColor={accent}>
      {isFx ? (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
          <div><div style={label}>AMOUNT ({fxCurrency})</div><NumberInput min="0" value={fxAmount} onChange={setFxAmount} style={inputStyle()} /></div>
          <div><div style={label}>CURRENCY</div><select value={fxCurrency} onChange={(e) => setFxCurrency(e.target.value)} style={inputStyle()}>{CURRENCIES.map((c) => <option key={c.code} value={c.code}>{c.code}</option>)}</select></div>
          <div><div style={label}>RATE → SGD</div><NumberInput min="0" value={fxRate} onChange={setFxRate} style={inputStyle()} /></div>
          <div style={{ gridColumn: "1 / -1", fontSize: 12, color: accent, fontWeight: 700 }}>= {fmtSgd(sgd)} SGD</div>
        </div>
      ) : (
        <div><div style={label}>AMOUNT (SGD)</div><NumberInput min="0" value={amount} onChange={setAmount} style={inputStyle()} /></div>
      )}

      <div>
        <div style={label}>CATEGORY</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {(categories?.expense || []).map((c) => <button key={c} onClick={() => setCategory(c)} style={chip(category === c, accent)}>{c}</button>)}
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
        <div><div style={label}>DATE</div><input type="date" min="2000-01-01" max="2100-12-31" value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle()} /></div>
        <div><div style={label}>{entry.tz ? "TIME (LOCAL)" : "TIME"}</div><input type="time" value={time} onChange={(e) => setTime(e.target.value)} style={inputStyle()} /></div>
      </div>
      <div><div style={label}>NOTE</div><input value={note} onChange={(e) => setNote(e.target.value)} style={inputStyle()} /></div>

      {members.length > 1 && (
        <div style={{ border: `1px solid ${THEME.border}`, borderRadius: 12, padding: 12 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, color: splitOn ? accent : THEME.textDim, cursor: "pointer" }}>
            <input type="checkbox" checked={splitOn} onChange={(e) => setSplitOn(e.target.checked)} style={{ accentColor: accent }} /> 🧮 Split this expense
          </label>
          {splitOn && (
            <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 10 }}>
              <div><div style={label}>PAID BY</div>
                <select value={payerId} onChange={(e) => setPayerId(e.target.value)} style={inputStyle()}>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
              </div>
              <div><div style={label}>SPLIT BETWEEN</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {members.map((m) => <button key={m.id} onClick={() => setParticipants((p) => p.includes(m.id) ? p.filter((x) => x !== m.id) : [...p, m.id])} style={chip(participants.includes(m.id), accent)}>{participants.includes(m.id) ? "✓ " : ""}{m.name}</button>)}
                </div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                <Seg active={splitMode === "equal"} onClick={() => setSplitMode("equal")} accent={accent}>Equal</Seg>
                <Seg active={splitMode === "custom"} onClick={() => setSplitMode("custom")} accent={accent}>Custom</Seg>
              </div>
              {splitMode === "custom" && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  {members.filter((m) => participants.includes(m.id)).map((m) => (
                    <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span style={{ flex: 1, fontSize: 13 }}>{m.name}</span>
                      <NumberInput min="0" value={customShares[m.id] ?? ""} onChange={(v) => setCustomShares((s) => ({ ...s, [m.id]: v }))} style={{ ...inputStyle(), width: 110 }} />
                    </div>
                  ))}
                  <div style={{ fontSize: 11, color: Math.abs(customSum - sgd) < 0.02 ? "#7BC96F" : THEME.accentDeep }}>total {fmtSgd(customSum)} / {fmtSgd(sgd)}</div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 4 }}>
        <button onClick={onDelete} style={{ ...ghostBtn, color: THEME.accentDeep, borderColor: `${THEME.accentDeep}66` }}>Delete</button>
        <button onClick={save} disabled={!valid} style={primaryBtn(valid, accent)}>Save</button>
      </div>
    </Modal>
  );
}

// ── PDF export (no library): open a printable window the user saves as PDF ──
function exportTripPDF(trip, entries, balances, settles, total) {
  const members = trip.members || [];
  const nameOf = (id) => members.find((m) => m.id === id)?.name || "?";
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const rows = entries.slice().reverse().map((e) => `
    <tr>
      <td>${esc(e.dateKey)}</td>
      <td>${esc(e.category)}</td>
      <td class="r">${fmtSgd(e.amountSgd)}</td>
      <td>${e.fx ? esc(e.fx.amount + " " + e.fx.currency) : ""}</td>
      <td>${e.split ? esc(nameOf(e.split.payerId)) : ""}</td>
      <td>${e.split ? esc((e.split.participants || []).map(nameOf).join(", ")) : ""}</td>
      <td>${esc(e.note || "")}</td>
    </tr>`).join("");
  const balRows = members.map((m) => {
    const b = balances[m.id] || { paid: 0, net: 0 };
    const status = b.net > 0.005 ? `gets back ${fmtSgd(b.net)}` : b.net < -0.005 ? `owes ${fmtSgd(-b.net)}` : "settled";
    return `<tr><td>${esc(m.name)}</td><td class="r">${fmtSgd(b.paid)}</td><td>${status}</td></tr>`;
  }).join("");
  const settleRows = settles.length
    ? settles.map((s) => `<li><b>${esc(nameOf(s.from))}</b> pays <b>${esc(nameOf(s.to))}</b> ${fmtSgd(s.amount)}</li>`).join("")
    : "<li>All settled up 🎉</li>";

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(trip.name)} — expenses</title>
    <style>
      body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#1f2937;margin:32px;}
      h1{margin:0 0 2px;font-size:22px;} .sub{color:#6b7280;margin-bottom:18px;font-size:13px;}
      h2{font-size:14px;margin:22px 0 8px;border-bottom:2px solid #eee;padding-bottom:4px;}
      table{width:100%;border-collapse:collapse;font-size:12px;}
      th,td{text-align:left;padding:6px 8px;border-bottom:1px solid #eee;}
      th{background:#f9fafb;font-size:10px;letter-spacing:.05em;text-transform:uppercase;color:#6b7280;}
      .r{text-align:right;font-variant-numeric:tabular-nums;} .tot{font-weight:800;font-size:16px;}
      ul{padding-left:18px;line-height:1.8;font-size:13px;}
      @media print{body{margin:12mm;}}
    </style></head><body>
    <h1>✈️ ${esc(trip.name)}</h1>
    <div class="sub">${esc(trip.dest || "")}${trip.currency ? " · " + esc(trip.currency) : ""} · ${members.map((m) => esc(m.name)).join(", ")}</div>
    <div class="tot">Total: ${fmtSgd(total)}</div>
    <h2>Settle up</h2><ul>${settleRows}</ul>
    <h2>Per person</h2>
    <table><thead><tr><th>Person</th><th class="r">Paid</th><th>Status</th></tr></thead><tbody>${balRows}</tbody></table>
    <h2>Expenses (${entries.length})</h2>
    <table><thead><tr><th>Date</th><th>Category</th><th class="r">SGD</th><th>Foreign</th><th>Paid by</th><th>Split with</th><th>Note</th></tr></thead><tbody>${rows}</tbody></table>
    <script>window.onload=function(){setTimeout(function(){window.print();},250);};</script>
    </body></html>`;
  const w = window.open("", "_blank");
  if (!w) { alert("Allow pop-ups to export the PDF."); return; }
  w.document.open(); w.document.write(html); w.document.close();
}

// ── helpers / styles ──
function numShares(obj) { const out = {}; for (const k of Object.keys(obj || {})) { const n = Number(obj[k]); out[k] = Number.isFinite(n) ? n : 0; } return out; }
function cleanId(v) { const m = String(v || "").match(/\/d\/([a-zA-Z0-9-_]+)/); return m ? m[1] : String(v || "").trim(); }
const chip = (active, accent) => ({ background: active ? `${accent}26` : THEME.bg, border: `1px solid ${active ? accent : THEME.border}`, borderRadius: 8, color: active ? accent : THEME.textDim, fontSize: 12, fontWeight: 600, fontFamily: "inherit", padding: "7px 11px", cursor: "pointer", touchAction: "manipulation" });
const miniBtn = { background: `${THEME.accent}1e`, border: `1px solid ${THEME.accent}66`, borderRadius: 8, color: THEME.accent, fontSize: 14, fontWeight: 700, fontFamily: "inherit", padding: "0 12px", cursor: "pointer", touchAction: "manipulation" };
const iconBtn = { background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 9, color: THEME.textDim, fontSize: 14, fontFamily: "inherit", padding: "6px 11px", cursor: "pointer" };
const xBtn = { background: "transparent", border: "none", color: THEME.textFaint, cursor: "pointer", fontSize: 12, lineHeight: 1 };
const addBtn = (accent) => ({ background: `${accent}1e`, border: `1px solid ${accent}66`, borderRadius: 8, color: accent, fontSize: 14, fontWeight: 700, fontFamily: "inherit", padding: "0 12px", cursor: "pointer" });
const ghostBtn = { background: "transparent", border: `1px solid ${THEME.border}`, borderRadius: 10, color: THEME.textDim, fontSize: 12, fontWeight: 700, fontFamily: "inherit", padding: "10px 16px", cursor: "pointer" };
const shareBtn = (accent) => ({ background: `${accent}1a`, border: `1px solid ${accent}55`, borderRadius: 10, color: accent, fontSize: 12.5, fontWeight: 700, fontFamily: "inherit", padding: "9px 13px", cursor: "pointer", touchAction: "manipulation" });
const errTxt = { fontSize: 11, color: THEME.accentDeep, marginTop: 4 };
function primaryBtn(on, accent = THEME.accent) { return { background: on ? `${accent}26` : "transparent", border: `1px solid ${on ? accent : THEME.border}`, borderRadius: 10, color: on ? accent : THEME.textFaint, fontSize: 13, fontWeight: 700, fontFamily: "inherit", padding: "11px 18px", cursor: on ? "pointer" : "not-allowed", touchAction: "manipulation" }; }
