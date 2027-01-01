// The app shell follows flows.md section 4: five centre tabs, popovers on computers, icon tabs on phones.
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { createChoices } from "@/components/shell-popovers";
import { moduleFor } from "@/components/shell-modules";

const shell = readFileSync("src/components/social-shell.tsx", "utf8");

it("has the four places in the owner's order: Home, People, Events, Creators", () => {
  const tabs = shell.slice(shell.indexOf("const TABS"), shell.indexOf("const MORE"));
  const labels = [...tabs.matchAll(/label: "([^"]+)"/g)].map((m) => m[1]);
  expect(labels).toEqual(["Home", "People", "Events", "Creators"]);
  // Every section belongs to one place (no route is dropped).
  for (const path of ["/dating", "/go-together", "/outings", "/communities", "/groups", "/networking"]) expect(moduleTab(tabs, path)).toBe("People");
  for (const path of ["/discover", "/venues", "/nightlife", "/cities", "/saved"]) expect(moduleTab(tabs, path)).toBe("Events");
  for (const path of ["/videos", "/subscriptions", "/creator"]) expect(moduleTab(tabs, path)).toBe("Creators");
});
function moduleTab(tabs: string, path: string) {
  const line = tabs.split("\n").filter((l) => l.match(/match: "([^"]+)"/)?.[1].split("|").includes(path));
  expect(line, path).toHaveLength(1);
  return line[0].match(/label: "([^"]+)"/)![1];
}

it("shows the right section menu for each place and keeps the inbox behind the message icon", () => {
  const at = (route: string, creator = false, signedIn = true) => moduleFor(route, creator, signedIn)?.title;
  for (const r of ["/people", "/go-together", "/outings/x", "/communities/x", "/groups", "/networking", "/invite"]) expect(at(r), r).toBe("People");
  for (const r of ["/events", "/events/tickets", "/venues/x", "/nightlife/clubs", "/cities/x", "/discover", "/saved"]) expect(at(r), r).toBe("Events");
  for (const r of ["/explore", "/videos", "/subscriptions", "/creator/posts", "/creator/settings"]) expect(at(r), r).toBe("Creators");
  for (const r of ["/messages", "/chats", "/chats/x", "/creator/messages"]) expect(at(r), r).toBe("Inbox");
  // Visitors only see what opens without an account; the studio is for people with a creator page.
  const hrefs = (creator: boolean, signedIn: boolean) => moduleFor("/explore", creator, signedIn)!.items.map((i) => i.href);
  expect(hrefs(false, false)).toEqual(["/explore", "/videos"]);
  expect(hrefs(false, true)).not.toContain("/creator/earnings");
  expect(hrefs(true, true)).toContain("/creator/earnings");
  expect(shell.slice(shell.indexOf("const TABS"), shell.indexOf("const MORE"))).not.toContain("/messages");
  expect(readFileSync("src/components/shell-popovers.tsx", "utf8")).toMatch(/INBOX_DOORS[\s\S]*\/messages[\s\S]*\/chats[\s\S]*\/dating\/messages/);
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
  const choices = createChoices().map((c) => c.href);
  expect(choices).toContain("/events/import");
  expect(choices).toContain("/events/new");
  expect(choices[1]).toBe("/events/import");
});

it("opens the post form for every member, without a creator page", () => {
  expect(createChoices().find((c) => c.label === "Post")!.href).toBe("/creator/posts/new");
});

it("keeps the city picker reachable without the old top-bar chip", () => {
  expect(shell).toContain('className="mdp-drawer-city"');
  expect(readFileSync("src/components/shell-popovers.tsx", "utf8")).toContain("<CitySelector");
});

it("gives phones the four places, a named menu button, and the inbox and bell at the top", () => {
  const nav = shell.slice(shell.indexOf('aria-label="Mobile navigation"'));
  expect(nav).toContain("TABS.map(");
  const top = shell.slice(shell.indexOf("mdp-topbar__right"), shell.indexOf('aria-label="Mobile navigation"'));
  expect(top).toMatch(/mdp-phone-only" href="\/messages"/);
  expect(top).toMatch(/mdp-phone-only" href="\/notifications"/);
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
