export type PasteRecord = {
  slug: string;
  title: string | null;
  content: string;
  visibility: "unlisted";
  editKeyHash: string;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date | null;
};

export type PublicPaste = Pick<PasteRecord, "slug" | "title" | "content" | "createdAt" | "updatedAt" | "expiresAt">;
export type PasteSummary = Pick<PasteRecord, "slug" | "title" | "createdAt" | "expiresAt">;

export type PasteErrorCode = "invalid" | "too_large" | "conflict" | "not_found" | "expired" | "forbidden" | "unavailable" | "rate_limited";

export class PasteError extends Error {
  constructor(readonly code: PasteErrorCode, readonly field?: string) {
    super(code);
    this.name = "PasteError";
  }
}
