import { expect, test } from "@playwright/test";

for (const path of ["/labs/", "/labs/room", "/labs/travel"]) {
  test(`${path} opens the empty world builder in one history entry`, async ({ page }) => {
    await page.goto("/labs/#before");
    await page.goto(path);
    await expect(page.getByRole("main").locator("textarea")).toHaveValue("");
    await expect(page).toHaveURL("/labs/");
    await expect(page.locator('a[href="/labs/room"], a[href="/labs/travel"]')).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Passage/ })).toHaveCount(0);
    await expect(page.getByRole("application")).toHaveCount(0);
    await page.goBack();
    await expect(page).toHaveURL("/labs/#before");
  });
}
