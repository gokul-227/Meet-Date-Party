# Ticketmaster Discovery API key: owner guide

Verified 2026-12-04 against https://developer.ticketmaster.com/products-and-docs/apis/getting-started/ and https://developer.ticketmaster.com/products-and-docs/apis/discovery-api/v2/.
**Never paste the key into chat, an issue, a commit, or a `.env` file that gets committed.**

## 1. Create the account and key (free, no card)
1. Go to https://developer.ticketmaster.com and click **Get your API key** / **Sign up**. Register with name, email, username and password, then confirm the email.
2. After you log in, Ticketmaster creates a **default app** automatically. Open **My Apps** (from your profile menu) and select it.
3. Copy the **Consumer Key**. That is the API key, sent as `?apikey=`. The Consumer Secret is not needed for Discovery.
4. Optional: rename the app to "Meet-Date-Party" and add the site URL and a description. This helps if you later ask for a higher quota.
Discovery API access works immediately after registration.

## 2. Quotas
- Default: **5,000 calls/day**, **5 requests/second** on the Getting Started page. The FAQ says 2 req/s, so the connector uses 2 req/s.
- Response headers `Rate-Limit`, `Rate-Limit-Available`, `Rate-Limit-Over` and `Rate-Limit-Reset` show usage. Going over returns HTTP 429 `policies.ratelimit.QuotaViolation`.
- Deep paging is capped (size × page < 1,000 per query), so split queries by city or date.
- Higher quotas are granted case by case after Ticketmaster checks ToS compliance, branding and accurate data representation. Ask only once the app is live.

## 3. Terms that affect us
- Follow the General Terms of Use (and Partner Terms if you become a partner) plus the branding guide at https://design.ticketmaster.com.
- Show events accurately, always link to the Ticketmaster event URL to buy, and show "Event data provided by Ticketmaster" (the connector already does both).
- Caching: the Getting Started page gives no explicit TTL. Our rule (DATA_LICENSE_MATRIX.md) is to refresh regularly, expire past or cancelled events, never show stale prices, and never redistribute bulk data. Re-read the Terms of Use before launch.
- Do not build anything that automates ticket search, reservation or purchase on ticketmaster.com.
- Optional revenue: the affiliate programme runs on Impact.com, per country (https://developer.ticketmaster.com/partners/distribution-partners/affiliate-sign-up). Apply once the site is live.

## 4. Store the key: pick ONE of these

### Option A: Infisical (recommended)
RAP's Infisical project belongs to RemoteAIPlatform. **Do not** put MDP secrets there.
1. In Infisical, create a new project, e.g. `meet-date-party`, with environments `dev` and `prod`.
2. Add secret **`TICKETMASTER_API_KEY`** to `dev` (and `prod` when ready). Paste the value directly into the Infisical UI.
3. Also make sure **`DATA_SOURCE_SECRET`** (≥ 16 random chars) exists there if you will use Option B.
4. Sync to the runtime (Render/VM) the same way as RAP, using an Infisical integration or `infisical run --env=dev -- npm run worker`.

### Option B: Admin > Data sources UI
1. Make sure `DATA_SOURCE_SECRET` is set on **both** web and worker (from Infisical). Without it the API refuses to store keys (HTTP 503).
2. Sign in as admin → `/admin/sources` → **ticketmaster** → paste the key into the API-key field → Save. The key is AES-256-GCM encrypted, write-only (the UI only shows "key set"), and decrypted only during imports.
3. Set `citySlug` (or `countryCode`). Confirm licence/permission, then enable the source or click **Run**.

## 5. Check it works (without exposing the key)
- Run `infisical run --env=dev -- npm run import:sources -- --run ticketmaster --param citySlug=london-gb` and check `/admin/imports` for fetched/created counts.
- If you get 401, the key was copied wrong. If you get 429, you hit the quota, so wait for `Rate-Limit-Reset`.
- If a key ever leaks, regenerate it in **My Apps** and update Infisical or the admin UI.
