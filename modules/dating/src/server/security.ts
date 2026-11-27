import {
  randomBytes,
  scryptSync,
  timingSafeEqual,
  createHash,
} from "node:crypto";
export const hash = (s: string) => createHash("sha256").update(s).digest("hex");
export const token = () => randomBytes(32).toString("hex");
export function passwordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  return salt + ":" + scryptSync(password, salt, 64).toString("hex");
}
const dummyHash = passwordHash("unusable-dummy-password");
export function passwordValid(password: string, stored: string) {
  const usable = /^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored);
  const [salt, key] = (usable ? stored : dummyHash).split(":");
  const derived = scryptSync(password, salt, 64);
  return timingSafeEqual(derived, Buffer.from(key, "hex")) && usable;
}
export function age(dob: string | Date) {
  const d = new Date(dob),
    n = new Date();
  return (
    n.getUTCFullYear() -
    d.getUTCFullYear() -
    (n.getUTCMonth() < d.getUTCMonth() ||
    (n.getUTCMonth() === d.getUTCMonth() && n.getUTCDate() < d.getUTCDate())
      ? 1
      : 0)
  );
}
export function distance(a: number, b: number, c: number, d: number) {
  const r = Math.PI / 180,
    x =
      Math.sin(((c - a) * r) / 2) ** 2 +
      Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}
