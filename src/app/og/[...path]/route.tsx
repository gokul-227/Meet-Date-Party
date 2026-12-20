// Dynamic Open Graph / Twitter card images (1200x630, next/og) for public pages:
//   /og/landing/<city>[/<topic>]   "things to do" landing pages (city, topic, count)
//   /og/landing/<city>/<topic>/<when>  topic × timeframe hubs
//   /og/event/<slug>  /og/venue/<slug>  /og/city/<slug>  /og/community/<slug>  /og/organizer/<slug>  /og/artist/<slug>
//   /og/ideas[/<city>]  free date and outing ideas
//   /og/page/<listing>  listing pages (/events, /venues ...)
// Only public listing fields are drawn. Anything private, adult or unknown gets the generic site card.
import { ImageResponse } from "next/og";
import { isIndexableEvent, LISTINGS, loadArtist, loadCity, loadCommunity, loadEvent, loadOrganizer, loadVenue, shortDate, SITE_NAME } from "@/lib/seo";
import { TONIGHT, WEEKEND, isPseudoTopic, topicBySlug, whenPhrase } from "@/lib/things-to-do";
import { MIN_IDEAS } from "@/lib/ideas";
import { loadCityIdeas } from "@/lib/ideas-server";
import { landingCount, landingCounts, loadLandingCity } from "@/lib/things-to-do-server";

export const dynamic = "force-dynamic";

type Card = { kicker: string; title: string; lines: string[]; badge?: string };

const humanize = (s: string) => s.replace(/[_-]+/g, " ").toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
const generic: Card = { kicker: "Events · Nightlife · Venues", title: SITE_NAME, lines: ["Find things to do and people to go with"] };

async function card(path: string[]): Promise<Card> {
  const [kind, a, b, d] = path;
  if (kind === "page" && a && LISTINGS[a]) return { kicker: SITE_NAME, title: LISTINGS[a][0], lines: [LISTINGS[a][1]] };
  if (kind === "community" && a) {
    const m = await loadCommunity(a);
    if (!m || m.removed || m.visibility !== "PUBLIC") return generic;
    return { kicker: `Community${m.city ? ` · ${m.city.name}` : ""}`, title: m.name, lines: [`${m.memberCount} members`] };
  }
  if ((kind === "organizer" || kind === "artist") && a) {
    const o = kind === "organizer" ? await loadOrganizer(a) : await loadArtist(a);
    if (!o) return generic;
    const n = o.events.length;
    return { kicker: kind === "organizer" ? "Organizer" : "Artist", title: o.name, lines: [n ? `${n}${n >= 20 ? "+" : ""} upcoming events` : "Upcoming events"] };
  }
  if (kind === "landing" && a) {
    const city = await loadLandingCity(a);
    if (!city) return generic;
    const c = (await landingCounts()).get(city.slug);
    const t = b && !isPseudoTopic(b) ? topicBySlug(b) : null;
    if (t && d && isPseudoTopic(d)) {
      const n = landingCount(c, t.slug, d);
      return { kicker: `${city.name}, ${city.country.name}`, title: `${t.label} in ${city.name} ${whenPhrase(d)}`, lines: [`${n} upcoming ${t.noun} ${whenPhrase(d)}`], badge: String(n) };
    }
    const n = b === TONIGHT ? (c?.today ?? 0) : b === WEEKEND ? (c?.weekend ?? 0) : t ? (c?.topics[t.slug] ?? 0) : (c?.week ?? 0);
    const title = b === TONIGHT ? `Today in ${city.name}` : b === WEEKEND ? `This weekend in ${city.name}` : t ? `${t.label} in ${city.name}` : `Things to do in ${city.name}`;
    const span = b === TONIGHT ? "today" : b === WEEKEND ? "this weekend" : t ? "in the next 30 days" : "this week";
    return {
      kicker: `${city.name}, ${city.country.name}`,
      title,
      lines: [n > 0 ? `${n} upcoming ${t ? t.noun : n === 1 ? "event" : "events"} ${span}` : "Upcoming events"],
      badge: String(n),
    };
  }
  if (kind === "ideas") {
    const city = a ? await loadLandingCity(a) : null;
    if (a && !city) return generic;
    const n = city ? ((await loadCityIdeas(city.slug))?.ideas.length ?? 0) : 0;
    return {
      kicker: city ? `${city.name}, ${city.country.name}` : "Free, no account needed",
      title: city ? `Date and outing ideas in ${city.name}` : "Date and outing ideas in your city",
      lines: [n >= MIN_IDEAS ? `${n} ideas matched to real events and places` : "Matched to real events and places"],
    };
  }
  if (kind === "event" && a) {
    const e = await loadEvent(a);
    if (!e || !isIndexableEvent(e)) return generic;
    const place = e.venue?.name || e.venueName;
    return {
      kicker: `${humanize(e.category)} · ${e.city.name}`,
      title: e.title,
      lines: [shortDate(e.startsAt, e.timezone) + (place ? ` · ${place}` : ""), e.status === "CANCELED" ? "Cancelled" : ""].filter(Boolean),
    };
  }
  if (kind === "venue" && a) {
    const v = await loadVenue(a);
    if (!v || v.adultOnly || v.status !== "ACTIVE") return generic;
    return {
      kicker: `${humanize(v.category)} · ${v.city.name}`,
      title: v.name,
      lines: [v.events.length ? `${v.events.length}${v.events.length >= 10 ? "+" : ""} upcoming events` : v.address || v.city.country.name],
    };
  }
  if (kind === "city" && a) {
    const c = await loadCity(a);
    if (!c) return generic;
    return {
      kicker: c.country.name,
      title: `Things to do in ${c.name}`,
      lines: [`${c._count.events} upcoming events · ${c._count.venues} venues`],
      badge: String(c._count.events),
    };
  }
  return generic;
}

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const path = (await params).path.map(decodeURIComponent);
  const c = await card(path).catch(() => generic);
  const title = c.title.length > 90 ? c.title.slice(0, 89) + "…" : c.title;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 72px",
          background: "linear-gradient(135deg, #1c1e21 0%, #3b0a1a 55%, #e11d48 130%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", fontSize: 30, fontWeight: 700, color: "#fda4af" }}>{c.kicker}</div>
          {c.badge ? (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                minWidth: 120,
                height: 120,
                padding: "0 24px",
                borderRadius: 60,
                background: "#e11d48",
                fontSize: 52,
                fontWeight: 800,
              }}
            >
              {c.badge}
            </div>
          ) : null}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div style={{ display: "flex", fontSize: title.length > 50 ? 58 : 76, fontWeight: 800, lineHeight: 1.08, letterSpacing: -1 }}>{title}</div>
          {c.lines.map((l) => (
            <div key={l} style={{ display: "flex", fontSize: 34, color: "#e4e6eb" }}>
              {l}
            </div>
          ))}
        </div>
        <div style={{ display: "flex", fontSize: 28, fontWeight: 700, color: "#ffffff" }}>meet-date-party.com</div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: { "cache-control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    },
  );
}
