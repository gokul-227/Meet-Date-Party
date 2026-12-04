// AES-256-GCM encryption for DataSource API keys (ADR-007). The key derives from env DATA_SOURCE_SECRET;
// storing is refused when it is unset. Plaintext keys are only decrypted inside the worker/import process.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function key(secret = process.env.DATA_SOURCE_SECRET) {
  if (!secret || secret.length < 16) throw new Error("DATA_SOURCE_SECRET is not set (min 16 chars); API keys cannot be stored.");
  return createHash("sha256").update(secret).digest();
}

export const canEncrypt = () => {
  const s = process.env.DATA_SOURCE_SECRET;
  return !!s && s.length >= 16;
};

/** Returns "v1:<iv>:<tag>:<ciphertext>" in base64url. */
export function encryptSecret(plain: string, secret?: string) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(secret), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), ct.toString("base64url")].join(":");
}

export function decryptSecret(blob: string, secret?: string) {
  const [v, iv, tag, ct] = blob.split(":");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("Unsupported ciphertext format.");
  const d = createDecipheriv("aes-256-gcm", key(secret), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
}
