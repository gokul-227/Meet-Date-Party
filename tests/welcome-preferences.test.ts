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
