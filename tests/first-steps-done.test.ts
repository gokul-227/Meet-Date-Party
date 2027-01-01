import { expect, it } from "vitest";
import { firstStepsDone } from "@/lib/feature-map";

it("maps counts to done steps; profile needs both a photo and a bio", () => {
  expect(firstStepsDone({ homeCity: true, rsvps: 0, communities: 2, outings: 0, avatar: true, bio: false })).toEqual({ city: true, event: false, group: true, together: false, profile: false });
  expect(firstStepsDone({ homeCity: false, rsvps: 1, communities: 0, outings: 1, avatar: true, bio: true })).toEqual({ city: false, event: true, group: false, together: true, profile: true });
});
