import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { deleteEvent } from "@/lib/google/calendar";

export const runtime = "nodejs";

const patchBody = z.object({
  status: z.enum(["pending", "scheduled", "done", "cancelled"]).optional(),
  title: z.string().min(1).max(200).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  let body: z.infer<typeof patchBody>;
  try {
    body = patchBody.parse(await request.json());
  } catch {
    return NextResponse.json({ error: "invalid body" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("tasks")
    .update({ ...body, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ task: data });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  // Look up the task to find the Google event id (for cleanup).
  const { data: task } = await supabase
    .from("tasks")
    .select("id, google_event_id")
    .eq("id", id)
    .maybeSingle();

  if (task?.google_event_id) {
    try {
      await deleteEvent(user.id, task.google_event_id);
    } catch (e) {
      console.warn("failed to delete google event, continuing", e);
    }
  }

  // Cascade deletes reminders via FK. Use admin client to guarantee deletion
  // even if RLS evaluation has any quirks.
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("tasks").delete().eq("id", id).eq("user_id", user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
