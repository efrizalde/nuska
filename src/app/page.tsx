import type { Metadata } from "next";
import { PasteEditor } from "../components/editor/paste-editor";
import { exampleSource } from "../lib/markdown/example";
import { renderMarkdownHtml } from "../lib/markdown/preview";
import { shareImage } from "../lib/metadata";

const title = "Nuska | Publish and share Markdown";
const description = "Publish Markdown as an unlisted page with highlighted code, tables, math, and Mermaid diagrams. No account needed.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: "Nuska", type: "website", images: [shareImage] },
};

export default async function Home() {
  const howExampleHtml = await renderMarkdownHtml(exampleSource);
  return (
    <main className="app-shell create-shell" aria-label="Create a paste">
      <PasteEditor mode="create" turnstileSiteKey={process.env.TURNSTILE_SITE_KEY || undefined} howExampleHtml={howExampleHtml} />
    </main>
  );
}
