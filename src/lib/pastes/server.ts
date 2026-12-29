import "server-only";
import { adminFirestore } from "../firebase/admin";
import { configuredUrl } from "../site-url";
import { FirestorePasteRepository } from "./firestore-repository";
import { PasteError } from "./model";
import { PasteService } from "./service";

export function pasteService(): PasteService {
  return new PasteService(new FirestorePasteRepository(adminFirestore()));
}

export function editKeyPepper(): string {
  const pepper = process.env.EDIT_KEY_PEPPER;
  if (!pepper || Buffer.byteLength(pepper, "utf8") < 32) throw new PasteError("unavailable");
  return pepper;
}

export function appOrigin(): string {
  const value = configuredUrl();
  if (!value) throw new PasteError("unavailable");
  let url: URL;
  try { url = new URL(value); } catch { throw new PasteError("unavailable"); }
  if (!["http:", "https:"].includes(url.protocol) || (process.env.NODE_ENV === "production" && url.protocol !== "https:")) {
    throw new PasteError("unavailable");
  }
  return url.origin;
}
