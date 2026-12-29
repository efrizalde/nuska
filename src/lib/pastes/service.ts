import { randomBytes } from "node:crypto";
import { PasteError, type PasteRecord, type PublicPaste } from "./model";
import type { PasteRepository } from "./repository";
import { expiresAt, validateCreate, validateSlug, validateUpdate } from "./validation";

function requireActive(record: PasteRecord, now: Date): void {
  if (record.expiresAt && record.expiresAt <= now) throw new PasteError("expired");
}

function publicPaste({ slug, title, content, createdAt, updatedAt, expiresAt }: PasteRecord): PublicPaste {
  return { slug, title, content, createdAt, updatedAt, expiresAt };
}

function deriveTitle(content: string): string | null {
  // Trim in steps on a short slice. One regex for the whole heading backtracks for seconds on long runs of spaces.
  const heading = /^#{1,6}[ \t]+(\S.*)$/m.exec(content)?.[1]?.slice(0, 1000).trimEnd().replace(/#+$/, "").trimEnd();
  const text = heading?.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[`*_~#]/g, "").trim();
  return text ? text.slice(0, 200) : null;
}

function slugify(text: string): string | null {
  const slug = text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64).replace(/-+$/g, "");
  return slug.length >= 3 ? slug : null;
}

function stamp(date: Date, seconds = false): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}-${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${seconds ? pad(date.getUTCSeconds()) : ""}`;
}

export class PasteService {
  constructor(
    private readonly repository: PasteRepository,
    private readonly generateSlug: () => string = () => randomBytes(10).toString("hex"),
  ) {}

  async create(input: unknown, editKeyHash: string, now = new Date()): Promise<PublicPaste> {
    const data = validateCreate(input);
    const title = data.title ?? deriveTitle(data.content);
    const base = data.slug ?? slugify(title ?? "");
    const candidates = [base, base && `${base}-${stamp(now)}`, base && `${base}-${stamp(now, true)}`, null, null];
    for (const candidate of candidates) {
      if (data.slug && candidate !== data.slug) break;
      let slug: string;
      try {
        slug = validateSlug(candidate ?? this.generateSlug());
      } catch (error) {
        if (data.slug || !candidate) throw error;
        continue;
      }
      const record: PasteRecord = {
        slug, title: title ?? null, content: data.content, visibility: "unlisted", editKeyHash,
        createdAt: now, updatedAt: now, expiresAt: expiresAt(data.expiry ?? "never", now),
      };
      try {
        await this.repository.create(record);
        return publicPaste(record);
      } catch (error) {
        if (!(error instanceof PasteError) || error.code !== "conflict" || data.slug) throw error;
      }
    }
    throw new PasteError("conflict");
  }

  async get(slug: string, now?: Date): Promise<PublicPaste> {
    const record = await this.repository.getBySlug(validateSlug(slug));
    if (!record) throw new PasteError("not_found");
    requireActive(record, now ?? new Date());
    return publicPaste(record);
  }

  async update(slug: string, input: unknown, authorize: (record: PasteRecord) => void, now?: Date): Promise<PublicPaste> {
    const data = validateUpdate(input);
    const updated = await this.repository.update(validateSlug(slug), (current) => {
      const time = now ?? new Date();
      requireActive(current, time);
      authorize(current);
      return {
        ...current, title: data.title === undefined ? current.title : data.title,
        content: data.content ?? current.content,
        expiresAt: data.expiry === undefined ? current.expiresAt : expiresAt(data.expiry, time),
        updatedAt: time,
      };
    });
    return publicPaste(updated);
  }

  async delete(slug: string, authorize: (record: PasteRecord) => void, now?: Date): Promise<void> {
    await this.repository.delete(validateSlug(slug), (current) => {
      requireActive(current, now ?? new Date());
      authorize(current);
    });
  }
}
