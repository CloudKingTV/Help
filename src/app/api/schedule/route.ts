import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { runSchedulerAgent } from "@/lib/claude/agent";
import { insertEvent } from "@/lib/google/calendar";

export const runtime = "nodejs";
export const maxDuration = 60;

const body = z.object({ task_id: z.string().uuid() });

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  let parsed: z.infer<typeof body>;
  try {
    parsed = body.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();

  // Load the task (scoped to user via explicit where clause on admin client).
  const { data: task, error: taskErr } = await admin
    .from("tasks")
    .select("*")
    .eq("id", parsed.task_id)
    .eq("user_id", user.id)
    .single();
  if (taskErr || !task) return NextResponse.json({ error: "task not found" }, { status: 404 });

  // Load preferences + timezone.
  const { data: prefs } = await admin
    .from("user_preferences")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();
  const { data: userRow } = await admin
    .from("users")
    .select("timezone")
    .eq("id", user.id)
    .maybeSingle();
  const timezone = userRow?.timezone ?? "UTC";

  try {
    const { submission, durationMs } = await runSchedulerAgent({
      userId: user.id,
      timezone,
      rawText: task.raw_text,
      preferences: prefs ?? {},
      nowIso: new Date().toISOString(),
    });

    // Write the Google Calendar event.
    const { eventId } = await insertEvent(user.id, {
      summary: submission.title,
      description: `Scheduled by Voice Task Scheduler.\n\n${submission.rationale}`,
      startIso: submission.scheduled_start,
      endIso: submission.scheduled_end,
      timezone,
    });

    // Update the task.
    const { data: updated, error: upErr } = await admin
      .from("tasks")
      .update({
        title: submission.title,
        task_type: submission.task_type,
        estimated_minutes: submission.estimated_minutes,
        urgency: submission.urgency,
        scheduled_start: submission.scheduled_start,
        scheduled_end: submission.scheduled_end,
        google_event_id: eventId,
        status: "scheduled",
        claude_rationale: submission.rationale,
        updated_at: new Date().toISOString(),
      })
      .eq("id", task.id)
      .select("*")
      .single();
    if (upErr) throw upErr;

    // Create reminders: 5-minute lead + at start.
    const startMs = new Date(submission.scheduled_start).getTime();
    const reminders = [
      { kind: "lead_5min", fire_at: new Date(startMs - 5 * 60 * 1000).toISOString() },
      { kind: "start", fire_at: new Date(startMs).toISOString() },
    ].map((r) => ({
      task_id: task.id,
      user_id: user.id,
      fire_at: r.fire_at,
      kind: r.kind,
    }));
    await admin.from("reminders").insert(reminders);

    await admin.from("schedule_runs").insert({
      user_id: user.id,
      task_id: task.id,
      duration_ms: durationMs,
      success: true,
    });

    return NextResponse.json({ task: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("schedule failed", err);
    await admin
      .from("tasks")
      .update({ status: "failed", updated_at: new Date().toISOString() })
      .eq("id", task.id);
    await admin.from("schedule_runs").insert({
      user_id: user.id,
      task_id: task.id,
      success: false,
      error: message,
    });
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
