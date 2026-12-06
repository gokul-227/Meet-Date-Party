import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  authProvider,
  authorizationUrl,
  callbackOrigin,
  checkState,
  encodeState,
  newState,
  STATE_TTL_SECONDS,
  verifyMagicAuthCode,
  workosProviders,
  WorkOSError,
} from "@/lib/workos";
import { linkWorkOSUser } from "@/lib/workos-link";
import { parseFrom, sendBrevoWithFallback, sendResendWithFallback } from "@/lib/mail";

const ENV_KEYS = [
  "AUTH_PROVIDER",
  "WORKOS_CLIENT_ID",
  "WORKOS_API_KEY",
  "WORKOS_OAUTH_PROVIDERS",
  "APP_URL",
  "ADMIN_HOST",
  "BREVO_API_KEY",
  "RESEND_API_KEY",
  "MAIL_FROM",
];
let saved: Record<string, string | undefined>;
beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  for (const k of ENV_KEYS) delete process.env[k];
});
afterEach(() => {
  for (const k of ENV_KEYS) if (saved[k] === undefined) delete process.env[k];
  else process.env[k] = saved[k];
  vi.unstubAllGlobals();
});
const configure = () => {
  process.env.WORKOS_CLIENT_ID = "client_test";
  process.env.WORKOS_API_KEY = "sk_test_x";
};

describe("AUTH_PROVIDER flag", () => {
  it("defaults to workos when WorkOS is configured", () => {
    configure();
    expect(authProvider()).toBe("workos");
  });
  it("falls back to builtin when WorkOS is not configured, or when set to builtin (rollback)", () => {
    expect(authProvider()).toBe("builtin");
    configure();
    process.env.AUTH_PROVIDER = "builtin";
    expect(authProvider()).toBe("builtin");
  });
  it("lists Google and Microsoft by default", () => {
    expect(workosProviders().map((p) => p.id)).toEqual(["google", "microsoft"]);
    process.env.WORKOS_OAUTH_PROVIDERS = "google";
    expect(workosProviders().map((p) => p.id)).toEqual(["google"]);
  });
});

describe("WorkOS OAuth state and URLs", () => {
  it("round-trips state and rejects mismatched or expired state", () => {
    const s = newState("/dating");
    expect(checkState(encodeState(s), s.state).next).toBe("/dating");
    expect(() => checkState(encodeState(s), s.state + "x")).toThrow(WorkOSError);
    expect(() => checkState(undefined, s.state)).toThrow(WorkOSError);
    expect(() => checkState(encodeState(s), s.state, s.createdAt + STATE_TTL_SECONDS * 1000 + 1)).toThrow(WorkOSError);
  });
  it("builds the AuthKit authorize URL with the WorkOS provider name", () => {
    configure();
    const u = new URL(authorizationUrl("google", "https://meet-date-party.com/api/auth/workos/callback", "st"));
    expect(u.origin + u.pathname).toBe("https://api.workos.com/user_management/authorize");
    expect(u.searchParams.get("provider")).toBe("GoogleOAuth");
    expect(u.searchParams.get("client_id")).toBe("client_test");
    expect(u.searchParams.get("state")).toBe("st");
  });
  it("calls back on the admin host when the sign-in started there, else on APP_URL", () => {
    process.env.APP_URL = "https://meet-date-party.com";
    const req = (host: string) => new Request("http://internal:3000/x", { headers: { host } });
    expect(callbackOrigin(req("admin.meet-date-party.com"))).toBe("https://admin.meet-date-party.com");
    expect(callbackOrigin(req("meet-date-party.com"))).toBe("https://meet-date-party.com");
    expect(callbackOrigin(req("evil.example"))).toBe("https://meet-date-party.com");
  });
});

describe("Magic Auth verify", () => {
  it("returns the WorkOS user and never the tokens", async () => {
    configure();
    const fetchMock = vi.fn(async () =>
      Response.json({
        user: { id: "user_01ABCDEFGHJK", email: "Admin@Example.com", email_verified: true, first_name: "Ada", last_name: "L" },
        access_token: "at",
        refresh_token: "rt",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const u = await verifyMagicAuthCode("admin@example.com", "123456");
    expect(u).toEqual({ id: "user_01ABCDEFGHJK", email: "admin@example.com", emailVerified: true, name: "Ada L" });
    const body = JSON.parse((fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(body.grant_type).toBe("urn:workos:oauth:grant-type:magic-auth:code");
    expect(body.client_secret).toBe("sk_test_x");
  });
  it("maps a wrong code to a 4xx WorkOSError", async () => {
    configure();
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ code: "invalid_one_time_code" }, { status: 400 })));
    await expect(verifyMagicAuthCode("a@b.co", "000000")).rejects.toMatchObject({ status: 400 });
  });
});

function fakeDb(users: Array<Record<string, unknown>>, accounts: Array<Record<string, unknown>> = []) {
  const db = {
    oAuthAccount: {
      findUnique: vi.fn(async ({ where }) => {
        const k = where.provider_providerAccountId;
        const a = accounts.find((x) => x.provider === k.provider && x.providerAccountId === k.providerAccountId);
        return a ? { ...a, user: users.find((u) => u.id === a.userId) } : null;
      }),
      create: vi.fn(async ({ data }) => (accounts.push(data), data)),
    },
    user: {
      findUnique: vi.fn(async ({ where }) => users.find((u) => (where.email ? u.email === where.email : u.username === where.username)) ?? null),
      update: vi.fn(async ({ where, data }) => Object.assign(users.find((u) => u.id === where.id)!, data)),
      create: vi.fn(async ({ data }) => {
        const u = { id: "new", role: "MEMBER", ...data };
        users.push(u);
        return u;
      }),
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  };
  return { db, accounts };
}

describe("linking WorkOS users to MDP users (user_identities)", () => {
  const wu = { id: "user_01ADMIN0000", email: "owner@example.com", emailVerified: true, name: "Owner" };
  it("links the existing admin by verified email and keeps the ADMIN role", async () => {
    const { db, accounts } = fakeDb([{ id: "u1", email: "owner@example.com", role: "ADMIN", emailVerifiedAt: new Date() }]);
    const r = await linkWorkOSUser(db as never, wu);
    expect(r.created).toBe(false);
    expect(r.user.role).toBe("ADMIN");
    expect(accounts).toEqual([expect.objectContaining({ provider: "workos", providerAccountId: wu.id, userId: "u1" })]);
  });
  it("finds the user again by WorkOS id", async () => {
    const { db } = fakeDb([{ id: "u1", email: "owner@example.com", role: "ADMIN" }], [
      { provider: "workos", providerAccountId: wu.id, userId: "u1" },
    ]);
    expect((await linkWorkOSUser(db as never, wu)).kind).toBe("existing");
  });
  it("refuses an unverified email that matches an account", async () => {
    const { db } = fakeDb([{ id: "u1", email: "owner@example.com" }]);
    await expect(linkWorkOSUser(db as never, { ...wu, emailVerified: false })).rejects.toMatchObject({ code: "email_unverified" });
  });
  it("creates a new user pending /complete-profile", async () => {
    const { db } = fakeDb([]);
    const r = await linkWorkOSUser(db as never, { ...wu, email: "new@example.com" });
    expect(r.created).toBe(true);
    expect(db.user.create.mock.calls[0][0].data.ageConfirmedAt).toBeNull();
  });
});

describe("Brevo mail with Resend fallback", () => {
  const msg = { to: "contact@meet-date-party.com", subject: "s", text: "t", tag: "test" };
  it("parses MAIL_FROM into Brevo's sender", () => {
    expect(parseFrom("Meet-Date-Party <contact@meet-date-party.com>")).toEqual({ name: "Meet-Date-Party", email: "contact@meet-date-party.com" });
    expect(parseFrom("contact@meet-date-party.com")).toEqual({ name: undefined, email: "contact@meet-date-party.com" });
  });
  it("sends through Brevo when it works", async () => {
    process.env.BREVO_API_KEY = "b";
    process.env.RESEND_API_KEY = "r";
    const f = vi.fn(async () => Response.json({ messageId: "m" }, { status: 201 }));
    expect(await sendBrevoWithFallback(msg, f as never)).toBe("brevo");
    expect(f).toHaveBeenCalledTimes(1);
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe("https://api.brevo.com/v3/smtp/email");
  });
  it("falls back to Resend when Brevo fails", async () => {
    process.env.BREVO_API_KEY = "b";
    process.env.RESEND_API_KEY = "r";
    const f = vi.fn(async (url: string) => (url.includes("brevo") ? new Response("no", { status: 500 }) : Response.json({ id: "x" })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendBrevoWithFallback(msg, f as never)).toBe("resend");
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("throws when Brevo fails and there is no fallback", async () => {
    process.env.BREVO_API_KEY = "b";
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(sendBrevoWithFallback(msg, (async () => new Response("no", { status: 500 })) as never)).rejects.toMatchObject({ status: 502 });
  });
});

describe("Resend mail with Brevo fallback (MAIL_MODE=resend)", () => {
  const msg = { to: "contact@meet-date-party.com", subject: "s", text: "t", tag: "test" };
  it("sends through Resend when it works", async () => {
    process.env.BREVO_API_KEY = "b";
    process.env.RESEND_API_KEY = "r";
    const f = vi.fn(async () => Response.json({ id: "x" }));
    expect(await sendResendWithFallback(msg, f as never)).toBe("resend");
    expect(f).toHaveBeenCalledTimes(1);
    expect((f.mock.calls[0] as unknown as [string])[0]).toBe("https://api.resend.com/emails");
  });
  it("falls back to Brevo when Resend fails", async () => {
    process.env.BREVO_API_KEY = "b";
    process.env.RESEND_API_KEY = "r";
    const f = vi.fn(async (url: string) => (url.includes("resend") ? new Response("no", { status: 500 }) : Response.json({ messageId: "m" }, { status: 201 })));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await sendResendWithFallback(msg, f as never)).toBe("brevo");
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("throws when Resend fails and Brevo is not configured", async () => {
    delete process.env.BREVO_API_KEY;
    process.env.RESEND_API_KEY = "r";
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(sendResendWithFallback(msg, (async () => new Response("no", { status: 500 })) as never)).rejects.toMatchObject({ status: 502 });
  });
});

describe("Magic Auth friendly errors and admin-host existing-only", () => {
  it("maps rate limits, expired and invalid codes, and outages", async () => {
    const { magicAuthError, WorkOSError } = await import("@/lib/workos");
    expect(magicAuthError("verify", new WorkOSError(429, "rate_limit_exceeded"))[0]).toBe(429);
    expect(magicAuthError("send", new WorkOSError(429))[1]).toMatch(/Too many attempts/);
    expect(magicAuthError("verify", new WorkOSError(400, "magic_auth_code_expired"))[1]).toMatch(/expired/);
    expect(magicAuthError("verify", new WorkOSError(400, "invalid_grant"))).toEqual([400, "That code is invalid or has expired. Request a new code."]);
    expect(magicAuthError("verify", new WorkOSError(500))[0]).toBe(503);
    expect(magicAuthError("send", new Error("network"))[0]).toBe(502);
  });
  it("detects the admin host from Host / X-Forwarded-Host", async () => {
    const { isAdminHostRequest } = await import("@/lib/workos");
    process.env.ADMIN_HOST = "admin.example.test";
    expect(isAdminHostRequest(new Request("http://x/api", { headers: { host: "admin.example.test:443" } }))).toBe(true);
    expect(isAdminHostRequest(new Request("http://x/api", { headers: { "x-forwarded-host": "example.test" } }))).toBe(false);
    delete process.env.ADMIN_HOST;
  });
});
