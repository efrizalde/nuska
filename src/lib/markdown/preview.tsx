import "server-only";
import { createHash } from "node:crypto";
import type { Root } from "hast";
import { isTimeout, runBounded } from "./bounded";
import { loadHighlighter, markdownProcessor, resetHighlighter } from "./renderer";

// Ordinary Markdown needs well under 1 second per 32 KiB, so small pastes get a small allowance.
const RENDER_BASE_MS = 3000;
const RENDER_MS_PER_KIB = 14;
const CACHE_MAX_CHARACTERS = 32 * 1024 * 1024;
const CACHE_ENTRY_OVERHEAD = 1024;
const FALLBACK_CACHE_MS = 60_000;

const cache = new Map<string, { html: Promise<string>; size: number }>();
let cached = 0;

function forget(key: string): void {
  const entry = cache.get(key);
  if (!entry) return;
  cache.delete(key);
  cached -= entry.size;
}

function plainText(source: string): string {
  const tree: Root = { type: "root", children: [
    { type: "element", tagName: "p", properties: { className: ["render-notice"], role: "note" }, children: [{ type: "text", value: "This Markdown is too complex to format, so it's shown as plain text." }] },
    { type: "element", tagName: "pre", properties: { className: ["render-source"], tabIndex: 0, ariaLabel: "Markdown source" }, children: [{ type: "element", tagName: "code", properties: {}, children: [{ type: "text", value: source }] }] },
  ] };
  return String(markdownProcessor.stringify(tree));
}

async function render(source: string): Promise<{ html: string; complete: boolean }> {
  const limit = RENDER_BASE_MS + Math.ceil(source.length / 1024) * RENDER_MS_PER_KIB;
  try {
    const parsed = runBounded(() => markdownProcessor.parse(source), limit);
    await loadHighlighter(parsed);
    const html = runBounded(() => String(markdownProcessor.stringify(markdownProcessor.runSync(parsed, { data: { synchronous: true } }))), limit);
    return { html, complete: true };
  } catch (error) {
    // Over the time limit, or nested too deeply for the parser's stack.
    if (isTimeout(error)) resetHighlighter();
    return { html: plainText(source), complete: false };
  }
}

/** Callers check expiry and access first. Entries are keyed by content, so an edit never serves old HTML. */
export function renderMarkdownHtml(source: string): Promise<string> {
  const key = createHash("sha256").update(source).digest("base64");
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit.html;
  }
  const entry = { size: 0, html: render(source).then(({ html, complete }) => {
    if (cache.get(key) === entry) {
      entry.size = html.length + CACHE_ENTRY_OVERHEAD;
      cached += entry.size;
      for (const oldest of cache.keys()) {
        if (cached <= CACHE_MAX_CHARACTERS) break;
        forget(oldest);
      }
      // A busy server can cause a timeout, so try again later.
      if (!complete) setTimeout(() => forget(key), FALLBACK_CACHE_MS).unref();
    }
    return html;
  }) };
  cache.set(key, entry);
  return entry.html;
}
