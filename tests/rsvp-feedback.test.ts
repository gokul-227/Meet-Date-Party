import { expect, it } from "vitest";
import { rsvpFeedback } from "@/components/discovery/ev-common";

it("after an RSVP says what happened and links to where it is kept", () => {
  expect(rsvpFeedback("GOING")).toEqual({ ok: "You're going. Your entry code is in Your events.", link: { href: "/events/tickets", label: "Open Your events" } });
  expect(rsvpFeedback("INTERESTED").link?.href).toBe("/events/tickets");
  expect(rsvpFeedback("WAITLIST").ok).toBe("Saved: Waitlisted.");
  expect(rsvpFeedback(null)).toEqual({ ok: "Your RSVP was removed." });
});
