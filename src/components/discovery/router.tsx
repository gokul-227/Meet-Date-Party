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

export type ModuleProps = { route: string; segments: string[]; me: SocialUser | null };

export default function DiscoveryExperience({ route }: { route: string }) {
  const [me, setMe] = useState<SocialUser | null>(null),
    [ready, setReady] = useState(false);
  useEffect(() => {
    api<SocialUser | null>("me")
      .then((u) => setMe(u))
      .catch(() => setMe(null))
      .finally(() => setReady(true));
  }, []);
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
    <SocialShell user={me} activeRoute={route}>
      {body}
    </SocialShell>
  );
}
