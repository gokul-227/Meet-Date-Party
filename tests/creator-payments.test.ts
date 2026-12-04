import { describe, it, expect, vi } from "vitest";
vi.mock("@/lib/db", () => ({ db: {} }));
import { nextStatus, verifyCreatorEvent, signCreatorEvent, type CreatorEvent } from "@/lib/discovery/creator-payments";
import { HttpError } from "@/lib/security";

const secret = "test-secret-" + "x".repeat(20);
const ev = (o: Partial<CreatorEvent> = {}): CreatorEvent => ({ id: "evt_1", kind: "ppv", recordId: "pp_1", type: "payment.succeeded", timestamp: Date.now(), ...o });
const status = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return e instanceof HttpError ? e.status : "other";
  }
  return 0;
};

describe("PPV/tip state machine", () => {
  it("allows PENDING->SUCCEEDED|FAILED and SUCCEEDED->REFUNDED only", () => {
    expect(nextStatus("PENDING", "payment.succeeded")).toBe("SUCCEEDED");
    expect(nextStatus("PENDING", "payment.failed")).toBe("FAILED");
    expect(nextStatus("SUCCEEDED", "payment.refunded")).toBe("REFUNDED");
  });
  it("rejects replays and invalid transitions", () => {
    expect(nextStatus("SUCCEEDED", "payment.succeeded")).toBeNull();
    expect(nextStatus("PENDING", "payment.refunded")).toBeNull();
    expect(nextStatus("FAILED", "payment.succeeded")).toBeNull();
    expect(nextStatus("REFUNDED", "payment.succeeded")).toBeNull();
    expect(nextStatus("REFUNDED", "payment.refunded")).toBeNull();
    expect(nextStatus("SUCCEEDED", "payment.failed")).toBeNull();
  });
});

describe("signed creator event verification", () => {
  it("accepts a correctly signed fresh event", () => {
    const { raw, signature } = signCreatorEvent(ev(), secret);
    expect(verifyCreatorEvent(raw, signature, secret).recordId).toBe("pp_1");
  });
  it("rejects a missing, malformed or wrong signature with 401", () => {
    const { raw, signature } = signCreatorEvent(ev(), secret);
    expect(status(() => verifyCreatorEvent(raw, null, secret))).toBe(401);
    expect(status(() => verifyCreatorEvent(raw, "zz", secret))).toBe(401);
    expect(status(() => verifyCreatorEvent(raw, signCreatorEvent(ev(), "other-secret").signature, secret))).toBe(401);
    expect(status(() => verifyCreatorEvent(raw.replace("pp_1", "pp_2"), signature, secret))).toBe(401);
  });
  it("rejects stale events and a missing signing key", () => {
    const { raw, signature } = signCreatorEvent(ev({ timestamp: Date.now() - 600000 }), secret);
    expect(status(() => verifyCreatorEvent(raw, signature, secret))).toBe(400);
    expect(status(() => verifyCreatorEvent(raw, signature, undefined))).toBe(503);
  });
  it("rejects well-signed payloads with an unknown kind", () => {
    const raw = JSON.stringify({ ...ev(), kind: "subscription" });
    const { signature } = { signature: signCreatorEvent(ev(), secret).signature };
    expect(status(() => verifyCreatorEvent(raw, signature, secret))).toBe(401);
  });
});
