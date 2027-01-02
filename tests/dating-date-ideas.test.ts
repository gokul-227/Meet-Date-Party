import { describe, expect, it } from "vitest";
import { inviteText, pickIdea, sharedInterests, splitEventLink, type DateIdea } from "@/components/dating/date-ideas";

const ev = (title: string, days: number, extra: Partial<DateIdea> = {}): DateIdea => ({
  id: title, slug: title.toLowerCase().replace(/ /g, "-"), title, venueName: "Corner Cafe", imageUrl: "",
  startsAt: new Date(Date.UTC(2027, 0, 10 + days, 18)).toISOString(), ...extra,
});
const NOW = Date.UTC(2027, 0, 10, 12);

describe("date ideas", () => {
  it("finds at most two things both people list, whatever the case", () => {
    expect(sharedInterests({ interests: ["music", "Coffee", "Hiking"] }, { interests: ["Coffee", "Art", "Music", "Hiking"] })).toEqual(["Coffee", "Music"]);
    expect(sharedInterests({ interests: [] }, { interests: ["Art"] })).toEqual([]);
    expect(sharedInterests(null, { interests: ["Art"] })).toEqual([]);
  });

  it("picks an upcoming event that names a shared interest, else the soonest, never a past one", () => {
    const list = [ev("Old gig", -1), ev("Board games", 2), ev("Jazz music night", 5)];
    expect(pickIdea(list, ["Music"], NOW)?.title).toBe("Jazz music night");
    expect(pickIdea(list, ["Chess"], NOW)?.title).toBe("Board games");
    expect(pickIdea([ev("Old gig", -1)], [], NOW)).toBeNull();
    expect(pickIdea([ev("Salsa", 3, { category: "dance" })], ["Dance"], NOW)?.title).toBe("Salsa");
  });

  it("writes the invitation with what, where, when and this site's event link", () => {
    const text = inviteText(ev("Board games", 2), "https://example.test");
    expect(text).toMatch(/^Date idea: Board games at Corner Cafe, .*January.*Want to go together\? https:\/\/example\.test\/events\/board-games$/);
  });

  it("turns only this site's event links into a button", () => {
    expect(splitEventLink("Date idea: x. Want to go? https://example.test/events/board-games", "https://example.test")).toEqual({
      text: "Date idea: x. Want to go?", href: "/events/board-games",
    });
    expect(splitEventLink("look https://elsewhere.test/events/board-games", "https://example.test")).toBeNull();
    expect(splitEventLink("look https://example.test/login?next=x", "https://example.test")).toBeNull();
    expect(splitEventLink("no link here", "https://example.test")).toBeNull();
  });
});
