import { expect, it } from "vitest";
import { leaveSite } from "@/lib/leave-site";

it("ends the form navigation with a page instead of a redirect the CSP would block", async () => {
  const res = leaveSite("https://provider.test/authorize?a=1&b=%22x");
  expect(res.status).toBe(200);
  expect(res.headers.get("location")).toBeNull();
  const html = await res.text();
  expect(html).toContain('http-equiv="refresh" content="0;url=https://provider.test/authorize?a=1&amp;b=%22x"');
  expect(html).toContain('href="https://provider.test/authorize?a=1&amp;b=%22x"');
});

it("escapes the target and refuses anything but https", async () => {
  const html = await leaveSite('https://provider.test/?q="><script>').text();
  expect(html).not.toContain("<script>");
  expect(() => leaveSite("javascript:alert(1)")).toThrow();
});
