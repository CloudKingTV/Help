import { google } from "googleapis";
import { getGoogleClientForUser } from "@/lib/google/oauth";

export type BusyInterval = { start: string; end: string };

export async function getFreeBusy(
  userId: string,
  startIso: string,
  endIso: string,
): Promise<BusyInterval[]> {
  const { client, calendarId } = await getGoogleClientForUser(userId);
  const calendar = google.calendar({ version: "v3", auth: client });
  const res = await calendar.freebusy.query({
    requestBody: {
      timeMin: startIso,
      timeMax: endIso,
      items: [{ id: calendarId }],
    },
  });
  const busy = res.data.calendars?.[calendarId]?.busy ?? [];
  return busy
    .filter((b): b is { start: string; end: string } => !!b.start && !!b.end)
    .map((b) => ({ start: b.start, end: b.end }));
}

export async function insertEvent(
  userId: string,
  params: {
    summary: string;
    description?: string;
    startIso: string;
    endIso: string;
    timezone: string;
  },
): Promise<{ eventId: string; htmlLink: string | null }> {
  const { client, calendarId } = await getGoogleClientForUser(userId);
  const calendar = google.calendar({ version: "v3", auth: client });
  const res = await calendar.events.insert({
    calendarId,
    requestBody: {
      summary: params.summary,
      description: params.description,
      start: { dateTime: params.startIso, timeZone: params.timezone },
      end: { dateTime: params.endIso, timeZone: params.timezone },
      reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 5 }] },
    },
  });
  if (!res.data.id) throw new Error("Google did not return an event id");
  return { eventId: res.data.id, htmlLink: res.data.htmlLink ?? null };
}

export async function deleteEvent(userId: string, eventId: string): Promise<void> {
  const { client, calendarId } = await getGoogleClientForUser(userId);
  const calendar = google.calendar({ version: "v3", auth: client });
  await calendar.events.delete({ calendarId, eventId });
}
