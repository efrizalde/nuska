import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    // Crawlers must reach noindex pages to see their indexing directive.
    rules: { userAgent: "*", disallow: ["/api/"] },
    sitemap: new URL("/sitemap.xml", process.env.APP_URL || "http://localhost:3000").href,
  };
}
