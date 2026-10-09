import "server-only";
import { markdownProcessor } from "./renderer";

export async function renderMarkdownHtml(source: string): Promise<string> {
  return String(await markdownProcessor.process(source));
}
