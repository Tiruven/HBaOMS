import path from "path";
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60000,
  expect: {
    timeout: 15000,
  },
  reporter: [
    ["list"],
    ["json", { outputFile: "test-results/playwright-results.json" }],
  ],
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: "npm run start",
    url: "http://localhost:3000",
    reuseExistingServer: false,
    timeout: 120000,
  },
  projects: [
    {
      name: "setup",
      testMatch: /auth\.setup\.ts/,
    },
    {
      name: "system",
      dependencies: ["setup"],
      testMatch: /system-suite\.spec\.ts/,
    },
    {
      name: "coverage",
      testMatch: /coverage-screenshots\.spec\.ts/,
    },
    {
      name: "full-system",
      dependencies: ["setup"],
      testMatch: /full-system-audit\.spec\.ts/,
    },
  ],
});
