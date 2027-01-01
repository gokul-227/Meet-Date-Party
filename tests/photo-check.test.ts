import { expect, it } from "vitest";
import { classify, score } from "../scripts/photo/check";
import sharp from "sharp";
it("requires both staff clearance and strong evidence", () => {
  const safe = [0, 0, 0.999, 0.001, 0];
  expect(classify(safe, true, 99, 98)).toBe("safe");
  expect(classify(safe, false, 99, 98)).toBe("doubtful");
  expect(classify([0, 0, 0.7, 0.3, 0], true, 99, 98)).toBe("doubtful");
  expect(classify([0, 0, 0, 1, 0], false, 99, 98)).toBe("forbidden");
  expect(classify(null, true, 99, 98)).toBe("doubtful");
});
it("fails closed on broken, oversized, missing and timed out inputs", async () => {
  const sample = await sharp({
    create: { width: 64, height: 64, channels: 3, background: "blue" },
  })
    .webp()
    .toBuffer();
  expect(await score(Buffer.alloc(9000000))).toBeNull();
  expect(await score(Buffer.from("broken"))).toBeNull();
  expect(await score(sample, 1)).toBeNull();
  expect(await score(sample, 5000, "missing")).toBeNull();
  expect(await score(sample)).toHaveLength(5);
}, 20000);
