import { PasteError, type PasteRecord } from "./model";
import type { PasteRepository } from "./repository";

export class MemoryPasteRepository implements PasteRepository {
  private readonly records = new Map<string, PasteRecord>();

  async create(record: PasteRecord): Promise<void> {
    if (this.records.has(record.slug)) throw new PasteError("conflict");
    this.records.set(record.slug, structuredClone(record));
  }

  async getBySlug(slug: string): Promise<PasteRecord | null> {
    const record = this.records.get(slug);
    return record ? structuredClone(record) : null;
  }

  async update(slug: string, mutate: (current: PasteRecord) => PasteRecord): Promise<PasteRecord> {
    const current = this.records.get(slug);
    if (!current) throw new PasteError("not_found");
    const next = mutate(structuredClone(current));
    this.records.set(slug, structuredClone(next));
    return structuredClone(next);
  }

  async delete(slug: string, guard: (current: PasteRecord) => void): Promise<void> {
    const current = this.records.get(slug);
    if (!current) throw new PasteError("not_found");
    guard(structuredClone(current));
    this.records.delete(slug);
  }
}
