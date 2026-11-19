import { readdirSync, readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { PasteEditor } from "../../src/components/editor/paste-editor";

describe("writing workspace", () => {
  it("shows one loading status without premature draft and byte labels", () => {
    const html = renderToStaticMarkup(<PasteEditor mode="create" />);
    const status = html.match(/<div class="workspace-status">([\s\S]*?)<\/div>/)?.[1];
    expect(html.match(/Loading editor…/g)).toHaveLength(1);
    expect(status).toContain("Loading editor…");
    expect(status).not.toContain("New paste");
    expect(status).toContain('hidden=""');
    expect(html).toContain('aria-busy="true"');
  });
  it("uses the same explicit locale for server and browser byte counts", () => {
    const format = vi.spyOn(Number.prototype, "toLocaleString");
    try {
      const html = renderToStaticMarkup(<PasteEditor mode="create" />);
      expect(format).toHaveBeenNthCalledWith(1, "en-US");
      expect(format).toHaveBeenNthCalledWith(2, "en-US");
      expect(html).toContain("524,288");
    } finally {
      format.mockRestore();
    }
  });

  it("shows one accessible panel instead of a desktop split", () => {
    const html = renderToStaticMarkup(<PasteEditor mode="create" />);
    const tabs = html.match(/<button[^>]*role="tab"[^>]*>[^<]+<\/button>/g) ?? [];
    const panels = html.match(/<div[^>]*role="tabpanel"[^>]*>/g) ?? [];
    expect(tabs).toHaveLength(3);
    expect(tabs.filter((tab) => tab.includes('aria-selected="true"'))).toHaveLength(1);
    expect(tabs.map((tab) => tab.match(/>([^<]+)</)?.[1])).toEqual(["Text", "Preview", "How"]);
    expect(panels).toHaveLength(3);
    expect(panels.filter((panel) => !panel.includes('hidden=""'))).toHaveLength(1);
    expect(html).toContain('class="markdown-body"');
    expect(html).toContain("Publishing options");
  });

  it("renders reset and a hidden floating quick-actions dock only in create mode", () => {
    const createHtml = renderToStaticMarkup(<PasteEditor mode="create" />);
    expect(createHtml).toContain("Reset");
    expect(createHtml).toContain('class="floating-dock"');
    expect(createHtml).toContain('data-state="hidden"');
    expect(createHtml).toContain('aria-label="Open quick actions"');

    const editHtml = renderToStaticMarkup(<PasteEditor mode="edit" slug="demo" initialTitle="Demo" initialContent="Hello" />);
    expect(editHtml).not.toContain('class="floating-dock"');
    expect(editHtml).toContain("Delete paste");
    expect(editHtml).toContain("Save changes");
  });

  it("keeps the guide's privacy and storage limitations visible", () => {
    const html = renderToStaticMarkup(<PasteEditor mode="create" />);
    expect(html).toContain("read-only");
    expect(html).toContain("It sends the text to the server for rendering without publishing it.");
    expect(html).toContain("Storage can be blocked or cleared");
    expect(html).toContain("A title-based or custom URL can still be guessed.");
    expect(html).toContain("512 KiB (524,288 bytes)");
    expect(html).toContain("50 KiB (51,200 bytes)");
  });

  it("keeps website source free of em and en dashes", () => {
    const root = new URL("../../src/", import.meta.url);
    for (const file of readdirSync(root, { recursive: true, encoding: "utf8" })) {
      if (!/\.tsx?$/.test(file)) continue;
      const source = readFileSync(new URL(file.replaceAll("\\", "/"), root), "utf8");
      expect(source, file).not.toMatch(/[\u2013\u2014]/);
    }
  });
});
