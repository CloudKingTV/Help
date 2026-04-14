-- Minute-resolution reminder firing via pg_cron + pg_net.
-- Requires the `pg_cron` and `pg_net` extensions (both enabled in Supabase dashboard).
--
-- Set these settings once per project (Supabase SQL editor):
--   alter database postgres set app.base_url = 'https://your-app.vercel.app';
--   alter database postgres set app.cron_secret = 'same-value-as-CRON_SECRET-env-var';

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.fire_due_reminders()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  base_url text := coalesce(current_setting('app.base_url', true), '');
  cron_secret text := coalesce(current_setting('app.cron_secret', true), '');
begin
  if base_url = '' or cron_secret = '' then
    raise notice 'fire_due_reminders: app.base_url or app.cron_secret unset';
    return;
  end if;

  for r in
    select id
      from public.reminders
     where sent_at is null
       and fire_at <= now() + interval '30 seconds'
     order by fire_at
     limit 200
  loop
    perform net.http_post(
      url     := base_url || '/api/push/fire',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-cron-secret', cron_secret
      ),
      body    := jsonb_build_object('reminder_id', r.id)
    );
  end loop;
end;
$$;

-- Schedule every minute. Remove prior job if re-running this migration.
do $$
declare j int;
begin
  select jobid into j from cron.job where jobname = 'fire_due_reminders';
  if j is not null then perform cron.unschedule(j); end if;
  perform cron.schedule('fire_due_reminders', '* * * * *', $cron$select public.fire_due_reminders();$cron$);
end $$;
