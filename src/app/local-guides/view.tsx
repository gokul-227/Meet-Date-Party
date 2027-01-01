// The city guides in French, German and Spanish (src/lib/things-to-do-local.ts). Everything on a page comes from the
// listings, as on the English pages (src/app/things-to-do/landing.tsx), which also load the events.
import { HeadArt } from "@/components/artwork/head-art";
import { SkylineArt } from "@/components/artwork/scenes";
import Link from "@/app/things-to-do/guide-link";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { EventCard } from "@/components/ui/event-card";
import { RemoteImg } from "@/components/remote-img";
import { CoverCredit } from "@/components/cover-credit";
import { Card, CardTitle } from "@/components/ui/card";
import { JoinCard } from "@/components/auth-gate";
import { cityCoverPath, readCredit } from "@/lib/media/covers";
import { isAllDay, timeNotGiven } from "@/lib/all-day";
import { absUrl, breadcrumbJsonLd, clip, fitTitle, jsonLd, siteUrl, SITE_NAME } from "@/lib/seo";
import { tidyName } from "@/lib/seo-descriptions";
import { INDEX_MIN_ITEMS, TONIGHT, TOPICS, WEEKEND, isPseudoTopic } from "@/lib/things-to-do";
import { landingCount, landingCounts, loadLandingCity, neighbourCities } from "@/lib/things-to-do-server";
import { TEXT, cityLang, guideLanguages, inCity, localHref, localName, topicFromLocal, type Lang } from "@/lib/things-to-do-local";
import { ogImagePath, resolveLanding, sections } from "@/app/things-to-do/landing";

export type LocalParams = { city: string; topic?: string[] };

const day = (d: Date, timeZone: string, locale: string, o: Intl.DateTimeFormatOptions) => {
  try {
    return new Intl.DateTimeFormat(locale, { ...o, timeZone }).format(d);
  } catch {
    return new Intl.DateTimeFormat(locale, { ...o, timeZone: "UTC" }).format(d);
  }
};

async function resolve(lang: Lang, p: LocalParams) {
  const text = TEXT[lang];
  const [last, ...rest] = p.topic ?? [];
  const topic = last ? topicFromLocal(lang, last) : null;
  if (rest.length || topic === undefined) notFound();
  const city = await loadLandingCity(p.city);
  // Each language only covers its own cities: a French page about Berlin would help nobody.
  if (!city || cityLang(city) !== lang) notFound();
  if (city.slug !== p.city) permanentRedirect(localHref(lang, city.slug, topic));
  const r = await resolveLanding({ city: city.slug, ...(topic ? { topic } : {}) });
  const name = localName(lang, city.name);
  const at = inCity(lang, name);
  const t = topic && !isPseudoTopic(topic) ? text.topics[topic] : null;
  const tz = city.timezone;
  const f = (d: Date, o: Intl.DateTimeFormatOptions) => day(d, tz, text.locale, o);
  const end = topic === WEEKEND ? r.w.weekendEnd : t ? r.w.monthEnd : r.w.weekEnd;
  const from = topic === WEEKEND ? r.w.weekendStart : r.w.now;
  const short = (d: Date) => f(d, { day: "numeric", month: "short" });
  const dates =
    topic === TONIGHT
      ? f(r.w.now, { weekday: "long", day: "numeric", month: "long", year: "numeric" })
      : `${short(from)} – ${f(new Date(end.getTime() - 1), { day: "numeric", month: "short", year: "numeric" })}`;
  const month = f(r.w.now, { month: "long", year: "numeric" });
  const h = text.heading(at);
  const shortDates = `${short(from)} – ${short(new Date(end.getTime() - 1))}`;
  const titles = text.title(at, name, shortDates);
  return {
    text, city, topic, r, name, at, t, dates, f,
    path: localHref(lang, city.slug, topic),
    heading: t ? `${t.label} ${at}` : topic === TONIGHT ? h.today : topic === WEEKEND ? h.weekend : h.week,
    titles: t ? [`${t.label} ${at} : ${month}`.replace(" : ", lang === "fr" ? " : " : ": "), `${t.label} ${at}`] : topic === TONIGHT ? titles.today : topic === WEEKEND ? titles.weekend : titles.week,
    noun: t ? t.noun : r.total === 1 ? text.events[0] : text.events[1],
    n: r.total.toLocaleString(text.locale),
  };
}

export async function localMetadata(lang: Lang, p: LocalParams): Promise<Metadata> {
  const x = await resolve(lang, p);
  const titleObj = fitTitle(...x.titles);
  const title = titleObj.absolute.replace(` | ${SITE_NAME}`, "");
  const description = clip(x.text.description({ n: x.n, noun: x.noun, at: x.at, dates: x.dates, first: x.r.events[0]?.title ?? null }), 154);
  const image = { url: ogImagePath(x.r.path), width: 1200, height: 630, alt: x.heading };
  return {
    title: titleObj,
    description,
    alternates: { canonical: x.path, languages: guideLanguages(x.city, x.topic, x.r.path) ?? undefined },
    ...(x.r.total < x.r.min ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title, description, url: x.path, type: "website", siteName: SITE_NAME, locale: x.text.locale.replace("-", "_"), images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

const PER_SECTION = 24;

export async function LocalGuide({ lang, params }: { lang: Lang; params: LocalParams }) {
  const x = await resolve(lang, params);
  const { text, city, topic, r, at, name, f } = x;
  const all = await landingCounts().catch(() => null);
  const counts = all?.get(city.slug);
  const groups = sections(r).filter((s) => s.events.length);
  const sectionTitle = (s: (typeof groups)[number]) =>
    s.id.startsWith("day-")
      ? f(s.events[0].startsAt < r.w.weekendStart ? r.w.weekendStart : s.events[0].startsAt, { weekday: "long", day: "numeric", month: "long" }).replace(/^./, (c) => c.toUpperCase())
      : text.sections[s.id as keyof typeof text.sections];
  const perVenue = new Map<string, number>();
  for (const e of r.events) {
    const v = tidyName(e.venue?.name || e.venueName || "");
    if (v) perVenue.set(v, (perVenue.get(v) ?? 0) + 1);
  }
  const busiest = [...perVenue].filter(([, k]) => k > 1).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const size = (id: string) => groups.find((s) => s.id === id)?.events.length ?? 0;
  const free = r.events.filter((e) => e.isFree).length;
  const intro = r.total
    ? [
        text.intro({ n: x.n, noun: x.noun, at, dates: x.dates, venues: perVenue.size }),
        !r.span && (size("today") || size("weekend")) ? text.starts(size("today"), size("weekend")) : "",
        free && topic !== "free" ? text.free(free) : "",
        busiest.length ? `${text.busiest}${lang === "fr" ? " " : ""}: ${busiest.map(([v, k]) => `${v} (${k})`).join(", ")}.` : "",
      ].filter(Boolean).join(" ")
    : text.empty;
  const enough = (slug: string | null) => landingCount(counts, slug) >= INDEX_MIN_ITEMS;
  const pills = [null, TONIGHT, WEEKEND, ...TOPICS.map((t) => t.slug)].filter((s) => s === topic || s === null || enough(s));
  const pillName = (s: string | null) => (s === null ? text.week : s === TONIGHT ? text.todayShort : s === WEEKEND ? text.weekendShort : text.topics[s].label);
  const near = (await neighbourCities(city, 24).catch(() => []))
    .filter((c) => cityLang(c) === lang && landingCount(all?.get(c.slug), topic) >= INDEX_MIN_ITEMS)
    .slice(0, 8);
  const url = absUrl(x.path);
  const crumbs: [string, string][] = [
    [text.hub, localHref(lang)],
    [name, localHref(lang, city.slug)],
    ...(topic ? [[pillName(topic), x.path] as [string, string]] : []),
  ];
  const credit = readCredit(city.imageCredit);
  const photo = city.imageUrl && credit ? city.imageUrl : "";
  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      { "@type": "CollectionPage", "@id": url + "#webpage", url, name: x.heading, inLanguage: lang, isPartOf: { "@id": siteUrl() + "/#website" }, breadcrumb: { "@id": url + "#breadcrumb" }, mainEntity: { "@id": url + "#list" } },
      {
        "@type": "ItemList",
        "@id": url + "#list",
        numberOfItems: Math.min(r.events.length, 50),
        itemListElement: r.events.slice(0, 50).map((e, i) => ({ "@type": "ListItem", position: i + 1, url: absUrl(`/events/${e.slug}`), name: e.title })),
      },
      { ...breadcrumbJsonLd(crumbs), "@id": url + "#breadcrumb" },
    ],
  };
  return (
    <div className="ttd-local" lang={lang}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <nav className="ttd-crumbs" aria-label={text.breadcrumb}>
        <ol>
          <li><Link href="/">{text.home}</Link></li>
          {crumbs.map(([label, path], i) => (
            <li key={path}>{i === crumbs.length - 1 ? <span aria-current="page">{label}</span> : <Link href={path}>{label}</Link>}</li>
          ))}
        </ol>
      </nav>
      <div className="ttd-overview">
        <figure className="ttd-hero">
          <RemoteImg className="ttd-hero__img" src={photo || cityCoverPath(city.slug)} alt={photo ? name : ""} fill sizes="(max-width: 1180px) 100vw, 1180px" preload />
          <CoverCredit ai={!photo} credit={credit} />
        </figure>
        <header className="ttd-head">
          <p className="ttd-kicker">{name} · {x.dates}</p>
          <h1>{x.heading}</h1>
          <p className="ttd-intro">{intro}</p>
          <p><Link href={r.path} hrefLang="en">{text.english}</Link></p>
        </header>
      </div>
      <nav aria-label={text.topicsNav} className="ttd-pills">
        {pills.map((s) => (
          <Link key={s ?? "week"} href={localHref(lang, city.slug, s)} aria-current={s === topic ? "page" : undefined}>
            {pillName(s)}{counts ? ` · ${landingCount(counts, s)}` : ""}
          </Link>
        ))}
      </nav>
      <JoinCard text={text.join} />
      {groups.map((s) => (
        <section key={s.id} className="ttd-section" aria-labelledby={`ttd-${s.id}`}>
          <h2 id={`ttd-${s.id}`}>{sectionTitle(s)} <span className="ttd-count">{s.events.length}</span></h2>
          <ul className="ttd-grid">
            {s.events.slice(0, PER_SECTION).map((e) => (
              <li key={e.slug}>
                <EventCard
                  locale={text.locale}
                  dayOnly={timeNotGiven(e) ? text.noTime : text.allDay}
                  event={{
                    href: `/events/${e.slug}`, title: e.title, allDay: isAllDay(e), timeNotGiven: timeNotGiven(e), startsAt: e.startsAt.toISOString(),
                    timezone: e.timezone || city.timezone, imageUrl: e.imageUrl || null, category: e.category, venue: e.venue?.name || e.venueName || null,
                  }}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="ttd-links">
        <Card pad>
          <CardTitle>{text.more(at)}</CardTitle>
          <ul className="ttd-linklist">
            {pills.filter((s) => s !== topic).map((s) => {
              const h = text.heading(at);
              return (
                <li key={s ?? "week"}>
                  <Link href={localHref(lang, city.slug, s)}>{s === null ? h.week : s === TONIGHT ? h.today : s === WEEKEND ? h.weekend : `${text.topics[s].label} ${at}`}</Link>
                </li>
              );
            })}
            <li><Link href={`/cities/${city.slug}`}>{text.all(at)}</Link></li>
            <li>{text.addEventText} <Link href="/events/new">{text.addEvent}</Link></li>
          </ul>
        </Card>
        {near.length ? (
          <Card pad>
            <CardTitle>{text.nearby}</CardTitle>
            <ul className="ttd-linklist">
              {near.map((c) => <li key={c.slug}><Link href={localHref(lang, c.slug, topic)}>{localName(lang, c.name)}</Link></li>)}
            </ul>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

const hubCities = async (lang: Lang) =>
  [...((await landingCounts().catch(() => null))?.values() ?? [])].filter((c) => cityLang(c) === lang && c.week >= INDEX_MIN_ITEMS).sort((a, b) => b.week - a.week);

export async function hubMetadata(lang: Lang): Promise<Metadata> {
  const text = TEXT[lang];
  const has = (await hubCities(lang)).length > 0;
  return {
    title: fitTitle(text.hubTitle),
    description: text.hubDescription,
    alternates: { canonical: text.base },
    ...(has ? {} : { robots: { index: false, follow: true } }),
    openGraph: { title: text.hubTitle, description: text.hubDescription, url: text.base, type: "website", siteName: SITE_NAME, locale: text.locale.replace("-", "_") },
  };
}

export async function LocalHub({ lang }: { lang: Lang }) {
  const text = TEXT[lang];
  const cities = await hubCities(lang);
  return (
    <div className="ttd-local" lang={lang}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd({ "@context": "https://schema.org", ...breadcrumbJsonLd([[text.hub, text.base]]) }) }} />
      <header className="ttd-head ttd-banner">
        <div className="ttd-banner__copy">
          <h1>{text.hub}</h1>
          <p className="ttd-intro">{cities.length ? text.hubIntro : text.empty}</p>
          <p><Link href="/things-to-do" hrefLang="en">{text.english}</Link></p>
        </div>
        <HeadArt name="city" priority />
      </header>
      <JoinCard text={text.join} />
      <ul className="ttd-cities">
        {cities.slice(0, 24).map((c, i) => (
          <li key={c.slug}>
            <Card>
              <span className="pk-sky"><SkylineArt seed={c.slug} tone={i} /></span>
              <div className="ttd-city">
                <h2><Link href={localHref(lang, c.slug)}>{localName(lang, c.name)}</Link></h2>
                <p className="ttd-muted">{c.week.toLocaleString(text.locale)} {text.events[1]} · {text.week}</p>
                <p className="ttd-topiclinks">
                  {[TONIGHT, WEEKEND].filter((s) => landingCount(c, s) >= INDEX_MIN_ITEMS).map((s) => (
                    <Link key={s} href={localHref(lang, c.slug, s)}>{s === TONIGHT ? text.todayShort : text.weekendShort}</Link>
                  ))}
                </p>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {cities.length > 24 ? (
        <p className="ttd-topiclinks ttd-directory">
          {cities.slice(24).map((c) => <Link key={c.slug} href={localHref(lang, c.slug)}>{localName(lang, c.name)} · {c.week}</Link>)}
        </p>
      ) : null}
    </div>
  );
}
