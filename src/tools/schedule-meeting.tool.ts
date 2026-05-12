import { LuaTool, Data, env } from "lua-cli";
import { z } from "zod";
import { COLLECTIONS } from "../utils/constants";
import type { CreatorRecord, MeetingRecord } from "../utils/types";

export class ScheduleMeetingTool implements LuaTool {
  name = "schedule_meeting";
  description =
    "Schedule a Google Calendar meeting with a creator and store the meeting record.";

  inputSchema = z.object({
    creatorId: z.string().min(1),
    creatorEmail: z.string().email().optional(),
    start: z.string().datetime(),
    durationMinutes: z.number().int().min(10).max(60).default(20),
    timezone: z.string().default("UTC"),
    title: z.string().default("Deel x Creator Partnership Call"),
    agenda: z.string().optional()
  });

  async execute(input: z.infer<typeof this.inputSchema>) {
    const calendarId = env("GOOGLE_CALENDAR_ID");
    if (!calendarId) throw new Error("GOOGLE_CALENDAR_ID must be configured.");

    const token = await getGoogleAccessToken();
    const start = new Date(input.start);
    const end = new Date(start.getTime() + input.durationMinutes * 60_000);
    const now = new Date().toISOString();

    const creatorEntry = await Data.getEntry(COLLECTIONS.creators, input.creatorId);
    const creator = creatorEntry.data as CreatorRecord;

    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
        calendarId
      )}/events?conferenceDataVersion=1&sendUpdates=all`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          summary: input.title,
          description:
            input.agenda ??
            `Creator: ${creator.displayName ?? creator.handle}\nPlatform: ${creator.platform}\nHandle: ${creator.handle}\nStage: ${creator.stage}`,
          start: { dateTime: start.toISOString(), timeZone: input.timezone },
          end: { dateTime: end.toISOString(), timeZone: input.timezone },
          attendees: input.creatorEmail ? [{ email: input.creatorEmail }] : [],
          conferenceData: {
            createRequest: {
              requestId: `creatorflow-${input.creatorId}-${Date.now()}`,
              conferenceSolutionKey: { type: "hangoutsMeet" }
            }
          }
        })
      }
    );

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(
        `Google Calendar create event error (${res.status}): ${res.statusText}${
          text ? ` - ${text}` : ""
        }`
      );
    }

    const event = (await res.json()) as any;
    const eventId = String(event.id ?? "");
    if (!eventId) throw new Error("Google Calendar response missing event id.");

    const meetLink =
      event?.hangoutLink ??
      event?.conferenceData?.entryPoints?.find((p: any) => p?.entryPointType === "video")
        ?.uri ??
      undefined;

    const record: MeetingRecord = {
      creatorId: input.creatorId,
      creatorEmail: input.creatorEmail,
      calendarId,
      eventId,
      start: start.toISOString(),
      end: end.toISOString(),
      meetLink,
      status: "scheduled",
      createdAt: now,
      updatedAt: now
    };

    const entry = await Data.create(
      COLLECTIONS.meetings,
      record,
      `${creator.displayName ?? ""} ${creator.handle} ${input.creatorEmail} ${record.start}`
    );

    await Data.update(COLLECTIONS.creators, input.creatorId, {
      ...creator,
      stage: "meeting_scheduled",
      updatedAt: now
    } satisfies CreatorRecord);

    return {
      success: true,
      meetingId: entry.id,
      eventId,
      calendarId,
      start: record.start,
      end: record.end,
      meetLink
    };
  }
}

async function getGoogleAccessToken(): Promise<string> {
  const clientId = env("GOOGLE_CLIENT_ID");
  const clientSecret = env("GOOGLE_CLIENT_SECRET");
  const refreshToken = env("GOOGLE_REFRESH_TOKEN");
  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and GOOGLE_REFRESH_TOKEN must be configured."
    );
  }

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token"
    })
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Google token error (${res.status}): ${res.statusText}${text ? ` - ${text}` : ""}`);
  }

  const json = (await res.json()) as { access_token?: string };
  if (!json.access_token) throw new Error("Google token response missing access_token.");
  return json.access_token;
}

