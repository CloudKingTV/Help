-- Row Level Security: users can only see their own rows.
-- Server routes use the service-role key to bypass RLS when needed (e.g. cron).

alter table public.users                enable row level security;
alter table public.user_preferences     enable row level security;
alter table public.google_oauth_tokens  enable row level security;
alter table public.tasks                enable row level security;
alter table public.reminders            enable row level security;
alter table public.push_subscriptions   enable row level security;
alter table public.schedule_runs        enable row level security;

do $$ begin
  perform 1;
exception when others then null; end $$;

-- users
drop policy if exists "self read" on public.users;
create policy "self read" on public.users
  for select using (auth.uid() = id);

drop policy if exists "self update" on public.users;
create policy "self update" on public.users
  for update using (auth.uid() = id);

-- user_preferences
drop policy if exists "prefs self all" on public.user_preferences;
create policy "prefs self all" on public.user_preferences
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- google_oauth_tokens: no direct client access (server-only via service role)
drop policy if exists "tokens deny all" on public.google_oauth_tokens;
create policy "tokens deny all" on public.google_oauth_tokens
  for all using (false) with check (false);

-- tasks
drop policy if exists "tasks self all" on public.tasks;
create policy "tasks self all" on public.tasks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- reminders (read-only for the client; server writes)
drop policy if exists "reminders self read" on public.reminders;
create policy "reminders self read" on public.reminders
  for select using (auth.uid() = user_id);

-- push_subscriptions (server-managed)
drop policy if exists "push self read" on public.push_subscriptions;
create policy "push self read" on public.push_subscriptions
  for select using (auth.uid() = user_id);

-- schedule_runs (read-only for observability page)
drop policy if exists "runs self read" on public.schedule_runs;
create policy "runs self read" on public.schedule_runs
  for select using (auth.uid() = user_id);
