import { profileDestination, welcomeDestination } from "@/lib/login-redirect";
import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { confirmCopyFor } from "@/lib/auth-gate/intent";
import { oauthErrorMessage, oauthNext } from "@/lib/auth-messages";
import { loginCodeMessage } from "@/lib/mail";
import { api } from "@/lib/client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("confirmCopyFor (explicit confirm, never silent action)", () => {
  it("builds clear confirmation copy for RSVP Going and Interested", () => {
    expect(
      confirmCopyFor({
        action: "rsvp",
        title: "Sign up to RSVP to Knock2 at Berghain",
        payload: { kind: "api", path: "events/e1/rsvp", body: { status: "GOING" } },
      }),
    ).toEqual({
      prompt: "You're signed in! Confirm: RSVP to Knock2 at Berghain?",
      confirmLabel: "Confirm RSVP",
    });

    expect(
      confirmCopyFor({
        action: "interested",
        title: "Sign up to mark yourself interested in Knock2",
        payload: { kind: "api", path: "events/e1/rsvp", body: { status: "INTERESTED" } },
      }),
    ).toEqual({
      prompt: "You're signed in! Confirm: mark yourself interested in Knock2?",
      confirmLabel: "Mark interested",
    });
  });

  it("builds clear confirmation copy for save, follow and join", () => {
    expect(
      confirmCopyFor({
        action: "save",
        title: "Sign up to save Berghain",
        payload: { kind: "api", path: "saved/toggle", body: { targetType: "VENUE", targetId: "v1", saved: true } },
      }).confirmLabel,
    ).toBe("Save");

    expect(
      confirmCopyFor({
        action: "follow",
        title: "Sign up to follow DJ Ada",
        payload: { kind: "api", path: "artists/ada/follow", body: {} },
      }).confirmLabel,
    ).toBe("Follow");

    expect(
      confirmCopyFor({
        action: "join",
        title: "Sign up to join Berlin Ravers",
        payload: { kind: "api", path: "communities/c1/join", body: {} },
      }).confirmLabel,
    ).toBe("Join");
  });
});

describe("oauthNext and oauthErrorMessage", () => {
  it("returns safe same-origin next paths and rejects unsafe redirects", () => {
    expect(oauthNext("?next=%2Fevents%2Fberlin-gig%3Fintent%3Dgoing")).toBe("/events/berlin-gig?intent=going");
    expect(oauthNext("?next=%2F%2Fevil.example")).toBe("/home");
    expect(oauthNext("?next=%2F%5Cevil.example")).toBe("/home");
    expect(oauthNext("?next=https%3A%2F%2Fevil.example")).toBe("/home");
    expect(oauthNext("?next=%2Fa%0Ab")).toBe("/home");
    expect(oauthNext("")).toBe("/home");
  });

  it("explains all OAuth failures in plain English with an email-code fallback hint", () => {
    for (const code of [
      "oauth_cancelled",
      "oauth_unavailable",
      "oauth_state_expired",
      "oauth_state_missing",
      "oauth_token_exchange_failed",
      "oauth_id_token_invalid",
      "oauth_failed",
      "oauth_unknown_code",
    ]) {
      const msg = oauthErrorMessage(`?error=${code}`);
      expect(msg.length, code).toBeGreaterThan(20);
      expect(msg, code).toMatch(/email code/i);
    }
    expect(oauthErrorMessage("?error=oauth_rate_limited")).toMatch(/Too many/i);
    expect(oauthErrorMessage("?error=other")).toBe("");
  });
});

describe("loginCodeMessage deliverability & contact hygiene", () => {
  it("includes code, expiry and contact@meet-date-party.com in both text and html", () => {
    const msg = loginCodeMessage("123456", 10);
    expect(msg.subject).toContain("123456");
    expect(msg.text).toContain("123456");
    expect(msg.text).toContain("10 minutes");
    expect(msg.text).toContain("contact@meet-date-party.com");
    expect(msg.html).toContain("123456");
    expect(msg.html).toContain("contact@meet-date-party.com");
  });
});

describe("api() error handling", () => {
  it("turns non-JSON 502 HTML responses into a friendly message instead of SyntaxError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>Bad Gateway</html>", { status: 502, headers: { "content-type": "text/html" } })),
    );
    await expect(api("auth/code/request", { email: "a@b.test" })).rejects.toMatchObject({
      status: 502,
      message: "The server is temporarily unavailable. Please try again in a moment.",
    });
  });

  it("turns network errors into a plain-English connection message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    await expect(api("auth/code/request", { email: "a@b.test" })).rejects.toMatchObject({
      status: 0,
      message: "Could not reach Meet-Date-Party. Check your internet connection and try again.",
    });
  });
});

describe("sign-up funnel architecture invariants", () => {
  it("never hardcodes OAuth providers inside SignupModal and fetches /api/auth/providers", () => {
    const modal = readFileSync("src/components/auth-gate/modal.tsx", "utf8");
    expect(modal).not.toContain('const PROVIDERS = [');
    expect(modal).toContain('fetch("/api/auth/providers")');
    expect(modal).toContain("showLegal={false}");
  });

  it("requires explicit confirmation in AuthGateProvider instead of silent API replay", () => {
    const provider = readFileSync("src/components/auth-gate/provider.tsx", "utf8");
    expect(provider).toContain("setPendingConfirm(intent)");
    expect(provider).toContain('className="gate-confirm"');
    expect(provider).toContain("onClick={() => void runConfirmedIntent()}");
    expect(provider).toContain("Not now");
  });

  it("shows spam folder hint, sender email and resend countdown in CodeSignIn", () => {
    const code = readFileSync("src/components/account/code-sign-in.tsx", "utf8");
    expect(code).toMatch(/spam or junk folder/i);
    expect(code).toContain("contact@meet-date-party.com");
    expect(code).toContain("Resend code in");
    expect(code).toContain("Email me a sign-in code");
    expect(code).toContain("r.alreadySent");
  });

  it("asks for name and one consent checkbox on /complete-profile and resumes specific next paths directly", () => {
    const auth = readFileSync("src/components/account/auth.tsx", "utf8");
    expect(auth).toContain('name="name"');
    expect(auth).toContain('name="consent" required');
    expect(auth).toContain("onDone(profileDestination(next))");
    for (const path of ["/pricing", "/events/one?intent=rsvp", "/welcome?next=%2Fsaved"]) {
      expect(profileDestination(path)).toBe(path);
    }
    expect(profileDestination("/home")).toBe("/welcome?next=%2Fhome");
    expect(profileDestination("/welcome")).toBe("/welcome");
    for (const path of ["/welcome", "/welcome?next=/welcome", "/complete-profile", "//external", undefined]) {
      expect(welcomeDestination(path)).toBe("/home");
    }
    expect(welcomeDestination("/saved")).toBe("/saved");

    const apiRoute = ["reads", "sign-in"].map((area) => readFileSync(`src/lib/api/${area}.ts`, "utf8")).join("\n");
    expect(apiRoute).toContain('route === "auth/providers"');
    expect(apiRoute).toContain("alreadySent: true");
    expect(apiRoute).toContain("username: username.optional()");
  });

  it("keeps Skip for now visible on every step of /welcome", () => {
    const welcome = readFileSync("src/components/onboarding/welcome.tsx", "utf8");
    expect(welcome).toContain("Skip for now");
    expect(welcome).not.toContain("disabled={step === 0 && !city}");
  });

  it("uses a single lightweight AuthScreen entry for auth routes in [[...slug]]/page.tsx", () => {
    const page = readFileSync("src/app/[[...slug]]/page.tsx", "utf8");
    expect(page).toContain("<AuthScreen");
    expect(page).toContain('if (route === "/verify-email")');
  });

  it("uses consistent Join free primary CTAs and shows a signed-out Dating preview", () => {
    for (const file of [
      "src/components/public-bar-account.tsx",
      "src/components/ui/public-header.tsx",
      "src/components/social-shell.tsx",
      "src/components/auth-gate/join-card.tsx",
      "src/components/auth-gate/prompts.tsx",
      "src/components/onboarding/landing-live.tsx",
      "src/components/pricing/pricing-view.tsx",
      "src/app/dating/[[...slug]]/page.tsx",
    ]) {
      const content = readFileSync(file, "utf8");
      expect(content, file).toContain("Join free");
    }
    const dating = readFileSync("src/app/dating/[[...slug]]/page.tsx", "utf8");
    expect(dating).toContain("PUBLIC_PREVIEW_SLUGS");
    expect(dating).toContain("18+");
  });
});

describe("api() answers", () => {
  const reply = (body: string) => vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status: 200 })));
  it("accepts a JSON null: /api/me says that to every signed-out visitor", async () => {
    reply("null");
    await expect(api("me")).resolves.toBeNull();
  });
  it("still reports an empty or broken body", async () => {
    reply("");
    await expect(api("me")).rejects.toThrow("Unexpected empty response");
    reply("<html>");
    await expect(api("me")).rejects.toThrow("Unexpected empty response");
  });
});
