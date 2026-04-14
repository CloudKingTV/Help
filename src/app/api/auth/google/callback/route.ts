import { NextResponse, type NextRequest } from "next/server";
import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { exchangeAndStoreTokens } from "@/lib/google/oauth";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const error = url.searchParams.get("error");
  if (error) return NextResponse.redirect(new URL(`/settings?google=error`, url));
  if (!code || !state) return NextResponse.redirect(new URL(`/settings?google=missing`, url));

  const cookieStore = await cookies();
  const expected = cookieStore.get("google_oauth_state")?.value;
  if (!expected || expected !== state) {
    return NextResponse.redirect(new URL(`/settings?google=state_mismatch`, url));
  }

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect(new URL(`/login`, url));

  try {
    await exchangeAndStoreTokens(code, user.id);
  } catch (e) {
    console.error("google oauth exchange failed", e);
    return NextResponse.redirect(new URL(`/settings?google=exchange_failed`, url));
  }

  const response = NextResponse.redirect(new URL(`/settings?google=connected`, url));
  response.cookies.delete("google_oauth_state");
  return response;
}
