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
