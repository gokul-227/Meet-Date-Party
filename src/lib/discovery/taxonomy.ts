// Canonical taxonomies (admin can disable/relabel via the Category table; these are the defaults and validation set).
export const EVENT_CATEGORIES = [
  ["techno", "Techno & electronic"],
  ["dj-night", "DJ nights"],
  ["nightlife", "Nightlife & clubbing"],
  ["concert", "Concerts & live music"],
  ["festival", "Music festivals"],
  ["cultural-festival", "Cultural festivals"],
  ["food-drink", "Food & drink"],
  ["art", "Art & exhibitions"],
  ["sports", "Sports"],
  ["startup", "Startups & founders"],
  ["ai", "AI & machine learning"],
  ["developer", "Developer & tech"],
  ["hackathon", "Hackathons"],
  ["networking", "Networking"],
  ["business", "Business & conferences"],
  ["corporate", "Corporate gatherings"],
  ["workshop", "Workshops & classes"],
  ["singles", "Singles events"],
  ["speed-dating", "Speed dating"],
  ["social", "Social gatherings"],
  ["social-dinner", "Social dinners"],
  ["private-party", "Private parties"],
  ["community", "Community & public meetings"],
  ["travel", "Travel meetups"],
  ["conference", "Conferences"],
  ["college", "College & school events"],
  ["lgbtq", "LGBTQ+"],
  ["theatre", "Theatre & performing arts"],
  ["film", "Film & cinema"],
  ["family", "Family & kids"],
  ["adult", "Adult (18+)"],
  ["other", "Other"],
] as const;
export type EventCategory = (typeof EVENT_CATEGORIES)[number][0];
export const EVENT_CATEGORY_SLUGS = EVENT_CATEGORIES.map(([s]) => s) as [EventCategory, ...EventCategory[]];
export const NIGHTLIFE_CATEGORIES: EventCategory[] = ["techno", "dj-night", "nightlife"];
export function qualifiesForNightlife(category: string, startsAt: Date, timeZone: string, venueCategory?: string | null): boolean {
  if (category === "family") return false;
  if ((NIGHTLIFE_VENUE_CATEGORIES as readonly string[]).includes(venueCategory ?? "")) return true;
  if (NIGHTLIFE_CATEGORIES.includes(category as EventCategory)) return true;
  if (category !== "concert" && category !== "festival") return false;
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone }).format(startsAt));
  return hour >= 19;
}
export const PROFESSIONAL_CATEGORIES: EventCategory[] = ["startup", "ai", "developer", "hackathon", "networking", "business", "corporate"];
/** Event categories that are always age-gated (isAdult = true). */
export const ADULT_EVENT_CATEGORIES: EventCategory[] = ["adult"];

export const VENUE_CATEGORIES = [
  ["RESTAURANT", "Restaurants"],
  ["BAR", "Bars"],
  ["PUB", "Pubs"],
  ["NIGHTCLUB", "Nightclubs"],
  ["LOUNGE", "Lounges"],
  ["ROOFTOP_BAR", "Rooftop bars"],
  ["BEACH_CLUB", "Beach clubs"],
  ["STRIP_CLUB", "Strip clubs (18+)"],
  ["ADULT_VENUE", "Adult entertainment (18+)"],
  ["MUSIC_VENUE", "Music venues"],
  ["CONCERT_HALL", "Concert halls"],
  ["CAFE", "Cafés"],
  ["COWORKING", "Coworking spaces"],
  ["STARTUP_HUB", "Startup hubs"],
  ["HOTEL", "Hotels"],
  ["EVENT_SPACE", "Event spaces"],
  ["OTHER", "Other"],
] as const;
export const ADULT_VENUE_CATEGORIES = ["STRIP_CLUB", "ADULT_VENUE"] as const;
export const NIGHTLIFE_VENUE_CATEGORIES = ["NIGHTCLUB", "BAR", "LOUNGE", "ROOFTOP_BAR", "BEACH_CLUB", "MUSIC_VENUE", "PUB"] as const;

export const MUSIC_GENRES = [
  "techno", "house", "tech-house", "minimal", "trance", "drum-and-bass", "dubstep", "disco", "hip-hop", "r-and-b",
  "pop", "rock", "indie", "metal", "jazz", "soul", "funk", "latin", "reggaeton", "afrobeats", "amapiano", "classical", "experimental", "ambient",
];

export const COMMUNITY_CATEGORIES = [
  "SOCIAL", "STARTUP", "AI", "DEVELOPER", "CORPORATE", "NIGHTLIFE", "MUSIC", "TRAVEL", "DATING", "FOOD", "SPORTS", "ARTS", "OTHER",
] as const;

export const INTENTS = [
  ["FRIENDS", "New friends"],
  ["EVENT_COMPANION", "Someone to go out with"],
  ["DATING", "Dating"],
  ["NETWORKING", "Professional networking"],
  ["TRAVEL", "Travel companions"],
] as const;

/** "drum-and-bass" -> "Drum and bass". */
export const readable = (slug: string) => slug.replace(/[-_]+/g, " ").replace(/^./, (c) => c.toUpperCase());
const INTEREST_LABELS = new Map<string, string>(EVENT_CATEGORIES.map(([slug, name]) => [slug, name]));
/** Readable name of an interest: the category name when it is one, otherwise the member's own words. */
export const interestLabel = (slug: string) => INTEREST_LABELS.get(slug) ?? readable(slug);
const INTENT_LABELS = new Map<string, string>(INTENTS);
export const intentLabel = (key: string) => INTENT_LABELS.get(key.toUpperCase()) ?? readable(key.toLowerCase());
