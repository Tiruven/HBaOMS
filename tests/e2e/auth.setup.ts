// tests/e2e/auth.setup.ts
// One-time Clerk authentication setup for all 7 test accounts in docs/testing/test-cases.json.
// Saves authenticated storageState JSON files to tests/e2e/.auth/<accountKey>.json.

import fs from "fs";
import path from "path";
import { test as setup } from "@playwright/test";
import { loginViaClerk } from "./clerk-helper";

const testCasesData = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), "docs/testing/test-cases.json"), "utf8")
);

const AUTH_DIR = path.resolve(process.cwd(), "tests/e2e/.auth");

const accounts = testCasesData.testEnvironment.accounts as Record<
  string,
  { role: string; email: string; password: string; otp: string; landingRoute: string }
>;

for (const [accountKey, account] of Object.entries(accounts)) {
  setup(`auth ${accountKey}`, async ({ browser }) => {
    setup.setTimeout(60000);
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    const authFile = path.join(AUTH_DIR, `${accountKey}.json`);
    if (fs.existsSync(authFile)) {
      const ageMs = Date.now() - fs.statSync(authFile).mtimeMs;
      if (ageMs < 45 * 60 * 1000) {
        console.log(`[AUTH SETUP] Reusing fresh storageState for ${accountKey} (${account.email})`);
        return;
      }
    }
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on("console", (msg) => {
      if (msg.type() === "error") {
        console.log(`[BROWSER CONSOLE ERROR][${accountKey}]`, msg.text());
      }
    });
    try {
      await loginViaClerk(
        page,
        account.email,
        account.password,
        account.otp || "424242",
        account.landingRoute
      );
      await context.storageState({ path: authFile });
      console.log(`[AUTH SETUP] Saved storageState for ${accountKey} (${account.email})`);
    } catch (err) {
      await page
        .screenshot({ path: `test-results/auth-fail-${accountKey}.png`, fullPage: true })
        .catch(() => null);
      throw err;
    } finally {
      await context.close();
    }
  });
}
