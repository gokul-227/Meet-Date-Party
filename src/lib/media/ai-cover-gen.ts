// Generates the AI cover library with Cloudflare Workers AI (flux-1-schnell, free daily allowance, commercial use
// allowed) and stores 960x600 WebP files in B2 under ai-covers/<key>.webp plus an AiCover row each. Fills missing
// slots round-robin (every category and city gets one image before any gets a second) and stops at the budget or
// at the first quota / rate error, so the worker can call it once a day until the library is complete.
// Prompts: cinematic, warm, rose/amber brand palette; no text, logos, trademarks, celebrities or identifiable faces.
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import sharp from "sharp";
import { db } from "@/lib/db";
import { aiFailures } from "@/lib/slack-ops";
import { CITY_COVER_SLOTS, COVER_CATEGORIES, COVER_SLOTS, type CoverCategory } from "./covers";

export const AI_MODEL = "@cf/black-forest-labs/flux-1-schnell";

const STYLE =
  "cinematic editorial photograph, modern and warm, soft rose and amber colour grading, shallow depth of field, natural light, " +
  "high detail, no text, no letters, no logos, no signage, no shop signs, no brand names, no watermark, people only as distant silhouettes or seen from behind, no identifiable faces";

const SCENES: Record<CoverCategory, string[]> = {
  concerts: ["crowd silhouettes in front of a glowing concert stage with warm spotlights and haze", "close-up of a guitarist's hands on a vintage electric guitar under pink stage light", "intimate jazz club stage with a double bass and a saxophone on stands", "open-air summer concert at sunset, hands raised, confetti in the air", "grand piano on an empty concert hall stage lit by a single warm spotlight", "drum kit on a small club stage with rose coloured lights"],
  nightlife: ["out-of-focus bokeh of warm pink and amber city lights at night reflected on wet pavement", "rooftop bar at blue hour with string lights and city skyline", "friends toasting cocktails at a dimly lit lounge, faces out of frame", "motion-blurred light trails of a city at night seen from a bridge", "dance floor seen from above with colourful light beams", "glowing cocktail glasses on a marble bar counter at night"],
  comedy: ["empty comedy club stage with a microphone stand and brick wall under a spotlight", "audience silhouettes laughing in a small cabaret theatre", "vintage microphone on stage with warm bokeh lights", "red velvet curtain and spotlight on a small stage", "cosy basement comedy venue with candlelit tables", "stand-up stage with a bar stool and a glass of water"],
  theatre: ["ornate theatre auditorium with red velvet seats and golden balconies", "ballet dancer silhouette leaping on stage in rose light", "stage curtains opening with dramatic light beams", "contemporary dance performance with flowing fabric and haze", "opera house interior chandelier glowing", "backstage dressing table with mirror lights and costumes"],
  festivals: ["summer music festival field at golden hour with flags and crowds", "colourful street festival with lanterns and bunting", "festival ferris wheel lit up at dusk", "people dancing in a field with colourful smoke at sunset", "outdoor festival food stalls with warm string lights", "lantern festival with floating paper lanterns over a river"],
  "food-drink": ["shared table with colourful small plates, wine glasses and candles", "chef plating food in an open kitchen with warm light", "wine tasting with glasses of red and rosé on a wooden barrel", "street food stall with steam rising at night", "craft beer taps and glasses in a cosy brewpub", "brunch spread with coffee, pastries and fresh fruit"],
  art: ["contemporary art gallery with large colourful canvases and visitors seen from behind", "artist's studio with paint brushes and palettes in afternoon light", "sculpture in a minimalist white gallery space", "abstract colourful paint splashes on a large canvas, close-up", "abstract light installation in a dark room in pink and violet", "pottery wheel with clay hands in motion"],
  film: ["vintage cinema auditorium with red seats and a glowing screen", "open-air cinema in a park at dusk with a big screen", "film projector beam through the dark with dust particles", "popcorn and tickets on a cinema seat", "rows of empty red velvet cinema seats lit by the glow of the screen", "film reels and a clapperboard on a wooden table"],
  sports: ["football stadium at night with floodlights and green pitch", "runners at a city marathon at sunrise seen from behind", "basketball court at golden hour with a ball on the hardwood", "tennis court with racket and balls in warm light", "cyclists on a scenic road at dawn", "yoga class outdoors in a park at sunrise"],
  workshops: ["hands shaping clay at a pottery workshop", "cooking class with fresh ingredients on a wooden table", "painting workshop easels in a bright studio", "people at a craft table making flower arrangements, faces out of frame", "laptops and notebooks at a creative workshop table", "calligraphy brush and ink on paper"],
  family: ["family picnic blanket in a sunny park with kites", "children's hands painting with colourful paints", "carousel at a fair in warm light", "family walking along a beach at sunset seen from behind", "puppet theatre stage with colourful puppets", "science museum interactive exhibit glowing"],
  tech: ["modern tech meetup space with a presenter silhouette and big screen", "laptops and coffee on a coworking table with soft light", "hackathon room at night with glowing screens", "conference stage with rose coloured lighting and audience silhouettes", "circuit board macro with warm bokeh", "people networking at a startup event, faces out of frame"],
  community: ["friends sitting around a long outdoor table under string lights", "volunteers planting a community garden, faces out of frame", "board game night with dice and cards on a wooden table", "picnic in a city park on a sunny afternoon", "book club with cups of tea and open books", "group walking tour on a cobblestone street seen from behind"],
  lgbtq: ["rainbow flags waving at a pride parade in sunshine", "colourful confetti and rainbow streamers in the air", "rainbow coloured cocktails on a bar counter with soft bokeh", "two hands with rainbow bracelets holding each other", "pride street party with balloons and flags", "rainbow coloured light reflections on a dance floor"],
  singles: ["two cocktails on a candlelit table for two", "couple silhouettes on a rooftop at sunset", "speed dating tables with candles in a stylish bar", "two coffee cups on a cafe table by the window", "warm bokeh lights of a romantic evening street", "people mingling at a stylish party, faces out of frame"],
  parks: ["city park with lush trees and a lake at golden hour", "botanical garden greenhouse full of plants", "park bench under cherry blossoms", "people relaxing on grass in a sunny city park seen from afar", "autumn park path with golden leaves", "riverside park at sunset with a footbridge"],
  museums: ["grand museum hall with classical sculptures and skylight", "visitor silhouettes looking at paintings in a museum gallery", "natural history museum with a dinosaur skeleton", "modern museum architecture with spiral staircase", "ancient artefacts in glass cases with warm light", "museum corridor with arched ceilings and paintings"],
  bars: ["cosy wooden pub interior with warm lamps and beer taps", "cocktail bar counter with bottles backlit in amber", "bartender pouring a cocktail, face out of frame", "wine bar with shelves of bottles and candlelight", "terrace bar on a summer evening with string lights", "speakeasy bar with velvet booths and dim lights"],
  cafes: ["cosy cafe interior with plants, wooden tables and morning light", "latte art in a ceramic cup on a marble table", "sidewalk cafe tables on a European street in the morning", "barista pouring milk into espresso, face out of frame", "bakery counter with fresh croissants", "window seat in a cafe with rain outside"],
  clubs: ["nightclub dance floor with lasers and haze", "DJ decks with hands on the mixer under rose lights", "warehouse rave with strobe lights and crowd silhouettes", "club lights reflecting on a disco ball", "underground club with red lights and smoke", "crowd silhouettes with raised hands under purple light beams"],
  markets: ["open-air farmers market with fruit and vegetable stalls", "close-up of mulled wine mugs and gingerbread with warm fairy light bokeh", "flea market with vintage objects and crates of records", "night market with lanterns and food stalls", "flower market with buckets of colourful flowers", "covered market hall with cheese and bread stalls"],
  outings: ["friends walking along a waterfront promenade at sunset seen from behind", "group of friends on a city bike tour, faces out of frame", "boat trip on a river through a city at golden hour", "friends hiking on a hill overlooking a city", "picnic by a lake with friends seen from behind", "evening stroll through an old town with warm street lamps"],
  dating: ["candlelit dinner table for two with wine glasses", "two people's hands holding coffee cups at a cafe", "couple silhouettes watching the sunset over a city", "two cocktails clinking at a rooftop bar", "romantic evening street with fairy lights", "two bicycles parked by a flower-filled cafe"],
  restaurants: ["elegant restaurant interior with warm pendant lights and set tables", "chef's hands plating a colourful dish", "pasta dish on a rustic table with wine", "candlelit bistro table with wine and bread, close-up", "sushi platter on a dark slate", "outdoor restaurant terrace on a summer evening"],
  coworking: ["bright coworking space with plants and long desks", "laptop and coffee by a large window overlooking a city", "meeting room with glass walls and warm light", "cosy lounge corner in a coworking space", "standing desks in an industrial loft office", "notebook, pen and coffee on a wooden desk"],
  city: ["city skyline at blue hour with lights coming on", "cobblestone lane at dusk with warm lamp light, no shops", "city rooftops at sunset", "river through a city at night with reflections", "busy city square in the evening seen from above", "tram on a city street at golden hour"],
};
const VARIANTS = ["", ", wide angle", ", golden hour", ", blue hour", ", night time", ", overhead view", ", close-up detail"];

export function categoryPrompt(cat: CoverCategory, slot: number): string {
  const scenes = SCENES[cat];
  return `${scenes[slot % scenes.length]}${VARIANTS[Math.floor(slot / scenes.length) % VARIANTS.length]}. ${STYLE}`;
}
export function cityPrompt(cityName: string, country: string, slot: number): string {
  const v = ["evening street life with warm lights and cafes", "rooftops at sunset", "riverside or waterfront at blue hour", "lively neighbourhood square at dusk"][slot % 4];
  return `Stylised painterly illustration evoking the atmosphere of ${cityName}, ${country}: ${v}. Artistic, not a photograph, no recognisable landmarks, soft rose and amber palette, no text, no logos, people only as small silhouettes`;
}
const label = (cat: string) => cat.replace(/-/g, " ").replace("food drink", "food and drink");

/** Cities that get their own illustrations: starter-community cities plus things-to-do footer cities. */
export const COVER_CITIES = [
  "berlin-de", "barcelona-es", "helsinki-fi", "madrid-es", "paris-fr", "london-gb", "lisbon-pt", "amsterdam-nl", "munich-de",
  "hamburg-de", "rome-it", "copenhagen-dk", "dublin-ie", "stockholm-se", "vienna-at", "prague-cz", "warsaw-pl", "nantes-fr",
  "new-york-city-us", "los-angeles-us", "san-francisco-us", "chicago-us", "miami-us", "las-vegas-us", "boston-us", "toronto-ca",
];

type Job = { key: string; category: string; citySlug?: string; slot: number; prompt: string; alt: string };

export async function plannedJobs(): Promise<Job[]> {
  const done = new Set((await db.aiCover.findMany({ select: { key: true } })).map((r) => r.key));
  const cities = await db.city.findMany({ where: { slug: { in: COVER_CITIES } }, select: { slug: true, name: true, country: { select: { name: true } } } });
  const jobs: Job[] = [];
  for (let slot = 0; slot < COVER_SLOTS; slot++) {
    for (const cat of COVER_CATEGORIES) {
      const key = `${cat}/${slot}`;
      if (!done.has(key)) jobs.push({ key, category: cat, slot, prompt: categoryPrompt(cat, slot), alt: `Illustration: ${label(cat)}` });
    }
    if (slot < CITY_COVER_SLOTS)
      for (const c of cities) {
        const key = `city/${c.slug}/${slot}`;
        if (!done.has(key)) jobs.push({ key, category: "city", citySlug: c.slug, slot, prompt: cityPrompt(c.name, c.country.name, slot), alt: `Illustration: the atmosphere of ${c.name}` });
      }
  }
  return jobs;
}

export class QuotaError extends Error {}

async function generate(prompt: string): Promise<Buffer> {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID, token = process.env.CLOUDFLARE_AI_API_TOKEN;
  if (!account || !token) throw new QuotaError("CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_AI_API_TOKEN not set");
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/ai/run/${AI_MODEL}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt, steps: 6 }),
    signal: AbortSignal.timeout(90_000),
  });
  const body = (await res.json().catch(() => null)) as { result?: { image?: string }; errors?: { code?: number; message?: string }[] } | null;
  if (res.status === 429 || res.status === 402 || body?.errors?.some((e) => /quota|allocation|neuron|limit|capacity/i.test(e.message ?? "")))
    throw new QuotaError(body?.errors?.[0]?.message ?? `HTTP ${res.status}`);
  if (!res.ok || !body?.result?.image) throw new Error(body?.errors?.[0]?.message ?? `Workers AI HTTP ${res.status}`);
  return Buffer.from(body.result.image, "base64");
}

/** 1024x1024 JPEG → centre 16:10 crop → 960x600 WebP. */
export const toWebp = (jpeg: Buffer) =>
  sharp(jpeg).extract({ left: 0, top: 192, width: 1024, height: 640 }).resize(960, 600).webp({ quality: 74, effort: 5 }).toBuffer();

export async function fillAiCovers(opts: { budget: number; log?: (s: string) => void; pauseMs?: number }) {
  const log = opts.log ?? console.log;
  const bucket = process.env.S3_BUCKET;
  if (!bucket) throw new Error("S3_BUCKET not set");
  const s3 = new S3Client({ region: process.env.S3_REGION ?? "us-east-1", endpoint: process.env.S3_ENDPOINT, forcePathStyle: true });
  // Count what was already made in the last 24 h (worker restarts) so one day never exceeds the budget.
  const recent = await db.aiCover.count({ where: { createdAt: { gt: new Date(Date.now() - 24 * 3_600_000) } } });
  const jobs = (await plannedJobs()).slice(0, Math.max(0, opts.budget - recent));
  let made = 0, failed = 0, stopped = "";
  for (const j of jobs) {
    try {
      const webp = await toWebp(await generate(j.prompt));
      await s3.send(new PutObjectCommand({ Bucket: bucket, Key: `ai-covers/${j.key}.webp`, Body: webp, ContentType: "image/webp", CacheControl: "public, max-age=31536000, immutable", ServerSideEncryption: "AES256" }));
      await db.aiCover.upsert({ where: { key: j.key }, create: { ...j, model: AI_MODEL, bytes: webp.length }, update: { prompt: j.prompt, alt: j.alt, bytes: webp.length } });
      made++;
      if (made % 10 === 0) log(`ai-covers: ${made} made`);
    } catch (e) {
      if (e instanceof QuotaError) {
        stopped = e.message;
        break;
      }
      failed++;
      log(`ai-covers: ${j.key} failed: ${(e as Error).message}`);
      if (failed >= 5) {
        stopped = "too many failures";
        break;
      }
    }
    await new Promise((r) => setTimeout(r, opts.pauseMs ?? 1500));
  }
  const remaining = (await plannedJobs()).length;
  log(`ai-covers: made ${made}, failed ${failed}, remaining ${remaining}${stopped ? `, stopped: ${stopped}` : ""}`);
  if (failed || stopped) await aiFailures(failed, stopped);
  return { made, failed, remaining, stopped };
}
