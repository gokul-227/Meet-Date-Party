import { describe, it, expect, vi } from "vitest";
import {
  checkFlow,
  encodeFlow,
  newFlow,
  validateClaims,
  identityFromClaims,
  linkOrCreate,
  uniqueUsername,
  safeNext,
  pkceChallenge,
  authorizationUrl,
  OAuthError,
  MSA_TENANT,
  FLOW_TTL_SECONDS,
  type Identity,
} from "@/lib/oauth";

const code = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as OAuthError).code;
  }
  return "ok";
};

describe("OAuth state / PKCE flow cookie", () => {
  it("accepts the matching state and keeps verifier + nonce", () => {
    const f = newFlow("/events");
    const out = checkFlow(encodeFlow(f), f.state);
    expect(out.verifier).toBe(f.verifier);
    expect(out.nonce).toBe(f.nonce);
    expect(out.next).toBe("/events");
  });
  it("rejects missing, tampered, mismatched and expired state", () => {
    const f = newFlow();
    expect(code(() => checkFlow(undefined, f.state))).toBe("state_missing");
    expect(code(() => checkFlow(encodeFlow(f), null))).toBe("state_missing");
    expect(code(() => checkFlow("not-json", f.state))).toBe("state_invalid");
    expect(code(() => checkFlow(encodeFlow(f), f.state + "x"))).toBe(
      "state_mismatch",
    );
    expect(
      code(() =>
        checkFlow(
          encodeFlow(f),
          f.state,
          f.createdAt + FLOW_TTL_SECONDS * 1000 + 1,
        ),
      ),
    ).toBe("state_expired");
  });
  it("only allows same-site relative next paths", () => {
    expect(safeNext("//evil.com")).toBe("/home");
    expect(safeNext("https://evil.com")).toBe("/home");
    expect(safeNext("/\\evil.com")).toBe("/home");
    expect(safeNext("/dating/discover")).toBe("/dating/discover");
  });
  it("builds an S256 PKCE authorization URL with state and nonce", () => {
    const f = newFlow();
    const u = new URL(
      authorizationUrl("microsoft", "cid", "https://meet-date-party.com", f),
    );
    expect(u.pathname).toContain("/common/");
    expect(u.searchParams.get("redirect_uri")).toBe(
      "https://meet-date-party.com/api/auth/oauth/microsoft/callback",
    );
    expect(u.searchParams.get("code_challenge")).toBe(
      pkceChallenge(f.verifier),
    );
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("state")).toBe(f.state);
    expect(u.searchParams.get("nonce")).toBe(f.nonce);
  });
});

describe("ID token claim validation", () => {
  const exp = Math.floor(Date.now() / 1000) + 600;
  const google = {
    iss: "https://accounts.google.com",
    aud: "cid",
    exp,
    nonce: "n1",
    sub: "g1",
  };
  const tid = "72f988bf-86f1-41af-91ab-2d7cd011db47";
  const ms = {
    iss: `https://login.microsoftonline.com/${tid}/v2.0`,
    tid,
    aud: "cid",
    exp,
    nonce: "n1",
    sub: "m1",
  };
  it("accepts valid Google and multi-tenant Microsoft tokens", () => {
    expect(code(() => validateClaims("google", google, "cid", "n1"))).toBe(
      "ok",
    );
    expect(code(() => validateClaims("microsoft", ms, "cid", "n1"))).toBe("ok");
  });
  it("rejects wrong nonce, audience, expiry and issuer", () => {
    expect(code(() => validateClaims("google", google, "cid", "other"))).toBe(
      "nonce_mismatch",
    );
    expect(
      code(() =>
        validateClaims("google", { ...google, nonce: undefined }, "cid", "n1"),
      ),
    ).toBe("nonce_mismatch");
    expect(code(() => validateClaims("google", google, "cid2", "n1"))).toBe(
      "audience_invalid",
    );
    expect(
      code(() =>
        validateClaims("google", { ...google, exp: 1000 }, "cid", "n1"),
      ),
    ).toBe("token_expired");
    expect(
      code(() =>
        validateClaims(
          "google",
          { ...google, iss: "https://evil" },
          "cid",
          "n1",
        ),
      ),
    ).toBe("issuer_invalid");
    expect(
      code(() =>
        validateClaims(
          "microsoft",
          {
            ...ms,
            iss: "https://login.microsoftonline.com/00000000-0000-0000-0000-000000000000/v2.0",
          },
          "cid",
          "n1",
        ),
      ),
    ).toBe("issuer_invalid");
    expect(
      code(() =>
        validateClaims(
          "microsoft",
          {
            ...ms,
            tid: "{tenantid}",
            iss: "https://login.microsoftonline.com/{tenantid}/v2.0",
          },
          "cid",
          "n1",
        ),
      ),
    ).toBe("issuer_invalid");
  });
});

describe("provider email verification", () => {
  it("trusts Google email_verified only", () => {
    expect(
      identityFromClaims("google", {
        sub: "1",
        email: "A@x.com",
        email_verified: true,
      }).emailVerified,
    ).toBe(true);
    const u = identityFromClaims("google", {
      sub: "1",
      email: "A@x.com",
      email_verified: false,
    });
    expect(u.emailVerified).toBe(false);
    expect(u.email).toBe("a@x.com");
  });
  it("trusts Microsoft email for personal accounts or xms_edov, not plain work accounts", () => {
    expect(
      identityFromClaims("microsoft", {
        sub: "1",
        tid: MSA_TENANT,
        email: "a@outlook.com",
      }).emailVerified,
    ).toBe(true);
    expect(
      identityFromClaims("microsoft", {
        sub: "1",
        tid: "t",
        email: "a@corp.com",
        xms_edov: true,
      }).emailVerified,
    ).toBe(true);
    expect(
      identityFromClaims("microsoft", {
        sub: "1",
        tid: "t",
        preferred_username: "a@corp.com",
      }).emailVerified,
    ).toBe(false);
  });
});

function fakeDb(
  seed: {
    users?: Record<string, unknown>[];
    accounts?: Record<string, unknown>[];
  } = {},
) {
  const users = [...(seed.users ?? [])] as Array<Record<string, unknown>>;
  const accounts = [...(seed.accounts ?? [])] as Array<Record<string, unknown>>;
  const db = {
    oAuthAccount: {
      findUnique: vi.fn(async ({ where }) => {
        const k = where.provider_providerAccountId;
        const a = accounts.find(
          (x) =>
            x.provider === k.provider &&
            x.providerAccountId === k.providerAccountId,
        );
        return a ? { ...a, user: users.find((u) => u.id === a.userId) } : null;
      }),
      create: vi.fn(async ({ data }) => (accounts.push(data), data)),
    },
    user: {
      findUnique: vi.fn(
        async ({ where }) =>
          users.find((u) =>
            where.email
              ? u.email === where.email
              : u.username === where.username,
          ) ?? null,
      ),
      update: vi.fn(async ({ where, data }) =>
        Object.assign(users.find((u) => u.id === where.id)!, data),
      ),
      create: vi.fn(async ({ data }) => {
        const u = { id: "new", ...data };
        users.push(u);
        accounts.push({ ...data.oauthAccounts.create, userId: "new" });
        return u;
      }),
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(db)),
  };
  return { db, users, accounts };
}
const id = (o: Partial<Identity> = {}): Identity => ({
  provider: "google",
  providerAccountId: "g-1",
  email: "sam@example.com",
  emailVerified: true,
  name: "Sam Lee",
  ...o,
});

describe("account linking", () => {
  it("returns the already linked user", async () => {
    const { db } = fakeDb({
      users: [{ id: "u1", email: "x@y.z" }],
      accounts: [
        { provider: "google", providerAccountId: "g-1", userId: "u1" },
      ],
    });
    const r = await linkOrCreate(db as never, id());
    expect(r.kind).toBe("existing");
    expect(r.user.id).toBe("u1");
  });
  it("links a verified email to the existing user and marks it verified", async () => {
    const { db, accounts } = fakeDb({
      users: [{ id: "u1", email: "sam@example.com", emailVerifiedAt: null }],
    });
    const r = await linkOrCreate(db as never, id());
    expect(r.kind).toBe("linked");
    expect(r.user.emailVerifiedAt).toBeInstanceOf(Date);
    expect(accounts).toEqual([
      expect.objectContaining({ userId: "u1", provider: "google" }),
    ]);
  });
  it("refuses to link an unverified email to an existing account", async () => {
    const { db, accounts } = fakeDb({
      users: [{ id: "u1", email: "sam@example.com" }],
    });
    await expect(
      linkOrCreate(db as never, id({ emailVerified: false })),
    ).rejects.toMatchObject({ code: "email_unverified" });
    expect(accounts).toHaveLength(0);
  });
  it("creates a passwordless user pending 18+ confirmation with a unique username", async () => {
    const { db } = fakeDb({
      users: [{ id: "u0", email: "other@example.com", username: "sam" }],
    });
    const r = await linkOrCreate(db as never, id());
    expect(r.kind).toBe("created");
    const data = db.user.create.mock.calls[0][0].data;
    expect(data.passwordHash).toBeNull();
    expect(data.ageConfirmedAt).toBeNull();
    expect(data.emailVerifiedAt).toBeInstanceOf(Date);
    expect(data.username).toMatch(/^sam_[0-9a-f]{6}$/);
  });
  it("creates an unverified user when the provider did not verify the email", async () => {
    const { db } = fakeDb();
    await linkOrCreate(db as never, id({ emailVerified: false }));
    expect(db.user.create.mock.calls[0][0].data.emailVerifiedAt).toBeNull();
  });
  it("requires an email", async () => {
    const { db } = fakeDb();
    await expect(
      linkOrCreate(db as never, id({ email: null })),
    ).rejects.toMatchObject({ code: "email_missing" });
  });
  it("generates usernames that satisfy the register rules", async () => {
    expect(await uniqueUsername("9.John.Doe+tag", async () => false)).toBe(
      "john_doe_tag",
    );
    expect(await uniqueUsername("ab", async () => false)).toBe("member");
  });
});
