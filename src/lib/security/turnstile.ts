import "server-only";
import { PasteError } from "../pastes/model";

export function turnstileEnabled(): boolean {
  return Boolean(process.env.TURNSTILE_SECRET_KEY && process.env.TURNSTILE_SITE_KEY);
}

export async function verifyTurnstile(token: unknown, ip: string): Promise<void> {
  if (!turnstileEnabled()) return;
  if (typeof token !== "string" || !token) throw new PasteError("forbidden");
  const body = new URLSearchParams({ secret: process.env.TURNSTILE_SECRET_KEY!, response: token });
  if (ip && ip !== "unknown") body.set("remoteip", ip);
  let result: { success?: boolean };
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(5000),
    });
    result = await response.json();
  } catch {
    throw new PasteError("unavailable");
  }
  if (!result.success) throw new PasteError("forbidden");
}
