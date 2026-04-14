import Link from "next/link";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { MicButton } from "@/components/MicButton";
import { TaskList } from "@/components/TaskList";
import type { Task } from "@/types/task";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: tasks }, { data: google }] = await Promise.all([
    supabase
      .from("tasks")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("push_subscriptions").select("id").limit(1),
  ]);

  const initialTasks = (tasks ?? []) as Task[];
  const needsSetup = !google || google.length === 0;

  return (
    <div className="flex flex-col gap-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold tracking-tight">Your tasks</h1>
        <Link
          href="/settings"
          className="text-sm text-white/70 hover:text-white underline underline-offset-4"
        >
          Settings
        </Link>
      </header>

      {needsSetup && (
        <div className="rounded-xl border border-white/10 bg-panel p-4 text-sm text-white/80">
          Connect Google Calendar and enable notifications on the{" "}
          <Link href="/settings" className="underline">
            Settings
          </Link>{" "}
          page to finish setup.
        </div>
      )}

      <MicButton />

      <TaskList initial={initialTasks} />
    </div>
  );
}
