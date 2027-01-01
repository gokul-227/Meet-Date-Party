"use client";
// /people: one page for every way to meet someone. It opens from the People tab and leads to dating, going out
// together, communities and networking, with what is waiting for this member first.
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, Handshake, Heart, UsersRound, type LucideIcon } from "lucide-react";
import "@/app/event-journey.css";
import "@/app/go-journey.css";
import "./people.css";
import { FriendsOutArt } from "@/components/artwork/scenes";
import { SuggestedCommunities } from "@/components/suggestions";
import type { SocialUser } from "@/components/social-shell";
import { CityPrompt } from "@/components/discovery/city-prompt";
import { useCity } from "@/components/discovery/shell-widgets";
import { OutingCard } from "@/components/discovery/outing/cards";
import type { Outing } from "@/components/discovery/outing/types";
import { useApi } from "@/components/discovery/soc-ui";

type Door = { id: string; title: string; what: string; go: string; href: string; icon: LucideIcon; photo: string; tone: string };
const DOORS: Door[] = [
  { id: "together", title: "Go out together", what: "Join a plan for tonight, or make one.", go: "Find a plan", href: "/go-together", icon: Handshake, photo: "head-ideas", tone: "pink" },
  { id: "dating", title: "Date someone", what: "A separate profile. 18+ only.", go: "Open dating", href: "/dating/discover", icon: Heart, photo: "head-dating", tone: "orange" },
  { id: "groups", title: "Join a community", what: "People who like what you like.", go: "Find a community", href: "/communities", icon: UsersRound, photo: "head-people", tone: "violet" },
  { id: "work", title: "Meet professionals", what: "People who chose to be listed.", go: "Open networking", href: "/networking", icon: BriefcaseBusiness, photo: "head-city", tone: "blue" },
];
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function PeoplePage({ me }: { me: SocialUser | null }) {
  const city = useCity();
  const mine = useApi<{ invites: unknown[]; incoming: unknown[] }>(me ? "go-together/mine" : null);
  const groups = useApi<{ items: unknown[] }>(me ? "communities/mine" : null);
  const around = useApi<{ tonight: Outing[]; weekend: Outing[] }>(me && city ? `go-together/city/${city.slug}` : null);
  const waiting = (mine.data?.incoming?.length ?? 0) + (mine.data?.invites?.length ?? 0);
  const joined = groups.data?.items?.length ?? 0;
  const note: Record<string, string> = {
    ...(waiting ? { together: plural(waiting, "answer needed", "answers needed") } : {}),
    ...(joined ? { groups: plural(joined, "group joined", "groups joined") } : {}),
  };
  const seen = new Set<string>();
  const plans = [...(around.data?.tonight ?? []), ...(around.data?.weekend ?? [])].filter((o) => !seen.has(o.id) && seen.add(o.id)).slice(0, 6);
  return (
    <div className="mdp-fill ppl">
      <header className="evj-head">
        <h1>Who do you want to meet?</h1>
      </header>
      <ul className="ppl-doors">
        {DOORS.map((d) => (
          <li key={d.id}>
            <Link className="ppl-door" data-tone={d.tone} href={d.id === "groups" && joined ? "/groups" : d.href}>
              <Image src={`/photos/${d.photo}-1280.avif`} alt="" fill sizes="(max-width: 720px) 100vw, 560px" unoptimized priority={d.id === "together"} />
              <span className="ppl-door__ico" aria-hidden="true">
                <d.icon size={28} />
              </span>
              {note[d.id] && <em>{note[d.id]}</em>}
              <strong>{d.title}</strong>
              <span>{d.what}</span>
              <b>
                {d.id === "groups" && joined ? "Open your groups" : waiting && d.id === "together" ? "Answer now" : d.go} <ArrowRight size={20} aria-hidden="true" />
              </b>
            </Link>
          </li>
        ))}
      </ul>
      {me && !city && <CityPrompt path="/people">See who is going out near you.</CityPrompt>}
      {me && city && around.data && (
        <section aria-labelledby="ppl-plans">
          {plans.length > 0 ? (
            <>
              <h2 id="ppl-plans">Going out soon in {city.name}</h2>
              <div className="goj-plans">
                {plans.map((o) => (
                  <OutingCard key={o.id} o={o} />
                ))}
              </div>
            </>
          ) : (
            <div className="ppl-start">
              <FriendsOutArt />
              <div>
                <h2 id="ppl-plans">Start the first plan in {city.name}</h2>
                <p>Pick an event, a place or a walk. You choose who comes.</p>
                <Link className="mdp-btn mdp-primary" href="/go-together/new">
                  Plan an outing
                </Link>
              </div>
            </div>
          )}
        </section>
      )}
      <SuggestedCommunities />
    </div>
  );
}
