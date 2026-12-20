import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, it } from "vitest";
import { inflightRequests, installRequestCounter } from "@/lib/request-load";

const warnings: Error[] = [];
const onWarning = (w: Error) => warnings.push(w);
let server: http.Server;
let seen = -1;

beforeAll(async () => {
  installRequestCounter();
  process.on("warning", onWarning);
  server = http.createServer((_req, res) => {
    seen = inflightRequests();
    // What Next's rewrite proxy adds to one response: as many as Node allows by default.
    for (let i = 0; i < 10; i++) res.once("close", () => {});
    res.end("ok");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
});
afterAll(async () => {
  process.off("warning", onWarning);
  await new Promise((r) => server.close(r));
});

it("counts a request while it runs and adds no listener warning of its own", async () => {
  const r = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/page`);
  expect(await r.text()).toBe("ok");
  await new Promise((done) => setTimeout(done, 50));
  expect(seen).toBe(1);
  expect(inflightRequests()).toBe(0);
  expect(warnings.filter((w) => w.name === "MaxListenersExceededWarning")).toEqual([]);
});
