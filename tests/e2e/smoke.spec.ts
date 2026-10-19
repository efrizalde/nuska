import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

test("Mermaid fullscreen dialog supports preview, keyboard, and mobile themes", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/new");
  const source = "flowchart LR\n  A[Write] --> B[Preview] --> C[Publish]";
  await page.locator(".cm-content").fill(`\`\`\`mermaid\n${source}\n\`\`\``);
  await page.getByRole("tab", { name: "Preview", exact: true }).click();
  const expand = page.getByRole("button", { name: "View diagram fullscreen", exact: true });
  const dialog = page.getByRole("dialog", { name: "Fullscreen Mermaid diagram" });
  await expect(page.locator('.mermaid-diagram[data-state="rendered"]')).toBeVisible({ timeout: 30000 });
  await expect(page.locator(".diagram-actions > .code-copy")).toHaveCount(2);
  await page.getByRole("button", { name: "Copy mermaid code", exact: true }).click();
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, "\n")).toBe(`${source}\n`);
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["Light theme", "Dark theme"]) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      await expand.focus();
      await expand.press("Enter");
      await expect(dialog).toBeVisible();
      await expect(dialog.locator('.mermaid-diagram[data-state="rendered"] > svg')).toBeVisible();
      const close = dialog.getByRole("button", { name: "Close fullscreen diagram" });
      await expect(close).toBeFocused();
      await close.press("Tab");
      await expect(dialog.locator(".mermaid-diagram")).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(close).toBeFocused();
      const diagram = dialog.locator(".mermaid-diagram");
      const bounds = await diagram.boundingBox();
      const svg = diagram.locator(":scope > svg");
      const beforeDrag = await svg.boundingBox();
      await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
      await page.mouse.down();
      await page.mouse.move(bounds!.x + bounds!.width / 2 + 40, bounds!.y + bounds!.height / 2 + 30, { steps: 5 });
      await page.mouse.up();
      const afterDrag = await svg.boundingBox();
      expect(afterDrag!.x - beforeDrag!.x).toBeCloseTo(40, 0);
      expect(afterDrag!.y - beforeDrag!.y).toBeCloseTo(30, 0);
      await diagram.dblclick();
      await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
      await page.keyboard.down("Control");
      await page.mouse.wheel(0, -200);
      await page.keyboard.up("Control");
      await expect(diagram.locator(":scope > svg")).toHaveAttribute("style", /scale\(/);
      await diagram.dblclick();
      await expect(diagram.locator(":scope > svg")).not.toHaveAttribute("style", /scale\(/);
      await diagram.focus();
      await diagram.press("+");
      await expect(svg).toHaveAttribute("style", /scale\(1\.2\)/);
      await diagram.press("0");
      await expect(svg).not.toHaveAttribute("style", /scale\(/);
      expect(await dialog.evaluate((element) => {
        const rect = element.getBoundingClientRect();
        return rect.x === 0 && rect.y === 0 && rect.width === innerWidth && rect.height === innerHeight && element.scrollWidth <= innerWidth;
      })).toBe(true);
      await page.keyboard.press("Escape");
      await expect(dialog).not.toBeVisible();
      await expect(expand).toBeFocused();
      await expect(page.locator('.diagram-frame > .mermaid-diagram')).toBeVisible();
    }
  }
  await expand.click();
  await dialog.getByRole("button", { name: "Close fullscreen diagram" }).click();
  await expect(expand).toBeFocused();
  await expand.click();
  await page.goto("/about");
  await expect(page.locator(".diagram-fullscreen")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Pele renders use cases safely and themes without replacing SVG", async ({ page }) => {
  await page.goto("/new");
  const usecase = readFileSync("tests/fixtures/usecase.mmd", "utf8");
  const hostile = 'flowchart LR\n A["<img src=x onerror=alert(1)>"] --> B[Safe]\n click B "javascript:alert(1)"';
  await page.locator(".cm-content").fill(`\`\`\`mermaid\n${usecase}\n\`\`\`\n\n\`\`\`mermaid\n${hostile}\n\`\`\`\n\n\`\`\`mermaid\ninvalid diagram\n\`\`\``);
  await page.getByRole("tab", { name: "Preview", exact: true }).click();
  const diagram = page.locator(".mermaid-diagram").first();
  await expect(diagram).toHaveAttribute("data-state", "rendered", { timeout: 30000 });
  await expect(diagram).toContainText("TOCO Electronic & Gadget Protection");
  const svg = await diagram.locator(":scope > svg").elementHandle();
  for (const theme of ["Light theme", "Dark theme"]) {
    await page.getByRole("button", { name: theme, exact: true }).click();
    expect(await svg!.evaluate((element) => element.isConnected)).toBe(true);
    await page.getByRole("button", { name: "View diagram fullscreen" }).first().click();
    await expect(page.getByRole("dialog")).toContainText("TOCO Electronic & Gadget Protection");
    await page.keyboard.press("Escape");
  }
  const untrusted = page.locator(".mermaid-diagram").nth(1);
  await untrusted.scrollIntoViewIfNeeded();
  await expect(untrusted).toHaveAttribute("data-state", "rendered");
  await expect(untrusted.locator("script, foreignObject, image, a, [onerror], [onclick]")).toHaveCount(0);
  const invalid = page.locator(".mermaid-diagram").nth(2);
  await invalid.scrollIntoViewIfNeeded();
  await expect(invalid).toHaveAttribute("data-state", "error");
  await expect(invalid).toContainText("Couldn't draw this diagram");
  await invalid.getByRole("button", { name: "Retry diagram" }).click();
  await expect(invalid).toHaveAttribute("data-state", "error");
});

// Small user journey: create a paste from the editor, view it, fetch raw, then delete it.
// Requires the app running with a writable backend (Firestore emulator or real project).
test("create, view, and raw-serve a paste", async ({ page, request, baseURL }) => {
  const source = `# Journey ${Date.now()}\n\nE2E smoke content.`;
  await page.goto("/new");
  await page.locator(".cm-content").fill(source);
  await page.getByRole("button", { name: "Publish paste" }).click();

  const urlField = page.locator(".result-fields a").first();
  await expect(urlField).toBeVisible({ timeout: 15000 });
  const url = await urlField.getAttribute("href");
  const editKey = await page.locator(".result-fields code").textContent();
  expect(url).toMatch(/^\/[a-z0-9-]+$/);
  expect(editKey).toBeTruthy();

  await page.goto(url!);
  await expect(page.locator(".markdown-body h1")).toContainText("Journey");

  const raw = await request.get(`${baseURL}${url}/raw`);
  expect(raw.status()).toBe(200);
  expect(await raw.text()).toBe(source);

  if (editKey) {
    const del = await request.delete(`${baseURL}/api/pastes${url}`, { headers: { "X-Paste-Edit-Key": editKey } });
    expect(del.status()).toBe(204);
  }
});

test("saved pastes layout and controls work without exposing keys", async ({ page, context }) => {
  const saved = [
    { slug: "saved-notes", title: "Notes for a longer document with headings, code, and diagrams ".repeat(4).slice(0, 200) },
    { slug: "expired-notes", title: "Expired notes" },
    { slug: "missing-notes", title: "Removed notes" },
    { slug: "offline-notes", title: "Notes to check later" },
  ].map((item) => ({ ...item, editKey: `demo-only-key-${item.slug}`, savedAt: "2026-10-08T10:00:00Z" }));
  let recovered = false;
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.addInitScript((items) => localStorage.setItem("nuska:pastes", JSON.stringify(items)), saved);
  await page.route("**/api/pastes/*", (route) => {
    const slug = new URL(route.request().url()).pathname.split("/").pop();
    const status = slug === "expired-notes" ? 410 : slug === "missing-notes" ? 404 : slug === "offline-notes" && !recovered ? 500 : 200;
    return route.fulfill({ status, contentType: "application/json", body: JSON.stringify({ title: saved.find((item) => item.slug === slug)?.title ?? null }) });
  });
  await page.goto("/mine");
  await expect(page.locator(".mine-library-count")).toHaveText("4 saved");
  await expect(page.locator(".mine-list > li")).toHaveCount(4);
  await expect(page.locator('.mine-state[data-state="expired"]')).toHaveText("Expired");
  await expect(page.locator('.mine-state[data-state="unavailable"]')).toHaveText("Not available");
  await expect(page.locator('.mine-state[data-state="error"]')).toHaveText("Couldn't check");
  await expect(page.locator(".mine-list")).not.toContainText("demo-only-key");
  await expect(page.locator(".mine-list > li").nth(1).getByRole("link")).toHaveCount(0);

  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["Light theme", "Dark theme"]) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      const smallTargets = await page.locator(".mine-row-actions > :is(a, button)").evaluateAll((items) => items.filter((item) => {
        const rect = item.getBoundingClientRect();
        return rect.width < 44 || rect.height < 44;
      }).length);
      expect(smallTargets).toBe(0);
    }
  }

  await page.setViewportSize({ width: 320, height: 900 });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  await page.setViewportSize({ width: 1280, height: 900 });

  recovered = true;
  await page.getByRole("button", { name: "Retry checking pastes", exact: true }).click();
  await expect(page.locator('.mine-state[data-state="error"]')).toHaveCount(0);
  const first = page.locator(".mine-list > li").first();
  await first.locator(".mine-copy").focus();
  await first.locator(".mine-copy").press("Tab");
  await expect(first.locator(".mine-remove")).toBeFocused();
  await first.locator(".mine-remove").press("Shift+Tab");
  await first.locator(".mine-copy").press("Enter");
  await expect(first.locator(".mine-copy")).toHaveText("Copied");
  expect(await first.locator(".mine-copy").evaluate((button) => getComputedStyle(button).outlineStyle)).not.toBe("none");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(saved[0].editKey);
  await page.locator(".mine-storage summary").click();
  await expect(page.locator(".mine-storage")).toHaveAttribute("open", "");
  await expect(page.locator(".mine-storage")).toContainText("doesn't delete the published paste");

  page.once("dialog", (dialog) => dialog.dismiss());
  await first.locator(".mine-remove").click();
  await expect(page.locator(".mine-list > li")).toHaveCount(4);
  page.once("dialog", (dialog) => dialog.accept());
  await first.locator(".mine-remove").click();
  await expect(page.locator(".mine-list > li")).toHaveCount(3);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("nuska:pastes") ?? "[]").some((item: { slug: string }) => item.slug === "saved-notes"))).toBe(false);

  for (let count = 3; count > 0; count--) {
    page.once("dialog", (dialog) => dialog.accept());
    await page.locator(".mine-remove").first().click();
    await expect(page.locator(".mine-list > li")).toHaveCount(count - 1);
  }
  await expect(page.getByRole("heading", { name: "No saved pastes yet" })).toBeVisible();
  await page.locator(".mine-heading").getByRole("link", { name: "Write a paste", exact: true }).click();
  await expect(page).toHaveURL(/\/new$/);
});

test("footer navigation links to the existing pages", async ({ page }) => {
  await page.goto("/new");
  await expect(page.getByRole("banner").getByRole("link")).toHaveCount(1);
  await expect(page.getByRole("banner").getByRole("link", { name: "Nuska home", exact: true })).toHaveAttribute("href", "/");
  await expect(page.locator(".footer-copyright")).toHaveText(`© ${new Date().getFullYear()} efri.day`);
  await expect(page.getByRole("contentinfo")).not.toContainText("Publish Markdown without an account.");
  await expect(page.getByRole("contentinfo")).not.toContainText("Save your edit key to change or delete your paste later.");
  const footer = page.getByRole("navigation", { name: "Footer", exact: true });
  for (const [name, path] of [["About", "/about"], ["Write", "/new"], ["My pastes", "/mine"]]) {
    await expect(footer.getByRole("link", { name, exact: true })).toHaveAttribute("href", path);
    await footer.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
  }
  for (const width of [320, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["Light theme", "Dark theme"]) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect(await footer.getByRole("link").evaluateAll((links) => links.every((link) => link.getBoundingClientRect().height >= 44))).toBe(true);
      const layout = await page.locator(".site-footer").evaluate((element) => {
        const copyright = element.querySelector(".footer-copyright")!.getBoundingClientRect();
        const nav = element.querySelector(".footer-nav")!.getBoundingClientRect();
        const bounds = element.getBoundingClientRect();
        return {
          mobile: nav.bottom <= copyright.top && Math.abs(copyright.left + copyright.width / 2 - bounds.left - bounds.width / 2) < 1,
          desktop: copyright.right < nav.left,
        };
      });
      expect(width === 320 ? layout.mobile : layout.desktop).toBe(true);
    }
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
