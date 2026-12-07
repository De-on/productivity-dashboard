# Deploy your Personal Dashboard (Netlify + Supabase)

This app is a static site + two serverless functions. Your data lives in **Supabase**
(so it syncs across phone and laptop), and the **Anthropic key** + **passcode** live in
Netlify environment variables — never in the browser.

You'll do three things: **(1) Supabase**, **(2) push to GitHub**, **(3) Netlify**.

---

## 1. Supabase (the database)

1. Create a free account at https://supabase.com → **New project**. Pick a name and a
   strong database password (you won't need it again). Wait ~1 min for it to provision.
2. Open **SQL Editor** → **New query**, paste this, and click **Run**:

   ```sql
   create table if not exists app_state (
     id text primary key,
     state jsonb not null,
     updated_at timestamptz not null default now()
   );
   -- Lock the table down. Only the service-role key (used by the Netlify
   -- function, server-side) can read/write it — never the browser.
   alter table app_state enable row level security;
   ```

3. Go to **Project settings → API** and copy two values for later:
   - **Project URL** → `https://xxxx.supabase.co`
   - **service_role** secret (under "Project API keys") → a long `eyJ...` string.
     ⚠️ This is a powerful key — only ever paste it into Netlify env vars, never into the app.

---

## 2. Publish — pick ONE method

> ⚠️ **Plain drag-and-drop (Netlify Drop) will NOT work for this app.** It only uploads
> static files, so the two serverless functions (cloud sync + AI assistant) won't deploy —
> the site would load but couldn't reach your data, and the passcode gate would block you.
> Use one of the two methods below; both bundle the functions for you.

### Method A — Netlify CLI (easiest, no GitHub)

From the `personal dashboard/` folder:

```powershell
npx netlify-cli login     # opens a browser to sign in (one time)
npm run deploy            # builds, bundles the functions, and publishes
```

The first `npm run deploy` asks to **create & configure a new site** — choose "create a new
site". Then set your secrets once and deploy again:

```powershell
npx netlify-cli env:set APP_PASSCODE "your-passcode"
npx netlify-cli env:set SUPABASE_URL "https://xxxx.supabase.co"
npx netlify-cli env:set SUPABASE_SERVICE_ROLE_KEY "eyJ...service-role..."
npx netlify-cli env:set ANTHROPIC_API_KEY "sk-ant-..."
npm run deploy
```

Open the URL it prints, enter your passcode, done. To update later, just run `npm run deploy`.

### Method B — GitHub + Netlify (auto-deploys on every push)

From `personal dashboard/`:

```powershell
git init
git branch -M main
git add -A
git commit -m "Personal dashboard"
git remote add origin https://github.com/<you>/personal-dashboard.git
git push -u origin main
```

(`.gitignore` already excludes `node_modules/` and `.env`, so no secrets get committed.)

Then connect it in Netlify:

1. Create a free account at https://netlify.com → **Add new site → Import an existing
   project** → connect GitHub → pick your `personal-dashboard` repo.
2. Build settings are auto-detected from `netlify.toml` (build `npm run build`, publish
   `dist`, functions in `netlify/functions`). Just click **Deploy**.
3. After the first deploy, go to **Site configuration → Environment variables** and add:

   | Key | Value |
   |-----|-------|
   | `APP_PASSCODE` | a passcode you choose (this unlocks the app) |
   | `SUPABASE_URL` | your Supabase Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | your Supabase service_role secret |
   | `ANTHROPIC_API_KEY` | your Anthropic key (`sk-ant-...`) |
   | `ANTHROPIC_MODEL` | *(optional)* defaults to `claude-opus-4-8` |

4. **Trigger a redeploy** (Deploys → Trigger deploy → Deploy site) so the functions pick
   up the new env vars.
5. Open your site URL, enter your `APP_PASSCODE`, and you're in. Add it to your phone's
   home screen (Share → Add to Home Screen) for an app-like icon.

That's it — edits on your phone show up on your laptop (and vice-versa) when you open or
return to the tab.

---

## How sync works (so you know what to expect)

- Every change saves to the browser's local cache instantly, then pushes to Supabase a
  moment later (the header shows 🐾 *synced*).
- When you switch back to the tab on another device, it pulls the latest from the cloud.
- It's **last-write-wins**: if you edit the *same* task on two devices at the same moment,
  the most recent save wins. For one person across two devices this is rarely an issue.
- Offline, the app keeps working from cache and syncs when you're back online.

## Run it locally (optional)

Plain `npm run dev` only serves the frontend — the functions (data + assistant) won't
exist, so you can't get past the passcode. To run the whole thing locally:

```powershell
npm install -g netlify-cli
Copy-Item .env.example .env   # fill in the same values as the Netlify env vars
netlify dev                   # → http://localhost:8888
```

## Security notes

- The passcode gate + serverless functions keep casual visitors out and keep your keys
  server-side. It is **not** bank-grade auth — anyone with the URL *and* the passcode gets
  in. Keep the URL private, use a non-trivial passcode, and rotate it if it leaks
  (change `APP_PASSCODE` in Netlify and redeploy).
- To lock the app on a shared device, tap the 🔒 in the header (top-right).

## Google Calendar (read-only pull)

The dashboard can pull your Google Calendar events into the Daily + Weekly views
(read-only — it never writes to your calendar). Events show in the same format,
tagged with 📅. The 🔄 button in the header re-pulls, and a pull also runs on login.

It uses a **service account** (no OAuth flow, no token expiry):

1. Google Cloud → enable **Google Calendar API**.
2. **Credentials → Create credentials → Service account** → create a **JSON key**.
3. In the calendar you want to read (Google Calendar → Settings → that calendar →
   *Share with specific people*), add the service account's email with
   **"See all event details"** (read) — or "Make changes to events" if you'll extend it later.
4. base64-encode the JSON key file and set it as an env var (the key never goes in code):

   ```powershell
   $json = Get-Content "C:\path\to\key.json" -Raw
   [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($json)) | Set-Clipboard
   ```

5. Add two Netlify env vars:

   | Key | Value |
   |-----|-------|
   | `GOOGLE_SERVICE_ACCOUNT_B64` | the base64 string from step 4 |
   | `GOOGLE_CALENDAR_ID` | the calendar to read (e.g. `you@gmail.com`) |

6. Redeploy (`npm run deploy`). If the vars aren't set, the dashboard just shows no
   calendar events (the function returns "not configured") — nothing breaks.

Served by `netlify/functions/google-calendar.js` at `/api/calendar`.
