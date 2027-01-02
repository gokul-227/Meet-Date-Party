import { describe, expect, it } from "vitest";
import { profileStatus, profileTips } from "@/components/dating/own-profile";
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
  photos: [{ id: "p", url: "/p", moderation_status: "approved" }],
};

describe("own dating profile", () => {
  it("says whether people can find the profile now", () => {
    expect(profileStatus({ ...base, complete: true, visible: true }).tone).toBe(
      "success",
    );
    expect(
      profileStatus({ ...base, complete: true, visible: false }).tone,
    ).toBe("warning");
    const waiting = {
      ...base,
      complete: false,
      onboarding_step: 13,
      photos: [{ id: "p", url: "/p", moderation_status: "pending" as const }],
    };
    expect(profileStatus(waiting).tone).toBe("info");
    expect(
      profileStatus({ ...base, complete: false, onboarding_step: 4 }).tone,
    ).toBe("warning");
  });
  it("sends each missing thing to the section that changes it", () => {
    const tips = profileTips(base);
    expect(tips.find((t) => t.label === "Photos")).toMatchObject({
      done: false,
      to: "/profile/edit#dps-photos",
    });
    expect(tips.find((t) => t.label === "Photo verification")?.to).toBe(
      "/safety",
    );
    expect(
      profileTips({
        ...base,
        photos: [1, 2, 3].map((i) => ({ id: "p" + i, url: "/p" })),
      })[0].done,
    ).toBe(true);
  });
});
