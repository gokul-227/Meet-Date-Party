import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { FooterUpdates } from "@/components/footer-updates";
import { GET } from "@/app/api/banner/route";

const findUnique = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db", () => ({ db: { platformSetting: { findUnique } } }));

it("uses native keyboard controls for status and announcements", () => {
  const html = renderToStaticMarkup(createElement(FooterUpdates));
  expect(html).toContain('<a href="https://admin.meet-date-party.com/status">Service status</a>');
  expect(html).toMatch(/<summary[^>]*>What’s new<\/summary>/);
});

it("reads only the published banner and omits drafts and staff fields", async () => {
  findUnique.mockResolvedValueOnce({ value: { draft: "pending" } });
  expect(await (await GET()).json()).toEqual({ text: "" });
  expect(findUnique).toHaveBeenCalledWith({ where: { key: "site.maintenanceBanner" } });
  findUnique.mockResolvedValueOnce({ value: "Published", updatedBy: "staff" });
  expect(await (await GET()).json()).toEqual({ text: "Published" });
  findUnique.mockRejectedValueOnce(new Error());
  expect((await GET()).status).toBe(503);
});
