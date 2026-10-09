import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = process.env.APP_URL || "http://localhost:3000";
  return ["/", "/new", "/about"].map((path) => ({ url: new URL(path, base).href }));
}
