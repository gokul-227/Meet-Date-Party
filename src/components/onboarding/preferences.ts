export type SavedPreferences = {
  interests: string[];
  intents: string[];
  showInGoTogether: boolean;
};

export function welcomePreferences(
  city: { slug: string } | null,
  interests: string[],
  dating: boolean,
  companion: boolean,
  saved: SavedPreferences | null = null,
) {
  // Returning members may have unrelated intents and independent visibility settings.
  const intents = new Set(saved?.intents ?? []);
  if (dating) intents.add("DATING");
  else intents.delete("DATING");
  const visibilityChanged = companion !== (saved?.showInGoTogether ?? false);
  if (visibilityChanged) {
    if (companion) intents.add("EVENT_COMPANION");
    else intents.delete("EVENT_COMPANION");
  }
  if (!saved) intents.add("FRIENDS");
  return {
    ...(city ? { homeCitySlug: city.slug } : {}),
    interests,
    intents: [...intents],
    ...(visibilityChanged ? { showInGoTogether: companion } : {}),
  };
}
