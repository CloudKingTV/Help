"use client";

import { useEffect } from "react";

/**
 * Registers the service worker as soon as the app mounts so push delivery and
 * offline-friendly caching work as expected.
 */
export function ServiceWorkerBoot() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .catch((err) => console.warn("SW registration failed", err));

    // If a push notification asks the foreground page to play a sound, do so.
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === "play-alarm") {
        const audio = new Audio("/sounds/alarm.mp3");
        audio.play().catch(() => {
          // Autoplay can be blocked until the user interacts with the page.
        });
      }
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, []);
  return null;
}
