// Serves the AI cover library from the private B2 bucket (ai-covers/<key>.webp). Exact hits are immutable for a
// year (Cloudflare caches .webp at the edge); a slot that is not generated yet maps to an existing slot of the same
// category (or the generic "city" set) with a one-hour cache, so pages fill in as the worker grows the library.
// Nothing at all yet: a plain coloured SVG with a category icon. A small in-memory cache keeps B2 reads rare.
import { GetObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { db } from "@/lib/db";
import { COVER_CATEGORIES } from "@/lib/media/covers";
import { fallbackCover } from "@/lib/media/fallback-cover";

export const dynamic = "force-dynamic";

const s3 = new S3Client({ region: process.env.S3_REGION ?? "us-east-1", endpoint: process.env.S3_ENDPOINT, forcePathStyle: true });

let index: { at: number; keys: Set<string>; byGroup: Map<string, string[]> } | null = null;
async function loadIndex() {
  if (index && Date.now() - index.at < 10 * 60_000) return index;
  const rows = await db.aiCover.findMany({ select: { key: true }, orderBy: { slot: "asc" } }).catch(() => []);
  const byGroup = new Map<string, string[]>();
  for (const { key } of rows) {
    const g = key.slice(0, key.lastIndexOf("/"));
    byGroup.set(g, [...(byGroup.get(g) ?? []), key]);
  }
  index = { at: Date.now(), keys: new Set(rows.map((r) => r.key)), byGroup };
  return index;
}

const bytes = new Map<string, Buffer>();
let cached = 0;
const MAX_CACHE = 48 * 1024 * 1024;

async function read(key: string): Promise<Buffer | null> {
  const hit = bytes.get(key);
  if (hit) return hit;
  if (!process.env.S3_BUCKET) return null;
  try {
    const out = await s3.send(new GetObjectCommand({ Bucket: process.env.S3_BUCKET, Key: `ai-covers/${key}.webp` }));
    const buf = Buffer.from(await out.Body!.transformToByteArray());
    if (cached + buf.length > MAX_CACHE) {
      bytes.clear();
      cached = 0;
    }
    bytes.set(key, buf);
    cached += buf.length;
    return buf;
  } catch {
    return null;
  }
}

const SVG_HEADERS = { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=86400, s-maxage=86400", "X-Content-Type-Options": "nosniff" };

export async function GET(req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  const parts = (await ctx.params).key.map((p) => decodeURIComponent(p));
  const last = parts.at(-1) ?? "";
  const m = /^(\d{1,3})\.webp$/.exec(last);
  const group = parts.slice(0, -1).join("/");
  const valid =
    m && ((parts.length === 2 && (COVER_CATEGORIES as readonly string[]).includes(parts[0])) || (parts.length === 3 && parts[0] === "city" && /^[a-z0-9-]{1,120}$/.test(parts[1])));
  if (!valid) return new Response("Not found", { status: 404 });
  const slot = Number(m![1]);
  const want = `${group}/${slot}`;
  const params = new URL(req.url).searchParams;
  // Event stand-ins are always the drawn artwork (no people, no places), never a library image.
  if (params.has("art")) return new Response(fallbackCover(want, params.has("wide"), true), { headers: SVG_HEADERS });
  const idx = await loadIndex();
  let key: string | null = idx.keys.has(want) ? want : null;
  if (!key) {
    const pool = idx.byGroup.get(group)?.length ? idx.byGroup.get(group)! : (parts[0] === "city" ? idx.byGroup.get("city") : undefined) ?? [];
    key = pool.length ? pool[slot % pool.length] : null;
  }
  const buf = key ? await read(key) : null;
  if (!buf) {
    return new Response(fallbackCover(want, params.has("wide")), { headers: { ...SVG_HEADERS, "Cache-Control": "public, max-age=600, s-maxage=600" } });
  }
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "image/webp",
      "Content-Length": String(buf.length),
      "Cache-Control": key === want ? "public, max-age=31536000, s-maxage=31536000, immutable" : "public, max-age=3600, s-maxage=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
