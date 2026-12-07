// tests/e2e/clerk-helper.ts
// Shared Clerk sign-in helper supporting email + password + test-mode OTP (424242).

import { expect, Page } from "@playwright/test";

export async function loginViaClerk(
  page: Page,
  email: string,
  password: string,
  otp: string,
  expectedLandingRoute: string
) {
  await page.goto("/sign-in", { waitUntil: "domcontentloaded" });

  const identifierInput = page.locator('input[name="identifier"]').first();
  await identifierInput.waitFor({ state: "visible", timeout: 25000 });
  await identifierInput.fill(email);

  const primaryBtn = page.locator('button[data-localization-key="formButtonPrimary"]').first();
  await primaryBtn.click();

  const passwordInput = page.locator('input[name="password"]').first();
  const otpInput = page
    .locator('input[autocomplete="one-time-code"], input[inputmode="numeric"], input[name="code"]')
    .first();

  await Promise.race([
    passwordInput.waitFor({ state: "visible", timeout: 15000 }).catch(() => null),
    otpInput.waitFor({ state: "visible", timeout: 15000 }).catch(() => null),
  ]);

  if (await passwordInput.isVisible().catch(() => false)) {
    await passwordInput.fill(password);
    await page.locator('button[data-localization-key="formButtonPrimary"]').first().click();
  }

  // Wait for factor-two or auth-callback / dashboard
  await page
    .waitForURL(
      (url) =>
        url.pathname.includes("factor-two") ||
        url.pathname.includes("auth-callback") ||
        url.pathname.startsWith("/admin/") ||
        url.pathname.startsWith("/customer/"),
      { timeout: 15000, waitUntil: "commit" }
    )
    .catch(() => null);

  if (page.url().includes("factor-two") || page.url().includes("verify")) {
    const codeBox = page
      .locator('input[autocomplete="one-time-code"], input[inputmode="numeric"], input[name="code"]')
      .first();
    await codeBox.waitFor({ state: "visible", timeout: 15000 });
    await page.waitForTimeout(800);
    await codeBox.click();
    await page.keyboard.type(otp, { delay: 70 });
    await page.waitForTimeout(1500);
    if (page.url().includes("factor-two") || page.url().includes("verify")) {
      // Retry once if Clerk did not register all 6 digits on initial focus
      await codeBox.click().catch(() => null);
      await page.keyboard.type(otp, { delay: 70 }).catch(() => null);
      await page.waitForTimeout(1200);
    }
  }

  await page.waitForFunction(
    (prefix) => window.location.pathname.startsWith(prefix),
    expectedLandingRoute,
    { timeout: 35000 }
  );
  await page.waitForTimeout(1500);
}
