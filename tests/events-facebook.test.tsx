// Events in the agreed look: cards with a grey action row, and the event page with "Go with someone" always visible.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push() {}, refresh() {} }), usePathname: () => "/events", useSearchParams: () => new URLSearchParams() }));

const ev = {
  id: "ev_1", slug: "rooftop-jazz", title: "Rooftop jazz night", category: "concert", genres: [], startsAt: "2027-01-08T21:00:00.000Z", endsAt: null,
  timezone: "Europe/Athens", city: { slug: "athens", name: "Athens" }, venue: null, venueName: "Roof Bar", address: "", isFree: false,
  priceMinCents: 1000, priceMaxCents: null, currency: "EUR", imageUrl: "", isAdult: false, status: "PUBLISHED", visibility: "PUBLIC",
  recurrence: "", organizer: null, artists: [], source: { kind: "user" as const, label: "Member" }, counts: { going: 4, interested: 12 },
};

it("renders the card with date, title, place, people and the Interested, Go with someone and Share buttons", async () => {
  const { EventCard } = await import("@/components/discovery/ev-common");
  const html = renderToStaticMarkup(<EventCard e={ev} signedIn />);
  expect(html).toContain('class="ev-card__date"');
  expect(html).toContain("Rooftop jazz night");
  expect(html).toContain("Roof Bar, Athens");
  expect(html).toContain("12 interested · 4 going");
  expect(html).toMatch(/class="ev-card__btn"[^>]*>.*Interested/);
  expect(html).toContain('href="/go-together/event/ev_1"');
  expect(html).toContain('aria-label="Go with someone to Rooftop jazz night"');
  expect(html).toContain('aria-label="Share"');
  // Buttons are not nested inside the link any more.
  expect(html).toMatch(/^<article class="ev-card">/);
});

it("signed out, Interested on a card sends the visitor to sign in and back", async () => {
  const { EventCard } = await import("@/components/discovery/ev-common");
  const html = renderToStaticMarkup(<EventCard e={ev} signedIn={false} />);
  expect(html).toContain('href="/login?next=%2Fevents%2Frooftop-jazz"');
});

it("shows going together on the event page itself, not behind a Details / Go together switch (B11)", () => {
  const src = readFileSync("src/components/discovery/ev-detail.tsx", "utf8");
  expect(src).not.toContain("mdp-detail-tabs");
  expect(src).not.toContain("setDiscussion");
  expect(src).toContain('className="mdp-card ev-gt"');
  expect(src).toContain("Go with someone");
  // Interested, Going and Invite are the header actions, with the event's date line in red above the title.
  expect(src).toMatch(/Interested[\s\S]*goingLabel[\s\S]*Go with someone/);
  expect(src).toContain('label={me ? "Invite" : "Share"}');
  expect(readFileSync("src/app/detail-pages.css", "utf8")).toMatch(/\.ev-head__when \{[^}]*color: var\(--event-date\)/);
});

it("links adding many events from the Events section and its Create button", () => {
  const mods = readFileSync("src/components/shell-modules.tsx", "utf8");
  expect(mods).toContain('createMore: { href: "/events/import"');
  expect(mods).toContain('label: "Create new event"');
  expect(readFileSync("src/components/discovery/ev-discover.tsx", "utf8")).toContain('href="/events/import"');
});

it("carries the new event into 'Plan an outing around it' (B6)", () => {
  const src = readFileSync("src/components/discovery/ev-form.tsx", "utf8");
  expect(src).toContain("href={`/go-together/new?event=${encodeURIComponent(done.id)}`}");
  expect(src).not.toContain('<Link href="/go-together/new">Plan an outing around it</Link>');
});

it("opens create pages full width: form panel on the left, live preview on the right", () => {
  const shell = readFileSync("src/components/social-shell.tsx", "utf8");
  expect(shell).toMatch(/CREATE_ROUTES = \["\/events\/new", "\/go-together\/new", "\/outings\/new", "\/communities\/new", "\/venues\/new"\]/);
  const css = readFileSync("src/app/discovery-social.css", "utf8");
  expect(css).toMatch(/\.mdp-layout--full \.mk-page \{ grid-template-columns: clamp\(380px, 33vw, 500px\) minmax\(0, 1fr\)/);
});

it("one-line form fields are 56 px boxes with the small label inside, with a blue border on focus", () => {
  const css = readFileSync("src/app/discovery-events.css", "utf8");
  expect(css).toMatch(/:is\(\.mdp-form, \.ev-form, \.acc-form\) label:not\(\.soc-check\):has\(> :is\(input[^{]*select\)\) \{[^}]*min-height: 56px;[^}]*font-size: 12px;/);
  expect(css).toMatch(/label:not\(\.soc-check\):has\(> :is\(input, select\):focus-visible\) \{\s*border-color: var\(--brand\);/);
  // Sign-in uses the same rule, not a copy of its own.
  expect(readFileSync("src/components/account/account.css", "utf8")).not.toContain("56 px fields with the label inside");
});
