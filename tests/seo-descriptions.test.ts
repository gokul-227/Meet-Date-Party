import { describe, expect, it } from "vitest";
import { eventAutoDescription, tidyName, venueAutoDescription } from "@/lib/seo-descriptions";

describe("seo descriptions", () => {
  it("builds an event description only from the facts given", () => {
    const d = eventAutoDescription({
      title: "Jazz Night",
      category: "concert",
      startsAt: new Date("2026-12-12T19:30:00Z"),
      endsAt: new Date("2026-12-12T22:00:00Z"),
      timezone: "Europe/Berlin",
      venueName: ",A-Trane",
      address: "Bleibtreustr. 1",
      city: "Berlin",
      country: "Germany",
      priceMinCents: 1500,
      priceMaxCents: 2500,
      currency: "EUR",
      similar: { count: 14, noun: "concerts and gigs" },
    });
    expect(d).toBe(
      "Jazz Night is a concert at A-Trane in Berlin, Germany on Saturday, 12 December 2026 at 20:30, until 23:00. Address: Bleibtreustr. 1. Tickets cost €15 to €25. 14 more concerts and gigs are listed in Berlin over the next 30 days.",
    );
  });
  it("says nothing about price when it is unknown", () => {
    const d = eventAutoDescription({ title: "X", category: "art", startsAt: new Date("2026-12-12T10:00:00Z"), timezone: "UTC", city: "Paris" });
    expect(d).not.toMatch(/ticket|free/i);
    expect(d).toContain("an art event in Paris");
  });
  it("builds a venue description", () => {
    const d = venueAutoDescription({ name: "Bar X", category: "BAR", city: "Lisbon", country: "Portugal", address: "Rua 1", upcomingEvents: 0 });
    expect(d).toBe("Bar X is a bar in Lisbon, Portugal, at Rua 1.");
  });
  it("tidies stray punctuation", () => {
    expect(tidyName(",Wow Space")).toBe("Wow Space");
    expect(tidyName("\"Quoted\" Bar")).toBe("\"Quoted\" Bar");
  });
});
