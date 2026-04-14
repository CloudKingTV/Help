import webpush, { type PushSubscription } from "web-push";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

let configured = false;
function ensureConfigured() {
  if (configured) return;
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT;
  if (!pub || !priv || !subject) {
    throw new Error("VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT must be set");
  }
  webpush.setVapidDetails(subject, pub, priv);
  configured = true;
}

export type PushPayload = {
  title: string;
  body: string;
  taskId?: string;
  url?: string;
};

/**
 * Sends a push notification to every subscription owned by `userId`.
 * Purges subscriptions that return 404/410 (Gone).
 */
export async function sendPushToUser(userId: string, payload: PushPayload) {
  ensureConfigured();
  const admin = createSupabaseAdminClient();
  const { data: subs, error } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId);
  if (error) throw error;
  if (!subs || subs.length === 0) return { sent: 0, pruned: 0 };

  let sent = 0;
  let pruned = 0;
  const body = JSON.stringify(payload);

  await Promise.all(
    subs.map(async (s) => {
      const subscription: PushSubscription = {
        endpoint: s.endpoint,
        keys: { p256dh: s.p256dh, auth: s.auth },
      };
      try {
        await webpush.sendNotification(subscription, body, { TTL: 60 });
        sent += 1;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await admin.from("push_subscriptions").delete().eq("id", s.id);
          pruned += 1;
        } else {
          console.error("web-push error", err);
        }
      }
    }),
  );

  return { sent, pruned };
}
