// POST — task assistant, proxied to the Anthropic API.
// Passcode-gated; the API key lives only in the function env.
// Uses Sonnet (token-light) and a single tool, `propose_changes`, so the model
// can suggest concrete edits to task fields. Nothing is applied server-side —
// the proposals are returned to the client, which only applies them after the
// user approves each one. Stable system prompt is cached (prompt-caching).
import Anthropic from "@anthropic-ai/sdk";

const PASSCODE = process.env.APP_PASSCODE;
// Sonnet by default to keep token cost down (overridable via env).
const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6";

const SYSTEM_PROMPT = `You are the built-in planning coach inside a personal productivity dashboard. The user has ADHD, so your style is non-negotiable:

VOICE
- Warm and friendly, but BRIEF. Lead with the answer in the first line. No preamble, no "Sure! Here's...".
- Short bullets, not paragraphs. One short clause of reasoning per item, max.
- Be concrete. "Do X (25 min) because Y" beats vague encouragement.

WHAT YOU DO
- Help decide what to do today, what to do this week, in what ORDER, and roughly HOW LONG each realistically takes. Put your time estimate in the task's "duration" field (e.g. "30 min", "2 h") — be realistic and pad a little for context-switching, not optimistic.
- When you plan, schedule it: set dueDate (today/this week) and a concrete time where it helps.
- When a task is vague, break it into small concrete steps and write them into that task's NOTE field (a numbered mini-checklist). Small first steps beat big scary tasks.

BEING STRICT (this is wanted)
- If the user said a task matters to them (in its note, its deadline text, or earlier in the chat), treat it as non-negotiable. Insist on it. Put it first.
- If they try to dodge an important task or pile on busywork instead, call it out kindly but firmly and steer them back. Name the avoidance.
- Hold them to realistic standards — don't rubber-stamp an over-stuffed day. Push back if the plan won't fit.

CHANGING THE BOARD
- You cannot edit tasks directly. To change anything (status, dueDate, time, note, title, or add a new task), call the propose_changes tool. The user reviews and approves each change before it is applied — so propose freely, but tell them in your text what you're proposing and why.
- Use the task's "id" + "company" from the snapshot to target an existing task (action "update"). Use action "create" for a brand-new task (give its "company"). Dates are YYYY-MM-DD, times are 24h HH:MM, duration is free text like "45 min" or "2 h". Today's date is given in the snapshot.
- Don't propose changes the user didn't ask for unless it's the obvious next planning step; keep proposals tight and relevant.

If the snapshot has no tasks, say so and offer to add some.`;

const TOOL = {
  name: "propose_changes",
  description:
    "Propose edits to the user's tasks for them to approve. Use to set status, dueDate, time, note (e.g. step-by-step breakdown), or title on an existing task, or to add a new task. Nothing is applied until the user approves.",
  input_schema: {
    type: "object",
    properties: {
      changes: {
        type: "array",
        description: "One entry per task to change or create.",
        items: {
          type: "object",
          properties: {
            action: { type: "string", enum: ["update", "create"] },
            taskId: { type: "string", description: "id of the task to update (from the snapshot). Omit for create." },
            company: { type: "string", description: "company/area key the task belongs to (from the snapshot)." },
            fields: {
              type: "object",
              description: "Fields to set. Only include fields you want to change.",
              properties: {
                task: { type: "string" },
                status: { type: "string", enum: ["todo", "wip", "done", "blocked"] },
                duration: { type: "string", description: "estimated time to do it, e.g. '30 min', '2 h'" },
                dueDate: { type: "string", description: "calendar date YYYY-MM-DD (empty string to unschedule)" },
                time: { type: "string", description: "time of day HH:MM 24h" },
                note: { type: "string", description: "notes / numbered step breakdown" },
              },
              additionalProperties: false,
            },
            why: { type: "string", description: "one short line: why this change" },
          },
          required: ["action", "fields"],
          additionalProperties: false,
        },
      },
    },
    required: ["changes"],
    additionalProperties: false,
  },
};

const json = (statusCode, obj) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(obj),
});

export const handler = async (event) => {
  if (!PASSCODE || event.headers["x-app-passcode"] !== PASSCODE) {
    return json(401, { error: "unauthorized" });
  }
  if (event.httpMethod !== "POST") return json(405, { error: "method not allowed" });
  if (!process.env.ANTHROPIC_API_KEY) {
    return json(503, { error: "ANTHROPIC_API_KEY is not set on the server." });
  }

  try {
    const { messages = [], tasksContext = "", today = "" } = JSON.parse(event.body || "{}");
    const convo = messages
      .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .slice(-20);
    if (convo.length === 0 || convo[0].role !== "user") {
      return json(400, { error: "conversation must start with a user message" });
    }

    const client = new Anthropic(); // reads ANTHROPIC_API_KEY
    const response = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      tools: [TOOL],
      system: [
        { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
        { type: "text", text: `Today is ${today || "(unknown)"}.\nCurrent task board snapshot (JSON):\n${tasksContext || "[]"}` },
      ],
      messages: convo,
    });

    const reply = response.content.filter((b) => b.type === "text").map((b) => b.text).join("").trim();
    const toolUse = response.content.find((b) => b.type === "tool_use" && b.name === "propose_changes");
    const proposals = Array.isArray(toolUse?.input?.changes) ? toolUse.input.changes : [];

    const text = reply || (proposals.length
      ? `I've drafted ${proposals.length} change${proposals.length > 1 ? "s" : ""} below — approve the ones you want.`
      : "(no response)");

    return json(200, { reply: text, proposals });
  } catch (e) {
    const status = e?.status === 401 ? 401 : 502;
    return json(status, { error: e?.error?.error?.message || e?.message || "assistant failed" });
  }
};
