import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { chromium } from "playwright-core";

function findBrowserExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on("error", reject);
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      if (!addr || typeof addr === "string") {
        srv.close(() => reject(new Error("Could not acquire free port")));
        return;
      }
      const { port } = addr;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function isServerReady(baseUrl) {
  try {
    const res = await fetch(`${baseUrl}/login`, { redirect: "manual" });
    return res.status >= 200 && res.status < 400;
  } catch {
    return false;
  }
}

async function waitForServer(baseUrl, timeoutMs = 45000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await isServerReady(baseUrl)) return true;
    await new Promise((r) => setTimeout(r, 300));
  }
  return false;
}

function attachErrorWatchers(page) {
  const pageErrors = [];
  const consoleErrors = [];
  const serverErrors = [];

  const onPageError = (err) => pageErrors.push(err?.message || String(err));
  const onConsole = (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  };
  const onResponse = (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  };

  page.on("pageerror", onPageError);
  page.on("console", onConsole);
  page.on("response", onResponse);

  return {
    reset() {
      pageErrors.length = 0;
      consoleErrors.length = 0;
      serverErrors.length = 0;
    },
    assertNoErrors(label = "page") {
      assert.deepEqual(
        pageErrors,
        [],
        `Uncaught pageerror(s) during ${label}: ${pageErrors.join(" | ")}`
      );
      assert.deepEqual(
        consoleErrors,
        [],
        `Console error(s) during ${label}: ${consoleErrors.join(" | ")}`
      );
      assert.deepEqual(
        serverErrors,
        [],
        `HTTP 5xx response(s) during ${label}: ${serverErrors.join(" | ")}`
      );
    },
    detach() {
      page.off("pageerror", onPageError);
      page.off("console", onConsole);
      page.off("response", onResponse);
    },
  };
}

async function killProcessTree(proc) {
  if (!proc || proc.exitCode !== null) return;
  if (process.platform === "win32") {
    await new Promise((resolve) => {
      const killer = spawn("taskkill", ["/pid", String(proc.pid), "/T", "/F"], {
        stdio: "ignore",
      });
      killer.on("close", resolve);
      killer.on("error", resolve);
    });
  } else {
    proc.kill("SIGTERM");
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
}

async function removeDirSafely(dirPath) {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      fs.rmSync(dirPath, { recursive: true, force: true });
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
}

let serverProc = null;
let serverLogs = "";
let tmpDataDir = "";
let baseUrl = "";
let browser = null;
let context = null;
let page = null;
let watcher = null;

const FEATURE_TITLE = "E2E Batch Label Printing";
const FEATURE_PROBLEM =
  "Warehouse staff spend two hours every Monday formatting labels manually.";
const EXPORT_TITLE = "E2E Q4 Farmer Payout Export";
const WITHDRAW_REASON = "Superseded by new ERP label printer";
const TRIAGE_REASON = "Prioritized for Q1 sprint after compliance review.";

async function openRequestBySearch(targetPage, title) {
  // Ensure no detail drawer is left open (e.g. from ?request= URL sync)
  const openDrawer = targetPage.locator('[aria-labelledby="detail-drawer-title"]');
  if (await openDrawer.isVisible().catch(() => false)) {
    await openDrawer.locator('button[aria-label="Close request modal"]').click();
    await openDrawer.waitFor({ state: "hidden" });
  }
  // Switch to List view for deterministic row visibility
  const listTab = targetPage.getByRole("tab", { name: "List" });
  if (await listTab.isVisible()) {
    await listTab.click();
  }
  const searchInput = targetPage.locator(
    'input[aria-label="Search requests by ID, title, problem or requester"]'
  );
  await searchInput.fill(title);
  await targetPage.waitForTimeout(200);
  const rowText = targetPage.locator('[data-tour="request-list"]').getByText(title).first();
  await rowText.waitFor({ state: "visible", timeout: 10000 });
  await rowText.click();
  await targetPage.getByRole("dialog").first().waitFor({ state: "visible", timeout: 10000 });
}

describe("Vitara Request Tracker Playwright E2E", () => {
  before(async () => {
    const buildIdPath = path.join(process.cwd(), ".next", "BUILD_ID");
    assert.ok(
      fs.existsSync(buildIdPath),
      'Missing .next/BUILD_ID. Run "npm run build" before "npm run test:e2e".'
    );

    tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "vitara-e2e-"));
    const port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;

    const isWin = process.platform === "win32";
    const cmd = isWin ? "cmd.exe" : "npx";
    const cmdArgs = isWin
      ? ["/c", "npx", "next", "start", "-H", "127.0.0.1", "-p", String(port)]
      : ["next", "start", "-H", "127.0.0.1", "-p", String(port)];

    serverProc = spawn(cmd, cmdArgs, {
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        DATA_DIR: tmpDataDir,
        ALLOWED_EMAIL_DOMAIN: "vitara.ag",
        OPENROUTER_API_KEY: "",
        RESEND_API_KEY: "",
        NOTIFICATION_WEBHOOK_URL: "",
        GOOGLE_CLIENT_ID: "",
        GOOGLE_CLIENT_SECRET: "",
      },
    });
    serverProc.stdout?.on("data", (chunk) => {
      serverLogs += chunk.toString();
    });
    serverProc.stderr?.on("data", (chunk) => {
      serverLogs += chunk.toString();
    });

    const ready = await waitForServer(baseUrl, 45000);
    if (!ready) {
      throw new Error(
        `Next.js server at ${baseUrl} did not become ready within 45s.\nLogs:\n${serverLogs}`
      );
    }

    const browserExe = findBrowserExecutable();
    browser = await chromium.launch({
      headless: true,
      ...(browserExe ? { executablePath: browserExe } : { channel: "chrome" }),
      args: ["--no-sandbox"],
    });

    context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    context.setDefaultTimeout(8000);
    page = await context.newPage();
    watcher = attachErrorWatchers(page);
  });

  after(async () => {
    watcher?.detach();
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    await killProcessTree(serverProc);
    if (tmpDataDir) await removeDirSafely(tmpDataDir);
  });

  it("1. Auth redirects, login UI, theme toggle, and Demo login as Ops requester", async () => {
    watcher.reset();

    // Unauthenticated / redirects to /login
    await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    assert.ok(
      new URL(page.url()).pathname === "/login",
      `Expected redirect to /login, got ${page.url()}`
    );

    // Deep-link redirect preserves ?request=
    await page.goto(`${baseUrl}/?request=OPS-001`, { waitUntil: "networkidle" });
    const redirectUrl = new URL(page.url());
    assert.equal(redirectUrl.pathname, "/login");
    assert.equal(redirectUrl.searchParams.get("next"), "/?request=OPS-001");

    // Brand and org badge visible
    await page.getByText("Vitara").first().waitFor({ state: "visible" });
    await page.getByText("Request Tracker").first().waitFor({ state: "visible" });
    await page.getByText("@vitara.ag organization only").waitFor({ state: "visible" });

    // Light/dark theme toggle persists across reload
    const initialTheme = await page.evaluate(
      () => document.documentElement.dataset.theme || "light"
    );
    const toggleLabel =
      initialTheme === "light" ? "Switch to dark mode" : "Switch to light mode";
    const expectedNextTheme = initialTheme === "light" ? "dark" : "light";
    await page.locator(`button[aria-label="${toggleLabel}"]`).click();
    await page.waitForFunction(
      (t) => document.documentElement.dataset.theme === t,
      expectedNextTheme
    );
    await page.reload({ waitUntil: "networkidle" });
    const persistedTheme = await page.evaluate(
      () => document.documentElement.dataset.theme
    );
    assert.equal(persistedTheme, expectedNextTheme);

    // Toggle back to light mode for consistent snapshots/tests
    const backLabel =
      expectedNextTheme === "dark" ? "Switch to light mode" : "Switch to dark mode";
    await page.locator(`button[aria-label="${backLabel}"]`).click();
    await page.waitForFunction(
      () => document.documentElement.dataset.theme === "light"
    );

    // Open Demo modal and validate 1-char name keeps Start Demo disabled
    await page.getByRole("button", { name: "Demo", exact: true }).click();
    const demoDialog = page.getByRole("dialog", { name: "Demo Mode" });
    await demoDialog.waitFor({ state: "visible" });

    const nameInput = demoDialog.locator("#demo-name");
    const startBtn = demoDialog.getByRole("button", { name: "Start Demo" });
    await nameInput.fill("A");
    assert.equal(await startBtn.isDisabled(), true);

    await nameInput.fill("E2E Tester");
    assert.equal(await startBtn.isDisabled(), false);
    await startBtn.click();

    await page.waitForURL((url) => url.pathname === "/", { timeout: 15000 });
    await page.getByRole("heading", { name: /Requests/ }).waitFor({ state: "visible" });
    await page.getByText("Ops department").first().waitFor({ state: "visible" });

    watcher.assertNoErrors("Auth & Demo login");
  });

  it("2. Requester workspace: view tabs, URL sync, search shortcut, sidebar collapse, theme toggle", async () => {
    watcher.reset();

    // Switch Board -> List -> Timeline and check URL sync
    await page.getByRole("tab", { name: "List" }).click();
    await page.waitForFunction(
      () => new URL(window.location.href).searchParams.get("view") === "list"
    );

    await page.getByRole("tab", { name: "Timeline" }).click();
    await page.waitForFunction(
      () => new URL(window.location.href).searchParams.get("view") === "timeline"
    );

    await page.getByRole("tab", { name: "Board" }).click();
    await page.waitForFunction(
      () => new URL(window.location.href).searchParams.get("view") === null
    );

    // Keyboard shortcut `/` focuses global search (focuses via requestAnimationFrame)
    await page.locator("h1").click();
    await page.keyboard.press("/");
    const searchInput = page.locator(
      'input[aria-label="Search requests by ID, title, problem or requester"]'
    );
    await page.waitForFunction(
      () =>
        document.activeElement?.getAttribute("aria-label") ===
        "Search requests by ID, title, problem or requester",
      { timeout: 3000 }
    );

    await searchInput.fill("zzz-nonexistent-e2e-query");
    await page.waitForFunction(
      () =>
        new URL(window.location.href).searchParams.get("q") ===
        "zzz-nonexistent-e2e-query"
    );
    await page.getByText(/No requests match these filters|No matching requests/).waitFor({ state: "visible" });
    await page.locator('header button[aria-label="Clear search"]').click();
    assert.equal(await searchInput.inputValue(), "");

    // Collapse & expand desktop sidebar
    await page.locator('button[aria-label="Collapse sidebar"]').click();
    await page.locator('button[aria-label="Expand sidebar"]').waitFor({ state: "visible" });
    await page.locator('button[aria-label="Expand sidebar"]').click();
    await page.locator('button[aria-label="Collapse sidebar"]').waitFor({ state: "visible" });

    // Workspace theme toggle
    await page.locator('button[aria-label="Switch to dark mode"]').click();
    await page.waitForFunction(() => document.documentElement.dataset.theme === "dark");
    await page.locator('button[aria-label="Switch to light mode"]').click();
    await page.waitForFunction(() => document.documentElement.dataset.theme === "light");

    watcher.assertNoErrors("Workspace controls");
  });

  it("3. Submit Feature Request with attachment, verify persistence and download", async () => {
    watcher.reset();

    await page.locator('[data-tour="new-request-btn"]').click();
    const modal = page.getByRole("dialog", { name: "New Request" });
    await modal.waitFor({ state: "visible" });

    await modal.locator("#req-title").fill(FEATURE_TITLE);
    await modal.locator("#req-problem").fill(FEATURE_PROBLEM);
    await modal
      .locator("#req-outcome")
      .fill("One-click PDF batch export for weekly orders.");

    // Upload synthetic attachment
    await modal.locator('input[type="file"]').setInputFiles({
      name: "sample-spec.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Spec content for E2E"),
    });
    await modal.getByText("sample-spec.txt").waitFor({ state: "visible" });

    await modal.locator('[data-tour="submit-request-btn"]').click();
    await modal.waitFor({ state: "hidden", timeout: 15000 });

    // App auto-opens the detail drawer for the newly created request; close it before reload check
    const createdDrawer = page.locator('[aria-labelledby="detail-drawer-title"]');
    if (await createdDrawer.isVisible({ timeout: 3000 }).catch(() => false)) {
      await createdDrawer.locator('button[aria-label="Close request modal"]').click();
      await createdDrawer.waitFor({ state: "hidden" });
    }

    // Verify visible & persists after reload
    await page.getByText(FEATURE_TITLE).first().waitFor({ state: "visible" });
    await page.reload({ waitUntil: "networkidle" });

    await openRequestBySearch(page, FEATURE_TITLE);
    const drawer = page.getByRole("dialog").first();
    await drawer.getByText(FEATURE_TITLE).first().waitFor({ state: "visible" });
    await drawer.getByText(FEATURE_PROBLEM).waitFor({ state: "visible" });
    await drawer.getByText("sample-spec.txt").waitFor({ state: "visible" });

    // Download attachment via authenticated context request API
    const attHref = await drawer
      .locator('a[href*="/attachments/"]')
      .first()
      .getAttribute("href");
    assert.ok(attHref, "Expected attachment download link href");
    const dlUrl = attHref.startsWith("http") ? attHref : `${baseUrl}${attHref}`;
    const dlRes = await page.request.get(dlUrl);
    assert.equal(dlRes.status(), 200, `Expected 200 downloading ${dlUrl}`);
    const bodyText = await dlRes.text();
    assert.ok(
      bodyText.includes("Spec content for E2E"),
      `Unexpected attachment contents: ${bodyText}`
    );

    await drawer.locator('button[aria-label="Close request modal"]').click();
    await drawer.waitFor({ state: "hidden" });

    // Clear search
    await page.locator('header button[aria-label="Clear search"]').click();

    watcher.assertNoErrors("Submit Feature Request with attachment");
  });

  it("4. Submit Data Export Request (3-step wizard) with confidentiality gates", async () => {
    watcher.reset();

    await page.locator('[data-tour="new-request-btn"]').click();
    const modal = page.getByRole("dialog", { name: "New Request" });
    await modal.waitFor({ state: "visible" });

    await modal.getByRole("button", { name: /Data Export Request/ }).click();

    // Step 1: Purpose & justification
    await modal.locator("#export-title").fill(EXPORT_TITLE);
    await modal.locator('input[type="checkbox"]').first().check();
    await modal
      .locator("#export-justification")
      .fill("Required for Q4 finance reconciliation and audit sign-off.");
    await modal.getByRole("button", { name: "Next" }).click();

    // Step 2: Data types & dates
    await modal.locator('input[type="checkbox"]').first().check();
    await modal.locator("#export-pref-date").fill("2026-12-30");
    await modal.locator("#export-ult-date").fill("2027-01-10");
    await modal.getByRole("button", { name: "Next" }).click();

    // Step 3: Confidentiality acknowledgements gate submit button
    const submitBtn = modal.getByRole("button", {
      name: "Submit Data Export Request",
    });
    await submitBtn.waitFor({ state: "visible" });
    assert.equal(await submitBtn.isDisabled(), true);

    const checkboxes = modal.locator('input[type="checkbox"]');
    const count = await checkboxes.count();
    assert.equal(count, 4, `Expected 4 confidentiality checkboxes, got ${count}`);
    for (let i = 0; i < count; i++) {
      await checkboxes.nth(i).check();
    }
    assert.equal(await submitBtn.isDisabled(), false);

    await submitBtn.click();
    await modal.waitFor({ state: "hidden", timeout: 15000 });

    // Close auto-opened detail drawer before reload check
    const createdDrawer = page.locator('[aria-labelledby="detail-drawer-title"]');
    if (await createdDrawer.isVisible({ timeout: 3000 }).catch(() => false)) {
      await createdDrawer.locator('button[aria-label="Close request modal"]').click();
      await createdDrawer.waitFor({ state: "hidden" });
    }

    await page.reload({ waitUntil: "networkidle" });
    await openRequestBySearch(page, EXPORT_TITLE);
    const drawer = page.getByRole("dialog").first();
    await drawer.getByText(EXPORT_TITLE).first().waitFor({ state: "visible" });
    await drawer.locator('button[aria-label="Close request modal"]').click();
    await page.locator('header button[aria-label="Clear search"]').click();

    watcher.assertNoErrors("Submit Data Export Request");
  });

  it("5. Withdraw owned request and verify persistence", async () => {
    watcher.reset();

    await openRequestBySearch(page, FEATURE_TITLE);
    const detailDrawer = page.getByRole("dialog").first();
    await detailDrawer.getByRole("button", { name: "Withdraw request" }).click();

    const withdrawDialog = page.getByRole("dialog", { name: /Withdraw .*\?/ });
    await withdrawDialog.waitFor({ state: "visible" });
    await withdrawDialog.locator("#withdraw-reason").fill(WITHDRAW_REASON);
    await withdrawDialog.getByRole("button", { name: "Withdraw request" }).click();
    await withdrawDialog.waitFor({ state: "hidden", timeout: 10000 });

    // Confirm Withdrawn status and reason persist across reload
    await page.reload({ waitUntil: "networkidle" });
    await openRequestBySearch(page, FEATURE_TITLE);
    const reopened = page.getByRole("dialog").first();
    await reopened.getByText("Withdrawn").first().waitFor({ state: "visible" });
    await reopened.getByText(WITHDRAW_REASON).first().waitFor({ state: "visible" });
    await reopened.locator('button[aria-label="Close request modal"]').click();
    await page.locator('header button[aria-label="Clear search"]').click();

    watcher.assertNoErrors("Withdraw owned request");
  });

  it("6. AI Feature Request Assistant responds cleanly in offline fallback mode", async () => {
    watcher.reset();

    await page.locator('[data-tour="nav-assistant"]').click();
    const composer = page.locator(
      'textarea[aria-label="Your message to the Feature Request Assistant"]'
    );
    await composer.waitFor({ state: "visible", timeout: 15000 });
    await page.waitForFunction(
      () => {
        const el = document.querySelector(
          'textarea[aria-label="Your message to the Feature Request Assistant"]'
        );
        return Boolean(el && !el.hasAttribute("disabled"));
      },
      { timeout: 15000 }
    );

    const userMsg =
      "We need automated SMS alerts when a delivery truck is delayed by more than 2 hours in Ops.";
    await composer.fill(userMsg);
    await page.locator('button[aria-label="Send message"]').click();

    await page.getByText(userMsg).waitFor({ state: "visible", timeout: 10000 });
    // Wait until assistant finishes responding (send button/composer enabled or review panel shown)
    await page.waitForFunction(
      () => {
        const composerEl = document.querySelector(
          'textarea[aria-label="Your message to the Feature Request Assistant"]'
        );
        const body = document.body.innerText;
        const doneLoading =
          composerEl && !composerEl.hasAttribute("disabled");
        const hasReview =
          body.includes("Review & Approve") || body.includes("Submit Request");
        return Boolean(doneLoading || hasReview);
      },
      { timeout: 20000 }
    );

    watcher.assertNoErrors("AI Feature Request Assistant");
  });

  it("7. Product Manager role switch, department filtering, and triage update", async () => {
    watcher.reset();

    await page
      .locator('button[aria-label="Demo mode options and role switcher"]')
      .click();
    await page.getByRole("option", { name: /Benjamina/ }).click();

    await page
      .getByRole("heading", { name: /All Requests/ })
      .waitFor({ state: "visible", timeout: 15000 });
    assert.equal(
      await page.locator('[data-tour="new-request-btn"]').count(),
      0,
      "PM should not see New Request button"
    );

    // Cross-team department filter in sidebar
    const deptList = page.locator('[data-tour="sidebar-departments"]');
    await deptList.waitFor({ state: "visible" });
    await deptList.getByRole("button", { name: /Ops/ }).click();
    await page.getByText("· Ops").waitFor({ state: "visible" });
    await deptList.getByRole("button", { name: /All departments/ }).click();

    // Triage the Data Export request
    await openRequestBySearch(page, EXPORT_TITLE);
    const drawer = page.getByRole("dialog").first();
    await drawer.getByRole("button", { name: /Update status & timing/ }).click();

    await drawer.locator("#triage-status").selectOption("Planned");
    await drawer.getByRole("button", { name: "Committed" }).click();
    await drawer.locator("#triage-committed-date").fill("2027-01-05");
    await drawer.locator("#triage-reason").fill(TRIAGE_REASON);

    // Compliance screening confirmation is required before saving
    await drawer.getByRole("button", { name: "Save update" }).click();
    await drawer
      .getByText(/Please complete the Compliance Screening check/i)
      .waitFor({ state: "visible" });
    await drawer
      .getByLabel(/I have checked this request for compliance screening/i)
      .check();

    await drawer.getByRole("button", { name: "Save update" }).click();
    await drawer.locator("#triage-update-form").waitFor({ state: "hidden", timeout: 10000 });

    // Wait for overview with updated values
    await drawer.getByText("Planned").first().waitFor({ state: "visible", timeout: 10000 });
    await drawer.getByText(TRIAGE_REASON).first().waitFor({ state: "visible" });

    // Confirm persistence after reload
    await page.reload({ waitUntil: "networkidle" });
    await openRequestBySearch(page, EXPORT_TITLE);
    const reloadedDrawer = page.getByRole("dialog").first();
    await reloadedDrawer.getByText("Planned").first().waitFor({ state: "visible" });
    await reloadedDrawer.getByText(TRIAGE_REASON).first().waitFor({ state: "visible" });
    await reloadedDrawer.locator('button[aria-label="Close request modal"]').click();
    await page.locator('header button[aria-label="Clear search"]').click();

    watcher.assertNoErrors("PM role switch & triage update");
  });

  it("8. Dashboard, Weekly Digest, targets persistence, Manage users, and Demo reset", async () => {
    watcher.reset();

    await page.locator('[data-tour="nav-insights"]').click();
    await page.getByRole("heading", { name: /Dashboard/ }).waitFor({ state: "visible" });

    // Weekly Digest modal
    await page.getByRole("button", { name: /Weekly Digest/ }).click();
    const digestDialog = page.getByRole("dialog", { name: /digest/i });
    await digestDialog.waitFor({ state: "visible" });
    const digestText = await digestDialog.innerText();
    assert.ok(digestText.length > 50, "Expected non-empty Weekly Digest content");
    await digestDialog.locator('button[aria-label="Close digest modal"]').click();
    await digestDialog.waitFor({ state: "hidden" });

    // Edit & persist success target
    await page.getByRole("button", { name: /Edit targets/ }).click();
    const timingTargetInput = page.locator('label:has-text("Timing target (%)") input');
    await timingTargetInput.waitFor({ state: "visible" });
    const originalVal = await timingTargetInput.inputValue();
    const newVal = originalVal === "92" ? "93" : "92";
    await timingTargetInput.fill(newVal);
    await page.getByRole("button", { name: "Save targets" }).click();
    await page.getByText(`${newVal}%`).first().waitFor({ state: "visible", timeout: 10000 });

    await page.reload({ waitUntil: "networkidle" });
    await page.locator('[data-tour="nav-insights"]').click();
    await page.getByText(`${newVal}%`).first().waitFor({ state: "visible" });

    // Manage users modal
    await page.locator('button[aria-label="Open account menu"]').click();
    await page.getByRole("button", { name: "Manage users" }).click();
    const usersDialog = page.getByRole("dialog", { name: /Manage users/i });
    await usersDialog.waitFor({ state: "visible" });
    await usersDialog.locator('button[aria-label="Close users modal"]').click();
    await usersDialog.waitFor({ state: "hidden" });

    // Reset demo data
    await page.locator('button[aria-label="Open account menu"]').click();
    await page.getByRole("button", { name: "Reset demo data" }).click();
    await page.getByRole("button", { name: "Confirm" }).click();
    await page.waitForTimeout(600);

    // Go back to All Requests and confirm E2E-created items are gone
    await page.locator('[data-tour="nav-all"]').click();
    await page.getByRole("tab", { name: "List" }).click();
    const searchInput = page.locator(
      'input[aria-label="Search requests by ID, title, problem or requester"]'
    );
    await searchInput.fill(EXPORT_TITLE);
    await page.getByText(/No matching requests|No requests match these filters/).waitFor({ state: "visible", timeout: 10000 });
    await page.locator('header button[aria-label="Clear search"]').click();

    watcher.assertNoErrors("Dashboard, Digest, Targets, Users & Demo reset");
  });

  it("9. Stakeholder read-only view, mobile responsive check, and Sign out", async () => {
    watcher.reset();

    await page
      .locator('button[aria-label="Demo mode options and role switcher"]')
      .click();
    await page.getByRole("option", { name: /David Osei/ }).click();

    await page.getByText("Read-only view").waitFor({ state: "visible", timeout: 15000 });
    assert.equal(
      await page.locator('[data-tour="nav-assistant"]').count(),
      0,
      "Stakeholder should not see AI Assistant nav item"
    );

    // Open a request and verify no mutate buttons appear
    await page.getByRole("tab", { name: "List" }).click();
    const firstRow = page.locator('[data-tour="request-list"] [role="button"]').first();
    await firstRow.waitFor({ state: "visible" });
    await firstRow.click();
    const drawer = page.getByRole("dialog").first();
    await drawer.waitFor({ state: "visible" });
    assert.equal(
      await drawer.getByRole("button", { name: /Update status & timing/ }).count(),
      0
    );
    assert.equal(
      await drawer.getByRole("button", { name: /Withdraw request/ }).count(),
      0
    );
    await drawer.locator('button[aria-label="Close request modal"]').click();

    // Mobile responsive check (390x844) sharing auth cookies
    const storageState = await context.storageState();
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      storageState,
    });
    const mobilePage = await mobileCtx.newPage();
    const mobileWatcher = attachErrorWatchers(mobilePage);
    try {
      await mobilePage.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
      await mobilePage.locator('button[aria-label="Open navigation menu"]').click();
      const mobileNav = mobilePage.getByRole("dialog", {
        name: "Workspace navigation",
      });
      await mobileNav.waitFor({ state: "visible" });
      await mobileNav
        .locator('button[aria-label="Close navigation menu"]')
        .click();
      await mobileNav.waitFor({ state: "hidden" });

      const overflow = await mobilePage.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      );
      assert.ok(
        overflow <= 2,
        `Expected no horizontal overflow on 390px mobile viewport, got +${overflow}px`
      );
      mobileWatcher.assertNoErrors("Mobile responsive check");
    } finally {
      mobileWatcher.detach();
      await mobileCtx.close();
    }

    // Sign out
    await page.locator('button[aria-label="Open account menu"]').click();
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.waitForURL((url) => url.pathname === "/login", { timeout: 15000 });

    const meCheck = await page.request.get(`${baseUrl}/api/requests`);
    assert.equal(meCheck.status(), 401, "Expected 401 after signing out");

    watcher.assertNoErrors("Stakeholder, mobile check & Sign out");
  });
});
