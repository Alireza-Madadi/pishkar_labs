import { expect, test } from "@playwright/test";

test("profile is fetched on demand and saved world names disappear on logout", async ({ page }) => {
  const calls: string[] = [];
  let signedIn = true;
  await page.route("**/api/v1/**", route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    calls.push(`${request.method()} ${path}`);
    if (path === "/labs/api/v1/auth/logout") {
      signedIn = false;
      return route.fulfill({ json: { signedIn } });
    }
    if (path === "/labs/api/v1/profile") {
      return route.fulfill({ json: signedIn
        ? { name: "test_player", balance: 12, worlds: [{ title: "Personal journey", updated: 1700000000000 }] }
        : { telegram: false } });
    }
    return route.fulfill({ status: 404 });
  });

  await page.goto("/labs/");
  const summary = page.locator("summary").filter({ hasText: "my worlds" });
  await expect(summary).toBeVisible();
  expect(calls).toEqual([]);
  await summary.press("Enter");
  await expect(page.getByText("test_player")).toBeVisible();
  await expect(page.getByRole("button", { name: "Restore Personal journey" })).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).press("Enter");
  await expect(page.getByLabel("Password")).toHaveAttribute("type", "password");
  await expect(page.getByText(/test_player|Personal journey/)).toHaveCount(0);
  expect(calls).toEqual(["GET /labs/api/v1/profile", "POST /labs/api/v1/auth/logout", "GET /labs/api/v1/profile"]);
  const storage = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]));
  expect(storage).not.toMatch(/test_player|Personal journey/);
});
