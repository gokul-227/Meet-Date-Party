// "Things to do" landing pages (SEO): /things-to-do/<city> and /things-to-do/<city>/<topic>. This file is
// client-safe (no database): topic definitions, the popular-city list for footers and link helpers. Topics group the
// EventCategory values that src/lib/aggregation/classify.ts assigns; two topics (comedy, family) also match on words
// in the title because the classifier has no category of their own. Data loaders: src/lib/things-to-do-server.ts.
import type { EventCategory } from "@/lib/discovery/taxonomy";

export type Topic = {
  slug: string;
  /** Heading form: "Concerts in Berlin". */
  label: string;
  /** Lower-case plural for running text: "12 concerts". */
  noun: string;
  /** Categories that count; null = any category. */
  categories: EventCategory[] | null;
  /** When set, the title must also contain one of these words (case-insensitive). */
  titleWords?: string[];
  /** Only free events (isFree). */
  free?: boolean;
};

export const TOPICS: Topic[] = [
  { slug: "concerts", label: "Concerts", noun: "concerts and gigs", categories: ["concert", "festival"] },
  { slug: "nightlife", label: "Nightlife", noun: "parties and club nights", categories: ["nightlife", "techno", "dj-night"] },
  {
    slug: "comedy",
    label: "Comedy",
    noun: "comedy shows",
    categories: ["theatre"],
    titleWords: ["comedy", "comedi", "comédie", "comedia", "stand-up", "standup", "stand up", "humour", "humor", "kabarett", "impro"],
  },
  { slug: "theatre", label: "Theatre and dance", noun: "theatre, dance and performances", categories: ["theatre"] },
  { slug: "festivals", label: "Festivals", noun: "festivals and fairs", categories: ["cultural-festival", "festival"] },
  { slug: "food-drink", label: "Food and drink", noun: "food and drink events", categories: ["food-drink"] },
  { slug: "art", label: "Art and exhibitions", noun: "exhibitions and art events", categories: ["art"] },
  { slug: "film", label: "Film", noun: "film screenings", categories: ["film"] },
  { slug: "sports", label: "Sports", noun: "sports events", categories: ["sports"] },
  { slug: "workshops", label: "Workshops and classes", noun: "workshops and classes", categories: ["workshop"] },
  {
    slug: "family",
    label: "Family and kids",
    noun: "family and kids events",
    categories: null,
    titleWords: ["family", "families", "kids", "children", "enfant", "famille", "familia", "familie", "kinder", "niños", "infantil", "lapsi", "lasten", "bambini"],
  },
  {
    slug: "tech",
    label: "Tech and startups",
    noun: "tech, startup and networking events",
    categories: ["developer", "ai", "startup", "hackathon", "conference", "networking", "business"],
  },
  { slug: "community", label: "Community and social", noun: "community and social events", categories: ["community", "social", "travel"] },
  { slug: "lgbtq", label: "LGBTQ+", noun: "LGBTQ+ events", categories: ["lgbtq"] },
  { slug: "singles", label: "Singles and speed dating", noun: "singles events", categories: ["singles", "speed-dating"] },
  { slug: "free", label: "Free events", noun: "free events", categories: null, free: true },
];

/** Pseudo-topic: everything starting today in the city's time zone. */
export const TONIGHT = "tonight";
/** Pseudo-topic: the coming (or current) Saturday and Sunday, local time. Refreshed every day (weekly roundup). */
export const WEEKEND = "this-weekend";
export const isPseudoTopic = (slug: string | null | undefined) => slug === TONIGHT || slug === WEEKEND;

export const topicBySlug = (slug: string) => TOPICS.find((t) => t.slug === slug) ?? null;

/** The landing topic an event of this category belongs to (title-filtered topics excluded). */
export const topicForCategory = (category: string) =>
  TOPICS.find((t) => !t.titleWords && !t.free && t.categories?.includes(category as EventCategory)) ?? null;

/** A page is indexed (and listed in the sitemap) only with at least this many upcoming items. */
export const MIN_ITEMS = 3;
/** City and topic pages with fewer upcoming items stay reachable but are noindex,follow and left out of sitemaps. */
export const INDEX_MIN_ITEMS = 5;
/** Topic × timeframe hubs ("Concerts in Berlin this weekend") are narrower, so they need at least this many. */
export const HUB_MIN_ITEMS = 5;

/** Cities with the most upcoming events, for footers. Slugs must be canonical City.slug values. */
export const POPULAR_CITIES: [slug: string, name: string][] = [
  ["berlin-de", "Berlin"],
  ["barcelona-es", "Barcelona"],
  ["paris-fr", "Paris"],
  ["london-gb", "London"],
  ["madrid-es", "Madrid"],
  ["helsinki-fi", "Helsinki"],
  ["new-york-city-us", "New York"],
  ["los-angeles-us", "Los Angeles"],
  ["toronto-ca", "Toronto"],
  ["lisbon-pt", "Lisbon"],
  ["amsterdam-nl", "Amsterdam"],
  ["chicago-us", "Chicago"],
];

export const thingsToDoHref = (citySlug: string, topic?: string | null, when?: string | null) =>
  `/things-to-do/${citySlug}${topic ? `/${topic}` : ""}${topic && when ? `/${when}` : ""}`;

/** "this weekend" / "today": the phrase a timeframe adds to a heading. */
export const whenPhrase = (when: string) => (when === WEEKEND ? "this weekend" : "today");
