// F091: every signed-in route names itself in the server HTML.
import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { routeHeading } from "@/lib/route-heading";

it("gives every signed-in screen a page heading while it loads", () => {
  const routes: Record<string, string> = {
    "/home": "Home", "/events/new": "Create an event", "/go-together": "Go together", "/go-together/new": "Plan an outing",
    "/go-together/event/e1": "Go together", "/groups": "My groups", "/networking": "Networking", "/venues/new": "Add a venue",
    "/communities/new": "Create a community", "/chats": "Group chats", "/saved": "Saved", "/settings": "Settings",
    "/subscriptions": "Subscriptions", "/invite": "Invite friends", "/dating": "Dating", "/dating/matches": "Dating",
  };
  for (const [route, heading] of Object.entries(routes)) expect(routeHeading(route), route).toBe(heading);
  expect(readFileSync("src/components/discovery/router.tsx", "utf8")).toContain('<h1 className="sr-only">{routeHeading(route)}</h1>');
  expect(readFileSync("src/components/dating/entry.tsx", "utf8")).toContain('<h1 className="sr-only">Dating</h1>');
});

import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import { vi } from "vitest";
vi.mock("@/components/social-shell", () => ({ SocialShell: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/lib/client", () => ({ api: () => new Promise(() => {}) }));
it("server-renders exactly one h1 for a signed-in discovery screen", async () => {
  const { default: DiscoveryExperience } = await import("@/components/discovery/router");
  for (const route of ["/chats", "/saved", "/groups", "/events/new", "/go-together/new", "/invite"]) {
    const html = renderToStaticMarkup(createElement(DiscoveryExperience, { route }));
    expect(html.match(/<h1[ >]/g)?.length, route).toBe(1);
    expect(html).toContain(`>${routeHeading(route)}</h1>`);
  }
});

it("server-renders a heading while the dating app loads", async () => {
  const { default: DatingEntry } = await import("@/components/dating/entry");
  const html = renderToStaticMarkup(createElement(DatingEntry, { socialUser: { id: "u", name: "U", username: "u", role: "SUBSCRIBER", avatarId: null } as never }));
  expect(html.match(/<h1[ >]/g)?.length).toBe(1);
});
