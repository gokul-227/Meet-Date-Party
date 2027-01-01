"use client";
// Events module router: /events, /events/new, /events/import, /events/tickets, /events/calendar, /events/:slug,
// /events/:slug/manage, /events/:slug/check-in, /organizers, /organizers/:slug, /organizers/:slug/dashboard,
// /artists, /artists/:slug.
import type { ModuleProps } from "./router";
import dynamic from "next/dynamic";
// Per-screen chunks: the public list and detail pages do not ship the create/manage/ticket screens.
const EventsDiscover = dynamic(() => import("./ev-discover").then((m) => m.EventsDiscover));
const EventDetail = dynamic(() => import("./ev-detail").then((m) => m.EventDetail));
const EventCreate = dynamic(() => import("./ev-form").then((m) => m.EventCreate));
const EventImport = dynamic(() => import("./ev-import").then((m) => m.EventImport));
const EventManage = dynamic(() => import("./ev-manage").then((m) => m.EventManage));
const EventCheckIn = dynamic(() => import("./ev-manage").then((m) => m.EventCheckIn));
const OrganizerDashboard = dynamic(() => import("./ev-manage").then((m) => m.OrganizerDashboard));
const MyTickets = dynamic(() => import("./ev-tickets").then((m) => m.MyTickets));
const EventCalendar = dynamic(() => import("./ev-tickets").then((m) => m.EventCalendar));
const OrganizerPage = dynamic(() => import("./ev-people").then((m) => m.OrganizerPage));
const ArtistPage = dynamic(() => import("./ev-people").then((m) => m.ArtistPage));
const OrganizersList = dynamic(() => import("./ev-people").then((m) => m.OrganizersList));
const ArtistsList = dynamic(() => import("./ev-people").then((m) => m.ArtistsList));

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
  if (a === "import") return <EventImport {...props} />;
  if (a === "tickets") return <MyTickets {...props} />;
  if (a === "calendar") return <EventCalendar {...props} />;
  if (b === "manage") return <EventManage {...props} slug={a} />;
  if (b === "check-in") return <EventCheckIn {...props} slug={a} />;
  return <EventDetail {...props} slug={a} />;
}
