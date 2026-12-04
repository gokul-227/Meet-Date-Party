"use client";
// Events module router: /events, /events/new, /events/tickets, /events/calendar, /events/:slug,
// /events/:slug/manage, /events/:slug/check-in, /organizers, /organizers/:slug, /organizers/:slug/dashboard,
// /artists, /artists/:slug.
import type { ModuleProps } from "./router";
import { EventsDiscover } from "./ev-discover";
import { EventDetail } from "./ev-detail";
import { EventCreate } from "./ev-form";
import { EventManage, EventCheckIn, OrganizerDashboard } from "./ev-manage";
import { MyTickets, EventCalendar } from "./ev-tickets";
import { OrganizerPage, ArtistPage, OrganizersList, ArtistsList } from "./ev-people";

export function EventsModule(props: ModuleProps) {
  const [head, a, b] = props.segments;
  if (head === "organizers") {
    if (!a) return <OrganizersList {...props} />;
    if (b === "dashboard") return <OrganizerDashboard {...props} slug={a} />;
    return <OrganizerPage {...props} slug={a} />;
  }
  if (head === "artists") return a ? <ArtistPage {...props} slug={a} /> : <ArtistsList {...props} />;
  if (!a) return <EventsDiscover {...props} />;
  if (a === "new") return <EventCreate {...props} />;
  if (a === "tickets") return <MyTickets {...props} />;
  if (a === "calendar") return <EventCalendar {...props} />;
  if (b === "manage") return <EventManage {...props} slug={a} />;
  if (b === "check-in") return <EventCheckIn {...props} slug={a} />;
  return <EventDetail {...props} slug={a} />;
}
