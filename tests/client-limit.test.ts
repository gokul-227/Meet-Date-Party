import { expect, it, vi } from "vitest";
import { clientLimit } from "@/lib/client-limit";

const counts = new Map<string, number>();
vi.mock("@/lib/db", () => ({ db: {
  $queryRaw: (_sql: unknown, key: string) => {
    const count = (counts.get(key) ?? 0) + 1;
    counts.set(key, count);
    return [{ count }];
  },
} }));
vi.mock("@/lib/login-code", () => ({ clientIp: (req: Request) => req.headers.get("client") }));

it("isolates clients while retaining a provider ceiling", async () => {
  const hit = (client: string) => clientLimit(new Request("https://example.test", { headers: { client } }), "test", 1);
  await hit("first");
  await expect(hit("first")).rejects.toMatchObject({ status: 429 });
  await hit("second");
  for (let i = 2; i < 100; i++) await hit(String(i));
  await expect(hit("last")).rejects.toMatchObject({ status: 429 });
});
