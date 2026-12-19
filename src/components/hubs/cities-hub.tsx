"use client";
import "./hubs.css";
import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Building2, CalendarDays, Globe2, Search, UsersRound } from "lucide-react";
import { SocialShell, type SocialUser } from "@/components/social-shell";
import { BRAND_BLUR, OPTIMIZED_IMAGE_HOSTS } from "@/components/remote-img";
import { CityGuideArt, FriendsOutArt, SkylineArt } from "@/components/artwork/scenes";
import { JoinBand } from "@/components/public/kit";
import { EmptyState, ErrorState } from "@/components/ui";
import {
  cityInitials,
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

const IN_EVERY_CITY = [
  ["/events", CalendarDays, "", "Events", "Concerts, club nights, workshops and more, sorted by date."],
  ["/venues", Building2, "pk-ico--violet", "Venues", "Clubs, bars and places to go, with a map."],
  ["/communities", UsersRound, "pk-ico--green", "Communities", "Local groups you can join, or start one of your own."],
] as const;

function CityCard({ city, tone }: { city: HubCity; tone: number }) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const showPhoto = hasRealCityPhoto(city.imageUrl) && !photoFailed;
  const flag = countryFlagEmoji(city.countryCode);

  return (
    <Link className="hub-city-card" href={`/cities/${city.slug}`}>
      {/* Without a real photo: a decorative pattern plus the city's initials, never a picture posing as the place. */}
      <div className="hub-city-media" aria-hidden={showPhoto ? undefined : "true"}>
        {showPhoto ? (
          <Image
            src={city.imageUrl}
            alt={city.name}
            fill
            sizes="(max-width: 700px) 100vw, 360px"
            unoptimized={!isOptimizablePhoto(city.imageUrl)}
            placeholder="blur"
            blurDataURL={BRAND_BLUR}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="hub-city-photo"
            onError={() => setPhotoFailed(true)}
          />
        ) : (
          <>
            <span className="pk-sky">
              <SkylineArt seed={city.slug} tone={tone} />
            </span>
            <span className="hub-city-monogram">{cityInitials(city.name)}</span>
          </>
        )}
        {showPhoto && city.imageAuthor && (
          <span className="hub-city-credit">
            Photo: {city.imageAuthor}
            {city.imageLicense ? ` · ${city.imageLicense}` : ""}
          </span>
        )}
      </div>
      <div className="hub-city-body">
        <span className="hub-city-title">{city.name}</span>
        <span className="hub-city-country">
          {flag && (
            <span className="hub-city-flag" aria-hidden="true">
              {flag}
            </span>
          )}
          <span>{city.countryName || city.countryCode}</span>
        </span>
        <span className={"hub-city-events" + (city.upcomingEventCount === 0 ? " hub-city-events--none" : "")}>
          <CalendarDays size={14} aria-hidden="true" />
          <span>{upcomingEventsText(city.upcomingEventCount)}</span>
        </span>
      </div>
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
      <div className="hub-page">
        <header className="hub-head hub-head--art">
          <div className="hub-head__copy">
            <span className="hub-kicker">Explore</span>
            <h1>Cities</h1>
            <p>Pick a city to see real upcoming events, venues and local communities.</p>
          </div>
          <div className="hub-head__art">
            <CityGuideArt />
          </div>
        </header>

        {!loadError && cities.length > 0 && (
          <div className="hub-controls">
            <div className="hub-search-row">
              <div className="hub-search-field">
                <span className="hub-search-field__icon" aria-hidden="true">
                  <Search size={18} />
                </span>
                <label className="sr-only" htmlFor="hub-cities-search">
                  Filter cities
                </label>
                <input
                  id="hub-cities-search"
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter by city or country"
                />
              </div>
              {query.trim() && (
                <button type="button" className="hub-btn" onClick={() => setQuery("")}>
                  Clear
                </button>
              )}
            </div>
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
              Use the city search in the top bar to jump straight to any city.
            </EmptyState>
          </div>
        ) : visible.length === 0 ? (
          <div className="hub-state-card">
            <EmptyState
              icon={<Search size={28} />}
              title={`No cities match "${query.trim()}"`}
              action={{ label: "Clear filter", onClick: () => setQuery("") }}
            >
              Try a different city or country name, or use the city search in the top bar.
            </EmptyState>
          </div>
        ) : (
          <>
            <div className="hub-meta-bar">
              <span>
                Showing {visible.length} of {cities.length} {cities.length === 1 ? "city" : "cities"}
              </span>
            </div>
            <div className="hub-city-grid">
              {visible.map((city, i) => (
                <CityCard key={city.slug} city={city} tone={i} />
              ))}
            </div>
          </>
        )}

        <section className="hub-section-card" aria-labelledby="hub-city-what">
          <div className="hub-section-card__head">
            <h2 id="hub-city-what">What you find in each city</h2>
            <Link className="pk-link" href="/things-to-do">
              Things to do this week
            </Link>
          </div>
          <div className="hub-city-what">
            {IN_EVERY_CITY.map(([href, Icon, tone, title, text]) => (
              <Link key={href} href={href}>
                <span className={`pk-ico ${tone}`} aria-hidden="true">
                  <Icon size={22} />
                </span>
                <strong>{title}</strong>
                <span>{text}</span>
              </Link>
            ))}
          </div>
        </section>

        {!user && (
          <JoinBand title="Make your city feel smaller" next="/cities" art={<FriendsOutArt />}>
            Join free to save events, join local communities and find people to go with. No password needed.
          </JoinBand>
        )}
      </div>
    </SocialShell>
  );
}
