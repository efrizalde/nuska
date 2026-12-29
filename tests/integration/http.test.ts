import { randomUUID } from "node:crypto";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../../src/app/api/pastes/route";
import { DELETE, GET, PATCH } from "../../src/app/api/pastes/[slug]/route";
import { GET as RAW } from "../../src/app/[slug]/raw/route";
import PublishedPaste, { generateMetadata } from "../../src/app/[slug]/page";
import { renderMarkdownHtml } from "../../src/lib/markdown/preview";
import { adminFirestore } from "../../src/lib/firebase/admin";
import { FirestorePasteRepository } from "../../src/lib/pastes/firestore-repository";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", async (original) => ({ ...await original<typeof import("next/navigation")>(), useRouter: () => ({ refresh: vi.fn() }) }));

const enabled = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
const keys: string[] = [];
const slug = () => {
  const value = randomUUID().replaceAll("-", "");
  keys.push(value);
  return value;
};
const context = (value: string) => ({ params: Promise.resolve({ slug: value }) });
const request = (method: string, body: unknown, key?: string) => new Request("http://localhost:3000/api/pastes", {
  method, headers: { "Content-Type": "application/json", ...(key && { "X-Paste-Edit-Key": key }) },
  body: JSON.stringify(body),
});

afterEach(async () => {
  vi.unstubAllEnvs();
  if (enabled) await Promise.all(keys.splice(0).map((value) => adminFirestore().collection("pastes").doc(value).delete()));
});

describe.runIf(enabled)("paste HTTP handlers", () => {
  it("creates, reads, edits, serves original raw Markdown, and deletes without leaking keys or hashes", async () => {
    vi.stubEnv("EDIT_KEY_PEPPER", "integration-only-pepper-with-32-plus-bytes");
    vi.stubEnv("APP_URL", "http://localhost:3000");
    const name = slug();
    const source = "# Halo 世界\n\n🙂\n\n| A | B |\n| - | - |\n| satu | 世界 |";
    const created = await POST(request("POST", { slug: name, content: source }));
    expect(created.status).toBe(201);
    expect(created.headers.get("Cache-Control")).toBe("no-store");
    const data = await created.json() as { slug: string; url: string; editKey: string };
    expect(data.slug).toBe(name);
    expect(data.url).toBe(`http://localhost:3000/${name}`);
    expect(data.url).not.toContain(data.editKey);
    expect(JSON.stringify(data)).not.toContain("editKeyHash");
    const read = await GET(new Request(`http://localhost:3000/api/pastes/${name}`), context(name));
    expect((await read.json()).content).toBe(source);
    expect(await RAW(new Request(`http://localhost:3000/${name}/raw`), context(name)).then((response) => response.text())).toBe(source);
    const raw = await RAW(new Request(`http://localhost:3000/${name}/raw`), context(name));
    expect(raw.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(raw.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(raw.headers.get("X-Robots-Tag")).toContain("noindex");
    const page = renderToStaticMarkup(await PublishedPaste(context(name)));
    expect(page).toContain(await renderMarkdownHtml(source));
    expect(page).toContain('id="user-content-halo-世界"');
    expect(page).toContain('class="markdown-body"');
    expect(page).toContain("Never expires");
    expect((await generateMetadata(context(name))).robots).toEqual({ index: false, follow: false });
    expect((await PATCH(request("PATCH", { content: "Changed" }, "invalid"), context(name))).status).toBe(403);
    const updated = await PATCH(request("PATCH", { content: "Changed" }, data.editKey), context(name));
    expect(updated.status).toBe(200);
    expect(JSON.stringify(await updated.json())).not.toContain("editKeyHash");
    expect((await DELETE(new Request(`http://localhost:3000/api/pastes/${name}`, { method: "DELETE", headers: { "X-Paste-Edit-Key": data.editKey } }), context(name))).status).toBe(204);
    expect((await GET(new Request(`http://localhost:3000/api/pastes/${name}`), context(name))).status).toBe(404);
  });

  it("rejects duplicate, invalid, oversized, missing-key, and expired requests", async () => {
    vi.stubEnv("EDIT_KEY_PEPPER", "integration-only-pepper-with-32-plus-bytes");
    vi.stubEnv("APP_URL", "http://localhost:3000");
    const name = slug();
    expect((await POST(request("POST", { slug: name, content: "text" }))).status).toBe(201);
    expect((await POST(request("POST", { slug: name, content: "text" }))).status).toBe(409);
    expect((await POST(request("POST", { slug: "api", content: "text" }))).status).toBe(400);
    expect((await POST(request("POST", { content: "😊".repeat(131073) }))).status).toBe(413);
    expect((await PATCH(request("PATCH", { content: "changed" }), context(name))).status).toBe(403);
    const expired = slug();
    await new FirestorePasteRepository(adminFirestore()).create({
      slug: expired, title: null, content: "secret-expired-source", visibility: "unlisted", editKeyHash: "0".repeat(64),
      createdAt: new Date("2020-01-01"), updatedAt: new Date("2020-01-01"), expiresAt: new Date("2020-01-02"),
    });
    expect((await GET(new Request(`http://localhost:3000/api/pastes/${expired}`), context(expired))).status).toBe(410);
    expect((await RAW(new Request(`http://localhost:3000/${expired}/raw`), context(expired))).status).toBe(410);
    const expiredPage = renderToStaticMarkup(await PublishedPaste(context(expired)));
    expect(expiredPage).toContain("Paste expired");
    expect(expiredPage).not.toContain("secret-expired-source");
    expect((await generateMetadata(context(expired))).title).toBe("Paste unavailable");
  });

  it("fails closed on production writes", async () => {
    vi.stubEnv("NODE_ENV", "production");
    expect((await POST(request("POST", { slug: slug(), content: "text" }))).status).toBe(503);
  });
});
