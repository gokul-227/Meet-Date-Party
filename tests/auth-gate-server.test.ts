// Sign-up gate, server side: every mutating API route answers 401 to anonymous callers before touching the
// database (so it never leaks whether an id exists), except the explicit sign-in / public allowlist.
import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/db", () => ({ db: new Proxy({}, { get: () => { throw new Error("db must not be touched before the sign-in check"); } }) }));
vi.mock("@/lib/security", async (orig) => {
  const real = await orig<typeof import("@/lib/security")>();
  return { ...real, checkOrigin: () => {}, rateLimit: async () => {}, viewer: async () => null, pendingViewer: async () => null };
});
import { POST } from "@/app/api/[...path]/route";
import { ANONYMOUS_MUTATIONS } from "@/lib/auth-gate/server";

const post = (route: string) =>
  POST(new Request("http://localhost/api/" + route, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }), {
    params: Promise.resolve({ path: route.split("/") }),
  });

// Every action route the app calls (src/components/**) plus guesses at unknown ones.
const ROUTES = [
  "events", "events/e1/rsvp", "events/e1/update", "events/e1/cancel", "events/e1/invite", "events/e1/invite-link", "events/e1/check-in",
  "events/e1/rsvps/r1/approve", "organizers", "organizers/o1/update", "venues", "venues/v1/favorite", "venues/v1/claim", "venues/v1/reviews",
  "venues/v1/reviews/mine/delete", "venues/v1/status", "outings", "outings/o1", "outings/o1/join", "outings/o1/respond", "outings/o1/invite",
  "go-together", "go-together/request", "communities", "communities/c1/join", "communities/c1/posts", "communities/c1/members",
  "communities/c1/chat", "stories", "stories/s1/view", "social/react", "social/share", "social/comments/p1", "profile/me", "blocks",
  "saved/toggle", "chats/c1/messages", "chats/c1/read", "chats/event/e1/join", "creator/tiers", "tiers/t1/checkout", "tiers/confirm", "tips",
  "ppv/p1/purchase", "admin-v2/events/e1/publish", "reports-v2", "admin-sources", "console/support/t1/update", "uploads", "settings",
  "creator/profile", "posts", "posts/p1/like", "posts/p1/bookmark", "posts/p1/comments", "follow", "subscriptions/checkout", "conversations",
  "notifications/read", "invites/link", "invites/reset", "reports", "admin/action", "auth/resend", "something/unknown",
];

describe("anonymous mutations", () => {
  for (const r of ROUTES)
    it(`POST /api/${r} -> 401`, async () => {
      const res = await post(r);
      expect(res.status).toBe(401);
      expect((await res.json()).error).toMatch(/sign/i);
    });
  it("allowlist is only sign-in steps, the contact form, gate telemetry and anonymous visit counts", () => {
    for (const r of ANONYMOUS_MUTATIONS) expect(r.startsWith("auth/") || r === "contact" || r === "gate-events" || r === "analytics/visit").toBe(true);
    expect(ANONYMOUS_MUTATIONS.has("analytics/events")).toBe(false);
    expect(ANONYMOUS_MUTATIONS.has("events")).toBe(false);
  });
  it("allowlisted routes are not blocked by the guard", async () => {
    // Reaches its own handler (which then needs the db, mocked to throw -> 500), i.e. not the 401 guard.
    const res = await post("gate-events");
    expect(res.status).not.toBe(401);
  });
});
