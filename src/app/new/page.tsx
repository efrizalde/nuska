import type { Metadata } from "next";
import { PasteEditor } from "../../components/editor/paste-editor";
import { exampleSource } from "../../lib/markdown/example";
import { renderMarkdownHtml } from "../../lib/markdown/preview";
import { shareImage } from "../../lib/metadata";

const title = "Markdown editor and preview | Nuska";
const description = "Write Markdown, preview the formatting, and publish an unlisted link. Includes examples for code, tables, math, and Mermaid diagrams.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/new" },
  openGraph: { title, description, url: "/new", siteName: "Nuska", type: "website", images: [shareImage] },
};

export default async function NewPaste() {
  const howExampleHtml = await renderMarkdownHtml(exampleSource);
  return (
    <main className="app-shell create-shell" aria-label="Create a paste">
      <PasteEditor mode="create" turnstileSiteKey={process.env.TURNSTILE_SITE_KEY || undefined} howExampleHtml={howExampleHtml} />
    </main>
  );
}
