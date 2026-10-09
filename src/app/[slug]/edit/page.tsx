import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PasteEditor } from "../../../components/editor/paste-editor";
import { exampleSource } from "../../../lib/markdown/example";
import { renderMarkdownHtml } from "../../../lib/markdown/preview";
import { PasteError } from "../../../lib/pastes/model";
import { pasteService } from "../../../lib/pastes/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata(): Promise<Metadata> {
  return { title: "Edit paste", robots: { index: false, follow: false } };
}

export default async function EditPaste({ params }: Props) {
  const { slug } = await params;
  let paste;
  try {
    paste = await pasteService().get(slug);
  } catch (error) {
    if (error instanceof PasteError && error.code === "expired") {
      return <main className="app-shell"><section className="glass-surface result-panel"><h1 className="text-2xl font-semibold">Paste expired</h1><p>This paste has reached its expiry date. It can no longer be read or edited.</p></section></main>;
    }
    if (error instanceof PasteError && ["not_found", "invalid"].includes(error.code)) notFound();
    throw error;
  }
  return (
    <main className="app-shell">
      <div className="page-intro">
        <h1>Edit paste</h1>
        <p><a href={`/${paste.slug}`}>View published paste</a></p>
      </div>
      <PasteEditor mode="edit" slug={paste.slug} initialTitle={paste.title} initialContent={paste.content} howExampleHtml={await renderMarkdownHtml(exampleSource)} />
    </main>
  );
}
