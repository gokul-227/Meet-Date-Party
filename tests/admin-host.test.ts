import { describe, it, expect } from "vitest";
import { adminHostDecision, statusPageRoute } from "@/lib/discovery/admin-host";
import { screenText, parseTerms } from "@/lib/discovery/admin-moderation";
import { validateSetting } from "@/lib/discovery/admin-config";

const H = "admin.meet-date-party.com";
describe("admin host routing (proxy)", () => {
  it("passes the public host through untouched", () => {
    for (const p of ["/", "/events", "/dating", "/administrator-tips"]) expect(adminHostDecision("meet-date-party.com", p, H)).toEqual({ kind: "next" });
  });
  it("hides /admin and /admin/* on the public host (404)", () => {
    for (const p of ["/admin", "/admin/", "/admin/users", "/admin/moderation/x", "/ADMIN"]) expect(adminHostDecision("meet-date-party.com", p, H)).toEqual({ kind: "hidden" });
    for (const p of ["/dating/admin", "/dating/admin/photos"]) expect(adminHostDecision("meet-date-party.com", p, H)).toEqual({ kind: "hidden" });
    expect(adminHostDecision("meet-date-party.com", "/dating/plans", H)).toEqual({ kind: "next" });
    expect(adminHostDecision(H, "/admin/users", H)).toEqual({ kind: "next" });
    expect(adminHostDecision(H, "/dating/admin", H)).toEqual({ kind: "rewrite", pathname: "/admin/dating" });
  });
  it("rewrites the admin host root and bare module paths into /admin", () => {
    expect(adminHostDecision(H, "/", H)).toEqual({ kind: "rewrite", pathname: "/admin" });
    expect(adminHostDecision(H, "/home", H)).toEqual({ kind: "rewrite", pathname: "/admin" });
    expect(adminHostDecision(H, "/events", H)).toEqual({ kind: "rewrite", pathname: "/admin/events" });
    expect(adminHostDecision("ADMIN.meet-date-party.com:443", "/seo", H)).toEqual({ kind: "rewrite", pathname: "/admin/seo" });
  });
  it("serves admin, api, login, next assets, media and static files on the admin host", () => {
    for (const p of ["/admin", "/admin/audit", "/api/admin-v2/overview", "/login", "/_next/static/x.js", "/media/abc", "/favicon.ico", "/logo.svg"])
      expect(adminHostDecision(H, p, H)).toEqual({ kind: "next" });
  });
  it("sends public pages linked from the console to the public site", () => {
    for (const p of ["/events/summer-party", "/venues/club_1", "/communities/film", "/organizers/x", "/cities/berlin-de", "/go-together/abc", "/about", "/terms", "/contact"])
      expect(adminHostDecision(H, p, H)).toEqual({ kind: "redirect", pathname: p });
    expect(adminHostDecision(H, "/site", H)).toEqual({ kind: "redirect", pathname: "/" });
    expect(adminHostDecision(H, "/users/u1", H)).toEqual({ kind: "rewrite", pathname: "/admin/users/u1" });
  });
  it("404s odd paths on the admin host", () => {
    expect(adminHostDecision(H, "/a/b/c/d", H).kind).toBe("notFound");
    expect(adminHostDecision(H, "/%2e%2e/x", H).kind).toBe("notFound");
  });
  it("honors a custom ADMIN_HOST", () => {
    expect(adminHostDecision("admin.localhost", "/", "admin.localhost").kind).toBe("rewrite");
    expect(adminHostDecision(H, "/", "admin.localhost").kind).toBe("next");
  });
});

describe("abuse keyword screen", () => {
  it("matches whole words case-, accent- and leet-insensitively", () => {
    expect(screenText("You are a SCUMBAG", ["scumbag"]).ok).toBe(false);
    expect(screenText("sc0mbag? no: scumb4g", ["scumbag"]).hits).toEqual(["scumbag"]);
    expect(screenText("Scunthorpe is a town", ["scun"]).ok).toBe(true);
    expect(screenText("buy cheap  pills now", ["cheap pills"]).ok).toBe(false);
    expect(screenText("anything", []).ok).toBe(true);
  });
  it("parses only string arrays", () => {
    expect(parseTerms(["a", 1, "", "b"])).toEqual(["a", "b"]);
    expect(parseTerms("nope")).toEqual([]);
  });
});

describe("platform settings allow-list", () => {
  it("validates allow-listed keys and rejects others", () => {
    expect(validateSetting("creator.platformFeePercent", 25).ok).toBe(true);
    expect(validateSetting("creator.platformFeePercent", 250).ok).toBe(false);
    expect(validateSetting("moderation.blockedTerms", ["x"]).ok).toBe(true);
    expect(validateSetting("moderation.blockedTerms", "x").ok).toBe(false);
    expect(validateSetting("database.url", "x").ok).toBe(false);
  });
});

describe("statusPageRoute (public status page on the admin host)", () => {
  it("redirects /status to the product's status page", () => {
    expect(statusPageRoute("/status")).toBe("redirect");
    expect(statusPageRoute("/status/")).toBe("redirect");
  });
  it("proxies only the paths the status page loads", () => {
    for (const p of ["/status/mdp", "/assets/index-BBxTfFCS.js", "/api/status-page/mdp", "/api/status-page/heartbeat/mdp", "/api/status-page/mdp/manifest.json", "/api/entry-page", "/docker-latest-warning.js"])
      expect(statusPageRoute(p)).toBe("proxy");
  });
  it("never exposes the monitor dashboard or other products' pages", () => {
    for (const p of ["/dashboard", "/status/rap", "/api/status-page/asm", "/socket.io/", "/settings/general", "/assets/../x", "/api/console/users", "/admin"])
      expect(statusPageRoute(p)).toBeNull();
  });
});


it("keeps staff review and analytics separate from member endpoints", () => {
  for (const route of ["/api/appeals/review", "/api/gate-events/stats"]) {
    expect(adminHostDecision("meet-date-party.com", route, H).kind).toBe("notFound");
    expect(adminHostDecision(H, route, H).kind).toBe("next");
  }
  expect(adminHostDecision("meet-date-party.com", "/api/appeals", H).kind).toBe("next");
});
