import { describe, expect, it } from "vitest";
import {
  firstSetupStep,
  missingFor,
  setupStepFor,
} from "@/components/dating/profile-setup";
import type { Profile } from "@/components/dating/api";

const base: Profile = {
  id: "x",
  name: "Robin",
  bio: "Hi",
  gender: "woman",
  city: "Berlin",
  interests: ["Art"],
  verified: false,
  attributes: {},
  photos: [{ id: "p", url: "/p", moderation_status: "pending" }],
  location_consent: true,
  latitude: 52.5,
  longitude: 13.4,
  onboarding_step: 1,
};

describe("dating profile setup", () => {
  it("maps the old 13-screen step numbers in links to the four steps", () => {
    expect([0, 1, 2, 3].map(setupStepFor)).toEqual([0, 0, 0, 0]);
    expect(setupStepFor(10)).toBe(1);
    expect([8, 9].map(setupStepFor)).toEqual([2, 2]);
    expect([4, 5, 6, 7, 11, 12, 13].map(setupStepFor)).toEqual([
      3, 3, 3, 3, 3, 3, 3,
    ]);
  });
  it("opens the step in the link, else the first step with something required missing", () => {
    expect(firstSetupStep(base, "10")).toBe(1);
    expect(firstSetupStep({ ...base, bio: "" }, null)).toBe(2);
    expect(firstSetupStep({ ...base, photos: [] }, null)).toBe(1);
    expect(firstSetupStep({ ...base, onboarding_step: 5 }, null)).toBe(3);
    expect(firstSetupStep({ ...base, name: " " }, "x")).toBe(0);
    expect(
      firstSetupStep({ ...base, photos: [], onboarding_step: 0 }, null),
    ).toBe(0);
  });
  it("counts a photo waiting for its check as added, a rejected one as missing", () => {
    expect(missingFor(base).photos).toEqual([]);
    expect(
      missingFor({
        ...base,
        photos: [{ id: "p", url: "/p", moderation_status: "rejected" }],
      }).photos,
    ).toEqual(["a photo of you"]);
    expect(missingFor({ ...base, location_consent: false }).where).toEqual([
      "your area",
    ]);
  });
});
