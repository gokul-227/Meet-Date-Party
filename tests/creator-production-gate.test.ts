import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
const findUnique = vi.fn();
const setting = vi.fn();
vi.mock("@/lib/db", () => ({ db: {
  creatorProfile: { findUnique: (...a: unknown[]) => findUnique(...a) },
  platformSetting: { findUnique: (...a: unknown[]) => setting(...a) },
} }));
import { requireProductionCreatorApproval, HttpError } from "@/lib/security";

const env = { ...process.env };
const adult = { ageConfirmedAt: new Date(), suspended: false };
function setEnv(nodeEnv: string, approved?: string) {
  (process.env as Record<string, string | undefined>).NODE_ENV = nodeEnv;
  if (approved === undefined) delete process.env.PRODUCTION_SAFETY_APPROVED;
  else process.env.PRODUCTION_SAFETY_APPROVED = approved;
}
async function status(p: Promise<unknown>) {
  try { await p; return 200; } catch (e) { return e instanceof HttpError ? e.status : 500; }
}

describe("production creator gate", () => {
  beforeEach(() => { findUnique.mockReset(); setting.mockReset(); setting.mockResolvedValue(null); });
  afterEach(() => { process.env = { ...env }; });

  it("is a no-op outside production", async () => {
    setEnv("test", "false");
    expect(await status(requireProductionCreatorApproval("u", { adult: true }))).toBe(200);
    expect(findUnique).not.toHaveBeenCalled();
  });
  it("allows non-adult content from approved creators without the safety flag", async () => {
    setEnv("production", "false");
    findUnique.mockResolvedValue({ verification: "APPROVED", user: adult });
    expect(await status(requireProductionCreatorApproval("u"))).toBe(200);
  });
  it("auto-approves 18+-checked creators unless manual approval is on", async () => {
    setEnv("production", "false");
    findUnique.mockResolvedValue({ verification: "NOT_SUBMITTED", user: adult });
    expect(await status(requireProductionCreatorApproval("u"))).toBe(200);
    findUnique.mockResolvedValue({ verification: "REJECTED", user: adult });
    expect(await status(requireProductionCreatorApproval("u"))).toBe(403);
    findUnique.mockResolvedValue({ verification: "PENDING", user: { ageConfirmedAt: null, suspended: false } });
    expect(await status(requireProductionCreatorApproval("u"))).toBe(403);
    findUnique.mockResolvedValue({ verification: "PENDING", user: { ...adult, suspended: true } });
    expect(await status(requireProductionCreatorApproval("u"))).toBe(403);
  });
  it("still requires approved verification when manual approval is on", async () => {
    setEnv("production", "false");
    setting.mockResolvedValue({ value: true });
    findUnique.mockResolvedValue({ verification: "PENDING", user: adult });
    expect(await status(requireProductionCreatorApproval("u"))).toBe(403);
    findUnique.mockResolvedValue({ verification: "APPROVED", user: adult });
    expect(await status(requireProductionCreatorApproval("u"))).toBe(200);
    findUnique.mockResolvedValue(null);
    expect(await status(requireProductionCreatorApproval("u"))).toBe(403);
  });
  it("blocks 18+ content unless PRODUCTION_SAFETY_APPROVED is true", async () => {
    findUnique.mockResolvedValue({ verification: "APPROVED", user: adult });
    for (const v of [undefined, "false", "1", "TRUE"]) {
      setEnv("production", v);
      expect(await status(requireProductionCreatorApproval("u", { adult: true }))).toBe(503);
    }
    setEnv("production", "true");
    expect(await status(requireProductionCreatorApproval("u", { adult: true }))).toBe(200);
  });
});
