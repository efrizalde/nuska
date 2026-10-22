import { expect, test } from "@playwright/test";

for (const width of [320, 390, 768, 1280]) {
  test(`shared page layout stays stable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/new");
    await expect(page.locator(".cm-content")).toBeVisible();

    const geometry = () => page.evaluate(() => {
      const bounds = (selector: string) => {
        const rect = document.querySelector(selector)!.getBoundingClientRect();
        return [rect.x, rect.y, rect.width, rect.height];
      };
      return {
        header: bounds(".site-header"),
        logo: bounds(".wordmark"),
        themes: bounds(".theme-switcher"),
        mainTop: document.querySelector("main")!.getBoundingClientRect().top,
      };
    });

    const baseline = await geometry();
    for (const theme of ["Light theme", "Dark theme"]) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      for (const route of ["/new", "/mine", "/about", "/", "/layout-audit/not-a-route"]) {
        await page.goto(route);
        await expect(page.locator("main")).toBeVisible();
        expect(await geometry(), `${route} in ${theme}`).toEqual(baseline);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        if (route === "/mine") {
          const gap = await page.locator(".mine-panel").evaluate((panel) =>
            panel.getBoundingClientRect().top - panel.parentElement!.getBoundingClientRect().top);
          expect(gap).toBe(0);
        }
      }

      await page.getByRole("navigation", { name: "Footer" }).getByRole("link", { name: "Write", exact: true }).click();
      await expect(page).toHaveURL(/\/new$/);
      await expect(page.locator(".cm-content")).toBeVisible();
      for (const tab of ["How", "Preview", "Text"]) {
        await page.getByRole("tab", { name: tab, exact: true }).click();
        expect(await geometry(), `${tab} tab in ${theme}`).toEqual(baseline);
      }
    }
  });
}
