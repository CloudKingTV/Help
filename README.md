# Voice Task Scheduler

Speak a task to your phone or desktop. Claude reads your Google Calendar,
picks a sensible free slot based on the task's type (deep work vs errand vs
call), writes the event, and pings you with a notification when it's time.

- One Next.js PWA covers **Android phone** and **Windows desktop** (installable
  in Chrome/Edge).
- **Claude Max plan** is used via the Claude Agent SDK with an OAuth token, so
  scheduling counts against your Max quota — not API billing.
- **Vercel** hosts the app. **Supabase** stores data and fires minute-resolution
  reminder cron jobs.

## Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js 15 App Router, React 19, Tailwind, PWA (manifest + service worker) |
| Voice | Web Speech API (primary), Whisper fallback via `/api/transcribe` |
| Backend | Next.js Route Handlers on Vercel (Node runtime, `maxDuration = 60`) |
| AI | `@anthropic-ai/claude-agent-sdk` + `CLAUDE_CODE_OAUTH_TOKEN` (Max plan) |
| DB / Auth / Cron | Supabase (Postgres, RLS, magic-link auth, `pg_cron`, `pg_net`) |
| Calendar | Google Calendar API v3 (OAuth 2.0, offline refresh token) |
| Notifications | Web Push (`web-push` + VAPID), service worker |

## Local setup

```bash
npm install
cp .env.local.example .env.local   # fill in the values as described below
npm run dev
```

### 1. Supabase

1. Create a new Supabase project.
2. In the SQL editor, run (in order):
   - `supabase/migrations/0001_init.sql`
   - `supabase/migrations/0002_rls.sql`
   - `supabase/migrations/0003_cron.sql`
3. Enable the `pg_cron` and `pg_net` extensions from the Database → Extensions page.
4. After deploying to Vercel, set the two settings the cron job needs:
   ```sql
   alter database postgres set app.base_url    = 'https://your-app.vercel.app';
   alter database postgres set app.cron_secret = 'same-value-as-CRON_SECRET';
   ```
5. Copy `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and
   `SUPABASE_SERVICE_ROLE_KEY` from Settings → API into your env vars.

### 2. Google Calendar OAuth

1. Google Cloud Console → APIs & Services → Credentials → Create OAuth 2.0
   Client (Web application).
2. Add the redirect URI `<base url>/api/auth/google/callback` (both
   `http://localhost:3000/...` for dev and your Vercel URL for prod).
3. Enable the Google Calendar API in the same project.
4. Copy the client id/secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

### 3. Claude Max plan

Generate a long-lived OAuth token locally:

```bash
claude setup-token
```

Copy the printed value into `CLAUDE_CODE_OAUTH_TOKEN` (both in `.env.local`
and as a **Sensitive** env var in Vercel). The Agent SDK reads this env var
automatically — no Claude CLI is spawned in production.

### 4. Web Push (VAPID)

```bash
npx web-push generate-vapid-keys
```

Put the public key in both `VAPID_PUBLIC_KEY` and `NEXT_PUBLIC_VAPID_PUBLIC_KEY`.
Put the private key in `VAPID_PRIVATE_KEY`. `VAPID_SUBJECT` should be a
`mailto:` URL.

### 5. Token encryption key

```bash
openssl rand -base64 32
```

Use the output as `TOKEN_ENCRYPTION_KEY` (AES-256-GCM key for Google tokens at rest).

### 6. Cron secret

```bash
openssl rand -hex 32
```

Use the output as `CRON_SECRET`, and remember to `alter database postgres set
app.cron_secret = '<same>';` in Supabase.

### 7. (Optional) Whisper fallback

Set `OPENAI_API_KEY` if you want the `/api/transcribe` endpoint to work for
browsers without Web Speech support.

### 8. PWA assets

Drop three PNGs into `public/icons/` (see `public/icons/README.txt`) and an
`alarm.mp3` into `public/sounds/`. The manifest references them; Android
Chrome will not offer "Install app" without the icons.

## Deploying

1. Push this repo to GitHub and import it into Vercel.
2. Add every env var from `.env.local.example` to the Vercel project.
3. Set `APP_BASE_URL` to your deployed URL.
4. Update your Google OAuth consent screen's redirect URI to the Vercel URL.
5. In Supabase, run the `alter database postgres set app.base_url/app.cron_secret`
   statements (see step 1.4 above).
6. Visit `/settings` on the deployed app, **Connect Google Calendar**, and
   **Enable notifications**.

## How it works

### Voice → scheduled event

```
Mic button ─ Web Speech API ─► transcript
   │                                │
   ▼                                ▼
POST /api/tasks         POST /api/schedule (Node, maxDuration=60)
(insert pending)         │
                         ▼
              runSchedulerAgent
              ├─ query(@anthropic-ai/claude-agent-sdk)
              │    tools: get_current_time, get_free_busy, submit_schedule
              │    auth: CLAUDE_CODE_OAUTH_TOKEN
              ▼
              Google Calendar insertEvent
              Update tasks row (status = scheduled)
              Insert reminders (lead_5min, start)
```

Claude is given a system prompt that encodes your preferences (deep-work
window, quiet hours, etc.) and a short list of tools. It calls `get_free_busy`
against your calendar, picks a slot, and calls `submit_schedule` with a
1-2 sentence rationale that gets saved to the task and the calendar
description.

### Reminder fire

```
pg_cron (every minute)
   └─ public.fire_due_reminders()
        └─ pg_net.http_post → POST /api/push/fire (x-cron-secret header)
             └─ web-push.sendNotification → service worker push event
                  └─ showNotification (vibrate + actions)
                  └─ postMessage "play-alarm" to any visible page
```

## Limitations to be aware of

- **PWA alarms can't break through Android Do Not Disturb.** Web Push only has
  the default notification channel. For true through-DnD alarms, wrap the PWA
  in Capacitor and use `AlarmManager.setAlarmClock` (Phase 4, not built).
- **iOS is out of scope.** Safari PWA push works in 16.4+ but is not tested.
- **Vercel function timeout is 60s** (Pro plan). Scheduling typically finishes
  in 3–15 s including one calendar round-trip.
- **Cron resolution is minutes.** A reminder at 09:03:30 may fire at 09:04:00.

## Project layout

```
src/
├── app/
│   ├── api/            # Route Handlers (tasks, schedule, push, auth, calendar)
│   ├── login/          # magic-link sign in
│   ├── settings/       # Google connect, push enable, preferences
│   └── page.tsx        # mic + task list
├── components/         # MicButton, TaskCard, TaskList, ServiceWorkerBoot, …
├── lib/
│   ├── claude/         # agent.ts, systemPrompt.ts, tools.ts
│   ├── google/         # oauth.ts, calendar.ts, crypto.ts
│   ├── push/           # webpush.ts (server), register.ts (client)
│   ├── speech/         # webspeech.ts
│   ├── supabase/       # server.ts, client.ts, admin.ts
│   └── time/           # windows.ts
├── types/task.ts
└── middleware.ts       # auth gating + session refresh
supabase/migrations/    # 0001_init, 0002_rls, 0003_cron
public/                 # manifest.webmanifest, sw.js, icons/, sounds/
```

## License

MIT (add a `LICENSE` file if you plan to share).
