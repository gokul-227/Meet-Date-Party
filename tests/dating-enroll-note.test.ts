import { expect, it, vi } from "vitest";
vi.mock("next/navigation", () => ({ usePathname: () => "/dating/safety", useRouter: () => ({}) }));
const { enrollmentNote } = await import("@/components/dating/dating-app");

it("explains a menu link to a dating page that needs a profile, with a public page to read now", () => {
  expect(enrollmentNote("/dating/safety")).toEqual(["The dating safety center", "/safety", "Read the safety guide now"]);
  expect(enrollmentNote("/dating/plans")?.[1]).toBe("/pricing");
  expect(enrollmentNote("/dating/discover")).toBeNull();
  expect(enrollmentNote(null)).toBeNull();
});
