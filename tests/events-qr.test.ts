import { describe, it, expect } from "vitest";
import {
  encodeQr, formatBits, versionBits, rsDivisor, rsRemainder, interleave, dataCodewords, utf8,
  functionTemplate, placementOrder, maskFn, byteCapacity, qrSvgPath,
} from "@/lib/discovery/events-qr";

const readFormat = (m: boolean[][]) => {
  // First copy, bits 0..14 as placed by drawFormat
  const pos: [number, number][] = [];
  for (let i = 0; i <= 5; i++) pos.push([8, i]);
  pos.push([8, 7], [8, 8], [7, 8]);
  for (let i = 9; i < 15; i++) pos.push([14 - i, 8]);
  return pos.reduce((acc, [x, y], i) => acc | ((m[y][x] ? 1 : 0) << i), 0);
};

describe("QR encoder", () => {
  it("produces the published format strings for level M", () => {
    expect(formatBits(0).toString(2).padStart(15, "0")).toBe("101010000010010");
    expect(formatBits(5).toString(2).padStart(15, "0")).toBe("100000011001110");
  });
  it("produces the published version 7 information string", () => {
    expect(versionBits(7).toString(2).padStart(18, "0")).toBe("000111110010010100");
  });
  it("matches the known Reed-Solomon vector (1-M HELLO WORLD)", () => {
    const data = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
    expect(rsRemainder(data, rsDivisor(10))).toEqual([196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  });
  it("encodes byte-mode headers and padding", () => {
    const cw = dataCodewords(utf8("AB"), 1);
    expect(cw.length).toBe(16);
    expect(cw.slice(0, 4)).toEqual([0x40, 0x24, 0x14, 0x20]);
    expect(cw.slice(4, 8)).toEqual([0xec, 0x11, 0xec, 0x11]);
  });
  it("chooses the smallest version and draws finder/timing/dark module", () => {
    const qr = encodeQr("MDP-ABCD-EFGH-JKLM");
    expect(qr.version).toBe(2);
    expect(qr.size).toBe(25);
    for (const [cx, cy] of [[3, 3], [qr.size - 4, 3], [3, qr.size - 4]]) {
      expect(qr.modules[cy][cx]).toBe(true);
      expect(qr.modules[cy - 2][cx]).toBe(false);
      expect(qr.modules[cy - 3][cx]).toBe(true);
    }
    for (let i = 8; i < qr.size - 8; i++) expect(qr.modules[6][i]).toBe(i % 2 === 0);
    expect(qr.modules[qr.size - 8][8]).toBe(true);
    expect(readFormat(qr.modules)).toBe(formatBits(qr.mask));
  });
  it("round-trips codewords through placement and masking", () => {
    for (const text of ["MDP-ABCD-EFGH-JKLM", "https://example.org/events/some-long-slug-abc123?ticket=MDP-ABCD-EFGH-JKLM", "x".repeat(150)]) {
      const qr = encodeQr(text);
      const expected = interleave(dataCodewords(utf8(text), qr.version), qr.version);
      const order = placementOrder(functionTemplate(qr.version).isFunction);
      const bits = order.map(([x, y]) => qr.modules[y][x] !== maskFn(qr.mask)(x, y));
      const got: number[] = [];
      for (let i = 0; i + 8 <= bits.length && got.length < expected.length; i += 8) got.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | (b ? 1 : 0), 0));
      expect(got).toEqual(expected);
    }
  });
  it("draws version info for version >= 7 and rejects oversize input", () => {
    const qr = encodeQr("y".repeat(130));
    expect(qr.version).toBeGreaterThanOrEqual(7);
    const vb = versionBits(qr.version);
    for (let i = 0; i < 18; i++) expect(qr.modules[Math.floor(i / 3)][qr.size - 11 + (i % 3)]).toBe(((vb >>> i) & 1) === 1);
    expect(() => encodeQr("z".repeat(byteCapacity(10) + 1))).toThrow();
    expect(qrSvgPath(qr).viewBox).toBe(`0 0 ${qr.size + 8} ${qr.size + 8}`);
  });
});
