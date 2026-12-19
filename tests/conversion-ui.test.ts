import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

describe("conversion fixes and legal hygiene", () => {
  it("merges /complete-profile consent into one required checkbox while API validates both flags", () => {
    const auth = readFileSync("src/components/account/auth.tsx", "utf8");
    expect(auth).toContain('name="consent" required');
    expect(auth).toContain("I am 18 or older and accept the");
    expect(auth).toContain('href="/terms"');
    expect(auth).toContain('href="/privacy"');
    expect(auth).toContain("payload.ageConfirmed = accepted;");
    expect(auth).toContain("payload.termsAccepted = accepted;");

    const api = readFileSync("src/app/api/[...path]/route.ts", "utf8");
    expect(api).toContain("ageConfirmed: z.literal(true)");
    expect(api).toContain("termsAccepted: z.literal(true)");
  });

  it("wires the event sticky RSVP button to the Going flow instead of #tickets only", () => {
    const ev = readFileSync("src/components/discovery/ev-detail.tsx", "utf8");
    const sticky = ev.slice(ev.indexOf('className="ev-stickybar"'));
    expect(sticky).toContain('<GateButton action="rsvp"');
    expect(sticky).toContain('onClick={() => rsvp("GOING")}');
    expect(ev).toContain('emptyText="Be the first to say you\'re going"');
  });

  it("uses only contact@meet-date-party.com on /impressum and legal pages", () => {
    const impressum = readFileSync("src/app/(legal)/impressum/page.tsx", "utf8");
    expect(impressum).not.toContain("contact address and responsible person");
    for (const file of [
      "src/app/(legal)/impressum/page.tsx",
      "src/app/(legal)/contact/page.tsx",
      "src/app/(legal)/about/page.tsx",
      "src/app/(legal)/terms/page.tsx",
      "src/app/(legal)/privacy/page.tsx",
      "src/app/(legal)/safety/page.tsx",
    ]) {
      const content = readFileSync(file, "utf8");
      const emails = content.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g) ?? [];
      for (const email of emails) expect(email).toBe("contact@meet-date-party.com");
    }
  });

  it("renders non-blocking join card copy without user counts", () => {
    const card = readFileSync("src/components/auth-gate/join-card.tsx", "utf8");
    expect(card).toContain("Join Meet-Date-Party — it&apos;s free");
    expect(card).toContain("See who&apos;s going, get reminders and meet people going to the same");
  });

  it("emits EUR currency JSON-LD on /pricing", () => {
    const page = readFileSync("src/app/pricing/page.tsx", "utf8");
    expect(page).toContain('priceCurrency: "EUR"');
    expect(page).toContain('"@type": "Offer"');
  });

  it("never applies a ?intent= link on its own: a signed-in visitor confirms with one tap", () => {
    const ev = readFileSync("src/components/discovery/ev-detail.tsx", "utf8");
    const effect = ev.slice(ev.indexOf("const found = readIntentParam("), ev.indexOf("const applyUrlIntent"));
    // The effect only records the intent; the API calls live in applyUrlIntent, bound to the confirm button.
    expect(effect).toContain("setUrlIntent(found)");
    expect(effect).not.toContain("api(");
    expect(effect).not.toContain("api<");
    expect(ev).toContain("onClick={applyUrlIntent}");
  });
});
