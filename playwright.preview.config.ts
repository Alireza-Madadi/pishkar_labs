import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  testMatch: "built.spec.ts",
  use: { baseURL: "http://127.0.0.1:4189", headless: true },
  webServer: {
    command: "LABS_PORT=4189 npm run preview",
    url: "http://127.0.0.1:4189/labs/",
    reuseExistingServer: false
  }
});
