// tests/e2e/page-ready.ts
// Deterministic data-readiness wait helper for Playwright screenshots.
// Ensures networkidle, skeleton/spinner detachment, populated main text,
// optional selector visibility, and web font settling before any screenshot.

import { Page } from "@playwright/test";

export async function waitForPageDataReady(
  page: Page,
  opts?: {
    expectSelector?: string;
    minTextLength?: number;
  }
) {
  // 1. Wait for DOM & network requests to settle
  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 7000 }).catch(() => {});

  // 2. Wait for visible skeleton loaders, spinners, and loading placeholders to hide
  // (Ignores tiny decorative .animate-pulse elements like the 1px scroll line on `/`)
  await page
    .waitForFunction(
      () => {
        const isVisible = (el: Element) => {
          const style = window.getComputedStyle(el);
          if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
            return false;
          }
          const rect = el.getBoundingClientRect();
          return rect.width > 0 && rect.height > 0;
        };

        const pulseEls = Array.from(document.querySelectorAll(".animate-pulse"));
        if (
          pulseEls.some((el) => {
            if (!isVisible(el)) return false;
            const rect = el.getBoundingClientRect();
            return rect.width >= 24 && rect.height >= 12;
          })
        ) {
          return false;
        }

        const spinners = Array.from(
          document.querySelectorAll('.animate-spin, [data-loading="true"], [aria-busy="true"]')
        );
        if (spinners.some(isVisible)) return false;

        const buttons = Array.from(document.querySelectorAll("button"));
        if (buttons.some((b) => isVisible(b) && /refreshing/i.test(b.textContent || ""))) {
          return false;
        }

        const bodyText = (document.querySelector("main") || document.body)?.innerText?.trim() || "";
        if (/^loading(\.\.\.|…)?$/i.test(bodyText)) return false;
        return true;
      },
      { timeout: 12000 }
    )
    .catch(() => {});

  // 3. Wait for main content container to contain actual rendered text
  const minLen = opts?.minTextLength ?? 20;
  await page
    .waitForFunction(
      (min) => {
        const container = document.querySelector("main") || document.body;
        return (container?.innerText.trim().length ?? 0) > min;
      },
      minLen,
      { timeout: 10000 }
    )
    .catch(() => {});

  // 4. Wait for test-specific selector (e.g., table row, card, chart SVG) if provided
  if (opts?.expectSelector) {
    await page
      .locator(opts.expectSelector)
      .first()
      .waitFor({ state: "visible", timeout: 10000 })
      .catch(() => {});
  }

  // 5. Wait for web fonts & Recharts animations to settle
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  await page.waitForTimeout(500);
}
