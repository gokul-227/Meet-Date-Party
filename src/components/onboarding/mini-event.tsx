// Compact event tile shared by the personalised Home (client) and the logged-out landing (server).
import Link from "next/link";
import { RemoteImg } from "@/components/remote-img";

export type MiniEvent = { slug: string; title: string; startsAt: string; timezone: string; place: string; imageUrl: string };

function gradient(seed: string) {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const a = h % 360;
  return `linear-gradient(135deg, hsl(${a} 70% 45%), hsl(${(a + 60) % 360} 75% 35%))`;
}
function when(iso: string, tz: string) {
  try {
    return new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(iso));
  } catch {
    return new Date(iso).toUTCString().slice(0, 22);
  }
}

export function MiniEventTile({ e }: { e: MiniEvent }) {
  return (
    <Link className="hfy-ev" href={`/events/${e.slug}`}>
      <div className="mdp-tile-media ev-media" style={e.imageUrl ? undefined : { background: gradient(e.slug) }}>
        {e.imageUrl ? <RemoteImg src={e.imageUrl} width={480} height={270} sizes="(max-width: 600px) 100vw, 280px" /> : <span aria-hidden="true">{e.title.slice(0, 1).toUpperCase()}</span>}
      </div>
      <time dateTime={e.startsAt}>{when(e.startsAt, e.timezone)}</time>
      <strong>{e.title}</strong>
      {e.place && e.place !== e.title && <small>{e.place}</small>}
    </Link>
  );
}
