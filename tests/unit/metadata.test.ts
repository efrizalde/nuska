import { afterEach, describe, expect, it, vi } from "vitest";
import { metadata as site } from "../../src/app/layout";
import { metadata as home } from "../../src/app/page";
import { metadata as newPaste } from "../../src/app/new/page";
import { metadata as about } from "../../src/app/about/page";
import { metadata as mine } from "../../src/app/mine/page";
import { generateMetadata as published } from "../../src/app/[slug]/page";
import { generateMetadata as edit } from "../../src/app/[slug]/edit/page";
import { GET as raw } from "../../src/app/[slug]/raw/route";
import robots from "../../src/app/robots";
import sitemap from "../../src/app/sitemap";

vi.mock("server-only", () => ({}));
vi.mock("../../src/lib/pastes/server", () => ({
  pasteService: () => ({ get: async () => ({ title: "Example", slug: "example", content: "Test source", updatedAt: new Date("2026-10-09T00:00:00Z") }) }),
}));

afterEach(() => vi.unstubAllEnvs());

describe("site metadata and paste indexing", () => {
  it("gives public pages distinct branded metadata without inherited canonical URLs", () => {
    expect(home.title).toEqual({ absolute: "Nuska | Publish and share Markdown" });
    for (const [page, path] of [[home, "/"], [newPaste, "/new"], [about, "/about"]] as const) {
      expect(page.alternates?.canonical).toBe(path);
      expect(page.title).toEqual({ absolute: page.openGraph?.title });
      expect(page.openGraph).toMatchObject({ description: page.description, url: path, siteName: "Nuska", type: "website" });
      expect(page.openGraph).toHaveProperty("images", [expect.objectContaining({ url: "/opengraph-image", width: 1200, height: 630, type: "image/png" })]);
    }
    expect(new Set([home.description, newPaste.description, about.description]).size).toBe(3);
    expect(site.alternates?.canonical).toBeUndefined();
    expect(site.openGraph).not.toHaveProperty("url");
    expect(site.metadataBase).toMatchObject({ pathname: "/" });
  });

  it("lists only site-owned pages and lets crawlers read noindex directives", () => {
    vi.stubEnv("APP_URL", "https://nuska.example/ignored-path/");
    expect(sitemap().map((entry) => entry.url)).toEqual([
      "https://nuska.example/", "https://nuska.example/new", "https://nuska.example/about",
    ]);
    expect(robots()).toEqual({
      rules: { userAgent: "*", disallow: ["/api/"] },
      sitemap: "https://nuska.example/sitemap.xml",
    });
  });

  it("keeps published, edit, raw, and browser-local pages excluded from indexing", async () => {
    const context = { params: Promise.resolve({ slug: "example" }) };
    const paste = await published(context);
    for (const page of [paste, await edit(), mine]) {
      expect(page.robots).toEqual({ index: false, follow: false });
      expect(page.alternates?.canonical).toBeUndefined();
    }
    const response = await raw(new Request("https://nuska.example/example/raw"), context);
    expect(response.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });
});
