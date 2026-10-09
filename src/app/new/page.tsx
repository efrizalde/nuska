import { PasteEditor } from "../../components/editor/paste-editor";
import { exampleSource } from "../../lib/markdown/example";
import { renderMarkdownHtml } from "../../lib/markdown/preview";

export const metadata = { title: "New paste", description: "Write Markdown, check the preview, and publish a link you can share. No account needed. Save your edit key to make changes later." };

export default async function NewPaste() {
  const howExampleHtml = await renderMarkdownHtml(exampleSource);
  return (
    <main className="app-shell create-shell" aria-label="Create a paste">
      <PasteEditor mode="create" turnstileSiteKey={process.env.TURNSTILE_SITE_KEY || undefined} howExampleHtml={howExampleHtml} />
    </main>
  );
}
