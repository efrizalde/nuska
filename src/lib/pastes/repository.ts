import type { PasteRecord } from "./model";

export interface PasteRepository {
  create(record: PasteRecord): Promise<void>;
  getBySlug(slug: string): Promise<PasteRecord | null>;
  update(slug: string, mutate: (current: PasteRecord) => PasteRecord): Promise<PasteRecord>;
  delete(slug: string, guard: (current: PasteRecord) => void): Promise<void>;
}
