// IndexNow key file. next.config.ts rewrites /<key>.txt here; it answers only for the configured INDEXNOW_KEY,
// so search engines can verify that submissions from src/lib/indexnow.ts come from this host.
import { indexNowKey } from "@/lib/indexnow";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ key: string }> },
) {
  const key = indexNowKey();
  if (!key || (await params).key !== key)
    return new Response("Not found", { status: 404 });
  return new Response(key, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=86400",
    },
  });
}
