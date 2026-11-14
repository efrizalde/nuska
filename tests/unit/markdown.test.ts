import { readFileSync } from "node:fs";
import { visit } from "unist-util-visit";
import { describe, expect, it, vi } from "vitest";
import { markdownProcessor } from "../../src/lib/markdown/renderer";
import { renderMarkdownHtml } from "../../src/lib/markdown/preview";
import { POST } from "../../src/app/api/markdown/preview/route";

vi.mock("server-only", () => ({}));

const source = `# Hello
# Hello

| A | B |
| - | - |
| satu | 世界 |

- [x] done

A footnote[^one].

[^one]: source

[good](https://example.com) [bad](javascript:alert(1)) [encoded](java&#x73;cript:alert(1)) [protocol](//example.com) [section](#user-content-hello)

![remote](https://example.com/a.png) ![bad](data:image/svg+xml,evil) ![http](http://example.com/a.png)

<script>alert(1)</script>

\`\`\`html
<img src=x onerror=alert(1)>
\`\`\``;

describe("safe Markdown", () => {
  it("renders GFM, duplicate heading IDs, footnotes, and safe links without active user HTML", async () => {
    const html = await renderMarkdownHtml(source);
    expect(html).toContain('id="user-content-hello"');
    expect(html).toContain('id="user-content-hello-1"');
    expect(html).toContain("<table");
    expect(html).toContain('type="checkbox"');
    expect(html).toContain("footnote");
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('href="#user-content-hello"');
    expect(html).not.toContain('href="javascript:');
    expect(html).not.toContain('href="//');
    expect(html).not.toContain('href="java&#x73;script:');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img src=x");
    expect(html).not.toContain("data:image");
    expect(html).not.toContain('src="http://');
    expect(html).toMatch(/referrerpolicy="no-referrer"/i);
  });

  it("puts code in a single frame with a separate header and theme-aware tokens", async () => {
    const html = await renderMarkdownHtml("```c#\npublic class Example {}\n```\n\n```php\n<?php echo 'hello';\n```\n\n```unknown\n<literal>\n```");
    expect(html.match(/class="code-frame"/g)).toHaveLength(3);
    expect(html.match(/class="code-header"/g)).toHaveLength(3);
    expect(html).toContain("--code-light:");
    expect(html).toContain("--code-dark:");
    expect(html).not.toContain('style="color:');
    expect(html).toContain("&#x3C;literal>");
  });

  it("preserves table cell line breaks and formatting in published and preview output", async () => {
    const content = `| Ticket | Details |
| --- | --- |
| [WEB] Buyer | **User Story:** Follow my claim.<br><br>**Acceptance Criteria:**<br>1. Match mobile.<br>2. Open after login.<br><br>**Errors:** \`IMEI_INVALID\` |
| [ADMIN] Policy | First<BR>Second<br/>Third<br />Fourth |`;
    const html = await renderMarkdownHtml(content);
    expect(html).toContain("<td><strong>User Story:</strong> Follow my claim.<br><br><strong>Acceptance Criteria:</strong><br>1. Match mobile.<br>2. Open after login.<br><br><strong>Errors:</strong> <code>IMEI_INVALID</code></td>");
    expect(html).toContain("<td>First<br>Second<br>Third<br>Fourth</td>");
    const response = await POST(new Request("http://localhost/api/markdown/preview", {
      method: "POST", body: JSON.stringify({ content }),
    }));
    expect(response.status).toBe(200);
    expect((await response.json()).html).toBe(html);
  });

  it("keeps unescaped pipes in table code spans in published and preview output", async () => {
    const content = [
      "| `Name | alias` | Status |",
      "| --- | --- |",
      '| `{"food": "chicken | beef"}` | OK |',
      "| ` bauwbuaw | huawdiw ` | spaced |",
      "| ``a `tick` | b`` | longer delimiter |",
      "| `a\\|b` and `c | d` | already escaped |",
      "| \\``a | b` | escaped first backtick |",
      "| plain | ordinary separator |",
    ].join("\n");
    const html = await renderMarkdownHtml(content);
    expect(html).toContain("<th><code>Name | alias</code></th>");
    expect(html).toContain('<td><code>{"food": "chicken | beef"}</code></td>\n<td>OK</td>');
    expect(html).toContain("<td><code>bauwbuaw | huawdiw</code></td>\n<td>spaced</td>");
    expect(html).toContain("<td><code>a `tick` | b</code></td>\n<td>longer delimiter</td>");
    expect(html).toContain("<td><code>a|b</code> and <code>c | d</code></td>\n<td>already escaped</td>");
    expect(html).toContain("<td>`<code>a | b</code></td>\n<td>escaped first backtick</td>");
    expect(html).toContain("<td>plain</td>\n<td>ordinary separator</td>");
    const response = await POST(new Request("http://localhost/api/markdown/preview", {
      method: "POST", body: JSON.stringify({ content }),
    }));
    expect(response.status).toBe(200);
    expect((await response.json()).html).toBe(html);
  });

  it("preserves code pipes in nested tables with CRLF line endings", async () => {
    const html = await renderMarkdownHtml([
      "> | Value | Status |",
      "> | --- | --- |",
      "> | `a | b` | OK |",
    ].join("\r\n"));
    expect(html).toContain("<blockquote>");
    expect(html).toContain("<td><code>a | b</code></td>\n<td>OK</td>");
  });

  it("leaves escaped and unmatched backticks as ordinary table text", async () => {
    const html = await renderMarkdownHtml([
      "| Value | Status |",
      "| --- | --- |",
      "| `unclosed | OK |",
      "| \\`literal | OK |",
    ].join("\n"));
    expect(html).toContain("<td>`unclosed</td>\n<td>OK</td>");
    expect(html).toContain("<td>`literal</td>\n<td>OK</td>");
  });

  it("leaves pipes outside tables and inside fenced code unchanged", async () => {
    const content = [
      "Outside `a | b` and `a\\|b`.",
      "",
      "```text",
      "| Value | Status |",
      "| --- | --- |",
      "| `a | b` | OK |",
      "```",
      "",
      "| Value | Status |",
      "| --- | --- |",
      "| `safe | <img src=x onerror=alert(1)>` | OK |",
    ].join("\n");
    const tree = await markdownProcessor.run(markdownProcessor.parse(content));
    const code: string[] = [];
    visit(tree, "element", (node) => {
      if (node.tagName !== "code") return;
      let value = "";
      visit(node, "text", (text) => { value += text.value; });
      code.push(value);
    });
    expect(code).toEqual([
      "a | b", "a\\|b",
      "| Value | Status |\n| --- | --- |\n| `a | b` | OK |\n",
      "safe | <img src=x onerror=alert(1)>",
    ]);
    expect(String(markdownProcessor.stringify(tree))).not.toContain("<img");
  });

  it("only recognizes bare break tags, leaving code literal and other HTML inactive", async () => {
    const html = await renderMarkdownHtml(`Before<br onclick="alert(1)">after<br style="color:red">end <img src=x onerror=alert(1)> <iframe src="https://example.com"></iframe>

Inline \`<br>\`, escaped \\<br>, and encoded &lt;br&gt;.

\`\`\`text
<br>
\`\`\``);
    expect(html).not.toContain("<br>");
    expect(html).not.toMatch(/<(?:img|iframe)\b/);
    expect(html).not.toContain("onclick");
    expect(html).not.toContain("color:red");
    expect(html).toContain("<code>&#x3C;br></code>");
    expect(html).toContain("escaped &#x3C;br>, and encoded &#x3C;br>.");
  });

  it("keeps footnote references and backlinks connected after sanitization", async () => {
    const html = await renderMarkdownHtml("A note[^first]. And again[^first].\n\n[^first]: Footnote **with markup**.");
    const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((match) => match[1]));
    for (const match of html.matchAll(/href="#([^"]+)"/g)) expect(ids.has(match[1])).toBe(true);
    expect(html).not.toContain("user-content-user-content-");
    expect(html).toContain('aria-describedby="user-content-footnote-label"');
  });

  it("keeps both token palettes readable on their matching code surfaces", async () => {
    const html = await renderMarkdownHtml(source + "\n\n```javascript\nconst value = 1; // a comment\n```\n\n```markdown\n# Heading\n**bold** [link](https://example.com)\n```");
    const luminance = (color: string) => {
      const rgb = color.slice(1).match(/../g)!.map((channel) => parseInt(channel, 16) / 255).map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
      return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
    };
    const colors = [...html.matchAll(/--code-(light|dark):(#[\da-f]{6})/gi)];
    expect(colors.length).toBeGreaterThan(0);
    for (const [, theme, color] of colors) {
      const foreground = luminance(color);
      const background = luminance(theme === "light" ? "#edf3f0" : "#111c1a");
      expect((Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("preserves exact code text without the frame label entering the copied source", async () => {
    const code = "  const text = '<>&';\n\n\tconsole.log(text);\n";
    const tree = await markdownProcessor.run(markdownProcessor.parse(`\`\`\`javascript\n${code}\`\`\``));
    let extracted = "";
    visit(tree, "element", (node) => {
      if (node.tagName === "code") visit(node, "text", (text) => { extracted += text.value; });
    });
    expect(extracted).toBe(code);
  });

  it("renders the sample specimen safely with native tables and all heading levels", async () => {
    const specimen = readFileSync(new URL("../fixtures/markdown-specimen.md", import.meta.url), "utf8");
    const html = await renderMarkdownHtml(specimen);
    for (let level = 1; level <= 6; level++) expect(html).toContain(`<h${level}`);
    expect(html).toContain('class="table-scroll"');
    expect(html).toContain('align="center"');
    expect(html).toContain('align="right"');
    expect(html).toContain('class="task-list-item"');
    expect(html).toContain("<blockquote>");
    expect(html).toContain("<del>");
    expect(html).toContain('class="katex"');
    expect(html).toContain('class="diagram-source"');
    expect(html).not.toContain("<dl>");
    expect(html).not.toContain("<iframe");
    const response = await POST(new Request("http://localhost/api/markdown/preview", { method: "POST", body: JSON.stringify({ content: specimen }) }));
    expect((await response.json()).html).toBe(html);
  });

  it("serves the identical safe rendering in preview and rejects excessive or invalid input", async () => {
    const response = await POST(new Request("http://localhost/api/markdown/preview", {
      method: "POST", body: JSON.stringify({ content: source }),
    }));
    expect(response.status).toBe(200);
    expect((await response.json()).html).toBe(await renderMarkdownHtml(source));
    const tooBig = await POST(new Request("http://localhost/api/markdown/preview", {
      method: "POST", body: JSON.stringify({ content: "😊".repeat(131073) }),
    }));
    expect(tooBig.status).toBe(413);
    expect((await POST(new Request("http://localhost/api/markdown/preview", { method: "POST", body: "{}" }))).status).toBe(400);
  });

  it("fails closed on production preview requests", async () => {
    vi.stubEnv("NODE_ENV", "production");
    try {
      const response = await POST(new Request("http://localhost/api/markdown/preview", { method: "POST", body: "{}" }));
      expect(response.status).toBe(503);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
