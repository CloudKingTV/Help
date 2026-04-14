"use client";

import { useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: `${window.location.origin}/` },
    });
    setLoading(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] gap-6">
      <h1 className="text-2xl font-semibold">Voice Task Scheduler</h1>
      {sent ? (
        <p className="text-white/80 text-center max-w-sm">
          Check your email for a sign-in link.
        </p>
      ) : (
        <form onSubmit={onSubmit} className="flex flex-col gap-3 w-full max-w-sm">
          <input
            type="email"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="px-3 py-2 rounded bg-panel border border-white/10 outline-none focus:border-accent"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-3 py-2 rounded bg-accent text-black font-medium disabled:opacity-60"
          >
            {loading ? "Sending…" : "Send magic link"}
          </button>
          {error && <p className="text-sm text-red-400">{error}</p>}
        </form>
      )}
    </div>
  );
}
