// GET/PUT the single app-state document in Supabase.
// Passcode-gated (x-app-passcode header). Uses the Supabase SERVICE ROLE key,
// which lives only in the function env — never in the browser. The frontend
// never talks to Supabase directly, so the database stays locked down.
import { createClient } from "@supabase/supabase-js";

const PASSCODE = process.env.APP_PASSCODE;
const ROW_ID = "singleton";

const supabase = createClient(
  process.env.SUPABASE_URL || "",
  process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  { auth: { persistSession: false } }
);

const json = (statusCode, obj) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(obj),
});

export const handler = async (event) => {
  if (!PASSCODE || event.headers["x-app-passcode"] !== PASSCODE) {
    return json(401, { error: "unauthorized" });
  }
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return json(503, { error: "Supabase is not configured on the server." });
  }

  try {
    if (event.httpMethod === "GET") {
      // Conditional GET: if the caller's `since` matches the stored timestamp,
      // skip selecting the (large) state blob entirely and report unchanged.
      const since = event.queryStringParameters?.since;
      if (since) {
        const { data: meta, error: metaErr } = await supabase
          .from("app_state").select("updated_at").eq("id", ROW_ID).maybeSingle();
        if (metaErr) throw metaErr;
        if (meta?.updated_at && meta.updated_at === since) {
          return json(200, { unchanged: true, updatedAt: meta.updated_at });
        }
      }
      const { data, error } = await supabase
        .from("app_state").select("state, updated_at").eq("id", ROW_ID).maybeSingle();
      if (error) throw error;
      return json(200, { state: data?.state ?? null, updatedAt: data?.updated_at ?? null });
    }

    if (event.httpMethod === "PUT") {
      const body = JSON.parse(event.body || "{}");
      // Require a structurally valid state (data slice present) so a corrupt or
      // empty push can't blank the singleton row.
      if (!body.state || !body.state.data) return json(400, { error: "invalid state" });
      const updated_at = new Date().toISOString();
      const { error } = await supabase
        .from("app_state").upsert({ id: ROW_ID, state: body.state, updated_at });
      if (error) throw error;
      return json(200, { ok: true, updatedAt: updated_at });
    }

    return json(405, { error: "method not allowed" });
  } catch (e) {
    return json(500, { error: e?.message || "server error" });
  }
};
