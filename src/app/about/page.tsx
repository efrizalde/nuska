import type { Metadata } from "next";
import Link from "next/link";
import { MarkdownEnhancer } from "../../components/markdown/enhance";
import { exampleSource } from "../../lib/markdown/example";
import { renderMarkdownHtml } from "../../lib/markdown/preview";
import { shareImage } from "../../lib/metadata";

const title = "About Nuska | Markdown publishing without an account";
const description = "Learn how Nuska handles unlisted links, edit keys, browser drafts, expiry, and Markdown formatting before you publish.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/about" },
  openGraph: { title, description, url: "/about", siteName: "Nuska", type: "website", images: [shareImage] },
};

export default async function About() {
  const exampleHtml = await renderMarkdownHtml(exampleSource);
  return (
    <main className="app-shell">
      <article className="glass-surface reader">
        <div className="markdown-body">
          <h1>About Nuska</h1>
          <p>Nuska turns your Markdown into a page you can share. Write a note, paste some code, or explain an idea with a diagram. You don&apos;t need an account.</p>

          <h2>Write, preview, publish</h2>
          <p>Write in the Text tab and use Preview to check the formatting. When you publish, you get a link to share and an edit key to keep. You&apos;ll need that key if you want to change or delete the paste later.</p>

          <h2>Who can read a paste?</h2>
          <p><strong>Anyone with the link can read it.</strong> Nuska doesn&apos;t list pastes in a public directory and asks search engines not to index them. That doesn&apos;t make them private. Someone can guess a title-based or custom URL, share your link, or copy the text.</p>
          <p>There&apos;s no password protection or end-to-end encryption. Don&apos;t publish passwords, personal information, or anything else you need to keep private.</p>

          <h2>Keep your edit key</h2>
          <p>The edit key lets you update or delete the paste from any browser. We show it after publishing and store only a hash on the server. We can&apos;t recover or reset it if you lose it.</p>
          <p>Save it in a password manager, or choose <strong>Save the edit key in this browser</strong> on the publish screen. Pastes you save that way appear in <Link href="/mine">My pastes</Link>.</p>
          <p>Anyone using the same browser profile can access saved keys. Clearing site data removes them, and they don&apos;t sync to other devices. Keep a separate copy if you want to keep edit access.</p>

          <h2>Supported formatting</h2>
          <ul>
            <li>Headings with section links, bold and italic text, strikethrough, quotes, and lists</li>
            <li>Tables, read-only task checkboxes, automatic links, and footnotes</li>
            <li>Code blocks with syntax highlighting and a copy button</li>
            <li>Inline and display math with KaTeX</li>
            <li>Mermaid diagrams, including flowcharts, sequence diagrams, and entity relationships</li>
            <li>Images hosted at HTTPS URLs</li>
          </ul>
          <p>The How tab in the editor covers the syntax, supported code languages, diagram controls, and publishing options.</p>
          <p>Nuska doesn&apos;t render raw HTML, scripts, iframes, or custom styles. Links with unsafe addresses won&apos;t open. Images need HTTPS; other image addresses show the alt text instead.</p>

          <h2>Markdown example</h2>
          <p>This sample uses the same renderer as published pastes. Try copying the code or opening the diagram source.</p>
          <div id="about-example" className="md-example" dangerouslySetInnerHTML={{ __html: exampleHtml }} />
          <MarkdownEnhancer containerId="about-example" version={1} />

          <h2>Drafts stay in your browser</h2>
          <p>The editor saves drafts in this browser as you type. When you return, a new-paste draft restores automatically. If an edit draft differs from the published text, you can restore or discard it.</p>
          <p>Drafts don&apos;t sync between devices. Browser storage can be blocked, fill up, or be cleared, so keep another copy of anything important. Preview sends your text to the server to render it, but doesn&apos;t publish it or save it as a paste.</p>

          <h2>URLs, limits, and expiry</h2>
          <p>Leave the custom URL blank to generate one from your title or first Markdown heading. If that name is taken, Nuska tries a date-and-time suffix, then a random URL. If you enter a custom URL that&apos;s already taken, you&apos;ll need to choose another. A paste&apos;s URL stays the same after publishing.</p>
          <ul>
            <li>Each paste can contain up to 512 KiB of Markdown. Each Mermaid diagram can contain up to 50 KiB of source.</li>
            <li>Choose no expiry, or set a paste to expire after 1 hour, 1 day, 7 days, or 30 days.</li>
            <li>Expired pastes stop being readable or editable. Changing an active paste&apos;s expiry starts the selected period from when you save.</li>
            <li>Deleting a paste is permanent. Deletion and expiry can&apos;t remove copies someone has already made.</li>
          </ul>

          <h2>What Nuska stores</h2>
          <p>A published paste includes its URL name, title, Markdown text, creation and update times, optional expiry, and an edit-key hash. Nuska doesn&apos;t require an account or add reader analytics or view counters.</p>
          <p>To limit repeated requests, the server uses hashed identifiers derived from request IP addresses, request counts, and time windows. Linked websites and image hosts have their own data policies. An image host can receive your IP address when your browser loads its image, even though Nuska doesn&apos;t send the page address as a referrer.</p>

          <p><Link className="button primary" href="/new">Write a paste</Link></p>
        </div>
      </article>
    </main>
  );
}
