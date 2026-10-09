import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export function createEditKey(): string {
  return randomBytes(32).toString("base64url");
}

export function digestEditKey(key: string, pepper: string): string {
  return createHmac("sha256", pepper).update(key).digest("hex");
}

export function verifyEditKey(key: string, digest: string, pepper: string): boolean {
  if (!/^[A-Za-z0-9_-]{43}$/.test(key) || !/^[a-f0-9]{64}$/.test(digest)) return false;
  return timingSafeEqual(Buffer.from(digestEditKey(key, pepper), "hex"), Buffer.from(digest, "hex"));
}
