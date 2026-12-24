import { expect, it } from "vitest";
import { welcomePreferences } from "@/components/onboarding/preferences";

it("leaves city and visibility untouched without a choice", () => {
  expect(welcomePreferences(null, [], false, false)).toEqual({ interests: [], intents: ["FRIENDS"] });
});

it("keeps city, dating and companion choices independent", () => {
  expect(welcomePreferences({ slug: "berlin-de" }, ["music"], true, false)).toEqual({
    homeCitySlug: "berlin-de", interests: ["music"], intents: ["DATING", "FRIENDS"],
  });
  expect(welcomePreferences(null, [], false, true)).toEqual({
    interests: [], intents: ["EVENT_COMPANION", "FRIENDS"], showInGoTogether: true,
  });
});

it("revokes visibility on opt-out and retains unrelated preferences", () => {
  const saved = { interests: ["jazz"], intents: ["TRAVEL", "EVENT_COMPANION", "DATING"], showInGoTogether: true };
  expect(welcomePreferences(null, saved.interests, false, false, saved)).toEqual({
    interests: ["jazz"], intents: ["TRAVEL"], showInGoTogether: false,
  });
});

it("keeps a private companion intent private on revisit", () => {
  const saved = { interests: [], intents: ["EVENT_COMPANION"], showInGoTogether: false };
  expect(welcomePreferences(null, [], false, false, saved)).toEqual({ interests: [], intents: saved.intents });
});
