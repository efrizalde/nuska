import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderAsync } from "pele/lazy";

describe("Pele compatibility and limits", () => {
  it("renders use cases and existing Mermaid syntax, preserving Unicode", async () => {
    const sources = [
      readFileSync(new URL("../fixtures/usecase.mmd", import.meta.url), "utf8"),
      "flowchart LR\n A[日本語] --> B[العربية]",
      "erDiagram\n USER ||--o{ NOTE : writes\n USER { string name }",
      "sequenceDiagram\n Alice->>Bob: Hello",
      `flowchart TD\n${Array.from({ length: 150 }, (_, i) => `N${i} --> N${i + 1}`).join("\n")}`,
    ];
    for (const source of sources) {
      const result = await renderAsync(source, { links: false, images: false, limit: 50 * 1024, maxEdges: 500 });
      expect(result.svg).toContain("<svg");
      expect(result.width).toBeGreaterThan(0);
      expect(result.svg).not.toMatch(/<script|<foreignObject/);
    }
  });

  it("rejects invalid, oversized, and over-budget diagrams", async () => {
    await expect(renderAsync("not a diagram")).rejects.toThrow();
    await expect(renderAsync(`flowchart TD\n A[${"x".repeat(50 * 1024)}]`, { limit: 50 * 1024 })).rejects.toThrow();
    await expect(renderAsync("flowchart TD\n A --> B --> C", { maxEdges: 1 })).rejects.toThrow();
    await expect(renderAsync('%%{init: {"maxEdges": 999999}}%%\nflowchart TD\n A --> B --> C', { maxEdges: 1 })).rejects.toThrow();
    await expect(renderAsync("flowchart TD\n A --> B", { outputLimit: 100 })).rejects.toThrow();
  });
});
