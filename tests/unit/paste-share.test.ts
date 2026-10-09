import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../src/app/[slug]/share-image/route";
import { generateMetadata } from "../../src/app/[slug]/page";
import { markdownExcerpt } from "../../src/lib/markdown/excerpt";
import { PasteError } from "../../src/lib/pastes/model";

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("../../src/lib/pastes/server", () => ({ pasteService: () => ({ get }) }));

const paste = {
  slug: "example", title: "Notes for tomorrow", content: "# Notes for tomorrow\n\nA **useful** paragraph with [a link](https://example.com).",
  updatedAt: new Date("2026-10-09T00:00:00Z"),
};
const context = { params: Promise.resolve({ slug: "example" }) };
const request = () => new Request("https://nuska.example/example/share-image");

afterEach(() => { vi.unstubAllEnvs(); get.mockReset(); });

describe("paste share previews", () => {
  it("extracts bounded plain text without HTML, image URLs, headings, or diagram source", () => {
    expect(markdownExcerpt(`${paste.content}\n\n<script>secret</script>\n\n![photo](https://example.com/photo.png)\n\n\`\`\`mermaid\ngraph TD; A-->B\n\`\`\``))
      .toBe("A useful paragraph with a link.");
    const excerpt = markdownExcerpt("🙂".repeat(300));
    expect(Array.from(excerpt)).toHaveLength(200);
    expect(excerpt.endsWith("...")).toBe(true);
    expect(excerpt).not.toContain("\ufffd");
  });

  it("uses paste title, excerpt, and versioned image URL while preserving noindex", async () => {
    get.mockResolvedValue(paste);
    const metadata = await generateMetadata(context);
    expect(metadata.description).toBe("A useful paragraph with a link.");
    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.openGraph).toMatchObject({ title: paste.title, description: metadata.description, url: "/example", images: [expect.objectContaining({ url: `/example/share-image?v=${paste.updatedAt.getTime()}`, alt: paste.title })] });
    expect(metadata.twitter).toMatchObject({ title: paste.title, description: metadata.description, card: "summary_large_image", images: metadata.openGraph?.images });
    expect(metadata.alternates?.canonical).toBeUndefined();
  });

  it("renders a noncacheable paste PNG with noindex", async () => {
    get.mockResolvedValue(paste);
    const response = await GET(request(), context);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/png");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
    const bytes = await response.arrayBuffer();
    expect(Array.from(new Uint8Array(bytes, 0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    expect(new DataView(bytes).getUint32(16)).toBe(1200);
    expect(new DataView(bytes).getUint32(20)).toBe(630);
  });

  it.each([["expired", 410], ["not_found", 404]] as const)("removes content from %s previews", async (code, status) => {
    get.mockRejectedValue(new PasteError(code));
    const metadata = await generateMetadata(context);
    expect(metadata.description).toBe("This paste is unavailable.");
    expect(JSON.stringify(metadata)).not.toContain(paste.title);
    expect(metadata.openGraph).toHaveProperty("images", [expect.objectContaining({ url: "/opengraph-image" })]);
    const response = await GET(request(), context);
    expect(response.status).toBe(status);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).not.toContain(paste.content);
  });

  it("fails closed before reading content when production limiting is unavailable", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RATE_LIMIT_SECRET", undefined);
    const response = await GET(request(), context);
    expect(response.status).toBe(503);
    expect(get).not.toHaveBeenCalled();
  });
});
