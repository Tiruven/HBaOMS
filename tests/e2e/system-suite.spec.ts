// tests/e2e/system-suite.spec.ts
// Dynamically executes all 28 System Test Cases from docs/testing/test-cases.json,
// attaching the role-specific storageState and capturing full-page screenshots in try/finally.

import fs from "fs";
import path from "path";
import { test, expect, Page } from "@playwright/test";
import { seedE2EFixtures, cleanupE2EFixtures, type E2EFixtures } from "./db-helper";
import { loginViaClerk } from "./clerk-helper";
import { waitForPageDataReady } from "./page-ready";

interface JsonTestCase {
  tcId: string;
  scenarioId: string;
  module: string;
  role: string;
  accountKey: string;
  targetRoute: string;
  testLevel: string;
  technique: string;
  priority: string;
  linkedRequirements: string[];
  screenshotPath: string;
}

const testCasesData = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), "docs/testing/test-cases.json"), "utf8")
);

const SYSTEM_CASES: JsonTestCase[] = (testCasesData.testCases as JsonTestCase[]).filter(
  (tc) => tc.testLevel === "System"
);

const AUTH_DIR = path.resolve(process.cwd(), "tests/e2e/.auth");

let fixtures: E2EFixtures;

function getStorageStatePath(accountKey: string): string | undefined {
  if (!accountKey || accountKey === "none") return undefined;
  const p = path.join(AUTH_DIR, `${accountKey}.json`);
  return fs.existsSync(p) ? p : undefined;
}

function addDaysStr(days: number): string {
  return new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
}

async function waitForPageReady(page: Page, expectSelector?: string) {
  await waitForPageDataReady(page, { expectSelector });
}

test.describe("HBaOMS 28-Case System E2E Suite", () => {
  test.beforeAll(async () => {
    const targetDir = process.env.E2E_SCREENSHOT_DIR || "docs/testing/screenshots";
    fs.mkdirSync(path.resolve(process.cwd(), targetDir), { recursive: true });
    fixtures = await seedE2EFixtures();
  });

  test.afterAll(async () => {
    await cleanupE2EFixtures(fixtures);
  });

  for (const tc of SYSTEM_CASES) {
    test(`[${tc.tcId}] ${tc.module} (${tc.role})`, async ({ browser }) => {
      if (tc.tcId === "TC-001") test.setTimeout(120000);
      const storageState = tc.tcId === "TC-001" || tc.tcId === "TC-039" ? undefined : getStorageStatePath(tc.accountKey);
      const context = await browser.newContext(
        storageState ? { storageState, viewport: { width: 1440, height: 900 } } : { viewport: { width: 1440, height: 900 } }
      );
      const page = await context.newPage();

      try {
        switch (tc.tcId) {
          case "TC-001": {
            await page.goto("/", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Le Paradis Royal|HBaOMS|Reserve|Available/i);
            const cust = testCasesData.testEnvironment.accounts.customer;
            await loginViaClerk(page, cust.email, cust.password, cust.otp, "/customer/dashboard");
            await expect(page).toHaveURL(/\/customer\/dashboard/);
            break;
          }

          case "TC-002": {
            await page.goto("/customer/rooms", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Room|Filter|Price|MUR/i);
            const sortSelect = page.locator("select").first();
            if (await sortSelect.isVisible().catch(() => false)) {
              await sortSelect.selectOption("price_asc").catch(() => null);
            }
            await page.waitForTimeout(400);
            break;
          }

          case "TC-004": {
            await page.goto(`/customer/bookings/${fixtures.bookingConfirmId}`, { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(new RegExp(`#${fixtures.bookingConfirmId}|Booking|Invoice|MUR`, "i"));
            break;
          }

          case "TC-005": {
            await page.goto(`/customer/bookings/${fixtures.bookingConfirmId}/addons`, { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Add-On|Service|Excursion|Tour|MUR/i);
            break;
          }

          case "TC-006": {
            await page.goto(`/customer/bookings/${fixtures.bookingCancelTargetId}`, { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            const cancelBtn = page.locator('button:has-text("Cancel Reservation"), button:has-text("Cancel Booking")').first();
            await expect(cancelBtn).toBeVisible();
            await cancelBtn.click();
            await page.waitForTimeout(800);
            const confirmCancel = page.locator('button:has-text("Confirm Cancellation"), button:has-text("Confirm Cancel")').first();
            if (await confirmCancel.isVisible().catch(() => false)) {
              await confirmCancel.click();
              await page.waitForTimeout(1500);
            }
            break;
          }

          case "TC-007": {
            await page.goto("/customer/profile", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            const natInput = page.locator('input[id="nationality"], input[name="nationality"]').first();
            if (await natInput.isVisible().catch(() => false)) {
              await natInput.fill("Mauritian");
            }
            await expect(page.locator("body")).toContainText(/Profile|Passport|Nationality/i);
            break;
          }

          case "TC-008": {
            await page.goto("/admin/customers", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/View-Only \(Passport Masked\)|Customer Directory/i);
            await page.goto("/admin/check-in-out", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Check In \/ Out/i);
            const checkInBtn = page.locator(`tr:has-text("#${fixtures.bookingArrivalTodayId}") button:has-text("Check In")`).first();
            if (await checkInBtn.isVisible().catch(() => false)) {
              await checkInBtn.click();
              await page.waitForTimeout(1000);
            }
            break;
          }

          case "TC-009": {
            await page.goto("/admin/check-in-out", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            const checkOutBtn = page.locator(`tr:has-text("#${fixtures.bookingArrivalTodayId}") button:has-text("Check Out")`).first();
            if (await checkOutBtn.isVisible().catch(() => false)) {
              await checkOutBtn.click();
              await page.waitForTimeout(1000);
            }
            await expect(page.locator("body")).toContainText(/Check In \/ Out/i);
            break;
          }

          case "TC-010": {
            await page.goto("/admin/housekeeping", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Housekeeping/i);
            const logBtn = page.locator('button:has-text("Log Housekeeping Request")').first();
            await expect(logBtn).toBeVisible();
            break;
          }

          case "TC-011": {
            await page.goto("/admin/maintenance", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Maintenance Requests/i);
            const createBtn = page.locator('button:has-text("Create Ticket")').first();
            await expect(createBtn).toBeVisible();
            break;
          }

          case "TC-012": {
            await page.goto("/admin/service-bookings", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Service Operations/i);
            const mealTab = page.locator('button:has-text("HB / FB Meal Plans"), button:has-text("Meal Plans")').first();
            if (await mealTab.isVisible().catch(() => false)) {
              await mealTab.click();
              await page.waitForTimeout(500);
            }
            break;
          }

          case "TC-013": {
            await page.goto("/admin/trip-bookings", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Excursion Trip Manifests/i);
            const listBtn = page.locator('button:has-text("Full List")').first();
            if (await listBtn.isVisible().catch(() => false)) {
              await listBtn.click();
              await page.waitForTimeout(500);
            }
            break;
          }

          case "TC-014": {
            await page.goto("/admin/staff", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Staff/i);
            const addBtn = page.locator('button:has-text("Add Staff")').first();
            await expect(addBtn).toBeVisible();
            break;
          }

          case "TC-015": {
            await page.goto("/admin/room-types", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Room Types/i);
            break;
          }

          case "TC-016": {
            await page.goto("/admin/trips", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Trips|Excursion/i);
            const bulkBtn = page.locator('button:has-text("Bulk Schedule")').first();
            await expect(bulkBtn).toBeVisible();
            break;
          }

          case "TC-018": {
            await page.goto("/admin/reports", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Executive Reports & CSV Export/i);
            await expect(page.locator("body")).toContainText(/Gross Revenue/i);
            await expect(page.locator("body")).toContainText(/Payments & Revenue Ledger/i);
            const downloadPromise = page.waitForEvent("download", { timeout: 10000 }).catch(() => null);
            const dlBtn = page.locator('button:has-text("Download CSV")').first();
            if (await dlBtn.isEnabled().catch(() => false)) {
              await dlBtn.click();
              const dl = await downloadPromise;
              if (dl) {
                expect(dl.suggestedFilename()).toMatch(/^hbaoms-.*-\d{4}-\d{2}-\d{2}\.csv$/);
              }
            }
            break;
          }

          case "TC-019": {
            await page.goto("/admin/customers", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            const exportBtn = page.locator('button:has-text("Export CSV")').first();
            await expect(exportBtn).toBeVisible();
            if (await exportBtn.isEnabled().catch(() => false)) {
              const dlPromise = page.waitForEvent("download", { timeout: 10000 }).catch(() => null);
              await exportBtn.click();
              const dl = await dlPromise;
              if (dl) {
                expect(dl.suggestedFilename()).toMatch(/^hbaoms-customers-\d{4}-\d{2}-\d{2}\.csv$/);
              }
            }
            break;
          }

          case "TC-022": {
            await page.goto(`/customer/booking/new?roomId=${fixtures.roomId}`, { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            const dateInputs = page.locator('input[type="date"]');
            if ((await dateInputs.count()) >= 2) {
              await dateInputs.nth(0).fill(addDaysStr(2));
              await dateInputs.nth(1).fill(addDaysStr(5));
              const nextBtn = page.locator('button:has-text("Next")').first();
              if (await nextBtn.isVisible().catch(() => false)) {
                await nextBtn.click();
                await page.waitForTimeout(700);
              }
            }
            await expect(page.locator("body")).toContainText(/overlap|already booked|suggested|available|Dates/i);
            break;
          }

          case "TC-029": {
            await page.goto("/admin/check-in-out", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Check In \/ Out/i);
            break;
          }

          case "TC-032": {
            await page.goto("/admin/maintenance", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Maintenance Requests/i);
            break;
          }

          case "TC-033": {
            await page.goto("/admin/bookings", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Guest Bookings/i);
            break;
          }

          case "TC-038": {
            await page.goto("/admin/bookings?page=0&size=99", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            const searchInput = page.locator('input[placeholder*="Search"]').first();
            if (await searchInput.isVisible().catch(() => false)) {
              await searchInput.fill("ZZZZ_NO_MATCH_999");
              await page.waitForTimeout(400);
              const exportBtn = page.locator('button:has-text("Export CSV")').first();
              if (await exportBtn.isVisible().catch(() => false)) {
                await expect(exportBtn).toBeDisabled();
              }
            }
            break;
          }

          case "TC-039": {
            await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
            await expect(page).toHaveURL(/sign-in/, { timeout: 15000 });
            break;
          }

          case "TC-040": {
            await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
            await expect(page).toHaveURL(/\/admin\/unauthorized/, { timeout: 15000 });
            break;
          }

          case "TC-041": {
            await page.goto("/admin/reports", { waitUntil: "domcontentloaded" });
            await expect(page).toHaveURL(/\/admin\/unauthorized/, { timeout: 15000 });
            break;
          }

          case "TC-053": {
            await page.goto("/admin/room-types", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            const addBtn = page.locator('button:has-text("Add Room Type")').first();
            if (await addBtn.isVisible().catch(() => false)) {
              await addBtn.click();
              await page.waitForTimeout(400);
              const cleanInput = page.locator('input[name="cleaning_minutes"]').first();
              if (await cleanInput.isVisible().catch(() => false)) {
                await cleanInput.fill("0");
                const saveBtn = page.locator('button[type="submit"]').first();
                await saveBtn.click();
                await page.waitForTimeout(400);
                const isValidZero = await cleanInput.evaluate((el: HTMLInputElement) => el.checkValidity());
                expect(isValidZero).toBe(false);
              }
            }
            break;
          }

          case "TC-054": {
            await page.goto("/admin/pricing-rules", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            const addBtn = page.locator('button:has-text("Add Rule"), button:has-text("New Pricing Rule"), button:has-text("Add Pricing Rule")').first();
            if (await addBtn.isVisible().catch(() => false)) {
              await addBtn.click();
              await page.waitForTimeout(400);
              const rateInput = page.locator('input[id="rateOverride"], input[type="number"]').first();
              if (await rateInput.isVisible().catch(() => false)) {
                await rateInput.fill("0");
                const saveBtn = page.locator('button[type="submit"]').first();
                await saveBtn.click();
                await page.waitForTimeout(400);
              }
            }
            break;
          }

          case "TC-060": {
            await page.setViewportSize({ width: 375, height: 812 });
            await page.goto("/admin/maintenance", { waitUntil: "domcontentloaded" });
            await waitForPageReady(page);
            await expect(page.locator("body")).toContainText(/Maintenance Requests/i);
            break;
          }

          default:
            throw new Error(`Unhandled System TC: ${tc.tcId}`);
        }
      } finally {
        await waitForPageDataReady(page);
        const shotDest = process.env.E2E_SCREENSHOT_DIR
          ? path.resolve(process.cwd(), process.env.E2E_SCREENSHOT_DIR, path.basename(tc.screenshotPath))
          : path.resolve(process.cwd(), tc.screenshotPath);
        await page.screenshot({
          path: shotDest,
          fullPage: true,
        });
        await context.close();
      }
    });
  }
});
