import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { AdminRefunds } from "@/components/admin/billing";

const state = vi.hoisted(() => ({ rows: [], error: "" }));
vi.mock("@/components/admin/kit", async (original) => ({
  ...await original<typeof import("@/components/admin/kit")>(),
  useAdmin: () => ({ data: state, reload: vi.fn() }),
}));

it("distinguishes an unavailable charge list from a successful empty result", () => {
  expect(renderToStaticMarkup(<AdminRefunds />)).toContain("No charges recorded yet");
  state.error = "Internal billing detail";
  const html = renderToStaticMarkup(<AdminRefunds />);
  expect(html).toContain("Test charges are unavailable");
  expect(html).not.toContain("Internal billing detail");
  expect(html).not.toContain("No charges recorded yet");
  expect(html).not.toContain("Try again");
  expect(html).toContain('href="/admin/purchases"');
});
