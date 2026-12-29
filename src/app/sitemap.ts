import type { MetadataRoute } from "next";
import { configuredUrl } from "../lib/site-url";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = configuredUrl() || "http://localhost:3000";
  return ["/", "/new", "/about"].map((path) => ({ url: new URL(path, base).href }));
}
