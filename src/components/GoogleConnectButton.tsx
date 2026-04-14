"use client";

export function GoogleConnectButton({ connected }: { connected: boolean }) {
  return (
    <a
      href="/api/auth/google"
      className="px-3 py-2 rounded bg-white/10 hover:bg-white/20 text-sm font-medium inline-block"
    >
      {connected ? "Reconnect Google Calendar" : "Connect Google Calendar"}
    </a>
  );
}
