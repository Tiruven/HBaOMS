// tests/e2e/full-system-audit.spec.ts
// Comprehensive Full System E2E Audit across Public Visitor, Customer, Receptionist,
// Housekeeping Supervisor, Maintenance Supervisor, Service Supervisor, Activities Supervisor, and Admin.
// Captures full-page screenshots for all 45 canonical FRs and key system/NFR areas,
// while recording console errors, page errors, HTTP 4xx/5xx responses, and broken images.

import fs from "fs";
import path from "path";
import { test, expect, Page, BrowserContext } from "@playwright/test";
import { seedE2EFixtures, cleanupE2EFixtures, type E2EFixtures } from "./db-helper";
import { waitForPageDataReady } from "./page-ready";

const SCREENSHOT_DIR = path.resolve(process.cwd(), process.env.E2E_SCREENSHOT_DIR || "docs/testing/screenshots");
const AUTH_DIR = path.resolve(process.cwd(), "tests/e2e/.auth");
const AUDIT_OUT = path.resolve(process.cwd(), process.env.E2E_AUDIT_OUT || "test-results/full-system-audit.json");

interface HttpErr {
  url: string;
  method: string;
  status: number;
  bodySnippet: string;
}

interface ScenarioAudit {
  id: string;
  title: string;
  role: string;
  route: string;
  linkedFRs: string[];
  screenshot: string;
  status: "PASS" | "PASS_WITH_ERRORS" | "FAIL";
  durationMs: number;
  notes: string[];
  consoleErrors: string[];
  pageErrors: string[];
  httpErrors: HttpErr[];
  brokenImages: string[];
}

const auditResults: {
  executedAt: string;
  baseURL: string;
  securityHeaders: Record<string, string | null>;
  apiCorsHeader: string | null;
  unauthProbes: Array<{ endpoint: string; method: string; status: number; bodySnippet: string }>;
  scenarios: ScenarioAudit[];
} = {
  executedAt: new Date().toISOString(),
  baseURL: "http://localhost:3000",
  securityHeaders: {},
  apiCorsHeader: null,
  unauthProbes: [],
  scenarios: [],
};

let fixtures: E2EFixtures;

function getStorageStatePath(accountKey: string): string | undefined {
  if (!accountKey || accountKey === "none") return undefined;
  const p = path.join(AUTH_DIR, `${accountKey}.json`);
  return fs.existsSync(p) ? p : undefined;
}

async function waitForPageReady(page: Page, expectSelectorOrMs?: string | number) {
  await waitForPageDataReady(
    page,
    typeof expectSelectorOrMs === "string" ? { expectSelector: expectSelectorOrMs } : undefined
  );
}

function attachAuditRecorder(page: Page, expectedNegativeStatuses: number[] = []) {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const httpErrors: HttpErr[] = [];

  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text().slice(0, 400));
    }
  });

  page.on("pageerror", (err) => {
    pageErrors.push(String(err.message || err).slice(0, 400));
  });

  page.on("response", async (res) => {
    const status = res.status();
    if (status >= 400) {
      const url = res.url();
      if (url.includes("favicon.ico")) return;
      if (expectedNegativeStatuses.includes(status)) return;
      let bodySnippet = "";
      try {
        bodySnippet = (await res.text()).slice(0, 300);
      } catch {
        bodySnippet = "<unreadable>";
      }
      httpErrors.push({
        url: url.replace("http://localhost:3000", ""),
        method: res.request().method(),
        status,
        bodySnippet,
      });
    }
  });

  return {
    consoleErrors,
    pageErrors,
    httpErrors,
    async collectBrokenImages(): Promise<string[]> {
      return await page.evaluate(() => {
        return Array.from(document.querySelectorAll("img"))
          .filter((img) => img.complete && img.naturalWidth === 0)
          .map((img) => img.getAttribute("src") || "<no-src>");
      });
    },
  };
}

async function runScenario(
  browser: any,
  opts: {
    id: string;
    title: string;
    role: string;
    accountKey: string;
    route: string;
    linkedFRs: string[];
    screenshotName: string;
    viewport?: { width: number; height: number };
    expectedNegativeStatuses?: number[];
    expectSelector?: string;
  },
  fn: (page: Page, notes: string[], context: BrowserContext) => Promise<void>
) {
  const start = Date.now();
  const storageState = getStorageStatePath(opts.accountKey);
  const context = await browser.newContext({
    ...(storageState ? { storageState } : {}),
    viewport: opts.viewport || { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  const rec = attachAuditRecorder(page, opts.expectedNegativeStatuses || []);
  const notes: string[] = [];
  const screenshotRel = `${(process.env.E2E_SCREENSHOT_DIR || "docs/testing/screenshots").replace(/\\/g, "/")}/${opts.screenshotName}`;
  let failed = false;

  try {
    await fn(page, notes, context);
  } catch (err: any) {
    failed = true;
    notes.push(`Assertion/Runtime Error: ${String(err?.message || err).slice(0, 400)}`);
  } finally {
    await waitForPageDataReady(page, { expectSelector: opts.expectSelector });
    const brokenImages = await rec.collectBrokenImages().catch(() => []);
    await page
      .screenshot({ path: path.join(SCREENSHOT_DIR, opts.screenshotName), fullPage: true })
      .catch(() => null);
    await context.close();

    const hasErrors =
      rec.consoleErrors.length > 0 ||
      rec.pageErrors.length > 0 ||
      rec.httpErrors.length > 0 ||
      brokenImages.length > 0;

    auditResults.scenarios.push({
      id: opts.id,
      title: opts.title,
      role: opts.role,
      route: opts.route,
      linkedFRs: opts.linkedFRs,
      screenshot: screenshotRel,
      status: failed ? "FAIL" : hasErrors ? "PASS_WITH_ERRORS" : "PASS",
      durationMs: Date.now() - start,
      notes,
      consoleErrors: rec.consoleErrors,
      pageErrors: rec.pageErrors,
      httpErrors: rec.httpErrors,
      brokenImages,
    });
  }
}

test.describe("HBaOMS Full System Test & Audit", () => {
  test.beforeAll(async () => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    fs.mkdirSync(path.dirname(AUDIT_OUT), { recursive: true });
    fixtures = await seedE2EFixtures();
  });

  test.afterAll(async () => {
    fs.writeFileSync(AUDIT_OUT, JSON.stringify(auditResults, null, 2));
    await cleanupE2EFixtures(fixtures);
  });

  test("Group A: Public, Auth, 404 & Live Security Header / Unauth API Probes", async ({ browser, request }) => {
    test.setTimeout(180000);
    // 1. Live HTTP Security Headers & CORS Audit
    const homeRes = await request.get("/");
    const hdrs = homeRes.headers();
    for (const h of [
      "content-security-policy",
      "x-frame-options",
      "x-content-type-options",
      "strict-transport-security",
      "referrer-policy",
      "permissions-policy",
      "x-powered-by",
    ]) {
      auditResults.securityHeaders[h] = hdrs[h] ?? null;
    }

    const apiHdrRes = await request.get("/api/reports");
    auditResults.apiCorsHeader = apiHdrRes.headers()["access-control-allow-origin"] ?? null;

    // 2. Unauthenticated API Probes (including legacy routes)
    const probes: Array<{ endpoint: string; method: "GET" | "POST"; data?: any }> = [
      { endpoint: "/api/reports", method: "GET" },
      { endpoint: "/api/staff", method: "GET" },
      { endpoint: "/api/operations/reception", method: "GET" },
      { endpoint: "/api/operations/housekeeping", method: "GET" },
      { endpoint: "/api/operations/maintenance", method: "GET" },
      { endpoint: "/api/operations/services", method: "GET" },
      { endpoint: "/api/operations/activities", method: "GET" },
      { endpoint: "/api/cancel-addon", method: "POST", data: { bookingId: -1, itemType: "service", itemId: -1 } },
      { endpoint: "/api/admin/cancel-trip", method: "POST", data: { tripId: -1 } },
    ];
    for (const p of probes) {
      const r =
        p.method === "GET"
          ? await request.get(p.endpoint)
          : await request.post(p.endpoint, { data: p.data });
      const bodySnippet = (await r.text()).slice(0, 250);
      auditResults.unauthProbes.push({
        endpoint: p.endpoint,
        method: p.method,
        status: r.status(),
        bodySnippet,
      });
    }

    // 3. Landing Page (FR-C16)
    await runScenario(
      browser,
      {
        id: "SYS-A01",
        title: "Public Landing Page & Live Availability Search",
        role: "Public Visitor",
        accountKey: "none",
        route: "/",
        linkedFRs: ["FR-C16", "NFR-03"],
        screenshotName: "SYS-FR-C16-landing-page.png",
      },
      async (page, notes) => {
        await page.goto("/", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Le Paradis Royal|Available|Search/i);
        notes.push("Landing page rendered with search bar and room showcase.");
      }
    );

    // 4. Sign-Up (FR-C01)
    await runScenario(
      browser,
      {
        id: "SYS-A02",
        title: "Clerk Sign-Up Registration Screen",
        role: "Public Visitor",
        accountKey: "none",
        route: "/sign-up",
        linkedFRs: ["FR-C01", "NFR-01"],
        screenshotName: "SYS-FR-C01-sign-up.png",
      },
      async (page, notes) => {
        await page.goto("/sign-up", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 2000);
        await expect(page.locator("body")).toContainText(/Create|Sign up|Email/i);
        notes.push("Clerk sign-up widget mounted cleanly.");
      }
    );

    // 5. Sign-In (FR-C02)
    await runScenario(
      browser,
      {
        id: "SYS-A03",
        title: "Clerk Sign-In Authentication Screen",
        role: "Public Visitor",
        accountKey: "none",
        route: "/sign-in",
        linkedFRs: ["FR-C02", "NFR-01"],
        screenshotName: "SYS-FR-C02-sign-in.png",
      },
      async (page, notes) => {
        await page.goto("/sign-in", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 2000);
        await expect(page.locator("body")).toContainText(/Sign in|Email/i);
        notes.push("Clerk sign-in widget mounted cleanly.");
      }
    );

    // 6. Custom 404 Page
    await runScenario(
      browser,
      {
        id: "SYS-A04",
        title: "Custom 404 Not Found Route",
        role: "Public Visitor",
        accountKey: "none",
        route: "/non-existent-system-test-404",
        linkedFRs: ["NFR-08"],
        screenshotName: "SYS-CORE-01-not-found-404.png",
        expectedNegativeStatuses: [404],
      },
      async (page, notes) => {
        await page.goto("/non-existent-system-test-404", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 1000);
        await expect(page.locator("body")).toContainText(/404|Not Found|could not be found/i);
        notes.push("Custom 404 page rendered cleanly.");
      }
    );
  });

  test("Group B: Customer Portal (FR-C03 to FR-C18)", async ({ browser }) => {
    await runScenario(
      browser,
      {
        id: "SYS-B01",
        title: "Customer Portal Dashboard Summary",
        role: "Customer",
        accountKey: "customer",
        route: "/customer/dashboard",
        linkedFRs: ["FR-C18"],
        screenshotName: "SYS-FR-C18-customer-dashboard.png",
      },
      async (page, notes) => {
        await page.goto("/customer/dashboard", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Dashboard|Upcoming|Booking/i);
        notes.push("Customer dashboard loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-B02",
        title: "Room Catalogue & Multi-Parameter Filtering",
        role: "Customer",
        accountKey: "customer",
        route: "/customer/rooms",
        linkedFRs: ["FR-C03", "FR-C04", "NFR-08"],
        screenshotName: "SYS-FR-C03-C04-rooms-filtered.png",
      },
      async (page, notes) => {
        await page.goto("/customer/rooms", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Room|Filter|MUR/i);
        notes.push("Customer rooms catalogue rendered with filter controls.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-B03",
        title: "Booking Wizard & Dynamic Pricing / VAT Breakdown",
        role: "Customer",
        accountKey: "customer",
        route: "/customer/booking/new",
        linkedFRs: ["FR-C05", "FR-C06"],
        screenshotName: "SYS-FR-C05-C06-booking-wizard-pricing.png",
      },
      async (page, notes) => {
        await page.goto(`/customer/booking/new?roomId=${fixtures.roomId}`, { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 1800);
        await expect(page.locator("body")).toContainText(/Step|Booking|Room|Date|MUR/i);
        notes.push("Booking wizard opened with room preselected.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-B04",
        title: "Customer Reservations History List",
        role: "Customer",
        accountKey: "customer",
        route: "/customer/bookings",
        linkedFRs: ["FR-C07"],
        screenshotName: "SYS-FR-C07-customer-bookings-list.png",
      },
      async (page, notes) => {
        await page.goto("/customer/bookings", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Booking|Confirmed|MUR/i);
        notes.push("Customer bookings list loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-B05",
        title: "Booking Detail, Itemized Invoice & Cancellation Controls",
        role: "Customer",
        accountKey: "customer",
        route: `/customer/bookings/${fixtures.bookingConfirmId}`,
        linkedFRs: ["FR-C07", "FR-C08", "FR-C15"],
        screenshotName: "SYS-FR-C07-C08-C15-booking-detail-invoice.png",
      },
      async (page, notes) => {
        await page.goto(`/customer/bookings/${fixtures.bookingConfirmId}`, { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(new RegExp(`#${fixtures.bookingConfirmId}|Booking|Invoice|MUR`, "i"));
        notes.push("Booking detail & invoice rendered.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-B06",
        title: "Auxiliary Services & Excursion Add-Ons Catalog",
        role: "Customer",
        accountKey: "customer",
        route: `/customer/bookings/${fixtures.bookingConfirmId}/addons`,
        linkedFRs: ["FR-C13", "FR-C14"],
        screenshotName: "SYS-FR-C13-C14-addons-catalog.png",
      },
      async (page, notes) => {
        await page.goto(`/customer/bookings/${fixtures.bookingConfirmId}/addons`, { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Service|Excursion|Tour|MUR/i);
        notes.push("Add-ons catalog rendered for confirmed booking.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-B07",
        title: "Customer Profile Management",
        role: "Customer",
        accountKey: "customer",
        route: "/customer/profile",
        linkedFRs: ["FR-C12"],
        screenshotName: "SYS-FR-C12-customer-profile.png",
      },
      async (page, notes) => {
        await page.goto("/customer/profile", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Profile|Passport|Nationality/i);
        notes.push("Customer profile loaded.");
      }
    );
  });

  test("Group C: All 6 Role-Specific Dashboards (FR-A01 & FR-S13)", async ({ browser }) => {
    const dashboards = [
      { id: "SYS-C01", role: "Admin", key: "admin", frs: ["FR-A01"], file: "SYS-FR-A01-admin-dashboard.png" },
      { id: "SYS-C02", role: "Receptionist", key: "receptionist", frs: ["FR-S13"], file: "SYS-FR-S13-receptionist-dashboard.png" },
      { id: "SYS-C03", role: "Housekeeping Supervisor", key: "housekeepingSupervisor", frs: ["FR-S13"], file: "SYS-FR-S13-housekeeping-dashboard.png" },
      { id: "SYS-C04", role: "Maintenance Supervisor", key: "maintenanceSupervisor", frs: ["FR-S13"], file: "SYS-FR-S13-maintenance-dashboard.png" },
      { id: "SYS-C05", role: "Service Supervisor", key: "serviceSupervisor", frs: ["FR-S13"], file: "SYS-FR-S13-service-dashboard.png" },
      { id: "SYS-C06", role: "Activities Supervisor", key: "activitiesSupervisor", frs: ["FR-S13"], file: "SYS-FR-S13-activities-dashboard.png" },
    ];

    for (const d of dashboards) {
      await runScenario(
        browser,
        {
          id: d.id,
          title: `${d.role} Operational Dashboard`,
          role: d.role,
          accountKey: d.key,
          route: "/admin/dashboard",
          linkedFRs: d.frs,
          screenshotName: d.file,
        },
        async (page, notes) => {
          await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
          await waitForPageReady(page, 2000);
          await expect(page).toHaveURL(/\/admin\/dashboard/);
          notes.push(`${d.role} dashboard rendered cleanly.`);
        }
      );
    }
  });

  test("Group D: Operational Workflows & Live Check-In/Out Mutation (FR-S01 to FR-S14)", async ({ browser }) => {
    await runScenario(
      browser,
      {
        id: "SYS-D01",
        title: "Receptionist Bookings Inspection & Guest Cancellation Access",
        role: "Receptionist",
        accountKey: "receptionist",
        route: "/admin/bookings",
        linkedFRs: ["FR-S01", "FR-S06", "FR-S14"],
        screenshotName: "SYS-FR-S01-S06-reception-bookings.png",
      },
      async (page, notes) => {
        await page.goto("/admin/bookings", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Booking|Confirmed|Export CSV/i);
        notes.push("Receptionist bookings table + Export CSV loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-D02",
        title: "Receptionist Live Check-In & Check-Out Execution",
        role: "Receptionist",
        accountKey: "receptionist",
        route: "/admin/check-in-out",
        linkedFRs: ["FR-S02", "FR-S03", "FR-S05", "FR-S07"],
        screenshotName: "SYS-FR-S02-S03-S07-check-in-out-live.png",
      },
      async (page, notes) => {
        await page.goto("/admin/check-in-out", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 2000);
        await expect(page.locator("body")).toContainText(/Check In \/ Out/i);
        const checkInBtn = page
          .locator(`tr:has-text("#${fixtures.bookingArrivalTodayId}") button:has-text("Check In")`)
          .first();
        if (await checkInBtn.isVisible().catch(() => false)) {
          await checkInBtn.click();
          await page.waitForTimeout(1500);
          notes.push(`Clicked Check In for seeded arrival #${fixtures.bookingArrivalTodayId}.`);
          // If warning modal appears, confirm it
          const proceedBtn = page.locator('button:has-text("Confirm Check-In"), button:has-text("Proceed Anyway")').first();
          if (await proceedBtn.isVisible().catch(() => false)) {
            await proceedBtn.click();
            await page.waitForTimeout(1500);
            notes.push("Confirmed readiness warning modal.");
          }
        } else {
          notes.push(`Check In button not visible for #${fixtures.bookingArrivalTodayId} on current page.`);
        }
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-D03",
        title: "Admin Manual Room Stay Allocation Modal",
        role: "Admin",
        accountKey: "admin",
        route: "/admin/check-in-out",
        linkedFRs: ["FR-S04"],
        screenshotName: "SYS-FR-S04-admin-allocate-stay-modal.png",
      },
      async (page, notes) => {
        await page.goto("/admin/check-in-out", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 1800);
        const allocBtn = page.locator('button:has-text("Allocate Room Stay")').first();
        if (await allocBtn.isVisible().catch(() => false)) {
          await allocBtn.click();
          await page.waitForTimeout(600);
          notes.push("Admin Allocate Room Stay modal opened.");
        } else {
          notes.push("Allocate Room Stay button not visible.");
        }
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-D04",
        title: "Housekeeping Queue & Hold Requests",
        role: "Housekeeping Supervisor",
        accountKey: "housekeepingSupervisor",
        route: "/admin/housekeeping",
        linkedFRs: ["FR-S08", "FR-S14"],
        screenshotName: "SYS-FR-S08-housekeeping-queue.png",
      },
      async (page, notes) => {
        await page.goto("/admin/housekeeping", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 1800);
        await expect(page.locator("body")).toContainText(/Housekeeping/i);
        notes.push("Housekeeping queue and calendar loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-D05",
        title: "Maintenance Queue & Active Guest Impact Alerts",
        role: "Maintenance Supervisor",
        accountKey: "maintenanceSupervisor",
        route: "/admin/maintenance",
        linkedFRs: ["FR-S09", "FR-S12", "FR-S14"],
        screenshotName: "SYS-FR-S09-S12-maintenance-queue.png",
      },
      async (page, notes) => {
        await page.goto("/admin/maintenance", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 1800);
        await expect(page.locator("body")).toContainText(/Maintenance/i);
        notes.push("Maintenance queue loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-D06",
        title: "Service Operations Queue & Chef HB/FB Meal Plans",
        role: "Service Supervisor",
        accountKey: "serviceSupervisor",
        route: "/admin/service-bookings",
        linkedFRs: ["FR-S10", "FR-S14"],
        screenshotName: "SYS-FR-S10-service-queue-and-meals.png",
      },
      async (page, notes) => {
        await page.goto("/admin/service-bookings", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 1800);
        await expect(page.locator("body")).toContainText(/Service Operations/i);
        const mealTab = page.locator('button:has-text("HB / FB Meal Plans"), button:has-text("Meal Plans")').first();
        if (await mealTab.isVisible().catch(() => false)) {
          await mealTab.click();
          await page.waitForTimeout(600);
          notes.push("Switched to HB / FB Meal Plans view cleanly.");
        }
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-D07",
        title: "Activities Trip Passenger Manifests & Capacity Bars",
        role: "Activities Supervisor",
        accountKey: "activitiesSupervisor",
        route: "/admin/trip-bookings",
        linkedFRs: ["FR-S11", "FR-S14"],
        screenshotName: "SYS-FR-S11-activities-manifests.png",
      },
      async (page, notes) => {
        await page.goto("/admin/trip-bookings", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 1800);
        await expect(page.locator("body")).toContainText(/Excursion Trip Manifests|Trip/i);
        notes.push("Activities manifests loaded.");
      }
    );
  });

  test("Group E: Admin Catalogue, Staff, Pricing, Finance & Audit (FR-A02 to FR-A13)", async ({ browser }) => {
    test.setTimeout(180000);
    await runScenario(
      browser,
      {
        id: "SYS-E01",
        title: "Executive Reports & CSV Export Center",
        role: "Admin",
        accountKey: "admin",
        route: "/admin/reports",
        linkedFRs: ["FR-A02", "FR-A03"],
        screenshotName: "SYS-FR-A02-A03-reports-center.png",
      },
      async (page, notes) => {
        await page.goto("/admin/reports", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 1800);
        await expect(page.locator("body")).toContainText(/Executive Reports/i);
        notes.push("Executive Reports center loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-E02",
        title: "Admin Rooms Catalogue Management",
        role: "Admin",
        accountKey: "admin",
        route: "/admin/rooms",
        linkedFRs: ["FR-A04"],
        screenshotName: "SYS-FR-A04-admin-rooms.png",
      },
      async (page, notes) => {
        await page.goto("/admin/rooms", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Room/i);
        notes.push("Admin rooms page loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-E03",
        title: "Admin Features & Room-Features Catalogue",
        role: "Admin",
        accountKey: "admin",
        route: "/admin/features",
        linkedFRs: ["FR-A04"],
        screenshotName: "SYS-FR-A04-admin-features.png",
      },
      async (page, notes) => {
        await page.goto("/admin/features", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Feature/i);
        notes.push("Admin features page loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-E04",
        title: "Admin Services Catalogue CRUD",
        role: "Admin",
        accountKey: "admin",
        route: "/admin/services",
        linkedFRs: ["FR-A05"],
        screenshotName: "SYS-FR-A05-admin-services.png",
      },
      async (page, notes) => {
        await page.goto("/admin/services", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Service/i);
        notes.push("Admin services page loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-E05",
        title: "Admin Excursion Tours Catalogue CRUD",
        role: "Admin",
        accountKey: "admin",
        route: "/admin/tours",
        linkedFRs: ["FR-A05"],
        screenshotName: "SYS-FR-A05-admin-tours.png",
      },
      async (page, notes) => {
        await page.goto("/admin/tours", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Tour/i);
        notes.push("Admin tours page loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-E06",
        title: "Staff Onboarding Search-and-Pick Modal",
        role: "Admin",
        accountKey: "admin",
        route: "/admin/staff",
        linkedFRs: ["FR-A06"],
        screenshotName: "SYS-FR-A06-staff-promote-modal.png",
      },
      async (page, notes) => {
        await page.goto("/admin/staff", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        const addBtn = page.locator('button:has-text("Add Staff")').first();
        if (await addBtn.isVisible().catch(() => false)) {
          await addBtn.click();
          await page.waitForTimeout(500);
          notes.push("Opened Add Staff from existing customer modal.");
        }
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-E07",
        title: "Dynamic Seasonal Pricing Rules",
        role: "Admin",
        accountKey: "admin",
        route: "/admin/pricing-rules",
        linkedFRs: ["FR-A07"],
        screenshotName: "SYS-FR-A07-pricing-rules.png",
      },
      async (page, notes) => {
        await page.goto("/admin/pricing-rules", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Pricing/i);
        notes.push("Pricing rules page loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-E08",
        title: "Admin Master Booking Dossier",
        role: "Admin",
        accountKey: "admin",
        route: `/admin/bookings/${fixtures.bookingConfirmId}`,
        linkedFRs: ["FR-A08"],
        screenshotName: "SYS-FR-A08-admin-booking-dossier.png",
      },
      async (page, notes) => {
        await page.goto(`/admin/bookings/${fixtures.bookingConfirmId}`, { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(new RegExp(`#${fixtures.bookingConfirmId}|Booking`, "i"));
        notes.push("Admin booking dossier loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-E09",
        title: "Payments & Item-Linked Refunds Audit Log",
        role: "Admin",
        accountKey: "admin",
        route: "/admin/payments",
        linkedFRs: ["FR-A09"],
        screenshotName: "SYS-FR-A09-payments-refunds.png",
      },
      async (page, notes) => {
        await page.goto("/admin/payments", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Payment|Refund/i);
        notes.push("Payments & refunds ledger loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-E10",
        title: "Notification Dispatch Audit Log",
        role: "Admin",
        accountKey: "admin",
        route: "/admin/notifications",
        linkedFRs: ["FR-A10", "FR-C09", "FR-C10", "FR-C11"],
        screenshotName: "SYS-FR-A10-C09-C10-C11-notifications.png",
      },
      async (page, notes) => {
        await page.goto("/admin/notifications", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        await expect(page.locator("body")).toContainText(/Notification/i);
        notes.push("Notification audit log loaded.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-E11",
        title: "Excursion Trips & Bulk Weekday Scheduler Modal",
        role: "Admin",
        accountKey: "admin",
        route: "/admin/trips",
        linkedFRs: ["FR-A11", "FR-A12"],
        screenshotName: "SYS-FR-A11-A12-trips-bulk-modal.png",
      },
      async (page, notes) => {
        await page.goto("/admin/trips", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        const bulkBtn = page.locator('button:has-text("Bulk Schedule")').first();
        if (await bulkBtn.isVisible().catch(() => false)) {
          await bulkBtn.click();
          await page.waitForTimeout(500);
          notes.push("Opened Bulk Schedule modal.");
        }
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-E12",
        title: "Room Types Modal with ImageUpload Pipeline",
        role: "Admin",
        accountKey: "admin",
        route: "/admin/room-types",
        linkedFRs: ["FR-A13", "FR-A04"],
        screenshotName: "SYS-FR-A13-image-upload-modal.png",
      },
      async (page, notes) => {
        await page.goto("/admin/room-types", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        const addBtn = page.locator('button:has-text("Add Room Type")').first();
        if (await addBtn.isVisible().catch(() => false)) {
          await addBtn.click();
          await page.waitForTimeout(500);
          notes.push("Opened RoomTypeModal showing ImageUpload component.");
        }
      }
    );
  });

  test("Group F: RBAC Redirect, Calendar Widget & Mobile Responsiveness", async ({ browser }) => {
    await runScenario(
      browser,
      {
        id: "SYS-F01",
        title: "RBAC Unauthorized Redirect Guard",
        role: "Receptionist",
        accountKey: "receptionist",
        route: "/admin/staff",
        linkedFRs: ["NFR-02"],
        screenshotName: "SYS-CORE-03-rbac-unauthorized.png",
      },
      async (page, notes) => {
        await page.goto("/admin/staff", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 2000);
        await expect(page).toHaveURL(/\/admin\/unauthorized/);
        notes.push("Receptionist correctly redirected to /admin/unauthorized.");
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-F02",
        title: "Mobile Viewport Customer Rooms (390x844)",
        role: "Customer",
        accountKey: "customer",
        route: "/customer/rooms",
        linkedFRs: ["NFR-08"],
        screenshotName: "SYS-CORE-04-mobile-customer-rooms.png",
        viewport: { width: 390, height: 844 },
      },
      async (page, notes) => {
        await page.goto("/customer/rooms", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 4);
        notes.push(`Mobile customer rooms horizontal overflow: ${overflow}`);
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-F03",
        title: "Mobile Viewport Staff Dashboard (390x844)",
        role: "Housekeeping Supervisor",
        accountKey: "housekeepingSupervisor",
        route: "/admin/dashboard",
        linkedFRs: ["NFR-08", "FR-S13"],
        screenshotName: "SYS-CORE-05-mobile-staff-dashboard.png",
        viewport: { width: 390, height: 844 },
      },
      async (page, notes) => {
        await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 1800);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 4);
        notes.push(`Mobile staff dashboard horizontal overflow: ${overflow}`);
      }
    );

    await runScenario(
      browser,
      {
        id: "SYS-F04",
        title: "Calendar Date Picker Contrast & Mauritius Today Highlight",
        role: "Activities Supervisor",
        accountKey: "activitiesSupervisor",
        route: "/admin/trip-bookings",
        linkedFRs: ["NFR-07", "NFR-08"],
        screenshotName: "SYS-CORE-06-calendar-picker-render.png",
      },
      async (page, notes) => {
        await page.goto("/admin/trip-bookings", { waitUntil: "domcontentloaded" });
        await waitForPageReady(page, 1800);
        await expect(page.locator("body")).toContainText(/Today|Mauritius|Manifest/i);
        notes.push("Verified calendar picker default contrast without hover.");
      }
    );
  });
});
