import { expect, it } from "vitest";
import * as direct from "@/app/api/auth/oauth/[provider]/start/route";
import * as hosted from "@/app/api/auth/workos/start/route";

it("only starts social sign-in from same-origin POSTs", async () => {
  const req = new Request("https://example.test/start", { method: "POST", headers: { origin: "https://other.invalid" } });
  for (const route of [direct, hosted]) {
    expect(route).not.toHaveProperty("GET");
    expect((await route.POST(req, { params: Promise.resolve({ provider: "google" }) })).status).toBe(403);
  }
});
