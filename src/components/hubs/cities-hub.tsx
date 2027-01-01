"use client";
import "./hubs.css";
import "@/app/event-journey.css";
import "@/app/go-journey.css";
import "@/app/place-journey.css";
import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Globe2, Search } from "lucide-react";
import { SocialShell, type SocialUser } from "@/components/social-shell";
import { BRAND_BLUR, OPTIMIZED_IMAGE_HOSTS } from "@/components/remote-img";
import { SkylineArt } from "@/components/artwork/scenes";
import { JoinBand } from "@/components/public/kit";
import { EmptyState, ErrorState } from "@/components/ui";
import {
  countryFlagEmoji,
  filterHubCities,
  hasRealCityPhoto,
  upcomingEventsText,
  type HubCity,
} from "@/lib/hubs/cities-logic";

function isOptimizablePhoto(src: string): boolean {
  try {
    const u = new URL(src);
    return u.protocol === "https:" && OPTIMIZED_IMAGE_HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}

function CityCard({ city, tone }: { city: HubCity; tone: number }) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const showPhoto = hasRealCityPhoto(city.imageUrl) && !photoFailed;
  const flag = countryFlagEmoji(city.countryCode);

  return (
    <Link className="goj-plan cty" href={`/cities/${city.slug}`}>
      {/* Without a real photo: a drawn skyline, never a picture posing as the place. */}
      {showPhoto ? (
        <Image
          src={city.imageUrl}
          alt=""
          fill
          sizes="(max-width: 700px) 100vw, 420px"
          unoptimized={!isOptimizablePhoto(city.imageUrl)}
          placeholder="blur"
          blurDataURL={BRAND_BLUR}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setPhotoFailed(true)}
        />
      ) : (
        <span className="pk-sky" aria-hidden="true">
          <SkylineArt seed={city.slug} tone={tone} />
        </span>
      )}
      {city.upcomingEventCount > 0 && <em>{upcomingEventsText(city.upcomingEventCount)}</em>}
      <strong>{city.name}</strong>
      <span>
        {flag && <span aria-hidden="true">{flag} </span>}
        {city.countryName || city.countryCode}
      </span>
      {showPhoto && city.imageAuthor && (
        <small>
          Photo: {city.imageAuthor}
          {city.imageLicense ? `, ${city.imageLicense}` : ""}
        </small>
      )}
    </Link>
  );
}

export function CitiesHubSkeleton() {
  return (
    <div className="hub-page" role="status" aria-busy="true" aria-label="Loading cities">
      <div className="hub-skel-card">
        <div className="hub-skel-lines">
          <div className="hub-skel-line" style={{ width: "28%", height: 20 }} />
          <div className="hub-skel-line" style={{ width: "58%" }} />
        </div>
      </div>
      <div className="hub-skel-grid">
        {Array.from({ length: 9 }).map((_, i) => (
          <div key={i} className="hub-skel-card">
            <div className="hub-skel-box" style={{ width: 56, height: 56, flexShrink: 0 }} />
            <div className="hub-skel-lines">
              <div className="hub-skel-line" style={{ width: "62%" }} />
              <div className="hub-skel-line" style={{ width: "44%" }} />
              <div className="hub-skel-line" style={{ width: "54%" }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CitiesHub({
  user,
  cities,
  loadError = "",
}: {
  user: SocialUser | null;
  cities: HubCity[];
  loadError?: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const visible = useMemo(() => filterHubCities(cities, query), [cities, query]);

  return (
    <SocialShell user={user} activeRoute="/cities">
      <div className="hub-page plc">
        <header className="evj-head">
          <h1>Where are you going out?</h1>
          <nav className="evj-make" aria-label="City shortcuts">
            <Link className="mdp-btn" href="/things-to-do">
              Things to do this week
            </Link>
          </nav>
        </header>

        {!loadError && cities.length > 0 && (
          <div className="evj-search" role="search">
            <Search size={22} aria-hidden="true" />
            <input id="hub-cities-search" type="search" aria-label="Filter cities" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="City or country" />
          </div>
        )}

        {loadError ? (
          <div className="hub-state-card">
            <ErrorState title="Could not load cities" onRetry={() => router.refresh()}>
              {loadError}
            </ErrorState>
          </div>
        ) : cities.length === 0 ? (
          <div className="hub-state-card">
            <EmptyState
              icon={<Globe2 size={28} />}
              title="No featured cities yet"
              action={{ label: "Explore events", href: "/events" }}
            >
              Events from every city are listed on the Events page.
            </EmptyState>
          </div>
        ) : visible.length === 0 ? (
          <div className="hub-state-card">
            <EmptyState
              icon={<Search size={28} />}
              title={`No cities match "${query.trim()}"`}
              action={{ label: "Clear filter", onClick: () => setQuery("") }}
            >
              Try a different spelling, or the name of the country.
            </EmptyState>
          </div>
        ) : (
          <>
            <p className="ev-count" role="status">
              {query.trim() ? `${visible.length} of ${cities.length} cities` : `${cities.length} ${cities.length === 1 ? "city" : "cities"}`}
            </p>
            <div className="goj-plans">
              {visible.map((city, i) => (
                <CityCard key={city.slug} city={city} tone={i} />
              ))}
            </div>
          </>
        )}

        {!user && (
          <JoinBand title="Make your city feel smaller" next="/cities">
            Join free to save events, join local communities and find people to go with. No password needed.
          </JoinBand>
        )}
      </div>
    </SocialShell>
  );
}
