import "server-only";
import type { Element, ElementContent, Root } from "hast";
import type { Root as MdastRoot } from "mdast";
import rehypeKatex from "rehype-katex";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import rehypeSlug from "rehype-slug";
import rehypeStringify from "rehype-stringify";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { createHighlighter } from "shiki";
import { unified } from "unified";
import { SKIP, visit } from "unist-util-visit";
import { remarkTableCode } from "./table-code";

function safeLink(href: string): boolean {
  return !href.startsWith("//") && (
    /^(https?:\/\/|mailto:|tel:)/i.test(href) || /^(\/|#|\.\.?\/)/.test(href)
  );
}

function safeElements() {
  return (tree: Root) => {
    visit(tree, "element", (node) => {
      if (node.tagName === "a") {
        const href = node.properties.href;
        if (typeof href !== "string" || !safeLink(href)) delete node.properties.href;
        else if (/^https?:\/\//i.test(href)) {
          node.properties.target = "_blank";
          node.properties.rel = ["noopener", "noreferrer"];
        } else if (node.properties.dataFootnoteRef !== undefined || node.properties.dataFootnoteBackref !== undefined) {
          node.properties.href = href.replace(/^#/, "#user-content-");
          if (node.properties.dataFootnoteRef !== undefined) node.properties.ariaDescribedBy = ["user-content-footnote-label"];
        }
      }
      if (node.tagName === "img") {
        const src = node.properties.src;
        if (typeof src !== "string" || !/^https:\/\//i.test(src)) {
          const alt = String(node.properties.alt ?? "");
          node.tagName = "span";
          node.properties = {};
          node.children = [{ type: "text", value: alt }];
        } else {
          node.properties.loading = "lazy";
          node.properties.referrerPolicy = "no-referrer";
        }
      }
    });
  };
}

const languages = ["text", "bash", "shell", "javascript", "typescript", "jsx", "tsx", "json", "yaml", "toml", "css", "html", "markdown", "python", "go", "rust", "java", "c", "cpp", "csharp", "php", "sql", "dockerfile", "nginx"] as const;
const aliases: Record<string, string> = {
  js: "javascript", mjs: "javascript", cjs: "javascript",
  ts: "typescript", mts: "typescript", cts: "typescript",
  py: "python", sh: "bash", zsh: "bash", yml: "yaml", md: "markdown",
  "c++": "cpp", "c#": "csharp", cs: "csharp", golang: "go", rs: "rust", htm: "html", plaintext: "text", txt: "text",
};
const supported = new Set<string>(languages);
const themes = { light: "github-light-high-contrast", dark: "github-dark-high-contrast" } as const;
let highlighter: ReturnType<typeof createHighlighter> | undefined;
let instance: Awaited<ReturnType<typeof createHighlighter>> | undefined;

const MERMAID_MAX_BYTES = 50 * 1024;
// Later blocks stay readable without colors. A fixed size keeps preview and published output the same.
const HIGHLIGHT_MAX_CHARACTERS = 256 * 1024;

function codeText(code: Element): string {
  return code.children.filter((child): child is ElementContent & { type: "text"; value: string } => child.type === "text").map((child) => child.value).join("");
}

function codeLanguage(code: Element): string {
  const classes = code.properties.className;
  if (!Array.isArray(classes)) return "";
  return String(classes.find((name) => String(name).startsWith("language-")) ?? "").slice(9);
}

function luminance(color: string): number {
  const rgb = color.slice(1).match(/../g)!.map((channel) => parseInt(channel, 16) / 255).map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722;
}

const codeSurfaces = { light: luminance("#edf3f0"), dark: luminance("#111c1a") };
const tokenColorCache = new Map<string, string>();
function tokenColor(color: string | undefined, theme: "light" | "dark"): string {
  const fallback = theme === "light" ? "#1e3630" : "#e6f1eb";
  if (!color || !/^#[\da-fA-F]{6}$/.test(color)) return fallback;
  const key = `${theme}:${color.toLowerCase()}`;
  const cached = tokenColorCache.get(key);
  if (cached) return cached;
  const foreground = luminance(color);
  const background = codeSurfaces[theme];
  const resolved = (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05) >= 4.5 ? color : fallback;
  tokenColorCache.set(key, resolved);
  return resolved;
}

function prepareMermaid() {
  return (tree: Root) => {
    let count = 0;
    visit(tree, "element", (pre) => {
      if (pre.tagName !== "pre") return;
      const code = pre.children.find((child): child is Element => child.type === "element" && child.tagName === "code");
      if (!code || codeLanguage(code) !== "mermaid") return;
      const source = codeText(code);
      const bytes = Buffer.byteLength(source, "utf8");
      if (bytes > MERMAID_MAX_BYTES) {
        pre.properties.dataMermaidSkip = `This diagram is too large to render: ${bytes} bytes of source, with a limit of ${MERMAID_MAX_BYTES} bytes (50 KiB). You can still read and copy the source below.`;
        return;
      }
      pre.properties.dataMermaid = String(count);
      count += 1;
    });
  };
}

type CodeBlock = { code: Element; language: string; source: string };

function highlighterReady(names: string[]): boolean {
  if (!instance) return false;
  const loaded = new Set<string>(instance.getLoadedLanguages());
  return names.every((name) => loaded.has(name));
}

async function loadLanguages(names: string[]): Promise<void> {
  if (!names.length || highlighterReady(names)) return;
  try {
    highlighter ??= createHighlighter({ themes: Object.values(themes), langs: [] });
    instance = await highlighter;
    const loaded = new Set<string>(instance.getLoadedLanguages());
    const missing = [...new Set(names)].filter((name) => !loaded.has(name));
    if (missing.length) await instance.loadLanguage(...(missing as (typeof languages)[number][]));
  } catch {
    resetHighlighter();
  }
}

export function resetHighlighter(): void {
  instance?.dispose();
  highlighter = undefined;
  instance = undefined;
}

/** Loads what a parsed document needs, so the rest of the pipeline can run synchronously. */
export async function loadHighlighter(tree: MdastRoot): Promise<void> {
  const names: string[] = [];
  visit(tree, "code", ({ lang }) => {
    const name = aliases[lang ?? ""] ?? lang ?? "";
    if (supported.has(name)) names.push(name);
  });
  await loadLanguages(names);
}

function highlightBlocks(blocks: CodeBlock[]): void {
  if (!instance) return;
  try {
    for (const block of blocks) {
      const lines = instance.codeToTokensWithThemes(block.source, { lang: block.language as (typeof languages)[number], themes, tokenizeMaxLineLength: 1000, tokenizeTimeLimit: 0 });
      const children: ElementContent[] = [];
      for (const [index, line] of lines.entries()) {
        if (index) children.push({ type: "text", value: "\n" });
        for (const token of line) children.push({
          type: "element", tagName: "span",
          properties: { className: ["code-token"], style: `--code-light:${tokenColor(token.variants.light.color, "light")};--code-dark:${tokenColor(token.variants.dark.color, "dark")}` },
          children: [{ type: "text", value: token.content }],
        });
      }
      block.code.children = children;
    }
  } catch {
    resetHighlighter();
  }
}

function highlightCode() {
  return (tree: Root, file: { data: Record<string, unknown> }): Promise<void> | undefined => {
    const blocks: CodeBlock[] = [];
    let budget = HIGHLIGHT_MAX_CHARACTERS;
    visit(tree, "element", (pre) => {
      if (pre.tagName !== "pre") return;
      const code = pre.children.find((child): child is Element => child.type === "element" && child.tagName === "code");
      if (!code) return;
      const language = codeLanguage(code);
      const normalized = aliases[language] ?? language;
      if (language === "mermaid" || !supported.has(normalized)) return;
      const source = codeText(code);
      budget -= source.length;
      if (budget >= 0) blocks.push({ code, language: normalized, source });
    });
    const names = blocks.map((block) => block.language);
    if (!blocks.length) return;
    if (highlighterReady(names)) return void highlightBlocks(blocks);
    // Plain code is better than failing a synchronous render when highlighting couldn't load.
    if (file.data.synchronous) return;
    return loadLanguages(names).then(() => highlightBlocks(blocks));
  };
}

function presentationFrames() {
  return (tree: Root) => {
    visit(tree, "element", (node) => {
      if (node.tagName === "table") {
        const table: Element = { ...node };
        node.tagName = "div";
        node.properties = { className: ["table-scroll"], tabIndex: 0, role: "region", ariaLabel: "Table" };
        node.children = [table];
        return SKIP;
      }
      if (node.tagName !== "pre") return;
      const code = node.children.find((child): child is Element => child.type === "element" && child.tagName === "code");
      if (!code) return;
      const language = codeLanguage(code);
      const pre: Element = { ...node, properties: { ...node.properties, dataCopy: "true", tabIndex: 0, ariaLabel: `${language || "Plain text"} code` } };
      const diagram = language === "mermaid";
      const notice = pre.properties.dataMermaidSkip;
      node.tagName = "figure";
      node.properties = { className: diagram ? ["code-frame", "diagram-frame"] : ["code-frame"] };
      node.children = [
        { type: "element", tagName: "figcaption", properties: { className: ["code-header"] }, children: [
          { type: "element", tagName: "span", properties: { className: ["code-language"] }, children: [{ type: "text", value: language.slice(0, 32) || "Plain text" }] },
        ] },
        ...(typeof notice === "string" ? [{ type: "element", tagName: "p", properties: { className: ["diagram-notice"], role: "note" }, children: [{ type: "text", value: notice }] } as Element] : []),
        ...(diagram ? [{ type: "element", tagName: "details", properties: { className: ["diagram-source"], open: typeof notice === "string" }, children: [
          { type: "element", tagName: "summary", properties: {}, children: [{ type: "text", value: "Diagram source" }] }, pre,
        ] } as Element] : [pre]),
      ];
      return SKIP;
    });
  };
}

export const markdownProcessor = unified()
  .use(remarkParse)
  .use(remarkMath)
  .use(remarkGfm)
  .use(remarkTableCode)
  .use(remarkRehype, {
    clobberPrefix: "",
    handlers: {
      html: (_state, node) => /^<br\s*\/?>$/i.test(node.value.trim())
        ? { type: "element", tagName: "br", properties: {}, children: [] }
        : undefined,
    },
  })
  .use(rehypeSanitize, {
    ...defaultSchema,
    attributes: {
      ...(defaultSchema.attributes ?? {}),
      code: [...(defaultSchema.attributes?.code ?? []), ["className", /^language-./, "math-inline", "math-display"]],
    },
  })
  .use(rehypeSlug, { prefix: "user-content-" })
  .use(safeElements)
  .use(prepareMermaid)
  .use(rehypeKatex, { throwOnError: false, strict: false, trust: false })
  .use(highlightCode)
  .use(presentationFrames)
  .use(rehypeStringify);
