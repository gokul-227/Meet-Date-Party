/**
 * "Continue with Google / Microsoft": OAuth2 Authorization Code + PKCE, OpenID Connect ID-token
 * verification against the provider JWKS (jose), and account linking onto the existing
 * session-cookie auth. No hosted identity service; only the provider endpoints are called.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import type { Prisma, PrismaClient, User } from "@prisma/client";
import { isReservedUsername } from "./usernames";

export type ProviderId = "google" | "microsoft";
export const PROVIDERS: ProviderId[] = ["google", "microsoft"];
/** Microsoft's tenant id for personal (consumer) Microsoft accounts. */
export const MSA_TENANT = "9188040d-6c67-4c5b-b112-36a304b66dad";

const config = {
  google: {
    label: "Google",
    authorize: "https://accounts.google.com/o/oauth2/v2/auth",
    token: "https://oauth2.googleapis.com/token",
    jwks: "https://www.googleapis.com/oauth2/v3/certs",
    idEnv: "GOOGLE_CLIENT_ID",
    secretEnv: "GOOGLE_CLIENT_SECRET",
  },
  microsoft: {
    label: "Microsoft",
    authorize: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
    token: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    jwks: "https://login.microsoftonline.com/common/discovery/v2.0/keys",
    idEnv: "MICROSOFT_CLIENT_ID",
    secretEnv: "MICROSOFT_CLIENT_SECRET",
  },
} as const;

export const isProvider = (v: string): v is ProviderId =>
  (PROVIDERS as string[]).includes(v);
export function providerCredentials(p: ProviderId) {
  const id = process.env[config[p].idEnv],
    secret = process.env[config[p].secretEnv];
  return id && secret ? { id, secret } : null;
}
export const enabledProviders = () =>
  PROVIDERS.filter((p) => providerCredentials(p)).map((p) => ({
    id: p,
    label: config[p].label,
  }));
export function appOrigin(reqUrl: string) {
  return new URL(process.env.APP_URL ?? reqUrl).origin;
}
export const redirectUri = (p: ProviderId, origin: string) =>
  `${origin}/api/auth/oauth/${p}/callback`;

const b64url = (b: Buffer) => b.toString("base64url");
export const randomToken = () => b64url(randomBytes(32));
export const pkceChallenge = (verifier: string) =>
  b64url(createHash("sha256").update(verifier).digest());

/** Only same-site relative paths are allowed as a post-login destination. */
export function safeNext(next: string | null | undefined) {
  return next && /^\/(?![/\\])[\w\-./?=&%]*$/.test(next) ? next : "/home";
}

export type FlowState = {
  state: string;
  verifier: string;
  nonce: string;
  next: string;
  createdAt: number;
};
export const FLOW_TTL_SECONDS = 600;
export const flowCookieName = (p: ProviderId) => `mdp_oauth_${p}`;
export function newFlow(next?: string | null): FlowState {
  return {
    state: randomToken(),
    verifier: randomToken(),
    nonce: randomToken(),
    next: safeNext(next),
    createdAt: Date.now(),
  };
}
export function encodeFlow(f: FlowState) {
  return Buffer.from(JSON.stringify(f)).toString("base64url");
}
const equal = (a: string, b: string) => {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};
/** Parses the flow cookie and checks the returned state against it (and its age). */
export function checkFlow(
  cookie: string | undefined,
  returnedState: string | null,
  now = Date.now(),
): FlowState {
  if (!cookie || !returnedState) throw new OAuthError("state_missing");
  let f: FlowState;
  try {
    f = JSON.parse(Buffer.from(cookie, "base64url").toString("utf8"));
  } catch {
    throw new OAuthError("state_invalid");
  }
  if (
    !f ||
    typeof f.state !== "string" ||
    typeof f.verifier !== "string" ||
    typeof f.nonce !== "string" ||
    typeof f.createdAt !== "number"
  )
    throw new OAuthError("state_invalid");
  if (now - f.createdAt > FLOW_TTL_SECONDS * 1000)
    throw new OAuthError("state_expired");
  if (!equal(f.state, returnedState)) throw new OAuthError("state_mismatch");
  return { ...f, next: safeNext(f.next) };
}

export class OAuthError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

export function authorizationUrl(
  p: ProviderId,
  clientId: string,
  origin: string,
  f: FlowState,
) {
  const u = new URL(config[p].authorize);
  u.search = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri(p, origin),
    scope: "openid email profile",
    state: f.state,
    nonce: f.nonce,
    code_challenge: pkceChallenge(f.verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
    ...(p === "microsoft" ? { response_mode: "query" } : {}),
  }).toString();
  return u.toString();
}

export async function exchangeCode(
  p: ProviderId,
  creds: { id: string; secret: string },
  origin: string,
  code: string,
  verifier: string,
) {
  const res = await fetch(config[p].token, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: redirectUri(p, origin),
      client_id: creds.id,
      client_secret: creds.secret,
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(10000),
  });
  const body = (await res.json().catch(() => ({}))) as { id_token?: string };
  if (!res.ok || typeof body.id_token !== "string")
    throw new OAuthError("token_exchange_failed");
  return body.id_token;
}

const jwks = new Map<ProviderId, ReturnType<typeof createRemoteJWKSet>>();
const keySet = (p: ProviderId) => {
  if (!jwks.has(p)) jwks.set(p, createRemoteJWKSet(new URL(config[p].jwks)));
  return jwks.get(p)!;
};
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Validates claims after signature verification: iss, aud, exp (jose), nonce. */
export function validateClaims(
  p: ProviderId,
  claims: JWTPayload & Record<string, unknown>,
  clientId: string,
  nonce: string,
  now = Date.now(),
) {
  const iss = claims.iss;
  if (p === "google") {
    if (iss !== "https://accounts.google.com" && iss !== "accounts.google.com")
      throw new OAuthError("issuer_invalid");
  } else {
    // Multi-tenant: issuer must be https://login.microsoftonline.com/{tid}/v2.0 with tid from the token.
    const tid = claims.tid;
    if (
      typeof tid !== "string" ||
      !GUID.test(tid) ||
      iss !== `https://login.microsoftonline.com/${tid}/v2.0`
    )
      throw new OAuthError("issuer_invalid");
  }
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(clientId)) throw new OAuthError("audience_invalid");
  if (typeof claims.exp !== "number" || claims.exp * 1000 < now - 60000)
    throw new OAuthError("token_expired");
  if (typeof claims.nonce !== "string" || !equal(claims.nonce, nonce))
    throw new OAuthError("nonce_mismatch");
  if (typeof claims.sub !== "string" || !claims.sub)
    throw new OAuthError("subject_missing");
}

export type Identity = {
  /** "workos" = a WorkOS AuthKit user (Magic Auth or OAuth through WorkOS); providerAccountId is its user_ id. */
  provider: ProviderId | "workos";
  providerAccountId: string;
  email: string | null;
  emailVerified: boolean;
  name: string;
};
/** Maps verified claims to an identity, deciding whether the provider vouches for the email. */
export function identityFromClaims(
  p: ProviderId,
  c: Record<string, unknown>,
): Identity {
  const str = (v: unknown) => (typeof v === "string" && v ? v : null);
  let email: string | null, verified: boolean;
  if (p === "google") {
    email = str(c.email);
    verified = c.email_verified === true || c.email_verified === "true";
  } else {
    // Microsoft "oid" is stable per user per tenant; "sub" is pairwise per app, also stable.
    email = str(c.email) ?? str(c.preferred_username);
    verified =
      c.tid === MSA_TENANT || c.xms_edov === true || c.xms_edov === "true";
  }
  email =
    email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
      ? email.toLowerCase().slice(0, 254)
      : null;
  return {
    provider: p,
    providerAccountId: String(c.sub),
    email,
    emailVerified: !!email && verified,
    name: (str(c.name) ?? email?.split("@")[0] ?? "Member").slice(0, 70),
  };
}

export async function verifyIdToken(
  p: ProviderId,
  idToken: string,
  clientId: string,
  nonce: string,
) {
  let payload: JWTPayload;
  try {
    ({ payload } = await jwtVerify(idToken, keySet(p), {
      audience: clientId,
      algorithms: ["RS256"],
      clockTolerance: 60,
      ...(p === "google"
        ? { issuer: ["https://accounts.google.com", "accounts.google.com"] }
        : {}),
    }));
  } catch {
    throw new OAuthError("id_token_invalid");
  }
  validateClaims(
    p,
    payload as JWTPayload & Record<string, unknown>,
    clientId,
    nonce,
  );
  return identityFromClaims(p, payload as Record<string, unknown>);
}

/** Derives a valid, unique username (matches the register schema: ^[a-z][a-z0-9_]+$, 3-30). */
export async function uniqueUsername(
  base: string,
  taken: (u: string) => Promise<boolean>,
) {
  let stem = base
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[^a-z]+/, "")
    .replace(/_$/, "")
    .slice(0, 20);
  if (stem.length < 3) stem = "member";
  for (let i = 0; i < 8; i++) {
    const candidate =
      i === 0 ? stem : `${stem}_${randomBytes(3).toString("hex")}`;
    // /<username> is the profile address, so a name the app uses itself gets a suffix.
    if (!isReservedUsername(candidate) && !(await taken(candidate))) return candidate;
  }
  return `member_${randomBytes(6).toString("hex")}`;
}

export type LinkResult =
  | { kind: "existing"; user: User; created: false; linked: false }
  | { kind: "linked"; user: User; created: false; linked: true }
  | { kind: "created"; user: User; created: true; linked: true };

type Db = Pick<PrismaClient, "oAuthAccount" | "user" | "$transaction">;
/**
 * Finds or creates the local user for a provider identity.
 * - Known provider account -> that user.
 * - Verified email matching a user -> link to them (marks emailVerifiedAt).
 * - Unverified email matching a user -> refused (would allow account takeover).
 * - Otherwise -> new passwordless user, pending 18+/terms confirmation (ageConfirmedAt null).
 */
export async function linkOrCreate(db: Db, id: Identity): Promise<LinkResult> {
  const where = {
    provider_providerAccountId: {
      provider: id.provider,
      providerAccountId: id.providerAccountId,
    },
  };
  const known = await db.oAuthAccount.findUnique({
    where,
    include: { user: true },
  });
  if (known)
    return {
      kind: "existing",
      user: known.user,
      created: false,
      linked: false,
    };
  if (!id.email) throw new OAuthError("email_missing");
  const match = await db.user.findUnique({ where: { email: id.email } });
  if (match) {
    if (!id.emailVerified) throw new OAuthError("email_unverified");
    const user = await db.$transaction(async (tx: Prisma.TransactionClient) => {
      await tx.oAuthAccount.create({
        data: {
          ...where.provider_providerAccountId,
          userId: match.id,
          email: id.email,
        },
      });
      return match.emailVerifiedAt
        ? match
        : tx.user.update({
            where: { id: match.id },
            data: { emailVerifiedAt: new Date() },
          });
    });
    return { kind: "linked", user, created: false, linked: true };
  }
  const username = await uniqueUsername(
    id.email.split("@")[0],
    async (u) => !!(await db.user.findUnique({ where: { username: u } })),
  );
  const user = await db.user.create({
    data: {
      email: id.email,
      username,
      name: id.name.length >= 2 ? id.name : username,
      ageConfirmedAt: null,
      emailVerifiedAt: id.emailVerified ? new Date() : null,
      subscriber: { create: {} },
      settings: { create: {} },
      oauthAccounts: {
        create: {
          provider: id.provider,
          providerAccountId: id.providerAccountId,
          email: id.email,
        },
      },
    },
  });
  return { kind: "created", user, created: true, linked: true };
}
