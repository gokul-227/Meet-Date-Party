import Link from "next/link";
import { archiveHref } from "@/lib/event-archive";
import { isIndexableEvent, loadCity, loadEvent } from "@/lib/seo";
import { MIN_ITEMS, TOPICS, WEEKEND, thingsToDoHref, topicForCategory } from "@/lib/things-to-do";
import { ideasHref } from "@/lib/ideas";
import { ideaCityMap } from "@/lib/ideas-server";
import { CityFeeds } from "@/components/city-feeds/city-feeds";
import { landingCounts, neighbourCities } from "@/lib/things-to-do-server";

export async function RelatedGuides({ segments }: { segments: string[] }) {
  const [head, slug, extra] = segments;
  if (!slug || extra || (head !== "events" && head !== "cities")) return null;
  const event = head === "events" ? await loadEvent(slug).catch(() => null) : null;
  if (head === "events" && (!event || !isIndexableEvent(event))) return null;
  const city = event?.city ?? await loadCity(slug).catch(() => null);
  if (!city) return null;
  const counts = (await landingCounts().catch(() => null))?.get(city.slug);
  const hasIdeas = !!(await ideaCityMap().catch(() => null))?.get(city.slug)?.ready;
  const topic = event && topicForCategory(event.category);
  const home = event ? await loadCity(event.city.slug).catch(() => null) : null;
  const nearby = home ? await neighbourCities(home, 4).catch(() => []) : [];
  return (
    <footer className="related-guides">
      <nav aria-label="More events">
        <Link href="/cities">All cities</Link>
        <Link href={event ? `/cities/${city.slug}` : thingsToDoHref(city.slug)}>{city.name} guide</Link>
        <Link href={archiveHref(city.slug)}>Upcoming events in {city.name}</Link>
        {hasIdeas && <Link href={ideasHref(city.slug)}>Date and outing ideas in {city.name}</Link>}
        {topic && <Link href={archiveHref(city.slug, topic.slug)}>More {topic.noun}</Link>}
        {!!counts?.weekend && <Link href={thingsToDoHref(city.slug, WEEKEND)}>More this weekend</Link>}
        {!event && TOPICS.filter(t => (counts?.topics[t.slug] ?? 0) >= MIN_ITEMS).map(t =>
          <Link key={t.slug} href={thingsToDoHref(city.slug, t.slug)}>{t.label}</Link>
        )}
      </nav>
      {nearby.length > 0 && <nav aria-label="Nearby cities">
        <strong>Nearby cities</strong>
        {nearby.map(c => <Link key={c.slug} href={thingsToDoHref(c.slug)}>{c.name}</Link>)}
      </nav>}
      {!event && <CityFeeds city={city} topics={TOPICS.filter(t => (counts?.topics[t.slug] ?? 0) >= MIN_ITEMS)} />}
    </footer>
  );
}
