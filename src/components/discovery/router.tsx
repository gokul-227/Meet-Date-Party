"use client";
// Client router for discovery modules (ADR-004). Each module component is owned by one implementation agent:
//   events.tsx (events + organizers/artists), nightlife.tsx, venues.tsx  -> Events/Nightlife/Venue agent
//   go-together.tsx, communities.tsx, social.tsx (videos, saved, groups, chats, networking) -> Social agent
//   discover.tsx (discover hub, city pages) -> Search/recommendations (architect)
import { useEffect, useState } from "react";
import { SocialShell, type SocialUser } from "@/components/social-shell";
import { api } from "@/lib/client";
import { EventsModule } from "./events";
import { NightlifeModule } from "./nightlife";
import { VenuesModule } from "./venues";
import { GoTogetherModule } from "./go-together";
import { CommunitiesModule } from "./communities";
import { SocialModule } from "./social";
import { DiscoverModule } from "./discover";
import { PrefetchProvider } from "./prefetch";

export type ModuleProps = { route: string; segments: string[]; me: SocialUser | null };

/** `initial` (public pages) carries the server-rendered viewer and first-page API payloads; see prefetch.tsx. */
export default function DiscoveryExperience({ route, search = "", initial }: { route: string; search?: string; initial?: { me: unknown; data: Record<string, unknown> } }) {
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
  if (!ready) body = <div className="mdp-skeleton-page" aria-busy="true" aria-label="Loading" />;
  else if (head === "events" || head === "organizers" || head === "artists") body = <EventsModule {...props} />;
  else if (head === "nightlife") body = <NightlifeModule {...props} />;
  else if (head === "venues") body = <VenuesModule {...props} />;
  else if (head === "go-together" || head === "outings") body = <GoTogetherModule {...props} />;
  else if (head === "communities" || head === "groups" || head === "networking") body = <CommunitiesModule {...props} />;
  else if (head === "videos" || head === "saved" || head === "chats") body = <SocialModule {...props} />;
  else body = <DiscoverModule {...props} />;
  return (
    <PrefetchProvider value={{ search, data: initial?.data ?? {} }}>
      <SocialShell user={me} activeRoute={route} authPending={!ready}>
        {body}
      </SocialShell>
    </PrefetchProvider>
  );
}
