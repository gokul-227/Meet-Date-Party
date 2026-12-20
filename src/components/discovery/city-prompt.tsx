"use client";
// Asked wherever a page needs a city and none is known yet: the picker itself plus the cities most people choose,
// on the page. The top-bar selector is hidden on phones, so pages must not just point at it.
import { MapPin } from "lucide-react";
import Link from "next/link";
import { EmptyArt } from "@/components/artwork/empty-art";
import { POPULAR_CITIES } from "@/lib/things-to-do";
import { CitySelector } from "./shell-widgets";

export function CityPrompt({ title = "Choose your city", children, path }: { title?: string; children: React.ReactNode; /** Page to open with ?city=. */ path: string }) {
  return (
    <div className="ui-card mdp-city-prompt">
      <div className="mdp-city-prompt__ask">
        <span className="mdp-city-prompt__art" aria-hidden="true">
          <EmptyArt name="place" />
        </span>
        <div>
          <h2>{title}</h2>
          <p>{children}</p>
        </div>
        <CitySelector />
      </div>
      <nav className="nl-cities" aria-label="Popular cities">
        {POPULAR_CITIES.slice(0, 12).map(([slug, name]) => (
          <Link key={slug} href={`${path}?city=${slug}`}>
            <MapPin size={16} aria-hidden="true" /> {name}
          </Link>
        ))}
      </nav>
    </div>
  );
}
