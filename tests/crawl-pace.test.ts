import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it } from "vitest";
import { crawlGroup, crawlWait, CRAWL_PACE, resetCrawlBudgets } from "@/lib/crawlers";
import { proxy } from "@/proxy";

const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36";
const PERPLEXITY = "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)";
const group = (h: Record<string, string>) => crawlGroup(new Headers(h));
const open = (path: string, h: Record<string, string>) =>
  proxy(new NextRequest(`https://meet-date-party.com${path}`, { headers: { host: "meet-date-party.com", "cf-connecting-ip": "203.0.113.7", ...h } })).status;

beforeEach(resetCrawlBudgets);

describe("crawl pace", () => {
  it("never counts people, link previews or pages fetched for someone's question", () => {
    expect(group({ "user-agent": CHROME, "accept-language": "en", "cf-connecting-ip": "203.0.113.7" })).toBeNull();
    expect(group({ "user-agent": CHROME, "sec-fetch-mode": "navigate", "cf-connecting-ip": "203.0.113.7" })).toBeNull();
    for (const ua of ["facebookexternalhit/1.1", "WhatsApp/2.23", "Slackbot-LinkExpanding 1.0", "ChatGPT-User/1.0", "Perplexity-User/1.0", "Uptime-Kuma/1.23.17", "UptimeRobot/2.0"])
      expect(group({ "user-agent": ua, "cf-connecting-ip": "203.0.113.7" }), ua).toBeNull();
  });
  it("sorts search engines, AI search and unnamed automation", () => {
    expect(group({ "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)", "accept-language": "en" })).toBe("search");
    expect(group({ "user-agent": PERPLEXITY })).toBe("ai-search");
    expect(group({ "user-agent": CHROME, "cf-connecting-ip": "203.0.113.7" })).toBe("other");
    expect(group({ "user-agent": "", "cf-connecting-ip": "203.0.113.7" })).toBe("other");
    // No edge in front: tests and local work are never slowed.
    expect(group({ "user-agent": CHROME })).toBeNull();
    expect(group({ "user-agent": CHROME.replace("Chrome/", "HeadlessChrome/"), "accept-language": "en" })).toBeNull();
  });
  it("lets a burst through, then asks to wait, then lets the pace through again", () => {
    const { burst, perSecond } = CRAWL_PACE["ai-search"];
    for (let i = 0; i < burst; i++) expect(crawlWait("ai-search", 1, 1000)).toBe(0);
    expect(crawlWait("ai-search", 1, 1000)).toBeGreaterThanOrEqual(60);
    expect(crawlWait("search", 1, 1000)).toBe(0); // budgets are separate
    expect(crawlWait("ai-search", 1, 1000 + 1000 / perSecond)).toBe(0);
  });
  it("slows only the crawler: members, browsers, robots.txt and sitemaps stay open", () => {
    const bot = { "user-agent": PERPLEXITY };
    for (let i = 0; i < 40; i++) open(`/events/some-event-${i}`, bot);
    expect(open("/events/one-more", bot)).toBe(429);
    expect(open("/og/event/one-more", bot)).toBe(429);
    expect(open("/robots.txt", bot)).toBe(200);
    expect(open("/sitemaps/events-1.xml", bot)).toBe(200);
    expect(open("/events/one-more", { "user-agent": CHROME, "accept-language": "de" })).toBe(200);
    expect(open("/events/one-more", { ...bot, cookie: "sid=x" })).toBe(200);
  });
  it("tells the crawler when to come back and is never stored", () => {
    const req = () => proxy(new NextRequest("https://meet-date-party.com/events/a", { headers: { host: "meet-date-party.com", "user-agent": PERPLEXITY } }));
    let res = req();
    for (let i = 0; i < 40 && res.status !== 429; i++) res = req();
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThanOrEqual(60);
    expect(res.headers.get("cache-control")).toBe("no-store");
  });
});
