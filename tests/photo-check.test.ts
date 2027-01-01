import { expect, it } from "vitest";
import { classify, score } from "../scripts/photo/check";
import sharp from "sharp";
it("publishes clearly harmless photos of members in good standing and nothing else", () => {
  const portrait = [0.003, 0, 0.927, 0.006, 0.064]; // measured on an ordinary group photo
  expect(classify(portrait, true, 90, 98)).toBe("safe");
  expect(classify(portrait, false, 90, 98)).toBe("doubtful");
  expect(classify([0, 0, 0.94, 0.06, 0], true, 90, 98)).toBe("doubtful");
  expect(classify([0, 0, 0.8, 0, 0.2], true, 90, 98)).toBe("doubtful");
  expect(classify([0, 0, 0, 1, 0], true, 90, 98)).toBe("forbidden");
  expect(classify(null, true, 90, 98)).toBe("doubtful");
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
