/**
 * Helpers for shaping the search window we hand to Claude based on the user's
 * urgency. Kept deterministic and server-safe (no DOM APIs).
 */
export type Urgency = "today" | "this_week" | "this_weekend" | "whenever";

export type SearchWindow = { startIso: string; endIso: string };

/**
 * Returns a (startIso, endIso) window for the freeBusy query passed to Claude.
 * Urgency is a hint only — Claude can and will call get_free_busy itself.
 */
export function defaultSearchWindow(nowIso: string, urgency: Urgency = "this_week"): SearchWindow {
  const now = new Date(nowIso);
  const endMs =
    urgency === "today"
      ? endOfDay(now).getTime()
      : urgency === "this_weekend"
        ? endOfNextSunday(now).getTime()
        : urgency === "whenever"
          ? now.getTime() + 14 * 24 * 60 * 60 * 1000
          : now.getTime() + 7 * 24 * 60 * 60 * 1000;
  return { startIso: now.toISOString(), endIso: new Date(endMs).toISOString() };
}

function endOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

function endOfNextSunday(d: Date): Date {
  const x = new Date(d);
  const day = x.getDay(); // 0 = Sun
  const daysUntilSunday = (7 - day) % 7;
  x.setDate(x.getDate() + daysUntilSunday);
  x.setHours(23, 59, 59, 999);
  return x;
}
