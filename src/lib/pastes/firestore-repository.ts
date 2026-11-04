import "server-only";
import { FieldPath, Timestamp, type Firestore } from "firebase-admin/firestore";
import { PasteError, type PasteRecord, type PasteSummary } from "./model";
import type { PasteRepository } from "./repository";

type StoredPaste = Omit<PasteRecord, "createdAt" | "updatedAt" | "expiresAt"> & {
  createdAt: Timestamp;
  updatedAt: Timestamp;
  expiresAt: Timestamp | null;
};

function encode(record: PasteRecord): StoredPaste {
  return {
    ...record,
    createdAt: Timestamp.fromDate(record.createdAt),
    updatedAt: Timestamp.fromDate(record.updatedAt),
    expiresAt: record.expiresAt ? Timestamp.fromDate(record.expiresAt) : null,
  };
}

function decode(data: StoredPaste): PasteRecord {
  return {
    ...data,
    createdAt: data.createdAt.toDate(),
    updatedAt: data.updatedAt.toDate(),
    expiresAt: data.expiresAt?.toDate() ?? null,
  };
}

export class FirestorePasteRepository implements PasteRepository {
  constructor(private readonly db: Firestore) {}

  private ref(slug: string) {
    return this.db.collection("pastes").doc(slug);
  }

  async create(record: PasteRecord): Promise<void> {
    try {
      await this.ref(record.slug).create(encode(record));
    } catch (error) {
      if (error && typeof error === "object" && "code" in error && error.code === 6) throw new PasteError("conflict");
      throw error;
    }
  }

  async getBySlug(slug: string): Promise<PasteRecord | null> {
    const snapshot = await this.ref(slug).get();
    return snapshot.exists ? decode(snapshot.data() as StoredPaste) : null;
  }

  async listSummaries({ after, slug }: { after?: string; slug?: string }): Promise<{ rows: PasteSummary[]; next?: string }> {
    let query = this.db.collection("pastes").orderBy(FieldPath.documentId())
      .select("title", "createdAt", "expiresAt");
    if (slug) query = query.where(FieldPath.documentId(), "==", slug).limit(1);
    else query = (after ? query.startAfter(after) : query).limit(26);
    const { docs } = await query.get();
    const rows = docs.slice(0, 25).map((doc) => {
      const { title, createdAt, expiresAt } = doc.data() as Pick<StoredPaste, "title" | "createdAt" | "expiresAt">;
      return { slug: doc.id, title, createdAt: createdAt.toDate(), expiresAt: expiresAt?.toDate() ?? null };
    });
    return { rows, next: docs.length > 25 ? rows[24].slug : undefined };
  }

  async update(slug: string, mutate: (current: PasteRecord) => PasteRecord): Promise<PasteRecord> {
    return this.db.runTransaction(async (transaction) => {
      const ref = this.ref(slug);
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new PasteError("not_found");
      const next = mutate(decode(snapshot.data() as StoredPaste));
      transaction.update(ref, encode(next));
      return next;
    });
  }

  async delete(slug: string, guard: (current: PasteRecord) => void): Promise<void> {
    await this.db.runTransaction(async (transaction) => {
      const ref = this.ref(slug);
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new PasteError("not_found");
      guard(decode(snapshot.data() as StoredPaste));
      transaction.delete(ref);
    });
  }
}
