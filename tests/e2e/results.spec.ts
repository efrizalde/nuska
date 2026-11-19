import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";

test("editor status and task checkboxes stay aligned", async ({ page }) => {
  await page.goto("/new");
  await expect(page.locator(".workspace-bytes")).toBeVisible();
  await expect(page.locator(".workspace-state")).toHaveText("New paste");
  await expect(page.getByText("Loading editor…", { exact: true })).toHaveCount(0);
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["Light theme", "Dark theme"]) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      const state = await page.locator(".workspace-state").boundingBox();
      const bytes = await page.locator(".workspace-bytes").boundingBox();
      expect(Math.abs(state!.y - bytes!.y)).toBeLessThan(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
  }
  const source = "- [x] Done\n- [ ] A longer task with 日本語 and emoji 🙂 that wraps onto another line on a small screen.";
  await page.locator(".cm-content").fill(source);
  await expect(page.locator(".workspace-bytes")).toHaveText(`${new TextEncoder().encode(source).length} / 524,288 bytes`);
  await page.getByRole("tab", { name: "Preview", exact: true }).click();
  const tasks = page.locator(".preview-pane .task-list-item input");
  await expect(tasks).toHaveCount(2);
  await expect(tasks.first()).toBeChecked();
  await expect(tasks.nth(1)).not.toBeChecked();
  await expect(tasks.first()).toBeDisabled();
  await expect(tasks.nth(1)).toBeDisabled();
  await page.setViewportSize({ width: 320, height: 900 });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });

  let releasePreview!: () => void;
  await page.route("**/api/markdown/preview", async (route) => {
    await new Promise<void>((resolve) => { releasePreview = resolve; });
    await route.continue();
  });
  await page.getByRole("tab", { name: "Text", exact: true }).click();
  await page.locator(".cm-content").fill("# Updated heading");
  await page.getByRole("tab", { name: "Preview", exact: true }).click();
  await expect(page.locator(".preview-status")).toHaveText("Updating preview…");
  await expect(page.locator(".preview-pane .markdown-body")).toHaveAttribute("data-updating", "true");
  releasePreview();
  await expect(page.locator(".preview-status")).toHaveText("");
  await expect(page.locator(".preview-pane .markdown-body h1")).toHaveText("Updated heading");
  await expect(page.locator(".preview-pane .markdown-body")).not.toHaveAttribute("data-updating");
});

test("published result layout and controls", async ({ page, context, baseURL }) => {
  const slug = "a-long-published-paste-name-".repeat(3).slice(0, 80).replace(/-$/, "a");
  const editKey = "demo-only-publish-result-key-for-browser-tests";
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.route("**/api/markdown/preview", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ html: "<p>Preview</p>" }) }));
  await page.route("**/api/pastes", (route) => route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ slug, url: `${baseURL}/${slug}`, editKey }) }));
  await page.goto("/new");
  await page.locator(".cm-content").fill("# Result layout\n\nA test paste.");
  await page.getByRole("button", { name: "Publish paste", exact: true }).click();
  const result = page.getByRole("region", { name: "Publishing result" });
  await expect(result.getByRole("heading", { name: "Your paste is published", exact: true })).toBeVisible();
  await expect(result.getByRole("heading", { name: "Your paste is published", exact: true })).toBeFocused();
  await expect(result.locator(".result-fields code")).toHaveText(editKey);
  await expect(result.getByRole("link", { name: "Open paste", exact: true })).toHaveAttribute("href", `/${slug}`);
  await expect(result.getByRole("link", { name: "Edit paste", exact: true })).toHaveAttribute("href", `/${slug}/edit`);
  const remember = result.locator(".remember-key-save");
  await expect(remember).toHaveAccessibleName("Save the edit key in this browser");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("nuska:pastes") ?? "[]"))).toEqual([]);
  await result.getByRole("button", { name: "Copy URL", exact: true }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}/${slug}`);
  await result.getByRole("button", { name: "Copy edit key", exact: true }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(editKey);
  await remember.click();
  await expect(remember).toHaveAccessibleName("Saved in this browser");
  await expect(remember).toHaveAttribute("aria-disabled", "true");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("nuska:pastes") ?? "[]"))).toMatchObject([{ slug, editKey }]);
  await result.getByRole("button", { name: "Remove the edit key from this browser", exact: true }).click();
  await expect(remember).toHaveAccessibleName("Save the edit key in this browser");
  await expect(remember).toBeFocused();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("nuska:pastes") ?? "[]"))).toEqual([]);
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["Light theme", "Dark theme"]) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(await result.locator(".button").evaluateAll((buttons) => buttons.every((button) => {
        const rect = button.getBoundingClientRect();
        return rect.height >= 44 && rect.width >= 44;
      }))).toBe(true);
    }
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  await result.getByRole("button", { name: "Copy edit key", exact: true }).focus();
  await page.keyboard.press("Tab");
  await expect(remember).toBeFocused();
  await page.evaluate(() => { Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async () => { throw new Error("Clipboard blocked"); } } }); });
  await result.getByRole("button", { name: "Copy edit key", exact: true }).click();
  await expect(result.getByRole("status")).toContainText("Couldn't copy it");
  await result.getByRole("button", { name: "New paste", exact: true }).click();
  await expect(page.locator(".cm-content")).toHaveText("");
  await expect(page.getByRole("button", { name: "Publish paste", exact: true })).toBeVisible();
});

test("published result reports failed key storage without claiming success", async ({ page, baseURL }) => {
  const slug = "storage-failure";
  const editKey = "demo-only-storage-failure-key";
  await page.route("**/api/markdown/preview", (route) => route.fulfill({ json: { html: "<p>Preview</p>" } }));
  await page.route("**/api/pastes", (route) => route.fulfill({ status: 201, json: { slug, url: `${baseURL}/${slug}`, editKey } }));
  await page.goto("/new");
  await page.locator(".cm-content").fill("# Storage failure");
  await page.getByRole("button", { name: "Publish paste", exact: true }).click();
  const result = page.getByRole("region", { name: "Publishing result" });
  const save = result.locator(".remember-key-save");
  const write = await page.evaluateHandle(() => Storage.prototype.setItem);
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error("Storage unavailable"); }; });
  await save.click();
  await expect(result.getByRole("alert")).toContainText("Couldn't save the key");
  await expect(save).toHaveAccessibleName("Save the edit key in this browser");
  await expect(save).toBeEnabled();
  expect(await page.evaluate(() => localStorage.getItem("nuska:pastes"))).toBeNull();
  await page.evaluate((original) => { Storage.prototype.setItem = original; }, write);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await save.focus();
  await page.keyboard.press("Space");
  await expect(save).toHaveAccessibleName("Saved in this browser");
  await expect(result.getByRole("alert")).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("nuska:pastes") ?? "[]"))).toMatchObject([{ slug, editKey }]);
  expect(await save.locator("svg").evaluate((icon) => getComputedStyle(icon).animationName)).toBe("none");
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error("Storage unavailable"); }; });
  await result.getByRole("button", { name: "Remove the edit key from this browser", exact: true }).click();
  await expect(result.getByRole("alert")).toContainText("Couldn't remove the key");
  await expect(save).toHaveAccessibleName("Saved in this browser");
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("nuska:pastes") ?? "[]"))).toMatchObject([{ slug, editKey }]);
});

test("deleted result layout and links", async ({ page }) => {
  // Only the result's presentation is replaced; real deletion is never invoked.
  await page.goto("/new");
  const html = execFileSync("bun", ["-e", `
    import { createElement } from "react";
    import { renderToStaticMarkup } from "react-dom/server";
    import { DeletedResult } from "./src/components/editor/paste-results";
    console.log(renderToStaticMarkup(createElement(DeletedResult, { slug: "a-long-deleted-paste-name-".repeat(3).slice(0, 80) })));
  `], { encoding: "utf8" });
  await page.evaluate((result) => {
    document.querySelector("main")!.innerHTML = `<div class="page-intro"><h1>Edit paste</h1></div>${result}`;
  }, html);
  const result = page.getByRole("region", { name: "Deletion result" });
  await expect(result.getByRole("heading", { name: "Paste deleted", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Edit paste", exact: true })).not.toBeVisible();
  await expect(result).toContainText("permanently deleted");
  for (const width of [320, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["Light theme", "Dark theme"]) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(await result.locator(".button").evaluateAll((buttons) => buttons.every((button) => {
        const rect = button.getBoundingClientRect();
        return rect.height >= 44 && rect.width >= 44;
      }))).toBe(true);
    }
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  await result.getByRole("link", { name: "My pastes", exact: true }).click();
  await expect(page).toHaveURL(/\/mine$/);
});

test("new paste reset clears cached draft and floating dock hides when submit appears", async ({ page, baseURL }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded-draft")) {
      sessionStorage.setItem("seeded-draft", "1");
      localStorage.setItem("nuska:draft:new", JSON.stringify({
        title: "Cached title",
        slug: "cached-slug",
        expiry: "7d",
        content: "# Cached heading\n\nCached draft text.",
        savedAt: "2026-10-09T10:00:00Z",
      }));
    }
  });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/new");
  await expect(page.locator(".cm-content")).toContainText("Cached draft text.");
  await expect(page.locator(".workspace-state")).toHaveText("Unsaved changes");
  const bottomReset = page.locator(".publish-actions").getByRole("button", { name: "Reset", exact: true });
  await expect(bottomReset).toBeEnabled();
  await expect(page.locator(".floating-dock")).toHaveAttribute("data-state", "hidden");

  page.once("dialog", (dialog) => dialog.dismiss());
  await bottomReset.click();
  await expect(page.locator(".cm-content")).toContainText("Cached draft text.");
  expect(await page.evaluate(() => localStorage.getItem("nuska:draft:new"))).not.toBeNull();

  page.once("dialog", (dialog) => dialog.accept());
  await bottomReset.click();
  await expect(page.locator(".cm-content")).toHaveText("");
  await expect(page.locator(".workspace-state")).toHaveText("New paste");
  await expect(page.locator(".workspace-bytes")).toHaveText("0 / 524,288 bytes");
  await expect(bottomReset).toBeDisabled();
  expect(await page.evaluate(() => localStorage.getItem("nuska:draft:new"))).toBeNull();

  await page.reload();
  await expect(page.locator(".cm-content")).toHaveText("");
  await expect(page.locator(".workspace-state")).toHaveText("New paste");

  await page.locator(".cm-content").fill("# Floating test\n\nReady to publish.");
  await page.getByRole("tab", { name: "How", exact: true }).click();
  const dock = page.locator(".floating-dock");
  const toggle = dock.locator(".floating-dock-toggle");
  await expect(dock).toHaveAttribute("data-state", "visible");
  await expect(toggle).toBeVisible();
  await expect(toggle).toHaveAccessibleName("Open quick actions");
  await toggle.click();
  await expect(dock).toHaveAttribute("data-open", "true");
  await expect(toggle).toHaveAccessibleName("Close quick actions");
  const toggleBox = await toggle.boundingBox();
  expect(toggleBox!.width).toBeGreaterThanOrEqual(44);
  expect(toggleBox!.height).toBeGreaterThanOrEqual(44);
  expect(toggleBox!.x + toggleBox!.width).toBeGreaterThan(1280 - 48);
  const floatingReset = dock.getByRole("button", { name: "Reset", exact: true });
  const floatingPublish = dock.getByRole("button", { name: "Publish", exact: true });
  await expect(floatingReset).toBeVisible();
  await expect(floatingPublish).toBeVisible();
  await expect(floatingReset).toBeEnabled();
  await expect(floatingPublish).toBeEnabled();

  await floatingReset.focus();
  await page.keyboard.press("Escape");
  await expect(dock).toHaveAttribute("data-open", "false");
  await expect(toggle).toBeFocused();

  await page.getByRole("button", { name: "Publish paste", exact: true }).scrollIntoViewIfNeeded();
  await expect(dock).toHaveAttribute("data-state", "hidden");

  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(dock).toHaveAttribute("data-state", "visible");

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Publish paste", exact: true }).scrollIntoViewIfNeeded();
  await expect(dock).toHaveAttribute("data-state", "hidden");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(dock).toHaveAttribute("data-state", "visible");

  await toggle.click();
  page.once("dialog", (dialog) => dialog.accept());
  await floatingReset.click();
  await expect(page.locator(".cm-content")).toHaveText("");
  await expect(page.getByRole("tab", { name: "Text", exact: true })).toHaveAttribute("aria-selected", "true");

  await page.route("**/api/pastes", (route) => route.fulfill({
    status: 201,
    contentType: "application/json",
    body: JSON.stringify({ slug: "floating-publish", url: `${baseURL}/floating-publish`, editKey: "demo-floating-key" }),
  }));
  await page.locator(".cm-content").fill("# Published from dock");
  await page.getByRole("tab", { name: "How", exact: true }).click();
  await expect(dock).toHaveAttribute("data-state", "visible");
  await toggle.click();
  await floatingPublish.click();
  await expect(page.getByRole("heading", { name: "Your paste is published", exact: true })).toBeVisible();
});
