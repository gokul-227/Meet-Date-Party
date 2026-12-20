// Keep the shared bell and its deep links, including existing rows written
// before this change. Peer names belong only on the Dating screens.
export function bellItem<T extends { type: string; text: string }>(item: T) {
  if (item.type === "dating_match") return { ...item, text: "Dating: You have a new match" };
  if (item.type === "dating_message") {
    const count = /^Dating: (\d+) new messages?\b/.exec(item.text)?.[1];
    return { ...item, text: count ? `Dating: ${count} new message${count === "1" ? "" : "s"}` : "Dating: New messages" };
  }
  return item;
}
