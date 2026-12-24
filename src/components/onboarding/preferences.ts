export function welcomePreferences(city: { slug: string } | null, interests: string[], dating: boolean, companion: boolean) {
  // Omission preserves a returning member's home city. Sending null clears it.
  return {
    ...(city ? { homeCitySlug: city.slug } : {}),
    interests,
    intents: [...(dating ? ["DATING"] : []), ...(companion ? ["EVENT_COMPANION"] : []), "FRIENDS"],
    ...(companion ? { showInGoTogether: true } : {}),
  };
}
