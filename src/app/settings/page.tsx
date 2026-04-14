import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { EnablePushButton } from "@/components/EnablePushButton";
import { GoogleConnectButton } from "@/components/GoogleConnectButton";
import { PreferencesForm } from "@/components/PreferencesForm";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ google?: string }>;
}) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Service role to check the google_oauth_tokens row (RLS blocks direct client reads).
  const admin = createSupabaseAdminClient();
  const [{ data: tokens }, { data: prefs }, { data: userRow }] = await Promise.all([
    admin.from("google_oauth_tokens").select("user_id").eq("user_id", user.id).maybeSingle(),
    admin.from("user_preferences").select("*").eq("user_id", user.id).maybeSingle(),
    admin.from("users").select("timezone").eq("id", user.id).maybeSingle(),
  ]);

  const params = await searchParams;
  const connected = !!tokens;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
        <Link href="/" className="text-sm text-white/70 hover:text-white underline underline-offset-4">
          Back
        </Link>
      </header>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm uppercase tracking-wide text-white/50">Google Calendar</h2>
        <p className="text-sm text-white/70">
          {connected ? "Connected. Events scheduled here will appear on your calendar." : "Connect to read free/busy and write events."}
        </p>
        <GoogleConnectButton connected={connected} />
        {params.google === "connected" && <p className="text-xs text-green-300">Connected successfully.</p>}
        {params.google === "error" && <p className="text-xs text-red-400">Google returned an error.</p>}
        {params.google === "exchange_failed" && <p className="text-xs text-red-400">Token exchange failed.</p>}
        {params.google === "state_mismatch" && <p className="text-xs text-red-400">Security check failed; try again.</p>}
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm uppercase tracking-wide text-white/50">Notifications</h2>
        <p className="text-sm text-white/70">
          Enable web push so your phone and desktop ring when a task is due.
        </p>
        <EnablePushButton />
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm uppercase tracking-wide text-white/50">Scheduling preferences</h2>
        <p className="text-sm text-white/70">
          Claude uses these windows to decide where each task fits best.
        </p>
        <PreferencesForm
          initial={{
            timezone: userRow?.timezone ?? "UTC",
            work_start: prefs?.work_start ?? "09:00",
            work_end: prefs?.work_end ?? "18:00",
            deep_work_start: prefs?.deep_work_start ?? "09:00",
            deep_work_end: prefs?.deep_work_end ?? "12:00",
            errand_start: prefs?.errand_start ?? "13:00",
            errand_end: prefs?.errand_end ?? "17:00",
            call_start: prefs?.call_start ?? "14:00",
            call_end: prefs?.call_end ?? "17:00",
            quiet_hours_start: prefs?.quiet_hours_start ?? "22:00",
            quiet_hours_end: prefs?.quiet_hours_end ?? "07:00",
            default_task_minutes: prefs?.default_task_minutes ?? 30,
          }}
        />
      </section>
    </div>
  );
}
