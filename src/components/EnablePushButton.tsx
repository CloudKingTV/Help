"use client";

import { useState } from "react";
import { enableWebPush } from "@/lib/push/register";

export function EnablePushButton() {
  const [state, setState] = useState<"idle" | "working" | "ok" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);

  async function onClick() {
    setState("working");
    const result = await enableWebPush();
    if (result.ok) {
      setState("ok");
      setMessage("Notifications enabled on this device.");
    } else {
      setState("error");
      setMessage(result.reason);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        onClick={onClick}
        disabled={state === "working" || state === "ok"}
        className="px-3 py-2 rounded bg-accent text-black text-sm font-medium disabled:opacity-60"
      >
        {state === "ok" ? "Notifications enabled" : state === "working" ? "Enabling…" : "Enable notifications"}
      </button>
      {message && (
        <p className={state === "error" ? "text-xs text-red-400" : "text-xs text-white/60"}>
          {message}
        </p>
      )}
    </div>
  );
}
