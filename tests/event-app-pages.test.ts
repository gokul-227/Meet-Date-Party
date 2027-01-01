import { expect, it, vi } from "vitest";

const findEvent = vi.hoisted(() => vi.fn(async () => null));
vi.mock("@/lib/db", () => ({
  db: new Proxy({}, { get: () => new Proxy({}, { get: () => findEvent }) }),
}));
import { discoveryMetadata } from "@/lib/seo";
import { isKnownDiscoveryPath } from "@/lib/discovery/known-paths";
import { edgeCacheControl, PRIVATE_NO_STORE } from "@/lib/edge-cache";

// An app page that is taken for an event slug answers 404 to everyone, signed in or not.
it.each(["new", "import", "tickets", "calendar"])("/events/%s is an app page, not an event called that", async (leaf) => {
  expect(isKnownDiscoveryPath(["events", leaf])).toBe(true);
  expect(await discoveryMetadata(["events", leaf])).toBeNull();
  expect(findEvent).not.toHaveBeenCalled();
  expect(
    edgeCacheControl({ method: "GET", pathname: `/events/${leaf}`, hasSessionCookie: false, isRouterRequest: false, isAdminHost: false }),
  ).toBe(PRIVATE_NO_STORE);
});
