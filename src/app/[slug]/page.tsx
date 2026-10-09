import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ActionIcon } from "../../components/action-icon";
import { CopyUrl } from "../../components/copy-url";
import { MarkdownEnhancer } from "../../components/markdown/enhance";
import { renderMarkdownHtml } from "../../lib/markdown/preview";
import { PasteError } from "../../lib/pastes/model";
import { pasteService } from "../../lib/pastes/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const load = cache((slug: string) => pasteService().get(slug));
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    const paste = await load((await params).slug);
    return { title: paste.title ?? paste.slug, robots: { index: false, follow: false } };
  } catch (error) {
    if (error instanceof PasteError && ["not_found", "invalid", "expired"].includes(error.code)) {
      return { title: "Paste unavailable", robots: { index: false, follow: false } };
    }
    throw error;
  }
}

export default async function PublishedPaste({ params }: Props) {
  const { slug } = await params;
  let paste;
  try {
    paste = await load(slug);
  } catch (error) {
    if (error instanceof PasteError && error.code === "expired") {
      return <main className="app-shell state-shell"><section className="glass-surface result-panel"><h1 className="text-2xl font-semibold">Paste expired</h1><p>This paste has reached its expiry date. It can no longer be read or edited.</p></section></main>;
    }
    if (error instanceof PasteError && ["not_found", "invalid"].includes(error.code)) notFound();
    throw error;
  }
  const html = await renderMarkdownHtml(paste.content);
  return (
    <main className="app-shell">
      <div className="glass-surface reader">
        <nav className="reader-actions" aria-label="Paste actions">
          <CopyUrl />
          <a href={`/${paste.slug}/raw`} aria-label="Raw Markdown" title="Raw Markdown"><ActionIcon name="source" /></a>
          <a href={`/${paste.slug}/edit`} aria-label="Edit paste" title="Edit paste"><ActionIcon name="edit" /></a>
        </nav>
        <article id={`paste-${slug}`} className="markdown-body" dangerouslySetInnerHTML={{ __html: html }} />
        <MarkdownEnhancer containerId={`paste-${slug}`} version={paste.updatedAt.getTime()} />
      </div>
    </main>
  );
}
