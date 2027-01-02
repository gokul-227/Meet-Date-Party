// The shared empty, loading and error cards: white words on a party-colour gradient, one scene per place.
import { readFileSync } from "node:fs";
import { createElement as element } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EMPTY_ART_NAMES } from "@/components/artwork/empty-art";
import { SCENE_TONE } from "@/components/artwork/state-scenes";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { LoadingState } from "@/components/ui/loading-state";

const css = readFileSync("src/components/ui/states-journey.css", "utf8");

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const onWhite = (hex: string) => 1.05 / (luminance(hex) + 0.05);

describe("state cards", () => {
  it("keep white text at 4.5:1 or more on every gradient stop and button ink", () => {
    const stops = [...css.matchAll(/--st-(?:g[123]|ink):\s*(#[0-9a-f]{6})/gi)].map((m) => m[1]);
    expect(stops.length).toBeGreaterThanOrEqual(20);
    for (const hex of stops) expect(onWhite(hex), hex).toBeGreaterThanOrEqual(4.5);
  });

  it("give every place a party colour and its own scene", () => {
    for (const name of EMPTY_ART_NAMES) {
      expect(["pink", "red", "violet", "gold"]).toContain(SCENE_TONE[name]);
      const html = renderToStaticMarkup(element(EmptyState, { art: name, title: "Nothing yet" }));
      expect(html).toContain(`data-tone="${SCENE_TONE[name]}"`);
      expect(html).toContain('class="st-scene"');
    }
    const scenes = EMPTY_ART_NAMES.map((name) => renderToStaticMarkup(element(EmptyState, { art: name, title: "x" })));
    expect(new Set(scenes).size).toBe(EMPTY_ART_NAMES.length);
  });

  it("stay a small quiet icon without a place", () => {
    const html = renderToStaticMarkup(element(EmptyState, { title: "No notes", icon: "•" }));
    expect(html).not.toContain("ui-state");
    expect(html).toContain("ui-empty__icon");
  });

  it("announce loading once and lead on from an error", () => {
    const loading = renderToStaticMarkup(element(LoadingState, { label: "Loading your messages", tone: "pink" }));
    expect(loading).toContain('role="status"');
    expect(loading).toContain('aria-label="Loading your messages"');
    const err = renderToStaticMarkup(element(ErrorState, { title: "Messages did not load", onRetry: () => {} }));
    expect(err).toContain('role="alert"');
    expect(err).toMatch(/<button[^>]*>.*Try again/);
  });

  it("respect reduced motion", () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation: none !important/);
  });
});
