import { describe, it, expect } from "vitest";
import { euroToCents, centsToEuro, euroError } from "@/lib/euro-input";

describe("euro price input", () => {
  it("parses euros with up to 2 decimals to cents", () => {
    expect(euroToCents("4.99")).toBe(499);
    expect(euroToCents("4,99")).toBe(499);
    expect(euroToCents("10")).toBe(1000);
    expect(euroToCents("0.5")).toBe(50);
    expect(euroToCents(" 1000.00 ")).toBe(100000);
    expect(euroToCents("0.07")).toBe(7);
  });
  it("rejects invalid amounts", () => {
    for (const v of ["4.999", "-1", "1e3", "abc", "4.", ".5", "1.2.3", "€4"]) expect(euroToCents(v)).toBeNaN();
    expect(euroToCents("")).toBeNull();
  });
  it("formats cents and validates ranges", () => {
    expect(centsToEuro(499)).toBe("4.99");
    expect(centsToEuro(null)).toBe("");
    expect(euroError("0.99", { min: 100 })).toMatch(/minimum is €1.00/);
    expect(euroError("1000.01", { max: 100000 })).toMatch(/maximum/);
    expect(euroError("", { required: false })).toBe("");
    expect(euroError("")).toMatch(/Enter a price/);
    expect(euroError("4.99", { min: 100 })).toBe("");
  });
});
