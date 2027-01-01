// The app shell follows flows.md section 4: five centre tabs, popovers on computers, icon tabs on phones.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createChoices } from "@/components/shell-popovers";

const shell = readFileSync("src/components/social-shell.tsx", "utf8");

it("has the five centre tabs in order: Home, Events, Dating, Communities, Inbox", () => {
  const tabs = shell.slice(shell.indexOf("const TABS"), shell.indexOf("const MORE"));
  const labels = [...tabs.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);
  expect(labels).toEqual(["Home", "Events", "Dating", "Communities", "Inbox"]);
  // Old sections stay reachable under a tab (no route is dropped).
  expect(tabs).toMatch(/\/discover\|\/venues\|\/nightlife\|\/cities/);
  expect(tabs).toMatch(/\/go-together\|\/outings/);
  expect(tabs).toMatch(/\/messages\|\/chats\|\/notifications/);
});

it("opens menu, messages and notifications as popovers with a See all link", () => {
  expect(shell).toContain("<MenuPopover");
  expect(shell).toContain("<MessagesPopover");
  expect(shell).toContain("<NotificationsPopover");
  const pop = readFileSync("src/components/shell-popovers.tsx", "utf8");
  expect(pop).toContain('href="/messages"');
  expect(pop).toContain('href="/notifications"');
});

it("links importing many events from the Create list", () => {
  const choices = createChoices(false).map((c) => c.href);
  expect(choices).toContain("/events/import");
  expect(choices).toContain("/events/new");
  expect(choices[1]).toBe("/events/import");
});

it("sends non-creators who pick Post to the creator page, named as such", () => {
  const post = createChoices(false).find((c) => c.label === "Post")!;
  expect(post.href).toBe("/creator/settings");
  expect(post.hint).toMatch(/creator page/);
  expect(createChoices(true).find((c) => c.label === "Post")!.href).toBe("/creator/posts/new");
});

it("keeps the city picker reachable without the old top-bar chip", () => {
  expect(shell).toContain('className="mdp-drawer-city"');
  expect(readFileSync("src/components/shell-popovers.tsx", "utf8")).toContain("<CitySelector");
});

it("gives phones icon tabs including notifications and a named menu button", () => {
  const nav = shell.slice(shell.indexOf('aria-label="Mobile navigation"'));
  expect(nav).toContain('label: "Notifications"');
  expect(nav).toContain('aria-label="Menu"');
});

it("orders Home as agreed: composer, stories row, then what is on", () => {
  const exp = readFileSync("src/components/experience.tsx", "utf8");
  const home = exp.slice(exp.indexOf('["/home", "/feed"].includes(route) && me'));
  const composer = home.indexOf("<PostPrompt"), stories = home.indexOf("<HomeStories"), forYou = home.indexOf("<HomeForYou");
  expect(composer).toBeGreaterThan(-1);
  expect(composer).toBeLessThan(stories);
  expect(stories).toBeLessThan(forYou);
  expect(home).toContain("What's on your mind, ${me.name.split(\" \")[0]}?");
});

it("runs cards edge to edge on phones on every shell page, without cards inside cards", () => {
  const css = readFileSync("src/app/social.css", "utf8");
  expect(css).toMatch(/@media \(max-width: 680px\) \{\s*:is\(\.mdp-layout--feed, \.mdp-layout--rail, \.mdp-layout--module, \.mdp-layout--wide\) \.mdp-main \{\s*padding-inline: 0;/);
  expect(css).toMatch(/\.mdp-main :is\(\.ui-card, \.mdp-card, \.hfy-card\),\s*\.mdp-main \.mdp-detail :is\(\.mdp-head, \.mdp-cover\) \{\s*border-radius: 0;/);
  expect(readFileSync("src/app/discovery-events.css", "utf8")).toMatch(/:is\(\.ui-card, \.mdp-card, \.hfy-card\) \.mdp-city-prompt \{ padding: 0; box-shadow: none;/);
});
