import { describe, expect, it } from "vitest";
import { classifyEvent } from "@/lib/aggregation/classify";

const c = (title: string, categories: string[] = [], description = "") => classifyEvent({ title, categories, description }).category;

describe("classifyEvent fallback rules (LIVE-010)", () => {
  it("moves library and civic programmes out of other", () => {
    expect(c("Vorlesestunde in der Bibliothek am Schäfersee", ["family", "education", "children"])).toBe("family");
    expect(c("Vauva-aamu", ["babies"])).toBe("family");
    expect(c("Das Digital-Zebra", ["information events", "politics"])).toBe("community");
    expect(c("Sellon lukupiiri", ["book clubs", "reading", "libraries"])).toBe("community");
    expect(c("Swedish language café", ["language cafés", "conversation"])).toBe("community");
    expect(c("Schachgruppe", ["recreation"])).toBe("social");
    expect(c("Gemeinsam Stricken", ["recreation"])).toBe("workshop");
  });
  it("never overrides a specific match", () => {
    expect(c("Jazz Lesung", ["concert"])).toBe("concert");
    expect(c("Film screening and conversation")).toBe("film");
    expect(c("Workshop: reading", [])).toBe("workshop");
  });
  it("still falls back to other when nothing matches", () => {
    expect(c("Advent at Kastelbell Castle")).toBe("other");
  });
});
