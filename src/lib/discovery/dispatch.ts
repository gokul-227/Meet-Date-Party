// Discovery-platform API dispatcher (ADR-003). Called first by src/app/api/[...path]/route.ts inside its
// error handling, so HttpError/ZodError/Prisma errors map to the same JSON responses as the legacy API.
import { viewer } from "@/lib/security";
import { staffSessionFresh } from "@/lib/admin/staff-session";
import type { Ctx, Handler } from "./http";
import { geoHandler } from "./handlers/geo";
import { eventsHandler } from "./handlers/events";
import { eventImportHandler } from "./handlers/event-import";
import { venuesHandler } from "./handlers/venues";
import { outingsHandler } from "./handlers/outings";
import { communitiesHandler } from "./handlers/communities";
import { socialHandler } from "./handlers/social";
import { searchHandler } from "./handlers/search";
import { creatorHandler } from "./handlers/creator";
import { adminHandler, reportsHandler } from "./handlers/admin";
import { sourcesHandler } from "./handlers/sources";
import { unreadHandler } from "./handlers/unread";
import { appealsHandler } from "./handlers/appeals";
import { calendarFeed } from "./handlers/calendar-feed";
import { gateHandler } from "./handlers/gate";
import { invitesHandler } from "./handlers/invites";
import { webPostsHandler } from "./handlers/web-posts";
import { analyticsHandler } from "./handlers/analytics";
import { consoleHandler, contactHandler } from "@/lib/admin/handler";

// First path segment -> handler. Segments not listed fall through to the legacy dispatcher.
const owners: Record<string, Handler> = {
  appeals: appealsHandler,
  "calendar-feed": calendarFeed,
  geo: geoHandler,
  cities: geoHandler,
  health: geoHandler,
  events: eventsHandler,
  "event-import": eventImportHandler, // many events at once and connected calendars (/events/import)
  organizers: eventsHandler,
  artists: eventsHandler,
  tickets: eventsHandler,
  venues: venuesHandler,
  outings: outingsHandler,
  "go-together": outingsHandler,
  communities: communitiesHandler,
  stories: socialHandler,
  social: socialHandler,
  profile: socialHandler, // only "profile/me/*" (legacy profile/<username> falls through when null)
  blocks: socialHandler,
  saved: socialHandler,
  chats: socialHandler,
  search: searchHandler,
  discover: searchHandler,
  recommendations: searchHandler,
  creator: creatorHandler, // only new creator routes (tiers, ppv, tips); legacy creator/* falls through
  tiers: creatorHandler,
  tips: creatorHandler,
  ppv: creatorHandler,
  "admin-v2": adminHandler,
  "reports-v2": reportsHandler,
  "admin-sources": sourcesHandler,
  "unread-counts": unreadHandler,
  "gate-events": gateHandler, // sign-up gate funnel telemetry (anonymous POST by design)
  analytics: analyticsHandler, // product analytics: interaction events (visit is anonymous by design) and Growth
  "web-posts": webPostsHandler, // "From around the web": public list; discuss and share need an account
  invites: invitesHandler, // invite links: own code and who joined; invites/by/<code> is public
  console: consoleHandler, // admin console (src/lib/admin)
  contact: contactHandler, // public /contact form -> support inbox
};

export async function discoveryDispatch(req: Request, path: string[]): Promise<Response | null> {
  if (!Object.hasOwn(owners, path[0])) return null;
  const handler = owners[path[0] ?? ""];
  if (!handler) return null;
  const user = await viewer();
  const ctx: Ctx = {
    req,
    method: req.method === "GET" ? "GET" : "POST",
    path,
    route: path.join("/"),
    url: new URL(req.url),
    user,
    staffVerified: user?.role === "ADMIN" && !user.suspended ? await staffSessionFresh() : false,
  };
  return handler(ctx);
}
