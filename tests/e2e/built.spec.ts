import { expect, test } from "@playwright/test";

for (const path of ["/labs/", "/labs/room", "/labs/travel"]) {
  test(`built ${path} loads the world builder under the script policy`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(() => {
      document.addEventListener("securitypolicyviolation", event => {
        throw new Error(`Blocked by ${event.effectiveDirective}: ${event.blockedURI}`);
      });
    });
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    const policy = response?.headers()["content-security-policy"];
    expect(policy).toMatch(/script-src 'self'( 'wasm-unsafe-eval')?;/);
    expect(policy).toContain("frame-ancestors 'none'");
    await expect(page.getByRole("main").locator("textarea")).toBeEditable();
    await expect(page).toHaveURL("/labs/");
    expect(errors).toEqual([]);
  });
}
