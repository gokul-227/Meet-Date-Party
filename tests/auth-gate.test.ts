// Sign-up gate client logic: contextual copy, intent storage and replay rules, prompt dismissal.
import { describe, it, expect } from "vitest";
import {
  INTENT_KEY, INTENT_TTL_MS, DISMISS_MS, actionForApi, confirmCopyFor, countView, dismiss, dismissedRecently, gateTitle, ignoredApi,
  intentParamFor, peekIntent, readIntentParam, replayable, safePath, saveIntent, stripIntentParam, takeIntent,
  toastForReplay, withIntentParam, clearIntent,
} from "@/lib/auth-gate/intent";

function store() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, String(v)), removeItem: (k: string) => void m.delete(k), m };
}

describe("gateTitle", () => {
  it("builds contextual copy", () => {
    expect(gateTitle({ action: "rsvp", target: "Knock2 at Berghain" })).toBe("Sign up to RSVP to Knock2 at Berghain");
    expect(gateTitle({ action: "follow", target: "Berghain" })).toBe("Sign up to follow Berghain");
    expect(gateTitle({ action: "save", target: "Berghain" })).toBe("Sign up to save Berghain");
    expect(gateTitle({ action: "join", target: "Berlin Ravers" })).toBe("Sign up to join Berlin Ravers");
    expect(gateTitle({ action: "message" })).toBe("Sign up to send messages");
    expect(gateTitle({ action: "rsvp", title: "Custom" })).toBe("Custom");
  });
});

describe("intent storage and replay", () => {
  const rsvp = { action: "rsvp" as const, target: "Knock2", payload: { kind: "api" as const, path: "events/e1/rsvp", body: { status: "GOING" } } };
  it("saves and replays on the same page only", () => {
    const s = store();
    const i = saveIntent(rsvp, "/events/knock2?invite=abc", s, 1000);
    expect(i?.title).toBe("Sign up to RSVP to Knock2");
    expect(takeIntent("/welcome", s, 2000)).toBeNull(); // detour through onboarding keeps it
    expect(s.m.has(INTENT_KEY)).toBe(true);
    const back = takeIntent("/events/knock2", s, 3000);
    expect(back?.payload).toEqual(rsvp.payload);
    expect(s.m.has(INTENT_KEY)).toBe(false); // replayed once
    expect(takeIntent("/events/knock2", s, 4000)).toBeNull();
  });
  it("offers a venue save once on return, so reloading after undo cannot restore it", () => {
    const storage = store();
    const page = "/venues/example-hall";
    const payload = {
      kind: "api" as const,
      path: "saved/toggle",
      body: { targetType: "VENUE", targetId: "v1", saved: true },
    };
    saveIntent({ action: "save", target: "Example Hall", payload }, page, storage);
    expect(takeIntent("/venues/another-place", storage)).toBeNull();
    const pending = takeIntent(page, storage);
    expect(pending?.payload).toEqual(payload);
    expect(confirmCopyFor(pending!)).toMatchObject({
      prompt: expect.stringContaining("Example Hall"),
      confirmLabel: "Save",
    });
    expect(takeIntent(page, storage)).toBeNull();
  });
  it("expires after the TTL", () => {
    const s = store();
    saveIntent(rsvp, "/events/knock2", s, 0);
    expect(takeIntent("/events/knock2", s, INTENT_TTL_MS + 1)).toBeNull();
    expect(s.m.has(INTENT_KEY)).toBe(false);
  });
  it("rejects unsafe return paths and tampered payloads", () => {
    const s = store();
    expect(saveIntent(rsvp, "//evil.example/x", s)).toBeNull();
    expect(saveIntent(rsvp, "https://evil.example", s)).toBeNull();
    s.setItem(INTENT_KEY, JSON.stringify({ v: 1, action: "rsvp", title: "x", returnTo: "/a", at: Date.now(), payload: { kind: "api", path: "admin/action", body: {} } }));
    expect(peekIntent(s)).toBeNull(); // not a replayable path
    s.setItem(INTENT_KEY, JSON.stringify({ v: 1, action: "rsvp", title: "x", returnTo: "/a", at: Date.now(), payload: { kind: "nav", href: "https://evil.example" } }));
    expect(peekIntent(s)).toBeNull();
    s.setItem(INTENT_KEY, "not json");
    expect(peekIntent(s)).toBeNull();
    s.setItem(INTENT_KEY, JSON.stringify({ v: 1, action: "hack", title: "x", returnTo: "/a", at: Date.now(), payload: { kind: "none" } }));
    expect(peekIntent(s)).toBeNull();
  });
  it("keeps nav intents and clears on request", () => {
    const s = store();
    saveIntent({ action: "go-together", payload: { kind: "nav", href: "/go-together/event/e1" } }, "/events/x", s);
    expect(peekIntent(s)?.payload).toEqual({ kind: "nav", href: "/go-together/event/e1" });
    clearIntent(s);
    expect(peekIntent(s)).toBeNull();
  });
  it("only idempotent actions are replayable", () => {
    for (const p of ["events/e1/rsvp", "saved/toggle", "communities/c1/join", "follow", "social/react", "/api/events/e1/rsvp"]) expect(replayable(p)).toBe(true);
    for (const p of ["posts", "tips", "tiers/t1/checkout", "chats/c1/messages", "admin/action", "events", "communities/c1/posts"]) expect(replayable(p)).toBe(false);
  });
  it("replays a guest's answer to a shared outing only as a request to join, after a confirm", () => {
    expect(replayable("outings/o1/request")).toBe(true);
    for (const p of ["outings", "outings/o1/cancel", "outings/o1/invite", "outings/o1/respond", "outings/o1/update"]) expect(replayable(p)).toBe(false);
    const intent = { action: "go-together" as const, title: "Sign up to send your answer to Anna", payload: { kind: "api" as const, path: "outings/o1/request", body: { message: "Hi" } } };
    expect(confirmCopyFor(intent).confirmLabel).toBe("Send request");
    expect(toastForReplay(intent, { status: "REQUESTED" })).toBe("Request sent. The host will answer soon.");
    const s = store();
    saveIntent(intent, "/outings/o1", s);
    expect(takeIntent("/outings/o1", s)?.payload).toEqual(intent.payload);
  });
  it("maps API paths to gate actions", () => {
    expect(actionForApi("events/e1/rsvp")).toBe("rsvp");
    expect(actionForApi("saved/toggle")).toBe("save");
    expect(actionForApi("communities/c1/join")).toBe("join");
    expect(actionForApi("chats/c1/messages")).toBe("message");
    expect(actionForApi("tips")).toBe("tip");
    expect(actionForApi("dating/swipes")).toBe("dating");
    expect(actionForApi("weird/thing")).toBe("other");
    expect(ignoredApi("auth/code/verify")).toBe(true);
    expect(ignoredApi("gate-events")).toBe(true);
    expect(ignoredApi("events/e1/rsvp")).toBe(false);
  });
  it("safePath", () => {
    expect(safePath("/events/x?y=1")).toBe(true);
    expect(safePath("/\\evil")).toBe(false);
    expect(safePath("http://x")).toBe(false);
  });
  it("persists and strips URL intent params for event actions", () => {
    expect(intentParamFor({ action: "rsvp", payload: { kind: "api", path: "events/e1/rsvp", body: { status: "GOING" } } })).toBe("going");
    expect(intentParamFor({ action: "interested", payload: { kind: "api", path: "events/e1/rsvp", body: { status: "INTERESTED" } } })).toBe("interested");
    expect(intentParamFor({ action: "rsvp", payload: { kind: "api", path: "events/e1/rsvp", body: { status: "INTERESTED" } } })).toBe("interested");
    expect(intentParamFor({ action: "save" })).toBe("save");
    expect(intentParamFor({ action: "follow" })).toBeNull();

    expect(withIntentParam("/events/nairobi-gig", "going")).toBe("/events/nairobi-gig?intent=going");
    expect(withIntentParam("/events/nairobi-gig?invite=abc#top", "interested")).toBe("/events/nairobi-gig?invite=abc&intent=interested#top");
    expect(withIntentParam("//evil.example/x", "going")).toBe("//evil.example/x");

    expect(readIntentParam("?intent=going")).toBe("going");
    expect(readIntentParam("?intent=interested")).toBe("interested");
    expect(readIntentParam("?intent=save")).toBe("save");
    expect(readIntentParam("?intent=delete")).toBeNull();

    expect(stripIntentParam("/events/nairobi-gig?intent=going")).toBe("/events/nairobi-gig");
    expect(stripIntentParam("/events/nairobi-gig?invite=abc&intent=save#att")).toBe("/events/nairobi-gig?invite=abc#att");
  });
  it("builds human-friendly replay toasts", () => {
    expect(
      toastForReplay({ action: "rsvp", title: "Sign up to RSVP to Gig", payload: { kind: "api", path: "events/e1/rsvp", body: { status: "GOING" } } }, { status: "GOING" }),
    ).toBe("You're going");
    expect(
      toastForReplay({ action: "interested", title: "Sign up to mark yourself interested", payload: { kind: "api", path: "events/e1/rsvp", body: { status: "INTERESTED" } } }, { status: "INTERESTED" }),
    ).toBe("You're interested");
    expect(
      toastForReplay({ action: "rsvp", title: "Sign up to RSVP", payload: { kind: "api", path: "events/e1/rsvp", body: { status: "GOING" } } }, { status: "WAITLIST" }),
    ).toBe("You're on the waitlist");
    expect(
      toastForReplay({ action: "rsvp", title: "Sign up to RSVP", payload: { kind: "api", path: "events/e1/rsvp", body: { status: "GOING" } } }, { status: "PENDING_APPROVAL" }),
    ).toBe("Request sent");
    expect(
      toastForReplay({ action: "save", title: "Sign up to save Gig", payload: { kind: "api", path: "saved/toggle", body: { saved: true } } }, { saved: true }),
    ).toBe("Saved");
    expect(
      toastForReplay({ action: "save", title: "Sign up to save Gig", payload: { kind: "api", path: "saved/toggle", body: { saved: false } } }, { saved: false }),
    ).toBe("Removed from saved");
    expect(
      toastForReplay({ action: "join", title: "Sign up to join Club", payload: { kind: "api", path: "communities/c1/join", body: {} } }),
    ).toBe("Welcome! Done: join Club.");
  });
});

describe("prompts", () => {
  it("dismisses for 24 hours", () => {
    const s = store();
    expect(dismissedRecently("k", s, 0)).toBe(false);
    dismiss("k", s, 1000);
    expect(dismissedRecently("k", s, 1000 + DISMISS_MS - 1)).toBe(true);
    expect(dismissedRecently("k", s, 1000 + DISMISS_MS + 1)).toBe(false);
  });
  it("counts distinct page views per session", () => {
    const s = store();
    expect(countView("/a", s)).toBe(1);
    expect(countView("/a", s)).toBe(1);
    expect(countView("/b", s)).toBe(2);
    expect(countView("/c", s)).toBe(3);
  });
});

import { BAR_AFTER_DETAILS, DETAIL_VIEWS_KEY, countDetailView } from "@/lib/auth-gate/intent";
import { countableRequest } from "@/lib/discovery/handlers/gate";
describe("join bar timing and counting", () => {
  it("counts distinct detail pages only", () => {
    const s = store();
    expect(countDetailView("/", s)).toBe(0);
    expect(countDetailView("/events/new", s)).toBe(0);
    expect(countDetailView("/events/a", s)).toBe(1);
    expect(countDetailView("/events/a", s)).toBe(1);
    expect(countDetailView("/events", s)).toBe(1);
    expect(countDetailView("/venues/b", s)).toBe(BAR_AFTER_DETAILS);
    expect(JSON.parse(s.m.get(DETAIL_VIEWS_KEY)!)).toEqual(["/events/a", "/venues/b"]);
  });
  it("ignores crawlers, prefetches and requests without a browser", () => {
    const req = (headers: Record<string, string>) => new Request("http://localhost/api/gate-events", { method: "POST", headers });
    const browser = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile Safari/604.1";
    expect(countableRequest(req({ "user-agent": browser }))).toBe(true);
    expect(countableRequest(req({ "user-agent": browser, "sec-purpose": "prefetch;prerender" }))).toBe(false);
    expect(countableRequest(req({ "user-agent": browser, purpose: "prefetch" }))).toBe(false);
    for (const ua of ["Mozilla/5.0 (compatible; Googlebot/2.1)", "Mozilla/5.0 (X11) HeadlessChrome/120", "curl/8.4", "facebookexternalhit/1.1", ""])
      expect(countableRequest(req(ua ? { "user-agent": ua } : {})), ua).toBe(false);
  });
});
