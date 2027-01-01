// "This week in <city>" widget for other websites (lib/city-feed.ts): a small HTML page meant for an iframe. It has
// no script, sets no cookie and loads nothing from elsewhere; every link opens Meet-Date-Party in a new tab.
// next.config.ts lets any site frame /embed/* (and only that path); src/lib/edge-cache.ts keeps the proxy's page
// policy off it, so the Content-Security-Policy below is the one that applies.
import { cityWidget, feedResponse } from "@/lib/city-feed";
import { EMBED_POLICY } from "@/lib/csp";

export const dynamic = "force-dynamic";

async function handle(req: Request, { params }: { params: Promise<{ city: string }> }) {
  const page = await cityWidget((await params).city).catch(() => undefined);
  if (page === undefined) return new Response("Try again later.", { status: 503, headers: { "Retry-After": "600" } });
  if (!page) return new Response("Not found.", { status: 404, headers: { "Cache-Control": "public, max-age=600" } });
  return feedResponse(req, page.html, page.etag, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Security-Policy": EMBED_POLICY,
    "Referrer-Policy": "no-referrer",
  });
}

export const GET = handle;
export const HEAD = handle;
