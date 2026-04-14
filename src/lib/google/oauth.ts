import { google } from "googleapis";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { decryptToken, encryptToken } from "@/lib/google/crypto";

export const GOOGLE_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/calendar.readonly",
];

export function makeOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_OAUTH_REDIRECT_URI,
  );
}

export function buildConsentUrl(state: string) {
  const client = makeOAuth2Client();
  return client.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: GOOGLE_SCOPES,
    state,
    include_granted_scopes: true,
  });
}

/**
 * Exchange the authorization code for tokens and persist them (encrypted) in Supabase.
 */
export async function exchangeAndStoreTokens(code: string, userId: string) {
  const client = makeOAuth2Client();
  const { tokens } = await client.getToken(code);
  if (!tokens.access_token) throw new Error("Google returned no access_token");

  const admin = createSupabaseAdminClient();
  const row = {
    user_id: userId,
    access_token_enc: encryptToken(tokens.access_token),
    refresh_token_enc: tokens.refresh_token ? encryptToken(tokens.refresh_token) : null,
    scope: tokens.scope ?? null,
    expiry: tokens.expiry_date ? new Date(tokens.expiry_date).toISOString() : null,
    updated_at: new Date().toISOString(),
  };
  const { error } = await admin
    .from("google_oauth_tokens")
    .upsert(row, { onConflict: "user_id" });
  if (error) throw error;
}

/**
 * Load an OAuth2 client for a given user, refreshing the access token if expired.
 */
export async function getGoogleClientForUser(userId: string) {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("google_oauth_tokens")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("Google Calendar is not connected for this user");

  const client = makeOAuth2Client();
  const accessToken = decryptToken(Buffer.from(data.access_token_enc));
  const refreshToken = data.refresh_token_enc
    ? decryptToken(Buffer.from(data.refresh_token_enc))
    : undefined;
  client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
    expiry_date: data.expiry ? new Date(data.expiry).getTime() : undefined,
    scope: data.scope ?? undefined,
  });

  // If the token has expired, refresh and persist the new one.
  const isExpired = data.expiry ? Date.now() >= new Date(data.expiry).getTime() - 60_000 : false;
  if (isExpired && refreshToken) {
    const { credentials } = await client.refreshAccessToken();
    client.setCredentials(credentials);
    if (credentials.access_token) {
      await admin
        .from("google_oauth_tokens")
        .update({
          access_token_enc: encryptToken(credentials.access_token),
          expiry: credentials.expiry_date
            ? new Date(credentials.expiry_date).toISOString()
            : null,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", userId);
    }
  }

  return { client, calendarId: data.calendar_id ?? "primary" };
}
