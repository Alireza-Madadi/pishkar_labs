import { expect, test, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { tide } from "../tide";

async function load(page: Page, raw = false) {
  await page.goto("/labs/");
  await page.getByText("Open a save file").click();
  await page.getByLabel("Saved JSON file").setInputFiles({
    name: "test.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(raw ? tide : { version: 1, subject: "tide", initial: tide, moves: [] }))
  });
  await expect(page.locator("h1")).toHaveText(tide.title);
}

test("keyboard play, divergent choices, escape and screen reader surface without graphics", async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
  await load(page, true);
  await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleDescription(tide.scene);
  const movement = page.getByText("Enter movement mode");
  await movement.press("Enter");
  const surface = page.getByRole("application");
  await expect(surface).toBeFocused();
  await page.keyboard.press("KeyR");
  await expect(surface).toContainText("Lantern");
  await page.keyboard.press("KeyP");
  await page.keyboard.press("KeyL");
  await expect(surface.getByRole("status")).toContainText("Listen to the hull");
  await page.keyboard.press("Digit2");
  await expect(surface).toContainText("wet hand");
  await page.keyboard.press("Digit1");
  await expect(surface).toContainText("need");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Space");
  await expect(surface).toContainText("picked up");
  await page.keyboard.press("Digit1");
  await expect(surface).toContainText("boy grabbed");
  await page.keyboard.press("Escape");
  await expect(movement).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations.map(v => v.id)).toEqual([]);
});

test("preview waits; running clock moves actors while absent; pause freezes", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-14T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-12-14T12:01:00Z"));
  await load(page);
  await page.clock.fastForward(25000);
  await expect(page.locator(".eyebrow")).toContainText("0 s");
  await page.getByText("Start world", { exact: true }).click();
  await page.clock.fastForward(7500);
  await expect(page.getByRole("application")).toContainText("first wave");
  await expect(page.getByRole("application")).toBeFocused();
  await page.getByText("Start screen").click();
  await page.clock.fastForward(10000);
  await page.getByText(`Continue ${tide.title}`).click();
  await expect(page.getByRole("application")).toContainText("boards");
  await page.getByRole("button", { name: "Pause time" }).click();
  const paused = await page.locator(".eyebrow").innerText();
  await page.clock.fastForward(60000);
  await expect(page.locator(".eyebrow")).toHaveText(paused);
});

test("model gets the chosen branch and preserves the role; no automatic paid turns", async ({ page }) => {
  const calls: string[] = [];
  const bodies: Record<string, unknown>[] = [];
  await page.route("**/api/v1/play", route => {
    const body = route.request().postDataJSON();
    calls.push(body.context ?? "");
    bodies.push(body);
    return route.fulfill({ json: body.context ? { ...tide, scene: "A guide's voice came from the pier corridor.",
      entities: [{ ...tide.entities[1], name: "Harbor guide" }] } : tide });
  });
  await page.goto("/labs/");
  await page.getByLabel("Your world").fill("Harbor");
  await page.getByLabel("Your role (optional)").fill("teacher");
  await page.getByText("Build world with model").click();
  await page.getByText("Start world", { exact: true }).click();
  await page.keyboard.press("Space");
  await expect(page.getByRole("application")).toContainText("under your fingers");
  await page.keyboard.press("KeyT");
  const field = page.getByLabel("Dialogue, free action or command");
  await expect(field).toBeFocused();
  await field.fill("Is anyone there?");
  await field.press("Enter");
  await expect(page.getByRole("application")).toContainText("pier corridor");
  expect(calls).toHaveLength(2);
  expect(bodies[0].locale).toBe("en");
  expect(calls[1]).toContain("under your fingers");
  await expect(page.locator(".eyebrow")).toContainText("teacher");
  await page.getByText("Keys and nearby objects").click();
  await expect(page.getByText(/Harbor guide/)).toBeVisible();
});

test("speech is opt-in and cached; sound and narrow viewport work together", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  let calls = 0;
  await page.route("**/api/v1/play/voice", route => {
    calls++;
    expect(route.request().postDataJSON().text).toBe(tide.scene);
    return route.fulfill({ contentType: "audio/pcm", body: Buffer.alloc(4410) });
  });
  await load(page);
  await expect(page.locator("svg.signal rect")).toHaveCount(7);
  await page.getByText("Listen to this chapter with HeyGen").click();
  expect(calls).toBe(0);
  await page.getByRole("button", { name: /Read chapter with HeyGen/ }).click();
  await page.getByRole("button", { name: "Play again" }).click();
  expect(calls).toBe(1);
  await page.getByLabel("Ambient sound").check();
  const sound = page.waitForResponse("**/play/sea.mp3");
  await page.getByText("Start world", { exact: true }).click();
  expect((await sound).ok()).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("browser language selects a supported locale and English seeds fill the form", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "languages", { configurable: true, value: ["fa-IR", "fr-FR"] });
  });
  await page.goto("/labs/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Where do you wake up?");
  await page.getByRole("button", { name: "Use seed: Circuit lab" }).click();
  await expect(page.getByLabel("Your world")).toHaveValue(/6 V battery/);
  await expect(page.getByLabel("Your role (optional)")).toHaveValue("student");
  await expect(page.getByLabel("Your world")).toBeFocused();
});
