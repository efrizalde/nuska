import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const COOKIE = "nuska-admin";
const SESSION_SECONDS = 60 * 60;
const localSigningKey = randomBytes(32);

function password() {
  const configured = process.env.ADMIN_PASSWORD;
  if (configured && Buffer.byteLength(configured) >= 32) return configured;
  if (process.env.NODE_ENV !== "production" && process.env.FIRESTORE_EMULATOR_HOST) {
    return configured || "2202";
  }
}

export function adminEnabled() {
  return Boolean(password()) && (process.env.NODE_ENV !== "production" || Boolean(process.env.RATE_LIMIT_SECRET));
}

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

export function matchesAdminPassword(value: FormDataEntryValue | null) {
  const expected = password();
  return Boolean(expected && typeof value === "string" && value.length <= 1024 &&
    timingSafeEqual(digest(value), digest(expected)));
}

function signature(expires: string, secret: string) {
  const key = process.env.NODE_ENV === "production" ? secret : localSigningKey;
  return createHmac("sha256", key).update(`nuska-admin:${expires}:${digest(secret).toString("hex")}`).digest();
}

export async function hasAdminSession() {
  const secret = password();
  if (!secret || !adminEnabled()) return false;
  const token = (await cookies()).get(COOKIE)?.value ?? "";
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(token);
  return Boolean(match && Number(match[1]) > Date.now() &&
    timingSafeEqual(Buffer.from(match[2], "hex"), signature(match[1], secret)));
}

async function setSession(value: string, maxAge: number) {
  (await cookies()).set(COOKIE, value, {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "strict", path: "/admin", maxAge,
  });
}

export async function startAdminSession() {
  const secret = password();
  if (!secret || !adminEnabled()) throw new Error("Admin sign-in is disabled");
  const expires = String(Date.now() + SESSION_SECONDS * 1000);
  await setSession(`${expires}.${signature(expires, secret).toString("hex")}`, SESSION_SECONDS);
}

export async function endAdminSession() {
  await setSession("", 0);
}
