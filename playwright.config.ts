import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  reporter: "list",
  workers: 1,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3400",
    browserName: "chromium",
    timezoneId: "America/Sao_Paulo",
    viewport: { width: 1280, height: 900 },
    trace: "retain-on-failure",
  },
});
