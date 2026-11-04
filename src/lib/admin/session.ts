import "server-only";
import { createHash, createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies } from "next/headers";
import { AdminCredentialRepository, type AdminCredential } from "./credential-repository";

const COOKIE = "nuska-admin";
const SESSION_SECONDS = 60 * 60;
const localSigningKey = randomBytes(32);
const scrypt = promisify(scryptCallback);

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

async function credential() {
  const secret = password();
  if (!secret) return { secret, stored: null, active: null };
  const stored = await new AdminCredentialRepository().get();
  const anchor = digest(secret).toString("hex");
  return { secret, stored, active: stored?.anchor === anchor ? stored : null };
}

async function matches(value: FormDataEntryValue | null, secret: string, active: AdminCredential | null) {
  if (typeof value !== "string" || value.length > 1024) return false;
  if (active) {
    if (!/^[a-f0-9]{32}$/.test(active.salt) || !/^[a-f0-9]{128}$/.test(active.hash)) return false;
    const key = await scrypt(value, Buffer.from(active.salt, "hex"), 64) as Buffer;
    return timingSafeEqual(key, Buffer.from(active.hash, "hex"));
  }
  return timingSafeEqual(digest(value), digest(secret));
}

export async function matchesAdminPassword(value: FormDataEntryValue | null) {
  const expected = password();
  if (!expected) return false;
  const state = await credential();
  return matches(value, expected, state.active);
}

function signature(expires: string, secret: string, version: string) {
  const key = process.env.NODE_ENV === "production" ? secret : localSigningKey;
  return createHmac("sha256", key).update(`nuska-admin:${expires}:${digest(secret).toString("hex")}:${version}`).digest();
}

export async function hasAdminSession() {
  const secret = password();
  if (!secret || !adminEnabled()) return false;
  const token = (await cookies()).get(COOKIE)?.value ?? "";
  const match = /^(\d{13})\.([a-f0-9]{64})$/.exec(token);
  if (!match || Number(match[1]) <= Date.now()) return false;
  const { active } = await credential();
  return timingSafeEqual(Buffer.from(match[2], "hex"), signature(match[1], secret, active?.version ?? ""));
}

async function setSession(value: string, maxAge: number) {
  (await cookies()).set(COOKIE, value, {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "strict", path: "/admin", maxAge,
  });
}

export async function startAdminSession(value: FormDataEntryValue | null) {
  const secret = password();
  if (!secret || !adminEnabled()) throw new Error("Admin sign-in is disabled");
  const { active } = await credential();
  if (!(await matches(value, secret, active))) return false;
  const expires = String(Date.now() + SESSION_SECONDS * 1000);
  await setSession(`${expires}.${signature(expires, secret, active?.version ?? "").toString("hex")}`, SESSION_SECONDS);
  return true;
}

export async function changeAdminPassword(current: FormDataEntryValue | null, next: FormDataEntryValue | null) {
  if (!(await hasAdminSession())) return "expired" as const;
  if (typeof next !== "string" || Buffer.byteLength(next, "utf8") < 32 || Buffer.byteLength(next, "utf8") > 1024) return "invalid" as const;
  const state = await credential();
  if (!state.secret || !(await matches(current, state.secret, state.active))) return "incorrect" as const;
  const salt = randomBytes(16).toString("hex");
  const hash = (await scrypt(next, Buffer.from(salt, "hex"), 64) as Buffer).toString("hex");
  const saved = await new AdminCredentialRepository().replace(state.stored, {
    salt, hash, anchor: digest(state.secret).toString("hex"), version: randomBytes(32).toString("hex"),
  });
  if (!saved) return "changed" as const;
  await endAdminSession();
  return "ok" as const;
}

export async function endAdminSession() {
  await setSession("", 0);
}
