// tests/e2e/coverage-screenshots.spec.ts
// Captures HTML V8 coverage report screenshots from coverage/index.html.

import fs from "fs";
import path from "path";
import { test, expect } from "@playwright/test";

const SCREENSHOT_DIR = path.resolve(process.cwd(), "docs/testing/screenshots");

function toFileUrl(relPath: string): string {
  const abs = path.resolve(process.cwd(), relPath).replace(/\\/g, "/");
  return `file:///${abs}`;
}

test.describe("HTML Coverage Report Screenshots", () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  });

  test("COV-01 overall summary screenshot", async ({ page }) => {
    const summaryFile = path.resolve(process.cwd(), "coverage/index.html");
    expect(fs.existsSync(summaryFile)).toBe(true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(toFileUrl("coverage/index.html"), { waitUntil: "load" });
    await expect(page.locator("table.coverage-summary")).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "COV-01-overall-summary.png"),
      fullPage: true,
    });
  });

  test("COV-02 lib directory coverage screenshot", async ({ page }) => {
    const libHtml = fs.existsSync(path.resolve(process.cwd(), "coverage/lib/index.html"))
      ? "coverage/lib/index.html"
      : "coverage/index.html";
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(toFileUrl(libHtml), { waitUntil: "load" });
    await expect(page.locator("table.coverage-summary")).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "COV-02-lib-coverage.png"),
      fullPage: true,
    });
  });

  test("COV-03 app/api directory coverage screenshot", async ({ page }) => {
    const apiHtml = fs.existsSync(path.resolve(process.cwd(), "coverage/app/api/index.html"))
      ? "coverage/app/api/index.html"
      : "coverage/index.html";
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(toFileUrl(apiHtml), { waitUntil: "load" });
    await expect(page.locator("table.coverage-summary")).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, "COV-03-api-coverage.png"),
      fullPage: true,
    });
  });
});
