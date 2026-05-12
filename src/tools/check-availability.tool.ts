import { LuaTool, env } from "lua-cli";
import { z } from "zod";

export class CheckAvailabilityTool implements LuaTool {
  name = "check_availability";
  description =
    "Check available meeting slots using Google Calendar FreeBusy for the next N business days.";

  inputSchema = z.object({
    daysAhead: z.number().int().min(1).max(14).default(5),
    timezone: z.string().default("UTC"),
    workdayStartHour: z.number().int().min(0).max(23).default(9),
    workdayEndHour: z.number().int().min(1).max(24).default(17),
    slotMinutes: z.number().int().min(10).max(60).default(30)
  });

  async execute(input: z.infer<typeof this.inputSchema>) {
    const calendarId = env("GOOGLE_CALENDAR_ID");
    if (!calendarId) throw new Error("GOOGLE_CALENDAR_ID must be configured.");

    const token = await getGoogleAccessToken();
    const now = new Date();
    const timeMin = now.toISOString();
    const timeMax = addDays(now, input.daysAhead).toISOString();

    const res = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        timeMin,
        timeMax,
        timeZone: input.timezone,
        items: [{ id: calendarId }]
      })
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(
        `Google FreeBusy error (${res.status}): ${res.statusText}${text ? ` - ${text}` : ""}`
      );
    }

    const json = (await res.json()) as any;
    const busy: Array<{ start: string; end: string }> =
      json?.calendars?.[calendarId]?.busy ?? [];

    const slots = computeSlots({
      timeMin: new Date(timeMin),
      timeMax: new Date(timeMax),
      busy,
      timezone: input.timezone,
      workdayStartHour: input.workdayStartHour,
      workdayEndHour: input.workdayEndHour,
      slotMinutes: input.slotMinutes
    });

    return {
      calendarId,
      timeMin,
      timeMax,
      timezone: input.timezone,
      slotMinutes: input.slotMinutes,
      slots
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

function addDays(d: Date, days: number) {
  const out = new Date(d);
  out.setDate(out.getDate() + days);
  return out;
}

function computeSlots(args: {
  timeMin: Date;
  timeMax: Date;
  busy: Array<{ start: string; end: string }>;
  timezone: string;
  workdayStartHour: number;
  workdayEndHour: number;
  slotMinutes: number;
}): string[] {
  const busyRanges = args.busy
    .map((b) => ({ start: new Date(b.start), end: new Date(b.end) }))
    .filter((b) => b.start < b.end)
    .sort((a, b) => a.start.getTime() - b.start.getTime());

  const slots: string[] = [];
  const cursor = new Date(args.timeMin);

  while (cursor < args.timeMax) {
    const day = new Date(cursor);
    const dow = day.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      const dayStart = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), args.workdayStartHour, 0, 0));
      const dayEnd = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), args.workdayEndHour, 0, 0));

      let t = new Date(Math.max(dayStart.getTime(), args.timeMin.getTime()));
      while (t.getTime() + args.slotMinutes * 60_000 <= dayEnd.getTime() && t < args.timeMax) {
        const slotStart = new Date(t);
        const slotEnd = new Date(t.getTime() + args.slotMinutes * 60_000);
        if (!overlapsAny(slotStart, slotEnd, busyRanges)) {
          slots.push(slotStart.toISOString());
        }
        t = new Date(t.getTime() + args.slotMinutes * 60_000);
      }
    }

    cursor.setUTCDate(cursor.getUTCDate() + 1);
    cursor.setUTCHours(0, 0, 0, 0);
  }

  return slots.slice(0, 50);
}

function overlapsAny(
  start: Date,
  end: Date,
  busy: Array<{ start: Date; end: Date }>
): boolean {
  for (const b of busy) {
    if (start < b.end && end > b.start) return true;
  }
  return false;
}

