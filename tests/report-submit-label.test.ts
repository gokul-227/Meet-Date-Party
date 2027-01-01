import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { reportSubmitLabel } from "@/components/safety/report-or-block";

describe("report dialog submit button", () => {
  it("names exactly what will happen", () => {
    expect(reportSubmitLabel(true, false)).toBe("Send report");
    expect(reportSubmitLabel(true, true)).toBe("Report and block");
    expect(reportSubmitLabel(false, true)).toBe("Block");
    // Nothing written and nothing ticked: still says report (the form then asks for a reason), never "Block".
    expect(reportSubmitLabel(false, false)).toBe("Send report");
  });
  it("blocking uses the danger style and an icon in both report forms", () => {
    for (const f of ["src/components/safety/report-or-block.tsx", "src/components/dating/report.tsx"]) {
      const src = readFileSync(f, "utf8");
      expect(src).toContain("reportSubmitLabel(");
      expect(src).toMatch(/ui-btn--danger/);
      expect(src).toMatch(/<Ban size=\{16\}/);
    }
  });
});
