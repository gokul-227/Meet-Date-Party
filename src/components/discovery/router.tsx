"use client";
// Client router for discovery modules (ADR-004). Each module component is owned by one implementation agent:
//   events.tsx (events + organizers/artists), nightlife.tsx, venues.tsx  -> Events/Nightlife/Venue agent
//   go-together.tsx, communities.tsx, social.tsx (videos, saved, groups, chats, networking) -> Social agent
//   discover.tsx (discover hub, city pages) -> Search/recommendations (architect)
import { useEffect, useState } from "react";
import { SocialShell, type SocialUser } from "@/components/social-shell";
import { api } from "@/lib/client";
import dynamic from "next/dynamic";
// Each module is its own chunk: a page only downloads the module it renders (server-rendered as before).
const EventsModule = dynamic(() => import("./events").then((m) => m.EventsModule));
const NightlifeModule = dynamic(() => import("./nightlife").then((m) => m.NightlifeModule));
const VenuesModule = dynamic(() => import("./venues").then((m) => m.VenuesModule));
const GoTogetherModule = dynamic(() => import("./go-together").then((m) => m.GoTogetherModule));
const CommunitiesModule = dynamic(() => import("./communities").then((m) => m.CommunitiesModule));
const SocialModule = dynamic(() => import("./social").then((m) => m.SocialModule));
const InvitePage = dynamic(() => import("@/components/invites/invite-page").then((m) => m.InvitePage));
const EverythingPage = dynamic(() => import("@/components/everything/everything").then((m) => m.EverythingPage));
const PeoplePage = dynamic(() => import("@/components/people/people").then((m) => m.PeoplePage));
const DiscoverModule = dynamic(() => import("./discover").then((m) => m.DiscoverModule));
import { PrefetchProvider } from "./prefetch";
import { routeHeading } from "@/lib/route-heading";
import type { CityChoice } from "./shell-widgets";

export type ModuleProps = { route: string; segments: string[]; me: SocialUser | null };

/** `initial` (public pages) carries the server-rendered viewer and first-page API payloads; see prefetch.tsx. */
export default function DiscoveryExperience({ route, search = "", initial, children }: { children?: React.ReactNode; route: string; search?: string; initial?: { me: unknown; data: Record<string, unknown>; city?: unknown } }) {
  const [me, setMe] = useState<SocialUser | null>((initial?.me as SocialUser | null) ?? null),
    [ready, setReady] = useState(!!initial);
  useEffect(() => {
    if (initial) return;
    api<SocialUser | null>("me")
      .then((u) => setMe(u))
      .catch(() => setMe(null))
      .finally(() => setReady(true));
  }, [initial]);
  const segments = route.split("/").filter(Boolean);
  const props: ModuleProps = { route, segments, me };
  const head = segments[0];
  let body: React.ReactNode;
  if (!ready)
    body = (
      <>
        <h1 className="sr-only">{routeHeading(route)}</h1>
        <div className="mdp-skeleton-page" role="status" aria-busy="true" aria-label="Loading" />
      </>
    );
  else if (head === "events" || head === "organizers" || head === "artists") body = <EventsModule {...props} />;
  else if (head === "nightlife") body = <NightlifeModule {...props} />;
  else if (head === "venues") body = <VenuesModule {...props} />;
  else if (head === "go-together" || head === "outings") body = <GoTogetherModule {...props} />;
  else if (head === "communities" || head === "groups" || head === "networking") body = <CommunitiesModule {...props} />;
  else if (head === "videos" || head === "saved" || head === "chats") body = <SocialModule {...props} />;
  else if (head === "invite") body = <InvitePage />;
  else if (head === "everything") body = <EverythingPage signedIn={!!me} />;
  else if (head === "people") body = <PeoplePage me={me} />;
  else body = <DiscoverModule {...props} />;
  return (
    <PrefetchProvider value={{ search, data: initial?.data ?? {}, city: (initial?.city as CityChoice | null | undefined) ?? null }}>
      <SocialShell user={me} activeRoute={route} authPending={!ready}>
        {body}
        {children}
      </SocialShell>
    </PrefetchProvider>
  );
}
