import "server-only";
import { SKIP, visit } from "unist-util-visit";
import { runBounded } from "./bounded";
import { markdownProcessor } from "./renderer";

const EXCERPT_LIMIT_MS = 1000;

export function markdownExcerpt(source: string): string {
  const parts: string[] = [];
  // Bound parsing for metadata; headings already appear in the card title.
  try {
    runBounded(() => visit(markdownProcessor.parse(source.slice(0, 8192)), (node) => {
      if (node.type === "html" || node.type === "image" || node.type === "heading" || (node.type === "code" && node.lang === "mermaid")) return SKIP;
      if (node.type === "text" || node.type === "inlineCode" || node.type === "code") parts.push(node.value);
    }), EXCERPT_LIMIT_MS);
  } catch {
    return "";
  }
  const text = parts.join(" ").replace(/\s+/g, " ").replace(/\s+([.,!?;:])/g, "$1").trim();
  const characters = Array.from(text);
  return characters.length > 200 ? `${characters.slice(0, 197).join("")}...` : text;
}
