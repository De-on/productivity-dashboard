import { useState, useEffect, useRef, useMemo } from "react";
import { scopeFinance, scopeNutrition, scopeWater, scopeFitness, shownWater } from "./lib/travelLens.js";
import { initialData } from "./data/initialData.js";
import {
  getPasscode, clearPasscode, readCache, writeCache,
  fetchRemote, pushRemote, fetchCalendar, AuthError,
} from "./lib/cloudStore.js";
import PasscodeGate from "./components/PasscodeGate.jsx";
import { makeEntry } from "./lib/changelog.js";
import { useIsMobile } from "./components/ui/ui.jsx";
import { Toaster, toast } from "./components/ui/Toaster.jsx";
import { nudgeOncePerDay } from "./lib/notify.js";
import { STATUS, STATUS_ORDER, THEME, CAT, DEFAULT_SETTINGS, DEFAULT_FINANCE, DEFAULT_FITNESS, PORTALS, PORTAL_THEMES, portalOf, FINANCE_FONT, HEALTH_FONT, WATER, COMMON_EXERCISES, LEGACY_EXERCISES } from "./constants.js";
import Header from "./components/Header.jsx";
import PortalNav from "./components/PortalNav.jsx";
import Overview from "./components/Overview.jsx";
import ChangeLog from "./components/ChangeLog.jsx";
import BoardView from "./components/board/BoardView.jsx";
import KanbanBoard from "./components/KanbanBoard.jsx";
import Planner from "./components/Planner.jsx";
import Settings from "./components/Settings.jsx";
import Assistant from "./components/Assistant.jsx";
import Home from "./components/Home.jsx";
import Finance from "./components/Finance.jsx";
import FinanceTravel from "./components/finance/FinanceTravel.jsx";
import FinancePeriod from "./components/finance/FinancePeriod.jsx";
import FinanceAnnual from "./components/finance/FinanceAnnual.jsx";
import FinanceGoals from "./components/finance/FinanceGoals.jsx";
import FinanceInvest from "./components/finance/FinanceInvest.jsx";
import FinanceNetWorth from "./components/finance/FinanceNetWorth.jsx";
import FinanceFiles from "./components/finance/FinanceFiles.jsx";
import FinanceSettings from "./components/finance/FinanceSettings.jsx";
import MealLog from "./components/health/MealLog.jsx";
import FoodDatabase from "./components/health/FoodDatabase.jsx";
import HealthSummary from "./components/health/HealthSummary.jsx";
import ProgressCalendar from "./components/health/ProgressCalendar.jsx";
import { targetsFor, scanFor, recalcForScan } from "./lib/bodyComp.js";
import Profile from "./components/health/Profile.jsx";
import Fitness from "./components/health/Fitness.jsx";
import { buildDemo } from "./data/demoSeed.js";
import { cleanText } from "./lib/validate.js";
import BodyLog from "./components/BodyLog.jsx";
import EditTaskModal from "./components/modals/EditTaskModal.jsx";
import EditSectionModal from "./components/modals/EditSectionModal.jsx";

const truncate = (s = "") => (s.length > 40 ? s.slice(0, 40) + "…" : s);

// Local YYYY-MM-DD key for the current day (used by water/nutrition day-keyed slices).
const localDateKey = () => { const d = new Date(); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

// Local UI preview: running the Vite dev server (`npm run dev`) has no backend
// (no /api functions, no Supabase). In that case skip the passcode + cloud and
// run purely off the browser cache so the UI can be previewed. The production
// Netlify build (import.meta.env.DEV === false) keeps the full gate + sync.
const PREVIEW = import.meta.env.DEV;

const normalizeState = (saved) => ({
  data: saved.data,
  changelog: saved.changelog || [],
  settings: {
    ...DEFAULT_SETTINGS,
    ...saved.settings,
    boardColumns: { ...DEFAULT_SETTINGS.boardColumns, ...saved.settings?.boardColumns },
  },
  // health/lifestyle slices (day-keyed maps; default empty so existing data is never dropped)
  profile: saved.profile || {},
  nutrition: saved.nutrition || {},
  water: saved.water || {},
  foodPresets: saved.foodPresets || [],
  notes: saved.notes || {},               // free-text note per day { 'YYYY-MM-DD': 'text' }
  poop: saved.poop || {},                 // { dateKey: [{ id, time, type(1-7) }] }
  period: saved.period || {},             // { dateKey: true } for each period day
  waterTravel: saved.waterTravel || {},   // ml per day logged in travel mode (kept apart from home water)   // saved meals/ingredients for auto-fill
  // finance slice — merge defaults so older saved states gain new config keys
  finance: {
    ...DEFAULT_FINANCE,
    ...saved.finance,
    log: saved.finance?.log || {},
    categories: {
      expense: saved.finance?.categories?.expense || DEFAULT_FINANCE.categories.expense,
      income: saved.finance?.categories?.income || DEFAULT_FINANCE.categories.income,
    },
    categoryColors: saved.finance?.categoryColors || {},
    methods: saved.finance?.methods || DEFAULT_FINANCE.methods,
    recurring: saved.finance?.recurring || [],
    trips: saved.finance?.trips || [],
    activeTripId: saved.finance?.activeTripId ?? null,
    personalSheetId: saved.finance?.personalSheetId || "",
    investments: { ...DEFAULT_FINANCE.investments, ...saved.finance?.investments },
    netWorth: { ...DEFAULT_FINANCE.netWorth, ...saved.finance?.netWorth },
    goals: { ...DEFAULT_FINANCE.goals, ...saved.finance?.goals },
  },
  fitness: { log: saved.fitness?.log || {} },
  demoSeeded: saved.demoSeeded || false,
  fitnessSeeded: saved.fitnessSeeded || false,
});

// Merge two arrays of {id} objects by id (remote/incoming wins on conflict),
// preserving local-only entries so a second device's additions aren't dropped.
const mergeById = (a = [], b = []) => {
  const m = new Map();
  for (const x of a) m.set(x.id, x);
  for (const x of b) m.set(x.id, x);
  return [...m.values()];
};
// Union day-keyed maps; days present on both are merged by `mergeDay`.
const mergeDayMap = (local = {}, remote = {}, mergeDay) => {
  const out = { ...remote };
  for (const k of Object.keys(local)) out[k] = k in remote ? mergeDay(local[k], remote[k]) : local[k];
  return out;
};
// Reconcile an incoming remote snapshot with local state WITHOUT clobbering local
// edits to a different slice/day. Day-keyed logs are key-unioned + id-merged;
// everything else takes the incoming value (last-write-wins, unchanged behaviour).
function mergePulled(local, remote) {
  return {
    ...remote,
    nutrition: mergeDayMap(local.nutrition, remote.nutrition, (l, r) => ({ ...r, items: mergeById(l.items, r.items), targets: r.targets || l.targets })),
    water: mergeDayMap(local.water, remote.water, (l, r) => r), // scalar per day → incoming wins
    waterTravel: mergeDayMap(local.waterTravel, remote.waterTravel, (l, r) => r),
    notes: mergeDayMap(local.notes, remote.notes, (l, r) => r),
    poop: mergeDayMap(local.poop, remote.poop, (l, r) => mergeById(l, r)),
    period: { ...(local.period || {}), ...(remote.period || {}) },
    fitness: { ...remote.fitness, log: mergeDayMap(local.fitness?.log, remote.fitness?.log, (l, r) => ({ ...l, ...r, exercises: mergeById(l.exercises, r.exercises), stretchesDone: [...new Set([...(l.stretchesDone || []), ...(r.stretchesDone || [])])], planDone: [...new Set([...(l.planDone || []), ...(r.planDone || [])])] })) },
    finance: { ...remote.finance, log: mergeDayMap(local.finance?.log, remote.finance?.log, (l, r) => mergeById(l, r)) },
  };
}

export default function App() {
  const [state, setState] = useState({ data: initialData, changelog: [], settings: DEFAULT_SETTINGS, profile: {}, nutrition: {}, water: {}, waterTravel: {}, notes: {}, poop: {}, period: {}, foodPresets: [], finance: DEFAULT_FINANCE, fitness: DEFAULT_FITNESS, demoSeeded: false, fitnessSeeded: false, legacyPresetsMigrated: false });
  const [authed, setAuthed] = useState(PREVIEW || Boolean(getPasscode()));
  const [loaded, setLoaded] = useState(false);
  const [saveStatus, setSaveStatus] = useState("idle");
  const [view, setView] = useState("home");
  const [activeTab, setActiveTab] = useState(Object.keys(initialData)[0]);
  const [editingTask, setEditingTask] = useState(null);
  const [editingSection, setEditingSection] = useState(null);
  const [healthDate, setHealthDate] = useState(null); // calendar → meal-log focus date
  const [bodyLogOpen, setBodyLogOpen] = useState(false);
  const [bodyLogTab, setBodyLogTab] = useState("poop"); // poop | period
  // assistant conversation lives here so it persists across view switches
  const [assistantMessages, setAssistantMessages] = useState([]);
  const [assistantResolved, setAssistantResolved] = useState({});
  // read-only Google Calendar events pulled into the dashboard
  const [calEvents, setCalEvents] = useState([]);
  const [calStatus, setCalStatus] = useState("idle"); // idle | loading | done | error
  const [presetUpdateInfo, setPresetUpdateInfo] = useState(null);
  const skipSave = useRef(true);
  const remoteUpdatedAt = useRef(null);
  // undo/redo history for the task `data` slice (kept in a ref so it never syncs)
  const history = useRef({ past: [], future: [] });
  const [histTick, setHistTick] = useState(0); // re-render the undo/redo buttons
  const isMobile = useIsMobile();

  const { data, changelog, settings, profile, foodPresets } = state;

  // ── ✈️ travel lens ──
  // travelMode (synced setting): new entries are tagged as travel and Finance/Health
  // show travel data only. With it off, `dataView` picks Normal / Travel only / Both
  // (resets to Normal whenever you switch portal).
  const travelMode = !!settings.travelMode;
  const [dataView, setDataView] = useState("normal");
  const scope = travelMode ? "travel" : dataView;
  const writeTravel = travelMode || dataView === "travel"; // where new entries go
  const finance = useMemo(() => scopeFinance(state.finance, scope), [state.finance, scope]);
  const nutrition = useMemo(() => scopeNutrition(state.nutrition, scope), [state.nutrition, scope]);
  const water = useMemo(() => scopeWater(state.water, state.waterTravel, scope), [state.water, state.waterTravel, scope]);
  const fitness = useMemo(() => scopeFitness(state.fitness, scope), [state.fitness, scope]);
  function toggleTravel() {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, travelMode: !prev.settings.travelMode } }));
  }
  const todayKey = localDateKey(); // one stable key per render (memo-friendly)

  // ── load: localStorage cache first (instant), then reconcile with the cloud ──
  useEffect(() => {
    if (!authed) return;
    if (PREVIEW) {
      const cache = readCache();
      if (cache?.data) setState(normalizeState(cache));
      skipSave.current = true;
      setLoaded(true);
      return;
    }
    let cancelled = false;
    (async () => {
      const cache = readCache();
      if (cache?.data && !cancelled) setState(normalizeState(cache));
      try {
        const { state: remote, updatedAt } = await fetchRemote();
        if (cancelled) return;
        if (remote?.data) {
          remoteUpdatedAt.current = updatedAt;
          writeCache(remote);
          setState(normalizeState(remote));
        } else {
          // fresh cloud — seed it with the cache or the full current state
          const seed = cache?.data ? cache : state;
          remoteUpdatedAt.current = await pushRemote(seed).catch(() => null);
        }
      } catch (e) {
        if (e instanceof AuthError) { clearPasscode(); if (!cancelled) setAuthed(false); return; }
        // offline / server error → keep running on the cache
      } finally {
        if (!cancelled) { skipSave.current = true; setLoaded(true); }
      }
    })();
    return () => { cancelled = true; };
  }, [authed]);

  // ── save: cache immediately, debounce the cloud push ──
  useEffect(() => {
    if (!loaded) return;
    if (skipSave.current) { skipSave.current = false; return; }
    writeCache(state);
    if (PREVIEW) return; // local-only: cache is enough, no cloud push
    setSaveStatus("saving");
    const t = setTimeout(async () => {
      try {
        remoteUpdatedAt.current = await pushRemote(state);
        setSaveStatus("saved");
        setTimeout(() => setSaveStatus("idle"), 1200);
      } catch (e) {
        if (e instanceof AuthError) { clearPasscode(); setAuthed(false); return; }
        setSaveStatus("error");
        setTimeout(() => setSaveStatus("idle"), 3000);
      }
    }, 600);
    return () => clearTimeout(t);
  }, [state, loaded]);

  // ── pull remote changes when returning to the tab (other-device sync) ──
  useEffect(() => {
    if (!authed || !loaded || PREVIEW) return;
    async function pull() {
      if (document.visibilityState === "hidden") return;
      try {
        // conditional fetch: server returns {unchanged} without the blob when our
        // timestamp still matches, so a phone tabbing in/out stops re-downloading.
        const { state: remote, updatedAt, unchanged } = await fetchRemote(remoteUpdatedAt.current);
        if (unchanged) return;
        if (remote?.data && updatedAt && updatedAt !== remoteUpdatedAt.current) {
          remoteUpdatedAt.current = updatedAt;
          skipSave.current = true;
          // merge so this device's edits to other slices/days aren't clobbered
          setState((prev) => { const merged = mergePulled(prev, normalizeState(remote)); writeCache(merged); return merged; });
        }
      } catch { /* offline / transient — ignore */ }
    }
    window.addEventListener("focus", pull);
    document.addEventListener("visibilitychange", pull);
    return () => { window.removeEventListener("focus", pull); document.removeEventListener("visibilitychange", pull); };
  }, [authed, loaded]);

  // ── pull Google Calendar events on login (refresh button re-pulls) ──
  useEffect(() => {
    if (authed && loaded && !PREVIEW) refreshCalendar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authed, loaded]);

  // ── one-time migration: stamp presetId + infer presetScale on legacy log items ──
  useEffect(() => {
    if (!loaded || state.legacyPresetsMigrated) return;
    const presets = state.foodPresets || [];
    if (!presets.length) return;
    setState((prev) => {
      if (prev.legacyPresetsMigrated) return prev;
      const nutrition = { ...prev.nutrition };
      let anyChanged = false;
      for (const dk of Object.keys(nutrition)) {
        const day = nutrition[dk];
        if (!day?.items?.length) continue;
        const items = day.items.map((item) => {
          if (item.presetId) return item;
          const matches = presets.filter((p) => p.name === item.name);
          if (matches.length !== 1) return item; // ambiguous or no match — skip
          const preset = matches[0];
          const inferredScale = Number(preset.kcal) > 0 ? (Number(item.kcal) || 0) / Number(preset.kcal) : 1;
          anyChanged = true;
          return { ...item, presetId: preset.id, presetScale: inferredScale };
        });
        if (items.some((u, i) => u !== day.items[i])) nutrition[dk] = { ...day, items };
      }
      return { ...prev, nutrition, legacyPresetsMigrated: true };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, state.legacyPresetsMigrated]);

  // ── apply the user's light/dark choice to <html> (drives the CSS variables) ──
  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme || "dark";
    document.documentElement.dataset.travel = state.settings.travelMode ? "on" : "off";
  }, [state.settings.theme, state.settings.travelMode]);

  // ── one-time demo seed: fill empty health/finance slices so the app looks
  // alive in LOCAL PREVIEW only (never writes fake data to the real cloud).
  // Never touches tasks; marks demoSeeded so it never repeats. ──
  useEffect(() => {
    if (!loaded || !PREVIEW) return; // demo data is preview-only
    if (state.demoSeeded && state.fitnessSeeded) return;
    const empty = (o) => !o || Object.keys(o).length === 0;
    const demo = buildDemo(localDateKey());
    setState((prev) => {
      let next = { ...prev };
      if (!prev.demoSeeded) {
        next = {
          ...next,
          demoSeeded: true,
          nutrition: empty(prev.nutrition) ? demo.nutrition : prev.nutrition,
          water: empty(prev.water) ? demo.water : prev.water,
          profile: empty(prev.profile) ? demo.profile : prev.profile,
          finance: empty(prev.finance?.log) ? { ...prev.finance, log: demo.finance.log, goals: demo.finance.goals, recurring: demo.finance.recurring, trips: demo.finance.trips, activeTripId: demo.finance.activeTripId, investments: demo.finance.investments, netWorth: demo.finance.netWorth } : prev.finance,
        };
      }
      if (!prev.fitnessSeeded) {
        next = { ...next, fitnessSeeded: true, fitness: empty(prev.fitness?.log) ? demo.fitness : prev.fitness };
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);

  function setNotify(enabled) {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, notifyEnabled: enabled } }));
  }

  // Local daily nudges (while the app is open) — once per day each, only if enabled.
  useEffect(() => {
    if (!loaded || !state.settings?.notifyEnabled) return;
    const check = () => {
      const h = new Date().getHours();
      const tk = todayKey;
      const ate = (nutrition?.[tk]?.items || []).length > 0;
      const ml = water?.[tk] || 0;
      const goalMin = WATER.min;
      if (h >= 11 && h < 15 && !ate) nudgeOncePerDay("lunch", "psst, food? 🍱", "have u eaten bestie?? log it for me so i can keep track 😸");
      if (h >= 18 && h < 23 && ml < goalMin) nudgeOncePerDay("water", "sip sip 💧🐾", `just ${((goalMin - ml) / 1000).toFixed(1)}L more n we hit goal — u got this!! 💛`);
      if (new Date().getDate() === 1 && h >= 9) nudgeOncePerDay("statement", "new month, new bag 📄✨", "drop this month's IPL statement into Investments when u can, no rush 🐱");
    };
    check();
    const t = setInterval(check, 15 * 60 * 1000); // every 15 min while open
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, state.settings?.notifyEnabled, nutrition, water, todayKey]);

  // central mutation: clone data, let producer mutate it + return a log entry (or null)
  function mutate(producer) {
    setState((prev) => {
      const next = structuredClone(prev.data);
      const entry = producer(next, prev.data);
      if (!entry) return { ...prev, data: next }; // no-op change, don't snapshot
      // snapshot the PRE-change data for undo (guard StrictMode double-invoke by ref identity)
      const h = history.current;
      if (h.past[h.past.length - 1] !== prev.data) {
        h.past.push(prev.data);
        if (h.past.length > 60) h.past.shift();
        h.future = [];
      }
      const log = [entry, ...prev.changelog].slice(0, 500);
      return { ...prev, data: next, changelog: log };
    });
    setHistTick((t) => t + 1);
  }

  const canUndo = history.current.past.length > 0;
  const canRedo = history.current.future.length > 0;
  function undo() {
    const h = history.current;
    if (!h.past.length) return;
    setState((prev) => {
      h.future.push(prev.data);
      const restored = h.past.pop();
      return { ...prev, data: restored, changelog: [makeEntry("undo", "Undid last change"), ...prev.changelog].slice(0, 500) };
    });
    setHistTick((t) => t + 1);
  }
  function redo() {
    const h = history.current;
    if (!h.future.length) return;
    setState((prev) => {
      h.past.push(prev.data);
      const restored = h.future.pop();
      return { ...prev, data: restored, changelog: [makeEntry("redo", "Redid change"), ...prev.changelog].slice(0, 500) };
    });
    setHistTick((t) => t + 1);
  }

  // ── mutations ──────────────────────────────────────────────────
  function cycleStatus(company, sectionId, itemId) {
    mutate((d) => {
      const it = d[company].sections.find((s) => s.id === sectionId).items.find((i) => i.id === itemId);
      it.status = STATUS_ORDER[(STATUS_ORDER.indexOf(it.status) + 1) % STATUS_ORDER.length];
      const done = it.status === "done";
      return makeEntry(done ? "complete" : "status", `${done ? "Completed" : "Set " + STATUS[it.status].label + " on"} “${truncate(it.task)}”`, { company, taskId: itemId });
    });
  }

  function setTaskStatus(company, sectionId, itemId, status) {
    mutate((d) => {
      const it = d[company].sections.find((s) => s.id === sectionId).items.find((i) => i.id === itemId);
      if (!it || it.status === status) return null;
      it.status = status;
      const done = status === "done";
      return makeEntry(done ? "complete" : "move", `${done ? "Completed" : "Moved"} “${truncate(it.task)}” → ${STATUS[status].label}`, { company, taskId: itemId });
    });
  }

  function deleteItem(company, sectionId, itemId) {
    mutate((d) => {
      const sec = d[company].sections.find((s) => s.id === sectionId);
      const it = sec.items.find((i) => i.id === itemId);
      sec.items = sec.items.filter((i) => i.id !== itemId);
      return makeEntry("delete", `Deleted “${truncate(it?.task || "task")}”`, { company });
    });
  }

  function addItem(company, sectionId, newTask) {
    mutate((d) => {
      const id = Date.now();
      const safe = { ...newTask, task: cleanText(newTask.task, 200), note: cleanText(newTask.note, 1000) };
      d[company].sections.find((s) => s.id === sectionId).items.push({ id, ...safe });
      return makeEntry("add", `Added “${truncate(safe.task)}”`, { company, taskId: id });
    });
  }

  function addSection(company, title) {
    mutate((d) => {
      d[company].sections.push({ id: `sec_${Date.now()}`, title, items: [] });
      return makeEntry("section_add", `New list “${title}”`, { company });
    });
  }

  function deleteSection(company, sectionId) {
    mutate((d) => {
      const sec = d[company].sections.find((s) => s.id === sectionId);
      d[company].sections = d[company].sections.filter((s) => s.id !== sectionId);
      return makeEntry("section_delete", `Deleted list “${sec?.title || ""}”`, { company });
    });
  }

  function moveTask(src, dst) {
    mutate((d) => {
      const srcItems = d[src.company].sections.find((s) => s.id === src.sectionId).items;
      const [moved] = srcItems.splice(src.index, 1);
      if (!moved) return null;
      const dstItems = d[dst.company].sections.find((s) => s.id === dst.sectionId).items;
      dstItems.splice(dst.index, 0, moved);
      const crossed = src.company !== dst.company || src.sectionId !== dst.sectionId;
      return crossed ? makeEntry("move", `Moved “${truncate(moved.task)}”`, { company: dst.company, taskId: moved.id }) : null;
    });
  }

  function moveSection(src, dst) {
    mutate((d) => {
      if (src.company !== dst.company || src.index === dst.index) return null;
      const secs = d[src.company].sections;
      const [moved] = secs.splice(src.index, 1);
      secs.splice(dst.index, 0, moved);
      return makeEntry("section_edit", `Reordered list “${moved.title}”`, { company: src.company });
    });
  }

  function saveTaskEdit(editingTask, form) {
    mutate((d) => {
      const { company, sectionId, itemId } = editingTask;
      const targetCompany = form._targetCompany || company;
      const targetSection = form._targetSection || sectionId;
      const srcSec = d[company].sections.find((s) => s.id === sectionId);
      const idx = srcSec.items.findIndex((i) => i.id === itemId);
      const [item] = srcSec.items.splice(idx, 1);
      Object.assign(item, { task: cleanText(form.task, 200), duration: form.duration || "", note: cleanText(form.note, 1000), status: form.status, dueDate: form.dueDate || "", time: form.dueDate ? (form.time || "") : "" });
      delete item._targetCompany;
      delete item._targetSection;
      d[targetCompany].sections.find((s) => s.id === targetSection).items.push(item);
      const moved = targetCompany !== company || targetSection !== sectionId;
      return makeEntry(moved ? "move" : "edit", `${moved ? "Moved & edited" : "Edited"} “${truncate(form.task)}”`, { company: targetCompany, taskId: itemId });
    });
  }

  function saveSectionEdit(editingSection, { title, targetCompany }) {
    mutate((d) => {
      const { companyKey, sectionId } = editingSection;
      if (targetCompany !== companyKey) {
        const srcIdx = d[companyKey].sections.findIndex((s) => s.id === sectionId);
        const [sec] = d[companyKey].sections.splice(srcIdx, 1);
        sec.title = title;
        d[targetCompany].sections.push(sec);
      } else {
        d[companyKey].sections.find((s) => s.id === sectionId).title = title;
      }
      return makeEntry("section_edit", `Edited list “${title}”`, { company: targetCompany });
    });
  }

  function clearLog() {
    setState((prev) => ({ ...prev, changelog: [] }));
  }

  function deleteLogEntry(id) {
    setState((prev) => ({ ...prev, changelog: prev.changelog.filter((e) => e.id !== id) }));
  }

  // generic field patch on a task (used by Planner drag-to-schedule + time slots)
  function patchTask(company, sectionId, itemId, patch, summary) {
    mutate((d) => {
      const it = d[company]?.sections.find((s) => s.id === sectionId)?.items.find((i) => i.id === itemId);
      if (!it) return null;
      const safe = { ...patch };
      if (typeof safe.task === "string") safe.task = cleanText(safe.task, 200);
      if (typeof safe.note === "string") safe.note = cleanText(safe.note, 1000);
      const changed = Object.keys(safe).some((k) => it[k] !== safe[k]);
      if (!changed) return null;
      Object.assign(it, safe);
      return makeEntry("edit", summary || `Updated “${truncate(it.task)}”`, { company, taskId: itemId });
    });
  }

  // ── assistant: apply an AI-proposed change (only called after the user
  //    approves it in the Assistant UI) ──────────────────────────
  const ALLOWED_FIELDS = ["task", "status", "duration", "dueDate", "time", "note"];
  function applyAssistantChange(change) {
    if (!change || typeof change !== "object") return false;
    const fields = {};
    for (const k of ALLOWED_FIELDS) if (change.fields?.[k] !== undefined) fields[k] = change.fields[k];

    if (change.action === "create") {
      const cKey = change.company && data[change.company] ? change.company : Object.keys(data)[0];
      const sectionId = data[cKey]?.sections[0]?.id;
      if (!sectionId) return false;
      addItem(cKey, sectionId, {
        task: fields.task || "New task", status: fields.status || "todo",
        duration: fields.duration || "", note: fields.note || "",
        dueDate: fields.dueDate || "", time: fields.time || "",
      });
      return true;
    }

    // update: locate the task by id (company/section may have drifted)
    for (const [cKey, c] of Object.entries(data)) {
      for (const s of c.sections) {
        const it = s.items.find((i) => String(i.id) === String(change.taskId));
        if (it) { patchTask(cKey, s.id, it.id, fields, `AI: updated “${truncate(it.task)}”`); return true; }
      }
    }
    return false;
  }

  // ── google calendar: read-only pull (login + manual refresh) ────
  async function refreshCalendar() {
    if (PREVIEW) return; // no backend in local preview
    setCalStatus("loading");
    try {
      const { events } = await fetchCalendar();
      // Each pull is the authoritative snapshot → replacing the array inherently
      // adds new, reflects edits, and drops deleted events. Dedupe by id for safety.
      const seen = new Set();
      const fresh = (events || []).filter((e) => (seen.has(e.id) ? false : seen.add(e.id)));
      const before = calEvents.length;
      const delta = fresh.length - before;
      setCalEvents(fresh);
      setCalStatus("done");
      // friendly sync popup — mirrors the sheet-sync toasts
      const bits = [`${fresh.length} event${fresh.length === 1 ? "" : "s"}`];
      if (before > 0 && delta !== 0) bits.push(delta > 0 ? `+${delta} new` : `${-delta} gone`);
      toast(`📅 Calendar synced · ${bits.join(" · ")} 🐾`, { type: "success" });
      setTimeout(() => setCalStatus("idle"), 1500);
    } catch (e) {
      if (e instanceof AuthError) { clearPasscode(); setAuthed(false); return; }
      setCalStatus("error");
      setTimeout(() => setCalStatus("idle"), 3000);
    }
  }

  // ── colour customisation ───────────────────────────────────────
  function setCompanyColor(company, color) {
    mutate((d) => { if (d[company]) d[company].color = color; return null; });
  }
  function setStageColor(stageKey, color) {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, boardColumns: { ...prev.settings.boardColumns, [stageKey]: color } } }));
  }
  function setBoardPanel(color) {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, boardPanel: color } }));
  }
  function setBoardColumnBody(color) {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, boardColumnBody: color } }));
  }
  function resetColors() {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, ...DEFAULT_SETTINGS, theme: prev.settings.theme, boardColumns: { ...DEFAULT_SETTINGS.boardColumns } } }));
  }
  function setTheme(theme) {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, theme } }));
  }
  // ── health/lifestyle ───────────────────────────────────────────
  // water is a day-keyed count of glasses; clamped at 0.
  // Screens pass the new total they show; we apply the difference to the home or
  // travel bucket so a combined ("Both") view still adds to the right place.
  function setWater(dateKey, ml) {
    setState((prev) => {
      const bucket = writeTravel ? "waterTravel" : "water";
      const delta = ml - shownWater(prev, dateKey, scope);
      const cur = prev[bucket]?.[dateKey] || 0;
      return { ...prev, [bucket]: { ...prev[bucket], [dateKey]: Math.max(0, cur + delta) } };
    });
  }

  // nutrition is a day-keyed { items: [...] } map; profile holds goals/targets.
  // On the first item of a day we snapshot that day's targets so editing goals
  // later doesn't retroactively re-grade past days in the progress calendar.
  function addFoodItem(dateKey, rawItem) {
    const item = writeTravel ? { ...rawItem, travel: true } : rawItem;
    setState((prev) => {
      const day = prev.nutrition[dateKey] || { items: [] };
      const t = prev.profile?.targets || {};
      const targets = day.targets || { calories: t.calories, sugar: t.sugar, sodium: t.sodium, protein: t.protein, fibre: t.fibre, waterGoal: prev.profile?.waterGoal };
      return { ...prev, nutrition: { ...prev.nutrition, [dateKey]: { ...day, targets, items: [...day.items, item] } } };
    });
  }
  function deleteFoodItem(dateKey, id) {
    setState((prev) => {
      const day = prev.nutrition[dateKey] || { items: [] };
      return { ...prev, nutrition: { ...prev.nutrition, [dateKey]: { ...day, items: day.items.filter((i) => i.id !== id) } } };
    });
  }
  // food database presets: add or replace by id / remove
  // when updating an existing preset, retroactively patch all log items that came from it
  function savePreset(p) {
    const existingList = state.foodPresets || [];
    const isUpdate = existingList.some((x) => x.id === p.id);
    // name-based legacy matching is only safe if no other preset shares the same name
    const nameIsUnique = existingList.filter((x) => x.name === p.name).length <= 1;
    const matchItem = (item) => {
      if (item.presetId === p.id) return true;        // exact ID match (new items)
      if (item.presetId) return false;                // belongs to a different preset
      if (!nameIsUnique) return false;                // ambiguous name — skip to avoid cross-preset corruption
      return item.name === p.name;                    // safe legacy match
    };
    if (isUpdate) {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - 60);
      const cutoffStr = cutoff.toISOString().slice(0, 10);
      let recentCount = 0;
      const nutrition = state.nutrition || {};
      for (const dk of Object.keys(nutrition)) {
        if (dk < cutoffStr) continue;
        const day = nutrition[dk];
        if (!day?.items?.length) continue;
        for (const item of day.items) {
          if (matchItem(item)) recentCount++;
        }
      }
      if (recentCount > 0) {
        setPresetUpdateInfo({ count: recentCount, name: p.name });
        setTimeout(() => setPresetUpdateInfo(null), 5000);
      }
    }
    setState((prev) => {
      const list = prev.foodPresets || [];
      const exists = list.some((x) => x.id === p.id);
      const newPresets = exists ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p];
      if (!exists) return { ...prev, foodPresets: newPresets };
      const oldPreset = list.find((x) => x.id === p.id);
      const nutrition = { ...prev.nutrition };
      for (const dk of Object.keys(nutrition)) {
        const day = nutrition[dk];
        if (!day?.items?.length) continue;
        const items = day.items.map((item) => {
          if (!matchItem(item)) return item;
          // prefer stored scale; fall back to inferring from kcal ratio vs old preset
          const k = item.presetScale != null
            ? item.presetScale
            : (oldPreset && Number(oldPreset.kcal) > 0 ? (Number(item.kcal) || 0) / Number(oldPreset.kcal) : 1);
          // stamp presetId + presetScale so future updates use accurate ID match
          return { ...item, presetId: p.id, presetScale: k, kcal: Math.round((Number(p.kcal) || 0) * k), sugar: Math.round((Number(p.sugar) || 0) * k * 10) / 10, sodium: Math.round((Number(p.sodium) || 0) * k), protein: Math.round((Number(p.protein) || 0) * k * 10) / 10, fibre: Math.round((Number(p.fibre) || 0) * k * 10) / 10 };
        });
        if (items.some((u, i) => u !== day.items[i])) nutrition[dk] = { ...day, items };
      }
      return { ...prev, foodPresets: newPresets, nutrition };
    });
  }
  // move a preset one step up/down within its own category (the order you see in the database)
  function movePreset(id, dir) {
    setState((prev) => {
      const list = [...(prev.foodPresets || [])];
      const from = list.findIndex((x) => x.id === id);
      if (from < 0) return prev;
      const kind = list[from].kind || "meal";
      let to = from + dir;
      while (to >= 0 && to < list.length && (list[to].kind || "meal") !== kind) to += dir;
      if (to < 0 || to >= list.length) return prev;
      [list[from], list[to]] = [list[to], list[from]];
      return { ...prev, foodPresets: list };
    });
  }
  function deletePreset(id) {
    setState((prev) => ({ ...prev, foodPresets: (prev.foodPresets || []).filter((x) => x.id !== id) }));
  }
  // ── body-composition scans (profile.scans) ──
  // Saving/deleting a scan re-derives today's targets from whichever scan is now in force.
  function withScans(prev, scans) {
    const cur = scanFor(scans, todayKey);
    const t = targetsFor(cur, prev.profile || {}, prev.profile?.goal || "recomp");
    return { ...prev, profile: { ...prev.profile, scans, targets: t ? { ...(prev.profile?.targets || {}), ...t, ...(prev.profile?.targetOverrides || {}) } : prev.profile?.targets } };
  }
  function saveScan(scan) {
    setState((prev) => {
      const list = prev.profile?.scans || [];
      const scans = list.some((s) => s.id === scan.id) ? list.map((s) => (s.id === scan.id ? scan : s)) : [...list, scan];
      return withScans(prev, scans);
    });
  }
  function deleteScan(id) {
    setState((prev) => withScans(prev, (prev.profile?.scans || []).filter((s) => s.id !== id)));
  }
  // Re-score past workouts + day targets in the scan's date range. Returns counts for the toast.
  const metFor = (name) => [...COMMON_EXERCISES, ...LEGACY_EXERCISES].find((e) => e.name === name)?.met;
  function recalcScan(scan) {
    const preview = recalcForScan(state, scan, metFor);
    setState((prev) => {
      const r = recalcForScan(prev, scan, metFor);
      return { ...prev, fitness: r.fitness, nutrition: r.nutrition };
    });
    return { workouts: preview.workouts, days: preview.days };
  }
  function setProfile(patch) {
    setState((prev) => ({ ...prev, profile: { ...prev.profile, ...patch } }));
  }
  // Hand-edited macro targets live in profile.targetOverrides and always win over the
  // computed ones (Profile save / new scan re-derive profile.targets but re-apply these).
  function setTargetOverrides(vals) {
    setState((prev) => {
      const targetOverrides = { ...(prev.profile?.targetOverrides || {}), ...vals };
      return { ...prev, profile: { ...prev.profile, targetOverrides, targets: { ...(prev.profile?.targets || {}), ...vals } } };
    });
  }
  function resetTargetOverrides() {
    setState((prev) => {
      const cur = scanFor(prev.profile?.scans || [], todayKey);
      const t = targetsFor(cur, prev.profile || {}, prev.profile?.goal || "recomp");
      return { ...prev, profile: { ...prev.profile, targetOverrides: {}, targets: t ? { ...(prev.profile?.targets || {}), ...t } : prev.profile?.targets } };
    });
  }

  // ── daily notes / poop / period (all day-keyed) ──
  function setNote(dateKey, text) {
    setState((prev) => {
      const notes = { ...(prev.notes || {}) };
      if (text && text.trim()) notes[dateKey] = text; else delete notes[dateKey];
      return { ...prev, notes };
    });
  }
  function addPoop(dateKey, type) {
    const d = new Date(); const time = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    const entry = { id: `p-${Date.now()}-${Math.floor(Math.random() * 1000)}`, time, type };
    setState((prev) => ({ ...prev, poop: { ...(prev.poop || {}), [dateKey]: [...(prev.poop?.[dateKey] || []), entry] } }));
  }
  function deletePoop(dateKey, id) {
    setState((prev) => {
      const poop = { ...(prev.poop || {}) };
      const left = (poop[dateKey] || []).filter((x) => x.id !== id);
      if (left.length) poop[dateKey] = left; else delete poop[dateKey];
      return { ...prev, poop };
    });
  }
  function updatePoop(dateKey, id, patch) {
    setState((prev) => {
      const poop = { ...(prev.poop || {}) };
      poop[dateKey] = (poop[dateKey] || []).map((x) => x.id === id ? { ...x, ...patch } : x);
      return { ...prev, poop };
    });
  }
  function togglePeriod(dateKey) {
    setState((prev) => {
      const period = { ...(prev.period || {}) };
      if (period[dateKey]) delete period[dateKey]; else period[dateKey] = true;
      return { ...prev, period };
    });
  }

  // fitness: day-keyed { exercises:[{id,name,minutes,kcal}], stretchesDone:[ids] }
  function logExercise(dateKey, rawItem) {
    const item = writeTravel ? { ...rawItem, travel: true } : rawItem;
    setState((prev) => {
      const day = prev.fitness.log[dateKey] || { exercises: [], stretchesDone: [] };
      return { ...prev, fitness: { ...prev.fitness, log: { ...prev.fitness.log, [dateKey]: { ...day, exercises: [...day.exercises, item] } } } };
    });
  }
  function deleteExercise(dateKey, id) {
    setState((prev) => {
      const day = prev.fitness.log[dateKey] || { exercises: [], stretchesDone: [] };
      return { ...prev, fitness: { ...prev.fitness, log: { ...prev.fitness.log, [dateKey]: { ...day, exercises: day.exercises.filter((e) => e.id !== id) } } } };
    });
  }
  function toggleStretch(dateKey, stretchId) {
    setState((prev) => {
      const day = prev.fitness.log[dateKey] || { exercises: [], stretchesDone: [] };
      const done = day.stretchesDone.includes(stretchId)
        ? day.stretchesDone.filter((s) => s !== stretchId)
        : [...day.stretchesDone, stretchId];
      return { ...prev, fitness: { ...prev.fitness, log: { ...prev.fitness.log, [dateKey]: { ...day, stretchesDone: done } } } };
    });
  }

  // ── finance ────────────────────────────────────────────────────
  // Generic finance updater: producer receives the current finance slice and
  // returns the next one (kept pure so React batches cleanly).
  function setFinance(producer) {
    setState((prev) => ({ ...prev, finance: producer(prev.finance) }));
  }
  // Add an expense/income entry under its date key (newest first within the day).
  function addExpense(rawEntry) {
    // quick expenses logged in travel mode (Home, meal log, day-to-day) join the active trip
    const activeTrip = state.finance.activeTripId;
    const entry = writeTravel && !rawEntry.tripId ? { ...rawEntry, travel: true, ...(activeTrip ? { tripId: activeTrip } : {}) } : rawEntry;
    const key = entry.dateKey || localDateKey();
    setFinance((f) => ({ ...f, log: { ...f.log, [key]: [entry, ...(f.log[key] || [])] } }));
  }
  function updateExpense(key, id, patch) {
    setFinance((f) => ({ ...f, log: { ...f.log, [key]: (f.log[key] || []).map((e) => (e.id === id ? { ...e, ...patch } : e)) } }));
  }
  function deleteExpense(key, id) {
    setFinance((f) => ({ ...f, log: { ...f.log, [key]: (f.log[key] || []).filter((e) => e.id !== id) } }));
  }
  function setFinanceConfig(patch) {
    setFinance((f) => ({ ...f, ...patch }));
  }

  // Sign out: clear the passcode and drop back to the gate. We deliberately do
  // NOT hard-reload — in local preview the gate is auto-skipped, so a reload
  // would bounce straight back in. Setting authed=false shows the gate in every
  // environment; re-entering the passcode reloads data via the load effect.
  function lock() {
    clearPasscode();
    skipSave.current = true;
    setLoaded(false);
    setView("home");
    setAuthed(false);
  }

  const portal = portalOf(view);
  useEffect(() => { setDataView("normal"); }, [portal]);
  useEffect(() => { if (view === "fin-travel") setView("fin-day"); }, [view]);
  // travel mode tints the whole app blue (neutrals via CSS, accent here)
  const accentColor = travelMode ? "#4EA8DE" : (PORTAL_THEMES[portal] || PORTAL_THEMES.home).accent;

  if (!authed) {
    return <PasscodeGate onUnlock={() => setAuthed(true)} />;
  }

  if (!loaded) {
    return (
      <div style={{ minHeight: "100vh", background: THEME.bg, display: "flex", alignItems: "center", justifyContent: "center", fontFamily: THEME.font, color: THEME.textFaint }}>
        {CAT.mascot} loading…
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", background: THEME.bg, fontFamily: THEME.font, color: THEME.text, padding: isMobile ? "12px 10px 48px" : "24px 16px" }}>
      {presetUpdateInfo && (
        <div style={{ position: "fixed", bottom: 72, left: "50%", transform: "translateX(-50%)", background: THEME.card, border: `1px solid ${accentColor}`, borderRadius: 8, padding: "8px 14px", zIndex: 9999, color: THEME.text, fontSize: 13, display: "flex", alignItems: "center", gap: 10, boxShadow: "0 2px 12px rgba(0,0,0,0.4)", whiteSpace: "nowrap" }}>
          <span style={{ color: accentColor }}>✓</span>
          <span><b>{presetUpdateInfo.count}</b> log{presetUpdateInfo.count !== 1 ? "s" : ""} updated · past 2 months</span>
          <button onClick={() => setPresetUpdateInfo(null)} style={{ background: "none", border: "none", color: THEME.muted, cursor: "pointer", padding: 0, fontSize: 14, lineHeight: 1 }}>✕</button>
        </div>
      )}
      <div style={{ maxWidth: 820, margin: "0 auto", fontFamily: portal === "finance" ? FINANCE_FONT : portal === "health" ? HEALTH_FONT : THEME.font }}>
        <Header
          accentColor={accentColor}
          saveStatus={saveStatus}
          onRefresh={refreshCalendar}
          calStatus={calStatus}
          onLock={lock}
          title={portal === "home" ? "Spuds Portal" : `Spuds ${PORTALS[portal].label}`}
          section={portal === "home" ? "PORTAL" : PORTALS[portal].label.toUpperCase()}
          travelMode={travelMode}
          onToggleTravel={toggleTravel}
        />
        {view === "home"
          ? null
          : <PortalNav portalKey={portal} view={view} setView={setView} goHome={() => setView("home")} accent={accentColor} />}
        {(portal === "finance" || portal === "health" || (portal === "home" && travelMode)) && (
          <TravelBar travelMode={travelMode} dataView={dataView} setDataView={setDataView} accent={accentColor} />
        )}

        {view === "home" && (
          <Home
            data={data}
            calendarEvents={calEvents}
            profile={profile}
            nutrition={nutrition}
            water={water}
            todayKey={todayKey}
            setWater={setWater}
            setTaskStatus={setTaskStatus}
            onEditTask={setEditingTask}
            finance={finance}
            fitness={fitness}
            addExpense={addExpense}
            openPortal={(p) => setView(p)}
            isMobile={isMobile}
          />
        )}

        {/* Finance portal */}
        {view === "fin-day" && scope === "travel" && (
          <FinanceTravel
            finance={state.finance}
            todayKey={todayKey}
            isMobile={isMobile}
            accent={accentColor}
            addExpense={addExpense}
            updateExpense={updateExpense}
            deleteExpense={deleteExpense}
            setFinanceConfig={setFinanceConfig}
          />
        )}
        {view === "fin-day" && scope !== "travel" && (
          <Finance
            finance={finance}
            todayKey={todayKey}
            isMobile={isMobile}
            accent={accentColor}
            addExpense={addExpense}
            updateExpense={updateExpense}
            deleteExpense={deleteExpense}
            setFinanceConfig={setFinanceConfig}
            addFoodItem={addFoodItem}
          />
        )}
        {view === "fin-period" && <FinancePeriod finance={finance} todayKey={todayKey} isMobile={isMobile} accent={accentColor} setFinanceConfig={setFinanceConfig} />}
        {view === "fin-annual" && <FinanceAnnual finance={finance} todayKey={todayKey} isMobile={isMobile} accent={accentColor} setFinanceConfig={setFinanceConfig} />}
        {view === "fin-budget" && <FinanceGoals finance={state.finance} todayKey={todayKey} isMobile={isMobile} accent={accentColor} setFinanceConfig={setFinanceConfig} />}
        {view === "fin-invest" && <FinanceInvest finance={state.finance} todayKey={todayKey} isMobile={isMobile} accent={accentColor} setFinanceConfig={setFinanceConfig} />}
        {view === "fin-networth" && <FinanceNetWorth finance={state.finance} todayKey={todayKey} isMobile={isMobile} accent={accentColor} setFinanceConfig={setFinanceConfig} />}
        {view === "fin-files" && <FinanceFiles isMobile={isMobile} accent={accentColor} />}
        {view === "fin-settings" && <FinanceSettings finance={state.finance} todayKey={todayKey} isMobile={isMobile} accent={accentColor} setFinanceConfig={setFinanceConfig} />}

        {/* Health portal */}
        {view === "health-food" && (
          <MealLog
            nutrition={nutrition} water={water} profile={profile} fitness={fitness}
            todayKey={todayKey} focusDate={healthDate} isMobile={isMobile}
            addFoodItem={addFoodItem} deleteFoodItem={deleteFoodItem} setWater={setWater} setProfile={setProfile}
            setTargetOverrides={setTargetOverrides} resetTargetOverrides={resetTargetOverrides}
            addExpense={addExpense} presets={foodPresets}
            onOpenBodyLog={(tab) => { setBodyLogTab(tab || "poop"); setBodyLogOpen(true); }}
          />
        )}
        {view === "health-db" && (
          <FoodDatabase presets={foodPresets} isMobile={isMobile} savePreset={savePreset} deletePreset={deletePreset} movePreset={movePreset} />
        )}
        {view === "health-fitness" && (
          <Fitness
            fitness={fitness} profile={profile} todayKey={todayKey} isMobile={isMobile} accent={accentColor}
            logExercise={logExercise} deleteExercise={deleteExercise} toggleStretch={toggleStretch} setProfile={setProfile}
          />
        )}
        {view === "health-profile" && (
          <Profile
            profile={profile} todayKey={todayKey}
            isMobile={isMobile} accent={accentColor} setProfile={setProfile}
            saveScan={saveScan} deleteScan={deleteScan} recalcScan={recalcScan}
            setTargetOverrides={setTargetOverrides} resetTargetOverrides={resetTargetOverrides}
          />
        )}
        {view === "health-progress" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <HealthSummary
              nutrition={nutrition} water={water} fitness={fitness} profile={profile}
              limits={{ ...(profile?.targets || {}) }} waterGoal={profile?.waterGoal ?? WATER.optimal}
              isMobile={isMobile} accent={accentColor}
            />
            <ProgressCalendar
              nutrition={nutrition} water={water} fitness={fitness} profile={profile}
              limits={{ ...(profile?.targets || {}) }} waterGoal={profile?.waterGoal ?? WATER.optimal}
              isMobile={isMobile} accent={accentColor}
              notes={state.notes || {}} setNote={setNote}
              poop={state.poop || {}} period={state.period || {}}
              onPickDate={(d) => { setHealthDate(d); setView("health-food"); }}
            />
          </div>
        )}

        {view === "board" && (
          <KanbanBoard
            data={data}
            settings={settings}
            isMobile={isMobile}
            setTaskStatus={setTaskStatus}
            addItem={addItem}
            deleteItem={deleteItem}
            onEditTask={setEditingTask}
          />
        )}
        {view === "planner" && (
          <Planner
            data={data}
            isMobile={isMobile}
            calendarEvents={calEvents}
            notes={state.notes || {}} setNote={setNote}
            setTaskStatus={setTaskStatus}
            patchTask={patchTask}
            addItem={addItem}
            onEditTask={setEditingTask}
          />
        )}
        {view === "tasklist" && (
          <BoardView
            data={data}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            cycleStatus={cycleStatus}
            deleteItem={deleteItem}
            addItem={addItem}
            addSection={addSection}
            deleteSection={deleteSection}
            moveTask={moveTask}
            moveSection={moveSection}
            setTaskStatus={setTaskStatus}
            onEditTask={setEditingTask}
            onEditSection={setEditingSection}
          />
        )}
        {view === "assistant" && (
          <Assistant
            data={data}
            onApplyChange={applyAssistantChange}
            messages={assistantMessages}
            setMessages={setAssistantMessages}
            resolved={assistantResolved}
            setResolved={setAssistantResolved}
            onClear={() => { setAssistantMessages([]); setAssistantResolved({}); }}
          />
        )}
        {view === "overview" && <Overview data={data} changelog={changelog} />}
        {view === "log" && <ChangeLog changelog={changelog} onClear={clearLog} onDelete={deleteLogEntry} onUndo={undo} onRedo={redo} canUndo={canUndo} canRedo={canRedo} />}
        {view === "settings" && (
          <Settings
            data={data}
            settings={settings}
            onCompanyColor={setCompanyColor}
            onStageColor={setStageColor}
            onPanelColor={setBoardPanel}
            onColumnBody={setBoardColumnBody}
            onReset={resetColors}
            onSetTheme={setTheme}
            notifyEnabled={settings.notifyEnabled}
            onSetNotify={setNotify}
          />
        )}
      </div>

      {/* edit modals (shared across all views) */}
      {editingTask && (
        <EditTaskModal
          item={editingTask}
          data={data}
          accentColor={data[editingTask.company]?.color || accentColor}
          onSave={(form) => { saveTaskEdit(editingTask, form); setEditingTask(null); }}
          onClose={() => setEditingTask(null)}
        />
      )}
      {editingSection && (
        <EditSectionModal
          section={editingSection}
          companyColor={data[editingSection.companyKey]?.color || accentColor}
          allCompanies={Object.entries(data)}
          onSave={(payload) => { saveSectionEdit(editingSection, payload); setEditingSection(null); }}
          onClose={() => setEditingSection(null)}
        />
      )}
      <BodyLog poop={state.poop || {}} period={state.period || {}} todayKey={todayKey} addPoop={addPoop} deletePoop={deletePoop} updatePoop={updatePoop} togglePeriod={togglePeriod} isMobile={isMobile} open={bodyLogOpen} setOpen={setBodyLogOpen} tabOverride={bodyLogTab} setTabOverride={setBodyLogTab} />
      <Toaster />
    </div>
  );
}

// ✈️ Under the portal nav: travel-mode banner, or the Normal / Travel only / Both filter.
function TravelBar({ travelMode, dataView, setDataView, accent }) {
  const TRAVEL = "#4EA8DE";
  if (travelMode) {
    return (
      <div style={{ margin: "-4px 0 14px", padding: "9px 13px", borderRadius: 12, background: `${TRAVEL}1c`, border: `1px solid ${TRAVEL}66`, color: TRAVEL, fontSize: 12.5, fontWeight: 700 }}>
        ✈️ Travel mode is on. You're seeing travel data only, and anything you log is saved as travel.
      </div>
    );
  }
  const opts = [{ k: "normal", t: "Normal" }, { k: "travel", t: "✈️ Travel only" }, { k: "both", t: "Both" }];
  return (
    <div style={{ margin: "-4px 0 14px", display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      <span style={{ fontSize: 10, fontWeight: 800, color: THEME.textFaint, letterSpacing: "0.12em", marginRight: 4 }}>SHOWING</span>
      {opts.map((o) => {
        const on = dataView === o.k;
        return (
          <button key={o.k} onClick={() => setDataView(o.k)} style={{ background: on ? `${accent}1e` : "transparent", border: `1px solid ${on ? accent : THEME.border}`, borderRadius: 999, padding: "5px 12px", fontSize: 11.5, fontWeight: 700, fontFamily: "inherit", color: on ? accent : THEME.textDim, cursor: "pointer", touchAction: "manipulation" }}>{o.t}</button>
        );
      })}
    </div>
  );
}
