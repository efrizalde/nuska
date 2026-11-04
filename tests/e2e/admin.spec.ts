import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("admin signs in and removes a paste on the local emulator", async ({ page, request }) => {
  test.skip(process.env.NUSKA_ADMIN_E2E !== "1", "Requires an isolated local Firestore emulator");
  const slug = `admin-test-${randomUUID()}`;
  const created = await request.post("/api/pastes", { data: { slug, title: "Moderation test", content: "Private fixture source marker" } });
  expect(created.status()).toBe(201);
  const { editKey } = await created.json();
  try {
    const response = await page.goto("/admin");
    expect(response?.headers()["cache-control"]).toContain("no-store");
    await expect(page.getByText(`/${slug}`)).toHaveCount(0);
    const password = page.getByLabel("Admin password");
    await password.fill("wrong");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByText("Incorrect password.", { exact: true })).toBeVisible();
    await password.fill("2202");
    await page.getByRole("button", { name: "Sign in" }).click();
    const row = page.getByRole("row").filter({ hasText: `/${slug}` });
    await expect(row).toBeVisible();
    await page.getByLabel("Find a paste by slug").fill(slug);
    await page.getByRole("button", { name: "Find paste" }).click();
    await expect(page.getByRole("row")).toHaveCount(2);
    expect(await page.content()).not.toContain("Private fixture source marker");
    for (const width of [320, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
    const remove = row.getByRole("button", { name: `Delete ${slug}` });
    await remove.press("Enter");
    const dialog = page.getByRole("dialog", { name: "Delete this paste?" });
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(remove).toBeFocused();
    await remove.click();
    await dialog.getByRole("button", { name: "Delete permanently" }).click();
    await expect(page.getByText("Paste deleted.", { exact: true })).toBeVisible();
    await expect(page.getByText("No matching paste", { exact: true })).toBeVisible();
    expect((await request.get(`/api/pastes/${slug}`)).status()).toBe(404);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(password).toBeVisible();
  } finally {
    await request.delete(`/api/pastes/${slug}`, { headers: { "X-Paste-Edit-Key": editKey } });
  }
});
