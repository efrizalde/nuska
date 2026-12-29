import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ActionIcon } from "../../components/action-icon";
import { CopyUrl } from "../../components/copy-url";
import { MarkdownEnhancer } from "../../components/markdown/enhance";
import { PasteStatus } from "../../components/paste-status";
import { SavePdf } from "../../components/save-pdf";
import { renderMarkdownHtml } from "../../lib/markdown/preview";
import { markdownExcerpt } from "../../lib/markdown/excerpt";
import { shareImage } from "../../lib/metadata";
import { PasteError } from "../../lib/pastes/model";
import { pasteService } from "../../lib/pastes/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const load = cache(async (slug: string) => ({ ...await pasteService().get(slug), readAt: Date.now() }));
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    const paste = await load((await params).slug);
    const title = paste.title ?? paste.slug;
    const description = markdownExcerpt(paste.content);
    const image = { ...shareImage, url: `/${paste.slug}/share-image?v=${paste.updatedAt.getTime()}`, alt: title };
    return {
      title, description,
      robots: { index: false, follow: false },
      openGraph: { title, description, url: `/${paste.slug}`, siteName: "Nuska", type: "article", images: [image] },
      twitter: { card: "summary_large_image", title, description, images: [image] },
    };
  } catch (error) {
    if (error instanceof PasteError && ["not_found", "invalid", "expired"].includes(error.code)) {
      return {
        title: "Paste unavailable", description: "This paste is unavailable.",
        robots: { index: false, follow: false },
        openGraph: { title: "Paste unavailable", description: "This paste is unavailable.", images: [shareImage] },
        twitter: { card: "summary_large_image", title: "Paste unavailable", description: "This paste is unavailable.", images: [shareImage] },
      };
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
      return <main className="app-shell state-shell"><section className="glass-surface result-panel"><h1 className="text-2xl font-semibold">Paste expired</h1><p>This paste has reached its expiry date. It can no longer be read or edited.</p><p><Link href="/new" className="button secondary">Write a new paste</Link></p></section></main>;
    }
    if (error instanceof PasteError && ["not_found", "invalid"].includes(error.code)) notFound();
    throw error;
  }
  const html = await renderMarkdownHtml(paste.content);
  return (
    <main className="app-shell">
      <div className="glass-surface reader">
        <header className="reader-bar">
          <PasteStatus expiresAt={paste.expiresAt?.getTime() ?? null} updatedAt={paste.updatedAt.getTime()} renderedAt={paste.readAt} />
          <nav className="reader-actions" aria-label="Paste actions">
            <CopyUrl />
            <SavePdf containerId={`paste-${slug}`} />
            <a href={`/${paste.slug}/raw`} aria-label="Raw Markdown" title="Raw Markdown"><ActionIcon name="source" /></a>
            <a href={`/${paste.slug}/edit`} aria-label="Edit paste" title="Edit paste"><ActionIcon name="edit" /></a>
          </nav>
        </header>
        <article id={`paste-${slug}`} className="markdown-body" dangerouslySetInnerHTML={{ __html: html }} />
        <MarkdownEnhancer containerId={`paste-${slug}`} version={paste.updatedAt.getTime()} />
      </div>
    </main>
  );
}
