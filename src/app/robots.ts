import type { MetadataRoute } from "next";
import { configuredUrl } from "../lib/site-url";

export default function robots(): MetadataRoute.Robots {
  return {
    // Crawlers must reach noindex pages to see their indexing directive.
    rules: { userAgent: "*", disallow: ["/api/"] },
    sitemap: new URL("/sitemap.xml", configuredUrl() || "http://localhost:3000").href,
  };
}
