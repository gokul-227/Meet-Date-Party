import { expect, it } from "vitest";
import { retainedResults } from "@/components/discovery/soc-ui";

it("keeps results on refresh but clears them on a failed city or filter change", () => {
  const previous = { key: "discover?city=berlin#3", data: { totalUpcoming: 1 } };
  expect(retainedResults(previous, "discover?city=berlin")).toBe(previous.data);
  expect(retainedResults(previous, "discover?city=bern")).toBeNull();
  expect(retainedResults(previous, "discover?city=ber")).toBeNull();
  expect(retainedResults(previous, null)).toBeNull();
});
