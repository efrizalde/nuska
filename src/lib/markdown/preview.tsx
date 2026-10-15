import "server-only";
import { exampleSource } from "./example";
import { markdownProcessor } from "./renderer";

let exampleHtml: Promise<string> | undefined;

export async function renderMarkdownHtml(source: string): Promise<string> {
  if (source === exampleSource) return (exampleHtml ??= markdownProcessor.process(source).then(String));
  return String(await markdownProcessor.process(source));
}
