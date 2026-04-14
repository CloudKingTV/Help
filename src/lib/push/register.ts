"use client";

/**
 * Converts a base64url-encoded VAPID public key to the Uint8Array the
 * PushManager expects.
 */
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) output[i] = raw.charCodeAt(i);
  return output;
}

export async function ensureServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (!("serviceWorker" in navigator)) {
    throw new Error("Service workers are not supported in this browser");
  }
  const existing = await navigator.serviceWorker.getRegistration();
  if (existing) return existing;
  return navigator.serviceWorker.register("/sw.js", { scope: "/" });
}

export async function enableWebPush(): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!("Notification" in window)) {
    return { ok: false, reason: "Notifications API unavailable" };
  }
  const permission =
    Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
  if (permission !== "granted") return { ok: false, reason: "Permission denied" };

  const registration = await ensureServiceWorker();
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!publicKey) return { ok: false, reason: "NEXT_PUBLIC_VAPID_PUBLIC_KEY missing" };

  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    // Cast: our helper returns Uint8Array<ArrayBufferLike>; PushManager wants
    // BufferSource (ArrayBuffer-backed) — fine at runtime.
    applicationServerKey: urlBase64ToUint8Array(publicKey) as unknown as BufferSource,
  });

  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      subscription,
      user_agent: navigator.userAgent,
      platform: detectPlatform(),
    }),
  });
  if (!res.ok) return { ok: false, reason: `subscribe failed: ${res.status}` };
  return { ok: true };
}

function detectPlatform(): "android" | "windows" | "other" {
  const ua = navigator.userAgent.toLowerCase();
  if (ua.includes("android")) return "android";
  if (ua.includes("windows")) return "windows";
  return "other";
}
