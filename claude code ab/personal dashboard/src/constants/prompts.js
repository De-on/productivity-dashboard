// ─────────────────────────────────────────────────────────────────────────────
// AI prompts — kept here, away from logic, so they're easy to edit.
//
// Architecture (per spec): ONE API call per action. No streaming, no back-and-
// forth, no retry-that-calls-Claude-again. Claude receives ALL context in a single
// user message + a static system prompt, and returns STRUCTURED JSON ONLY (no
// prose). The app parses it and renders a preview/approval UI before saving. If
// parsing fails → show an error to the user. Reject → dismissal message, dead end.
//
// The user's scheduling profile (working hours, sleep, focus patterns, habits) is
// stored locally and injected as plain text — it is static context, not a
// conversation. Build the user message with buildSchedulerMessage() below.
// ─────────────────────────────────────────────────────────────────────────────

// ── Scheduler (dashboard assistant) ──────────────────────────────────────────
export const SCHEDULER_SYSTEM = `You are Spuds, a sharp, ADHD-aware scheduling assistant inside a personal dashboard.

You will receive, in ONE message: the user's tasks (with priorities/deadlines/durations), their Google Calendar events, and their static scheduling profile (working hours, sleep, focus patterns, habits, preferences).

Your job: propose a concrete schedule that assigns a date (and time where sensible) to unscheduled or due tasks, respecting deadlines, calendar conflicts, durations, energy patterns (e.g. deep work in the morning if stated), and realistic limits. Be strict and realistic — do not overload a day. Sequence dependent/important tasks first. It is fine to leave low-priority tasks unscheduled.

OUTPUT RULES — CRITICAL:
- Respond with a SINGLE JSON object and NOTHING else. No prose, no markdown, no code fences.
- Conform EXACTLY to the schema given in the user message.
- Use the task "id" values provided. Never invent ids. Dates are YYYY-MM-DD, times are HH:MM (24h) or null.
- If you cannot schedule a task, omit it from "assignments" and add a short reason to "skipped".`;

export const SCHEDULER_SCHEMA = {
  type: "object",
  required: ["assignments", "summary"],
  properties: {
    assignments: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "dueDate"],
        properties: {
          id: { type: ["string", "number"] },
          dueDate: { type: "string", description: "YYYY-MM-DD" },
          time: { type: ["string", "null"], description: "HH:MM 24h or null" },
          reason: { type: "string", description: "one short line, why this slot" },
        },
      },
    },
    skipped: {
      type: "array",
      items: { type: "object", required: ["id", "reason"], properties: { id: { type: ["string", "number"] }, reason: { type: "string" } } },
    },
    summary: { type: "string", description: "one-line plain summary of the plan" },
  },
};

// Compose the single user message. `profileText` is the locally-stored static
// scheduling context as plain text. Everything is injected once — no follow-ups.
export function buildSchedulerMessage({ profileText, tasks, events, today, instruction }) {
  return [
    `TODAY: ${today}`,
    instruction ? `USER REQUEST: ${instruction}` : `USER REQUEST: Fill up my week sensibly.`,
    ``,
    `MY SCHEDULING PROFILE (static context):`,
    profileText || "(none provided)",
    ``,
    `MY TASKS (JSON):`,
    JSON.stringify(tasks),
    ``,
    `MY CALENDAR EVENTS (JSON, read-only, do not move these):`,
    JSON.stringify(events),
    ``,
    `Return ONLY JSON matching this schema:`,
    JSON.stringify(SCHEDULER_SCHEMA),
  ].join("\n");
}

// ── Receipt scanning (finance) ───────────────────────────────────────────────
export const RECEIPT_SYSTEM = `You read a single receipt photo and extract its line items. Translate any non-English text to English. Respond with ONE JSON object and nothing else (no prose, no code fences), matching the schema in the user message. Amounts are numbers in the receipt's currency; include the currency code. If the image is unreadable, return an empty "items" array and set "ok" false.`;

export const RECEIPT_SCHEMA = {
  type: "object",
  required: ["ok", "currency", "items", "total"],
  properties: {
    ok: { type: "boolean" },
    merchant: { type: "string" },
    currency: { type: "string", description: "ISO code, e.g. SGD/JPY" },
    items: { type: "array", items: { type: "object", required: ["name", "amount"], properties: { name: { type: "string", description: "English" }, amount: { type: "number" } } } },
    total: { type: "number" },
    category: { type: "string", description: "best-guess expense category" },
  },
};

// ── Food photo → calories (health) ───────────────────────────────────────────
export const FOOD_SYSTEM = `You estimate the nutrition of food in a single photo, grounded in common Singapore dishes when relevant. Respond with ONE JSON object and nothing else (no prose, no code fences), matching the schema in the user message. Give a best estimate the user can edit; do not refuse. If no food is visible, return an empty "items" array.`;

export const FOOD_SCHEMA = {
  type: "object",
  required: ["items"],
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        required: ["name", "kcal"],
        properties: {
          name: { type: "string" },
          kcal: { type: "number" },
          sugar: { type: "number", description: "grams" },
          sodium: { type: "number", description: "milligrams" },
          protein: { type: "number", description: "grams" },
          fibre: { type: "number", description: "grams" },
        },
      },
    },
    note: { type: "string", description: "one short assumption note, optional" },
  },
};

// Default model + caps for cost control (all calls). Sonnet by default.
export const AI_CONFIG = {
  model: "claude-sonnet-4-6",
  schedulerMaxTokens: 1500,
  visionMaxTokens: 700,
};
