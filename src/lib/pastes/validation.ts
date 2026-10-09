import { z } from "zod";
import { PasteError } from "./model";

const reserved = new Set([
  "api", "new", "mine", "about", "edit", "raw", "admin", "login", "logout", "signup",
  "register", "settings", "dashboard", "robots", "robots.txt", "sitemap", "sitemap.xml", "favicon.ico",
]);

const slugSchema = z.string().regex(/^(?=.{3,80}$)[a-z0-9]+(?:-[a-z0-9]+)*$/).refine((slug) => !reserved.has(slug));
const expirySchema = z.enum(["never", "1h", "1d", "7d", "30d"]);
const fields = { title: z.string().max(200).nullable(), content: z.string().min(1), expiry: expirySchema };
const createSchema = z.object({ slug: slugSchema.optional(), title: fields.title.optional(), content: fields.content, expiry: expirySchema.optional() });
const updateSchema = z.object({ title: fields.title.optional(), content: fields.content.optional(), expiry: expirySchema.optional() }).refine((value) => Object.keys(value).length > 0);

export type CreatePasteInput = z.input<typeof createSchema>;
export type UpdatePasteInput = z.input<typeof updateSchema>;
export type Expiry = z.infer<typeof expirySchema>;

export function validateSlug(value: string): string {
  const result = slugSchema.safeParse(value);
  if (!result.success) throw new PasteError("invalid", "slug");
  return result.data;
}

function checkBytes(content: string | undefined): void {
  if (content !== undefined && new TextEncoder().encode(content).length > 512 * 1024) throw new PasteError("too_large", "content");
}

export function validateCreate(value: unknown) {
  const result = createSchema.safeParse(value);
  if (!result.success) throw new PasteError("invalid", String(result.error.issues[0]?.path[0] ?? "content"));
  checkBytes(result.data.content);
  return result.data;
}

export function validateUpdate(value: unknown) {
  const result = updateSchema.safeParse(value);
  if (!result.success) throw new PasteError("invalid", String(result.error.issues[0]?.path[0] ?? "content"));
  checkBytes(result.data.content);
  return result.data;
}

export function expiresAt(expiry: Expiry, now: Date): Date | null {
  const durations: Record<Exclude<Expiry, "never">, number> = {
    "1h": 60 * 60 * 1000,
    "1d": 24 * 60 * 60 * 1000,
    "7d": 7 * 24 * 60 * 60 * 1000,
    "30d": 30 * 24 * 60 * 60 * 1000,
  };
  return expiry === "never" ? null : new Date(now.getTime() + durations[expiry]);
}
