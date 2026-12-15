import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  testIgnore: "built.spec.ts",
  use: { baseURL: "http://127.0.0.1:4174", headless: true,
    launchOptions: { args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } },
  webServer: { command: "npm run dev -- --port 4174 --strictPort", url: "http://127.0.0.1:4174/labs/", reuseExistingServer: false }
});
