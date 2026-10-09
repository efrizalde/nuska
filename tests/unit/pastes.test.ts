import { describe, expect, it, vi } from "vitest";
import { MemoryPasteRepository } from "../../src/lib/pastes/memory-repository";
import { PasteService } from "../../src/lib/pastes/service";
import { PasteError } from "../../src/lib/pastes/model";

const now = new Date("2026-09-25T00:00:00.000Z");

function setup(generateSlug = () => "generated-paste") {
  const repository = new MemoryPasteRepository();
  return { repository, service: new PasteService(repository, generateSlug) };
}

describe("pastes", () => {
  it("creates, reads, updates, and deletes through the in-memory repository", async () => {
    const { service } = setup();
    const paste = await service.create({ slug: "hello-world", content: "Halo 世界" }, "digest", now);
    expect(paste).toMatchObject({ slug: "hello-world", title: null, content: "Halo 世界" });
    expect(paste).not.toHaveProperty("editKeyHash");
    expect(await service.get("hello-world", now)).toEqual(paste);
    const updated = await service.update("hello-world", { title: "Changed" }, () => {}, now);
    expect(updated.title).toBe("Changed");
    expect(updated).not.toHaveProperty("editKeyHash");
    await service.delete("hello-world", () => {}, now);
    await expect(service.get("hello-world", now)).rejects.toMatchObject({ code: "not_found" });
  });

  it("rejects reserved, malformed, and duplicate custom slugs", async () => {
    const { service } = setup();
    for (const slug of ["api", "new", "My-Paste", "-bad", "a/b", "ab"]) {
      await expect(service.create({ slug, content: "valid" }, "digest", now)).rejects.toBeInstanceOf(PasteError);
    }
    await service.create({ slug: "taken", content: "first" }, "digest", now);
    await expect(service.create({ slug: "taken", content: "second" }, "digest", now)).rejects.toMatchObject({ code: "conflict" });
  });

  it("retries generated collisions but never renames a custom slug", async () => {
    const slugs = ["taken", "taken", "available"];
    const { service } = setup(() => slugs.shift() ?? "taken");
    await service.create({ slug: "taken", content: "first" }, "digest", now);
    expect((await service.create({ content: "second" }, "digest", now)).slug).toBe("available");
    const exhausted = setup(() => "taken");
    await exhausted.service.create({ slug: "taken", content: "first" }, "digest", now);
    await expect(exhausted.service.create({ content: "second" }, "digest", now)).rejects.toMatchObject({ code: "conflict" });
  });

  it("measures UTF-8 bytes, not JavaScript string length", async () => {
    const { service } = setup();
    await expect(service.create({ content: "😊".repeat(131073) }, "digest", now)).rejects.toMatchObject({ code: "too_large" });
    expect((await service.create({ content: "😊".repeat(131072) }, "digest", now)).content).toHaveLength(262144);
  });

  it("enforces expiry on reads and inside guarded mutations", async () => {
    const { service } = setup();
    await service.create({ slug: "short-lived", content: "text", expiry: "1h" }, "digest", now);
    const expiredAt = new Date(now.getTime() + 60 * 60 * 1000);
    await expect(service.get("short-lived", expiredAt)).rejects.toMatchObject({ code: "expired" });
    await expect(service.update("short-lived", { content: "revived" }, () => {}, expiredAt)).rejects.toMatchObject({ code: "expired" });
    await expect(service.delete("short-lived", () => {}, expiredAt)).rejects.toMatchObject({ code: "expired" });
  });

  it("checks expiry at read completion when no clock is supplied", async () => {
    const { service } = setup();
    await service.create({ slug: "boundary", content: "text", expiry: "1h" }, "digest", now);
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(now.getTime() + 60 * 60 * 1000 - 1));
      const pending = service.get("boundary");
      vi.setSystemTime(new Date(now.getTime() + 60 * 60 * 1000));
      await expect(pending).rejects.toMatchObject({ code: "expired" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("checks authorization on the current record before mutating", async () => {
    const { service, repository } = setup();
    await service.create({ slug: "guarded", content: "original" }, "digest", now);
    const deny = () => { throw new PasteError("forbidden"); };
    await expect(service.update("guarded", { content: "changed" }, deny, now)).rejects.toMatchObject({ code: "forbidden" });
    await expect(service.delete("guarded", deny, now)).rejects.toMatchObject({ code: "forbidden" });
    expect((await repository.getBySlug("guarded"))?.content).toBe("original");
  });

  it("lets an unexpired author change expiry without reviving expired data", async () => {
    const { service } = setup();
    await service.create({ slug: "extend", content: "text", expiry: "1h" }, "digest", now);
    const later = new Date(now.getTime() + 30 * 60 * 1000);
    expect((await service.update("extend", { expiry: "never" }, () => {}, later)).expiresAt).toBeNull();
    expect((await service.get("extend", new Date(now.getTime() + 24 * 60 * 60 * 1000))).content).toBe("text");
  });
});
