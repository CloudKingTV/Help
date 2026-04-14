// Voice Task Scheduler — service worker.
// Responsibilities:
//  - Display push notifications delivered by /api/push/fire.
//  - Ask a visible client window to play an alarm sound.
//  - Focus or open the app when the user taps a notification.

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: "Task reminder", body: event.data ? event.data.text() : "" };
  }

  const title = payload.title || "Task reminder";
  const options = {
    body: payload.body || "",
    tag: payload.taskId || "task-reminder",
    renotify: true,
    requireInteraction: true,
    vibrate: [400, 100, 400, 100, 800],
    data: { url: payload.url || "/", taskId: payload.taskId },
    icon: "/icons/icon-192.png",
    badge: "/icons/icon-192.png",
    actions: [
      { action: "snooze", title: "Snooze 10m" },
      { action: "done", title: "Mark done" },
    ],
  };

  event.waitUntil(
    (async () => {
      await self.registration.showNotification(title, options);
      const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of clients) {
        client.postMessage({ type: "play-alarm", taskId: payload.taskId });
      }
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/";
  const action = event.action;

  event.waitUntil(
    (async () => {
      if (action === "done" && event.notification.data?.taskId) {
        await fetch(`/api/tasks/${event.notification.data.taskId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: "done" }),
        }).catch(() => {});
        return;
      }

      const clients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of clients) {
        if (client.url.includes(self.location.origin)) {
          await client.focus();
          client.postMessage({ type: "navigate", url: targetUrl });
          return;
        }
      }
      await self.clients.openWindow(targetUrl);
    })(),
  );
});
