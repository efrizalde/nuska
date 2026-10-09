import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { deleteApp, initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { adminFirestore } from "../../src/lib/firebase/admin";
import { FirestorePasteRepository } from "../../src/lib/pastes/firestore-repository";

vi.mock("server-only", () => ({}));
import { PasteError } from "../../src/lib/pastes/model";
import { PasteService } from "../../src/lib/pastes/service";

const enabled = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const app = enabled ? initializeApp({ projectId: "demo-nuska" }, `test-${randomUUID()}`) : null;
const db = app ? getFirestore(app) : null;
const repository = db ? new FirestorePasteRepository(db) : null;
const service = repository ? new PasteService(repository) : null;
const slugs: string[] = [];
const slug = () => {
  const value = randomUUID().replaceAll("-", "");
  slugs.push(value);
  return value;
};
const now = new Date("2026-09-25T00:00:00.000Z");

afterEach(async () => {
  if (db) await Promise.all(slugs.splice(0).map((value) => db.collection("pastes").doc(value).delete()));
});
afterAll(async () => { if (app) await deleteApp(app); });

describe.runIf(enabled)("Firestore paste repository", () => {
  it("initializes server-only Admin for the emulator without credentials", () => {
    expect(adminFirestore().collection("pastes").id).toBe("pastes");
  });

  it("rejects emulator use in production and requires production credentials", () => {
    try {
      vi.stubEnv("NODE_ENV", "production");
      expect(() => adminFirestore()).toThrow("Firestore emulator is not allowed in production");
      vi.stubEnv("FIRESTORE_EMULATOR_HOST", undefined);
      expect(() => adminFirestore()).toThrow();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("persists create, read, update, and delete using Firestore timestamps", async () => {
    const key = slug();
    const created = await service!.create({ slug: key, content: "Halo 世界", expiry: "1d" }, "digest", now);
    expect(await repository!.getBySlug(key)).toMatchObject({ ...created, editKeyHash: "digest" });
    expect(await service!.get(key, now)).toEqual(created);
    const updated = await service!.update(key, { content: "Changed" }, () => {}, now);
    expect((await repository!.getBySlug(key))?.content).toBe("Changed");
    expect(updated.expiresAt).toBeInstanceOf(Date);
    await service!.delete(key, () => {}, now);
    expect(await repository!.getBySlug(key)).toBeNull();
  });

  it("creates a custom slug once under concurrent requests", async () => {
    const key = slug();
    const attempts = await Promise.allSettled([
      service!.create({ slug: key, content: "first" }, "digest", now),
      service!.create({ slug: key, content: "second" }, "digest", now),
    ]);
    expect(attempts.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(attempts.filter((result) => result.status === "rejected").map((result) => (result as PromiseRejectedResult).reason.code)).toEqual(["conflict"]);
  });

  it("rechecks the current record on transaction retry before a concurrent mutation", async () => {
    const key = slug();
    await service!.create({ slug: key, content: "initial" }, "digest", now);
    const guard = (current: { content: string }) => {
      if (current.content !== "initial") throw new PasteError("forbidden");
    };
    const attempts = await Promise.allSettled([
      service!.update(key, { content: "first" }, guard, now),
      service!.update(key, { content: "second" }, guard, now),
    ]);
    expect(attempts.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(attempts.filter((result) => result.status === "rejected").map((result) => (result as PromiseRejectedResult).reason.code)).toEqual(["forbidden"]);
    await expect(service!.delete(key, () => { throw new PasteError("forbidden"); }, now)).rejects.toMatchObject({ code: "forbidden" });
    expect(await repository!.getBySlug(key)).not.toBeNull();
  });

  it("treats expired records as gone after physical removal", async () => {
    const key = slug();
    await service!.create({ slug: key, content: "text", expiry: "1h" }, "digest", now);
    const later = new Date(now.getTime() + 60 * 60 * 1000);
    await expect(service!.get(key, later)).rejects.toMatchObject({ code: "expired" });
    await expect(service!.update(key, { content: "new" }, () => {}, later)).rejects.toMatchObject({ code: "expired" });
    await repository!.delete(key, () => {});
    await expect(service!.get(key, later)).rejects.toMatchObject({ code: "not_found" });
  });
});
