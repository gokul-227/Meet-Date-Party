// Page heading for signed-in screens while their content loads in the browser, so the server HTML of every route has
// exactly one <h1> (shown only to screen readers). The loaded screen replaces it with its own heading.
const HEADINGS: [RegExp, string][] = [
  [/^\/home$/, "Home"],
  [/^\/events\/new$/, "Create an event"],
  [/^\/venues\/new$/, "Add a venue"],
  [/^\/communities\/new$/, "Create community"],
  [/^\/go-together\/new$/, "Plan an outing"],
  [/^\/(go-together|outings)(\/|$)/, "Go together"],
  [/^\/groups(\/|$)/, "Your groups"],
  [/^\/networking(\/|$)/, "Networking"],
  [/^\/chats(\/|$)/, "Group chats"],
  [/^\/saved(\/|$)/, "Saved"],
  [/^\/settings(\/|$)/, "Settings"],
  [/^\/subscriptions(\/|$)/, "Subscriptions"],
  [/^\/invite(\/|$)/, "Invite friends"],
  [/^\/dating(\/|$)/, "Dating"],
  [/^\/people$/, "Meet people"],
  [/^\/everything$/, "Explore everything"],
];

export function routeHeading(route: string): string {
  for (const [re, text] of HEADINGS) if (re.test(route)) return text;
  const first = route.split("/").filter(Boolean)[0] ?? "";
  return first ? first.charAt(0).toUpperCase() + first.slice(1).replace(/-/g, " ") : "Meet-Date-Party";
}
