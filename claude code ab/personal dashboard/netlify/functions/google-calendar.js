// GET — read-only pull of Google Calendar events for the dashboard.
// One-way only: we never write to the calendar. Auth is via a Google service
// account (shared into the target calendar with read access). Passcode-gated;
// all secrets live in the function env, never in the browser.
//
// Env:
//   GOOGLE_SERVICE_ACCOUNT_B64 — base64 of the service-account JSON key file
//   GOOGLE_CALENDAR_ID         — the calendar to read (e.g. you@gmail.com)
import crypto from "crypto";

const PASSCODE = process.env.APP_PASSCODE;
const SCOPE = "https://www.googleapis.com/auth/calendar.readonly";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

const json = (statusCode, obj) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(obj),
});

const b64url = (buf) =>
  Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

// Build + sign a JWT, then exchange it for a Google access token.
async function getAccessToken({ client_email, private_key }) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({
    iss: client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600,
  }));
  const signature = b64url(
    crypto.createSign("RSA-SHA256").update(`${header}.${claim}`).sign(private_key)
  );
  const assertion = `${header}.${claim}.${signature}`;

  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error_description || data.error || "token exchange failed");
  return data.access_token;
}

// Format an ISO instant into { date: YYYY-MM-DD, time: HH:MM } in a timezone.
function inZone(iso, tz) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(new Date(iso));
  const get = (t) => parts.find((p) => p.type === t)?.value;
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

export const handler = async (event) => {
  if (!PASSCODE || event.headers["x-app-passcode"] !== PASSCODE) {
    return json(401, { error: "unauthorized" });
  }
  if (event.httpMethod !== "GET") return json(405, { error: "method not allowed" });

  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_B64;
  const calendarId = process.env.GOOGLE_CALENDAR_ID;
  if (!raw || !calendarId) {
    return json(503, { error: "Google Calendar is not configured on the server." });
  }

  // GOOGLE_CALENDAR_ID may be a comma-separated list of calendars (all shared
  // with the one service account). We pull each, then merge + de-duplicate.
  const calendarIds = calendarId.split(",").map((s) => s.trim()).filter(Boolean);

  try {
    const creds = JSON.parse(Buffer.from(raw, "base64").toString("utf8"));
    const token = await getAccessToken(creds);

    const start = new Date(); start.setHours(0, 0, 0, 0);
    const end = new Date(start); end.setDate(end.getDate() + 30);

    let merged = [];
    let tz = "UTC";
    for (const calId of calendarIds) {
      const url = new URL(`https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calId)}/events`);
      url.searchParams.set("timeMin", start.toISOString());
      url.searchParams.set("timeMax", end.toISOString());
      url.searchParams.set("singleEvents", "true");   // expand recurring events
      url.searchParams.set("orderBy", "startTime");
      url.searchParams.set("maxResults", "250");

      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) continue; // skip a calendar we can't read; don't fail the whole pull
      if (data.timeZone) tz = data.timeZone;

      for (const e of data.items || []) {
        if (e.status === "cancelled" || !(e.start?.dateTime || e.start?.date)) continue;
        // composite id keeps events from different calendars distinct (no dupes)
        const id = `${calId}::${e.id}`;
        const allDay = !e.start.dateTime;
        if (allDay) {
          merged.push({ id, title: e.summary || "(busy)", date: e.start.date, time: "", end: "", allDay: true, cal: calId });
        } else {
          const { date, time } = inZone(e.start.dateTime, tz);
          const endT = e.end?.dateTime ? inZone(e.end.dateTime, tz).time : "";
          merged.push({ id, title: e.summary || "(busy)", date, time, end: endT, allDay: false, cal: calId });
        }
      }
    }

    // de-duplicate by composite id (belt-and-braces) + sort by date/time
    const seen = new Set();
    const events = merged.filter((e) => (seen.has(e.id) ? false : seen.add(e.id)))
      .sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));

    return json(200, { events, timeZone: tz });
  } catch (e) {
    return json(502, { error: e?.message || "calendar sync failed" });
  }
};
