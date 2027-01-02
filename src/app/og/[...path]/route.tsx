// Dynamic Open Graph / Twitter card images (1200x630, next/og) for public pages. Texts and rules: src/lib/og-cards.ts.
//   /og/event/<slug>  /og/community/<slug>  /og/city/<slug>  /og/outing/<id>  /og/venue/<slug>  /og/organizer/<slug>  /og/artist/<slug>
//   /og/landing/<city>[/<topic>[/<when>]]   "things to do" pages
//   /og/ideas[/<city>]  /og/page/<listing>  /og/join  anything else: the site card
// next/og ships one font weight; a text stroke makes the headline bold.
// Own design and own drawings: no photo, no name of a member, no outside asset.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, readdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { FriendsOutArt, SkylineArt, TOPIC_COLORS, TopicArt } from "@/components/artwork/scenes";
import { GENERIC, ogCard, type Card } from "@/lib/og-cards";
import { SITE_NAME, siteUrl } from "@/lib/seo";
import { svgDataUri } from "@/lib/svg-string";
import { BRAND as BRAND_COLORS } from "@/lib/brand-colors";

export const dynamic = "force-dynamic";

const PANEL = 452;
// Share cards use the solid deep accent (no gradients); the drawn panel stays so links still carry a picture.
// The deep shade rather than the button pink: the card's small white lines need 4.5:1 on it (7.7:1).
const BRAND = BRAND_COLORS.deep;
function look(art: Card["art"]): { colors: [string, string]; src: string; width: number; height: number } {
  if (art.type === "topic")
    return { colors: TOPIC_COLORS[art.topic] ?? TOPIC_COLORS.OTHER, src: svgDataUri(<TopicArt topic={art.topic} bare />, 450, 400), width: 450, height: 400 };
  if (art.type === "skyline") return { colors: [BRAND_COLORS.deep, "#5b21b6"], src: svgDataUri(<SkylineArt seed={art.seed} />, 1344, 630), width: 1344, height: 630 }; // 320:150, cut to the panel
  return { colors: [BRAND_COLORS.deep, "#be185d"], src: svgDataUri(<FriendsOutArt />, 468, 324), width: 468, height: 324 };
}
const clipped = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);
// The product logo (owner's artwork, public/brand), read once; a card still renders if the file is missing.
let logoUri: string | null | undefined;
function logo(): string | null {
  if (logoUri === undefined) {
    try {
      logoUri = "data:image/png;base64," + readFileSync(join(process.cwd(), "public/brand/logo-light-192.png")).toString("base64");
    } catch {
      logoUri = null;
    }
  }
  return logoUri;
}

// Drawn cards are kept on disk under a hash of everything they show, so a card is drawn once until its words change.
// The folder lives inside the container: every release starts empty and can never serve an older design.
const STORE = join(tmpdir(), "mdp-share-cards");
const STORE_MAX = 3000;
let writes = 0;
async function keep(file: string, png: Buffer) {
  try {
    await mkdir(STORE, { recursive: true });
    const part = `${file}.${process.pid}.${writes++}.part`;
    await writeFile(part, png);
    await rename(part, file);
    if (writes % 200 === 0) {
      const names = await readdir(STORE);
      await Promise.all(names.slice(0, Math.max(0, names.length - STORE_MAX)).map((n) => unlink(join(STORE, n)).catch(() => {})));
    }
  } catch {
    // No disk: the card is drawn again next time.
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  let path: string[] = [];
  try {
    path = (await params).path.map(decodeURIComponent);
  } catch {
    // Malformed escape in the URL: the site card.
  }
  const c = await ogCard(path).catch(() => GENERIC);
  const headers = { "content-type": "image/png", "cache-control": `public, max-age=${Math.min(c.ttl, 3600)}, s-maxage=${c.ttl}, stale-while-revalidate=${c.ttl}` };
  const file = join(STORE, createHash("sha256").update(JSON.stringify(c)).digest("hex") + ".png");
  const kept = await readFile(file).catch(() => null);
  if (kept) return new Response(new Uint8Array(kept), { headers });
  const { src, width, height } = look(c.art);
  const title = clipped(c.title, 84);
  const image = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background: BRAND, color: "#fff", fontFamily: "sans-serif" }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 1200 - PANEL, height: 630, padding: "52px 28px 52px 60px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 28, WebkitTextStroke: "0.8px #fff" }}>
            {logo() && (
              // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into the card by Satori, not HTML
              <img src={logo()!} width={64} height={64} />
            )}
            {SITE_NAME}
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", fontSize: 28, fontWeight: 700 }}>{clipped(c.kicker, 46)}</div>
            <div style={{ display: "flex", fontSize: title.length > 56 ? 50 : title.length > 30 ? 60 : 72, fontWeight: 700, lineHeight: 1.08, letterSpacing: -1, WebkitTextStroke: "2.5px #fff" }}>{title}</div>
            {c.lines.filter(Boolean).map((l) => (
              <div key={l} style={{ display: "flex", fontSize: 32, lineHeight: 1.25 }}>
                {clipped(l, 78)}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", fontSize: 26, fontWeight: 700 }}>{new URL(siteUrl()).host}</div>
        </div>
        <div style={{ display: "flex", position: "relative", width: PANEL, height: 630, alignItems: "center", justifyContent: "center", overflow: c.art.type === "skyline" ? "hidden" : "visible" }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into the card by Satori, not HTML */}
          <img src={src} width={width} height={height} style={c.art.type === "skyline" ? { flexShrink: 0 } : c.date ? { marginTop: 150, transform: "scale(0.86)" } : {}} />
          {c.date && (
            <div style={{ position: "absolute", top: 52, right: 60, display: "flex", flexDirection: "column", alignItems: "center", width: 190, borderRadius: 24, overflow: "hidden", background: "#fff", color: "#111827", boxShadow: "0 10px 30px rgba(0,0,0,0.3)" }}>
              <div style={{ display: "flex", justifyContent: "center", width: 190, padding: "8px 0", background: BRAND_COLORS.fill, color: "#fff", fontSize: 28, fontWeight: 800 }}>{c.date.month}</div>
              <div style={{ display: "flex", fontSize: 88, fontWeight: 700, lineHeight: 1.1, WebkitTextStroke: "3px #111827" }}>{c.date.day}</div>
              <div style={{ display: "flex", fontSize: 24, fontWeight: 700, paddingBottom: 14, color: "#374151" }}>{c.date.weekday}</div>
            </div>
          )}
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
    },
  );
  const png = Buffer.from(await image.arrayBuffer());
  void keep(file, png);
  return new Response(new Uint8Array(png), { headers });
}
