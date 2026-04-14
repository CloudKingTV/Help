import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendPushToUser } from "@/lib/push/webpush";

export const runtime = "nodejs";
export const maxDuration = 30;

const body = z.object({ reminder_id: z.string().uuid() });

/**
 * Invoked by Supabase pg_cron (via pg_net) with a shared secret header.
 * Sends a Web Push notification for a single due reminder.
 */
export async function POST(request: NextRequest) {
  const secret = request.headers.get("x-cron-secret");
  if (!secret || secret !== process.env.CRON_SECRET) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  let parsed: z.infer<typeof body>;
  try {
    parsed = body.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: reminder, error } = await admin
    .from("reminders")
    .select("id, task_id, user_id, kind, fire_at, sent_at, tasks(title, scheduled_start, scheduled_end)")
    .eq("id", parsed.reminder_id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!reminder) return NextResponse.json({ ok: true, skipped: "not_found" });
  if (reminder.sent_at) return NextResponse.json({ ok: true, skipped: "already_sent" });

  const task = Array.isArray(reminder.tasks) ? reminder.tasks[0] : reminder.tasks;
  const title = task?.title ?? "Task reminder";
  const when = task?.scheduled_start
    ? new Date(task.scheduled_start).toLocaleTimeString(undefined, {
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

  const notificationBody =
    reminder.kind === "lead_5min"
      ? `Starts at ${when} — 5 minutes.`
      : reminder.kind === "overdue"
        ? `Overdue. Scheduled at ${when}.`
        : `Starting now (${when}).`;

  const result = await sendPushToUser(reminder.user_id, {
    title,
    body: notificationBody,
    taskId: reminder.task_id,
    url: `/?task=${reminder.task_id}`,
  });

  await admin
    .from("reminders")
    .update({ sent_at: new Date().toISOString() })
    .eq("id", reminder.id);

  return NextResponse.json({ ok: true, ...result });
}
