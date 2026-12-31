import { decodeOffset } from "./events-dates";

type Point = { id: string; startsAt: Date };
type Key = [number, number, string];
const compare = (a: Key, b: Key) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0);

function decode(cursor?: string): Key | undefined {
  if (!cursor?.startsWith("d.")) return;
  try {
    const key = JSON.parse(Buffer.from(cursor.slice(2), "base64url").toString());
    if (Array.isArray(key) && key.length === 3 && Number.isFinite(key[0]) && Number.isFinite(key[1]) && typeof key[2] === "string")
      return [key[0], key[1], key[2]];
  } catch {
    return;
  }
}

export function distancePage(points: Point[], distance: Map<string, number>, limit: number, cursor?: string) {
  const after = decode(cursor);
  const keys = points.map((p): Key => [distance.get(p.id) ?? 1e9, +p.startsAt, p.id])
    .filter(key => !after || compare(key, after) > 0).sort(compare);
  // Accept older offset links until the next page, which always uses a key.
  const start = after ? 0 : decodeOffset(cursor);
  const page = keys.slice(start, start + limit);
  const nextCursor = keys.length > start + limit
    ? "d." + Buffer.from(JSON.stringify(page[page.length - 1])).toString("base64url") : null;
  return { ids: page.map(key => key[2]), nextCursor };
}
