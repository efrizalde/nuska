import "server-only";
import { createHmac } from "node:crypto";
import { Timestamp } from "firebase-admin/firestore";
import { adminFirestore } from "../firebase/admin";
import { PasteError } from "./model";

export type LimitAction = "paste:create" | "paste:update" | "paste:delete" | "paste:share-image" | "markdown:preview" | "edit-key:failure" | "admin:login";

// action -> [max hits, window ms]
const LIMITS: Record<LimitAction, [number, number]> = {
  "paste:create": [10, 60 * 60 * 1000],
  "paste:update": [60, 60 * 60 * 1000],
  "paste:delete": [30, 60 * 60 * 1000],
  "markdown:preview": [120, 60 * 1000],
  "paste:share-image": [60, 60 * 1000],
  "edit-key:failure": [20, 15 * 60 * 1000],
  "admin:login": [10, 15 * 60 * 1000],
};

export interface RateLimiter {
  hit(action: LimitAction, key: string): Promise<void>;
  blocked(action: LimitAction, key: string): Promise<boolean>;
}

export function clientIp(request: { headers: Pick<Headers, "get"> }): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

function hmacKey(secret: string, action: LimitAction, ip: string): string {
  return createHmac("sha256", secret).update(`${action}:${ip}`).digest("hex").slice(0, 40);
}

function windowed(start: number | undefined, windowMs: number, now: number): boolean {
  return start === undefined || now - start >= windowMs;
}

class MemoryLimiter implements RateLimiter {
  private windows = new Map<string, { start: number; count: number }>();

  async blocked(action: LimitAction, key: string): Promise<boolean> {
    const [max, windowMs] = LIMITS[action];
    const entry = this.windows.get(key);
    return !!entry && !windowed(entry.start, windowMs, Date.now()) && entry.count >= max;
  }

  async hit(action: LimitAction, key: string): Promise<void> {
    const [, windowMs] = LIMITS[action];
    const now = Date.now();
    const entry = this.windows.get(key);
    if (windowed(entry?.start, windowMs, now)) {
      this.windows.set(key, { start: now, count: 1 });
    } else {
      entry!.count += 1;
    }
    if (this.windows.size > 10000) {
      for (const [k, v] of this.windows) if (windowed(v.start, windowMs, now)) this.windows.delete(k);
    }
    if (await this.blocked(action, key)) throw new PasteError("rate_limited");
  }
}

class FirestoreLimiter implements RateLimiter {
  private ref(action: LimitAction, key: string) {
    return adminFirestore().collection("rate_limits").doc(`${action}:${key}`);
  }

  async blocked(action: LimitAction, key: string): Promise<boolean> {
    const [max, windowMs] = LIMITS[action];
    const data = (await this.ref(action, key).get()).data();
    return !!data && !windowed(data.start, windowMs, Date.now()) && data.count >= max;
  }

  async hit(action: LimitAction, key: string): Promise<void> {
    const [max, windowMs] = LIMITS[action];
    const ref = this.ref(action, key);
    await adminFirestore().runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      const now = Date.now();
      const data = snap.data();
      if (!data || windowed(data.start, windowMs, now)) {
        tx.set(ref, { start: now, count: 1, expiresAt: Timestamp.fromMillis(now + windowMs) });
        return;
      }
      if (data.count >= max) throw new PasteError("rate_limited");
      tx.update(ref, { count: data.count + 1 });
    });
  }
}

let memory: MemoryLimiter | undefined;
let firestore: FirestoreLimiter | undefined;

export function rateLimiter(): RateLimiter {
  if (process.env.NODE_ENV !== "production") return (memory ??= new MemoryLimiter());
  return (firestore ??= new FirestoreLimiter());
}

function keyFor(action: LimitAction, ip: string): string {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") throw new PasteError("unavailable");
    return `${action}:dev`;
  }
  return hmacKey(secret, action, ip);
}

export async function limit(request: Request, action: LimitAction): Promise<void> {
  await rateLimiter().hit(action, keyFor(action, clientIp(request)));
}

export async function limitCheck(request: Request, action: LimitAction): Promise<void> {
  if (await rateLimiter().blocked(action, keyFor(action, clientIp(request)))) throw new PasteError("rate_limited");
}

/** Counted per client, so strangers guessing passwords can't lock the admin out. */
export async function limitAdminLogin(headers: Pick<Headers, "get">): Promise<void> {
  await rateLimiter().hit("admin:login", keyFor("admin:login", clientIp({ headers })));
}
