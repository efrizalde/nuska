import { describe, expect, it, vi } from "vitest";
import { isTimeout, runBounded } from "../../src/lib/markdown/bounded";
import { markdownExcerpt } from "../../src/lib/markdown/excerpt";
import { renderMarkdownHtml } from "../../src/lib/markdown/preview";
import { markdownProcessor } from "../../src/lib/markdown/renderer";
import { MemoryPasteRepository } from "../../src/lib/pastes/memory-repository";
import { PasteService } from "../../src/lib/pastes/service";

vi.mock("server-only", () => ({}));

describe("rendering limits", () => {
  it("returns results, passes errors through, and stops work that never yields", () => {
    expect(runBounded(() => 42, 1000)).toBe(42);
    expect(() => runBounded(() => { throw new TypeError("boom"); }, 1000)).toThrow(TypeError);
    let error: unknown;
    try { runBounded(() => { for (;;); }, 50); } catch (caught) { error = caught; }
    expect(isTimeout(error)).toBe(true);
    expect(runBounded(() => "next", 1000)).toBe("next");
  });

  it("shows slow Markdown as escaped plain text within the limit", async () => {
    const started = performance.now();
    const html = await renderMarkdownHtml(`<img src=x onerror=alert(1)>\n\n${"*a_ ".repeat(16 * 1024)}`);
    expect(performance.now() - started).toBeLessThan(10_000);
    expect(html).toContain("too complex to format");
    expect(html).toContain("&#x3C;img src=x");
    expect(html).not.toContain("<img");
    expect(await renderMarkdownHtml("Still **works**")).toBe("<p>Still <strong>works</strong></p>");
  }, 20_000);

  it("handles nesting deep enough to overflow the parser", async () => {
    const source = `${">".repeat(8000)} x`;
    expect(await renderMarkdownHtml(source)).toContain("too complex to format");
    expect(markdownExcerpt(source)).toBe("");
  }, 20_000);

  it("keeps code past the highlighting budget readable", async () => {
    const small = "```ts\nconst first = 1;\n```";
    const html = await renderMarkdownHtml(`${small}\n\n\`\`\`ts\n${"let a = 1;\n".repeat(25_000)}\`\`\``);
    expect(html.match(/code-token/g)?.length).toBeLessThan(20);
    expect(html).toContain("let a = 1;\nlet a = 1;");
  }, 20_000);

  it("renders the same source once and never reuses it for an edit", async () => {
    const parse = vi.spyOn(markdownProcessor, "parse");
    const source = `# Cached ${Math.random()}`;
    const [first, second] = await Promise.all([renderMarkdownHtml(source), renderMarkdownHtml(source)]);
    expect(second).toBe(first);
    expect(parse).toHaveBeenCalledTimes(1);
    expect(await renderMarkdownHtml(`${source} edited`)).toContain("edited");
    parse.mockRestore();
  });
});

describe("titles from headings", () => {
  const titleOf = async (content: string) => (await new PasteService(new MemoryPasteRepository()).create({ content }, "hash")).title;

  it.each([
    ["# Plain", "Plain"], ["Intro\n\n## Later ##", "Later"], ["#   Spaced   ###  ", "Spaced"],
    ["# [Link](https://example.com) and `code`", "Link and code"], ["#NotAHeading", null], ["# \n\n## Second", "Second"], ["# Windows\r\ntext", "Windows"],
  ])("reads %j", async (content, title) => expect(await titleOf(content)).toBe(title));

  it("stays fast on long runs of spaces, hashes, and brackets", async () => {
    const started = performance.now();
    for (const run of [" ", "#", "[", "\t"]) await titleOf(`# a${run.repeat(400_000)}b`);
    expect(performance.now() - started).toBeLessThan(2000);
  });
});
