// Public city calendars to subscribe to: /calendar/<city>.ics and /calendar/<city>/<topic>.ics (lib/city-feed.ts).
// No account, no token, nothing personal: the same public events as the city page, limited to the next 60 days and
// 250 events, cached for hours, with a 304 answer when the calendar app already has this version.
import { calendarPath, cityCalendar, feedResponse, parseCalendarPath } from "@/lib/city-feed";

export const dynamic = "force-dynamic";

async function handle(req: Request, { params }: { params: Promise<{ parts: string[] }> }) {
  const path = parseCalendarPath((await params).parts);
  const feed = path ? await cityCalendar(path.city, path.topic).catch(() => undefined) : null;
  if (feed === undefined) return new Response("Calendar unavailable, try again later.", { status: 503, headers: { "Retry-After": "600" } });
  if (!path || !feed) return new Response("Calendar not found.", { status: 404, headers: { "Cache-Control": "public, max-age=600" } });
  const file = calendarPath(path.city, path.topic).split("/").filter(Boolean).slice(1).join("-");
  return feedResponse(req, feed.text, feed.etag, {
    "Content-Type": "text/calendar; charset=utf-8",
    "Content-Disposition": `inline; filename="${file}"`,
    "Access-Control-Allow-Origin": "*",
  });
}

export const GET = handle;
export const HEAD = handle;
