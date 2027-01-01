// CODE-012: sub-paths the client routers actually render for the public discovery modules owned by the
// events/places pages. Anything else must be a real 404 instead of a 200 that silently shows the default view.
// Entity slugs (an event, venue, city ...) are still checked against the database by discoveryMetadata.
// Heads not listed here (communities, videos, private modules) keep their previous behaviour.

const ANY = "*";
type Shape = string[];

const SHAPES: Record<string, Shape[]> = {
  discover: [[], ["search"], ["web"]],
  cities: [[], [ANY]],
  events: [[], ["new"], ["import"], ["tickets"], ["calendar"], [ANY], [ANY, "manage"], [ANY, "check-in"]],
  nightlife: [[], ["clubs"], ["clubs", ANY]],
  venues: [[], ["new"], ["favorites"], [ANY]],
  organizers: [[], [ANY], [ANY, "dashboard"]],
  artists: [[], [ANY]],
  invite: [[]],
  everything: [[]],
  people: [[]],
};

/** True when the module renders this path, or when the head is not one this table governs. */
export function isKnownDiscoveryPath(segments: string[]): boolean {
  const [head, ...rest] = segments;
  const shapes = SHAPES[head ?? ""];
  if (!shapes) return true;
  return shapes.some(
    (shape) =>
      shape.length === rest.length &&
      shape.every((part, i) => (part === ANY ? rest[i] !== "" : part === rest[i])),
  );
}
