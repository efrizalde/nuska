import "server-only";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { z } from "zod";

let cached: { key: string; db: Firestore } | undefined;

export function adminFirestore(): Firestore {
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  if (emulator && process.env.NODE_ENV === "production") throw new Error("Firestore emulator is not allowed in production");
  const key = `${process.env.NODE_ENV ?? ""}:${emulator ?? ""}:${process.env.FIREBASE_PROJECT_ID ?? ""}:${process.env.GCLOUD_PROJECT ?? ""}:${process.env.FIREBASE_CLIENT_EMAIL ?? ""}:${Boolean(process.env.FIREBASE_PRIVATE_KEY)}`;
  if (cached?.key === key) return cached.db;
  const projectId = z.string().min(1).parse(process.env.FIREBASE_PROJECT_ID ?? (emulator ? process.env.GCLOUD_PROJECT : undefined));
  const credentials = emulator ? undefined : z.object({
    clientEmail: z.string().email(),
    privateKey: z.string().min(1),
  }).parse({ clientEmail: process.env.FIREBASE_CLIENT_EMAIL, privateKey: process.env.FIREBASE_PRIVATE_KEY });
  const app = getApps().find((existing) => existing.name === "nuska") ?? initializeApp({
    projectId,
    ...(credentials && { credential: cert({
      projectId, clientEmail: credentials.clientEmail, privateKey: credentials.privateKey.replace(/\\n/g, "\n"),
    }) }),
  }, "nuska");
  const db = getFirestore(app);
  cached = { key, db };
  return db;
}
