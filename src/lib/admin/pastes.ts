import "server-only";
import { adminFirestore } from "../firebase/admin";
import { FirestorePasteRepository } from "../pastes/firestore-repository";
import { PasteError } from "../pastes/model";
import { validateSlug } from "../pastes/validation";
import { hasAdminSession } from "./session";

export async function listAdminPastes(after?: string) {
  if (!(await hasAdminSession())) throw new PasteError("forbidden");
  const page = await new FirestorePasteRepository(adminFirestore()).listSummaries(after && validateSlug(after));
  return { ...page, readAt: Date.now() };
}

export async function deleteAdminPaste(slug: string, createdAt: string) {
  if (!(await hasAdminSession())) throw new PasteError("forbidden");
  await new FirestorePasteRepository(adminFirestore()).delete(validateSlug(slug), (record) => {
    if (record.createdAt.toISOString() !== createdAt) throw new PasteError("conflict");
  });
}
