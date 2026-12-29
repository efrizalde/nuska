import { expect, test, type APIRequestContext } from "@playwright/test";

// Requires the app running with a writable backend (Firestore emulator or real project).
async function withPaste(request: APIRequestContext, data: { content: string; expiry: string }, run: (slug: string) => Promise<void>) {
  const created = await request.post("/api/pastes", { data });
  expect(created.status()).toBe(201);
  const { slug, editKey } = await created.json();
  try {
    await run(slug);
  } finally {
    await request.delete(`/api/pastes/${slug}`, { headers: { "X-Paste-Edit-Key": editKey } });
  }
}

test("reader shows a live expiry countdown and rechecks at the deadline", async ({ page, request }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await withPaste(request, { content: "# Countdown", expiry: "1h" }, async (slug) => {
    await page.clock.install();
    await page.goto(`/${slug}`);
    const expiry = page.locator(".reader-expiry");
    await expect(expiry).toHaveText(/^Expires in 59 minutes \d+ seconds?$/);
    await page.clock.fastForward("30:00");
    await expect(expiry).toHaveText(/^Expires in (29|30) minutes/);

    const recheck = page.waitForRequest((item) => new URL(item.url()).pathname === `/${slug}` && item.headers().rsc === "1");
    await page.clock.fastForward("31:00");
    await recheck;
    // This device's clock is ahead, so the server still serves the paste.
    await expect(expiry).toHaveText("Expiring now");
    await expect(page.locator(".markdown-body h1")).toHaveText("Countdown");
  });
  expect(errors).toEqual([]);
});

test("Save as PDF draws every diagram first and prints only the article", async ({ page, request }) => {
  const diagram = "```mermaid\nflowchart LR\n  A[Write] --> B[Publish]\n```";
  const content = `# Export\n\n${"Filler paragraph.\n\n".repeat(80)}${diagram}\n\n${"More filler.\n\n".repeat(80)}${diagram}`;
  await page.addInitScript(() => {
    localStorage.setItem("nuska:theme", "dark");
    window.print = () => {
      document.documentElement.dataset.printed = [...document.querySelectorAll<HTMLElement>(".mermaid-diagram")].map((item) => item.dataset.state).join();
    };
  });
  await withPaste(request, { content, expiry: "never" }, async (slug) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(`/${slug}`);
    await expect(page.locator(".reader-expiry")).toHaveText("Never expires");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await expect(page.locator('.mermaid-diagram[data-state="pending"]')).toHaveCount(2);

    // The browser's own print shortcut can't wait for diagrams, so it shows their source.
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await expect(page.locator(".diagram-source[open]")).toHaveCount(2);
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await expect(page.locator(".diagram-source[open]")).toHaveCount(0);

    await page.getByRole("button", { name: "Save as PDF" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-printed", "rendered,rendered", { timeout: 30_000 });

    await page.emulateMedia({ media: "print" });
    for (const hidden of [".site-header", ".site-footer", ".reader-bar"]) await expect(page.locator(hidden)).toBeHidden();
    await expect(page.locator(".markdown-body h1")).toHaveCSS("color", "rgb(32, 59, 55)");
  });
});
