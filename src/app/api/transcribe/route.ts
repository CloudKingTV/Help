import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * Whisper fallback for browsers without Web Speech support.
 * Client uploads an audio blob as multipart form-data under field "audio".
 */
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "transcription fallback not configured (set OPENAI_API_KEY)" },
      { status: 501 },
    );
  }

  const form = await request.formData();
  const audio = form.get("audio");
  if (!(audio instanceof Blob)) {
    return NextResponse.json({ error: "missing audio" }, { status: 400 });
  }

  const upstream = new FormData();
  upstream.append("file", audio, "recording.webm");
  upstream.append("model", "whisper-1");

  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: upstream,
  });
  if (!res.ok) {
    const text = await res.text();
    return NextResponse.json({ error: `whisper failed: ${text}` }, { status: 502 });
  }
  const json = (await res.json()) as { text?: string };
  return NextResponse.json({ text: json.text ?? "" });
}
