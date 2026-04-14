-- Initial schema for the AI Voice Task Scheduler.
-- Run against a fresh Supabase project.

create extension if not exists pgcrypto;

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  timezone text not null default 'UTC',
  created_at timestamptz not null default now()
);

create table if not exists public.user_preferences (
  user_id uuid primary key references public.users(id) on delete cascade,
  work_start time not null default '09:00',
  work_end time not null default '18:00',
  deep_work_start time not null default '09:00',
  deep_work_end time not null default '12:00',
  errand_start time not null default '13:00',
  errand_end time not null default '17:00',
  call_start time not null default '14:00',
  call_end time not null default '17:00',
  quiet_hours_start time not null default '22:00',
  quiet_hours_end time not null default '07:00',
  default_task_minutes int not null default 30,
  updated_at timestamptz not null default now()
);

create table if not exists public.google_oauth_tokens (
  user_id uuid primary key references public.users(id) on delete cascade,
  access_token_enc bytea not null,
  refresh_token_enc bytea,
  scope text,
  expiry timestamptz,
  calendar_id text not null default 'primary',
  updated_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  raw_text text not null,
  title text,
  task_type text check (task_type in ('deep_work','errand','call','admin','personal')),
  estimated_minutes int,
  priority smallint,
  urgency text check (urgency in ('today','this_week','this_weekend','whenever')),
  constraints_json jsonb,
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  google_event_id text,
  status text not null default 'pending' check (status in ('pending','scheduled','done','cancelled','failed')),
  claude_rationale text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists tasks_user_status_idx on public.tasks(user_id, status);
create index if not exists tasks_scheduled_idx on public.tasks(scheduled_start);

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  fire_at timestamptz not null,
  kind text not null check (kind in ('lead_5min','start','overdue')),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists reminders_due_idx on public.reminders(sent_at, fire_at);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  endpoint text unique not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  platform text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists push_subs_user_idx on public.push_subscriptions(user_id);

create table if not exists public.schedule_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  task_id uuid references public.tasks(id) on delete set null,
  prompt_tokens int,
  output_tokens int,
  duration_ms int,
  success boolean not null,
  error text,
  created_at timestamptz not null default now()
);

-- Mirror new auth users into public.users with a default preferences row.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email) values (new.id, new.email)
  on conflict (id) do nothing;
  insert into public.user_preferences (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();
