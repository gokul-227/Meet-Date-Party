import { clientIp } from "./login-code";
import { hash, rateLimit } from "./security";

export async function clientLimit(req: Request, key: string, max: number, seconds = 60) {
  await rateLimit(`${key}:${hash(clientIp(req))}`, max, seconds);
  // Rejected retries must not consume the shared provider allowance.
  await rateLimit(`${key}:overall`, max * 100, seconds);
}
