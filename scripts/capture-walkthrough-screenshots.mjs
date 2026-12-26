import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";

const DEFAULT_OUT_DIR =
  "C:\\Users\\DELL\\.gemini\\antigravity\\brain\\6a5b9b33-9030-4a1b-98de-2b1afd43f5c8\\scratch\\slides";

const OUT_DIR = path.resolve(process.argv[2] || DEFAULT_OUT_DIR);
fs.mkdirSync(OUT_DIR, { recursive: true });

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

let lastHealthError = "";

async function isServerReady(baseUrl) {
  try {
    const res = await fetch(`${baseUrl}/login`, { redirect: "manual" });
    if (res.status >= 200 && res.status < 400) return true;
    lastHealthError = `HTTP ${res.status} ${await res.text().catch(() => "")}`.slice(0, 300);
    return false;
  } catch (err) {
    lastHealthError = err?.message || String(err);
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

const BRAND_LOGO_SVG = `
<svg width="256" height="256" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="vt-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#1AB373" />
      <stop offset="100%" stop-color="#0E7A4D" />
    </linearGradient>
    <linearGradient id="vt-rim" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.28" />
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.03" />
    </linearGradient>
    <clipPath id="vt-clip">
      <rect x="0" y="0" width="64" height="52.8" />
    </clipPath>
  </defs>
  <rect width="64" height="64" rx="14" fill="url(#vt-bg)" />
  <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="13.25" fill="none" stroke="url(#vt-rim)" stroke-width="1.2" />
  <g clip-path="url(#vt-clip)" transform="translate(0.5, 0)">
    <path d="M 19.6 11.2 H 26.6 V 18.6 H 22.2 V 14.0 C 22.2 12.6 21.1 11.6 19.6 11.2 Z" fill="#FFFFFF" />
    <path d="M 12.4 21.6 H 36.4 L 38.8 25.2 H 35.6 L 34.0 24.8 H 14.8 L 13.2 25.2 H 10.0 Z" fill="#FFFFFF" />
    <path d="M 22.2 24.4 H 26.6 V 49.4 C 26.6 51.4 27.6 52.3 29.2 52.8 H 19.6 C 21.2 52.3 22.2 51.4 22.2 49.4 Z" fill="#FFFFFF" />
    <path d="M 24.4 13.4 H 34.4 C 44.4 13.4 49.6 17.8 49.6 23.6 C 49.6 29.2 44.2 33.4 36.0 33.4 H 35.2 C 31.6 33.4 31.6 39.2 35.2 39.2 C 41.0 39.2 45.6 42.6 49.8 54.0" fill="none" stroke="#FFFFFF" stroke-width="4.4" stroke-linecap="butt" stroke-linejoin="round" />
    <path d="M 47.0 47.8 C 48.6 50.8 50.4 52.2 52.6 52.8 H 46.8 Z" fill="#FFFFFF" />
  </g>
</svg>
`.trim();

async function main() {
  const executablePath = findBrowserExecutable();
  if (!executablePath) {
    throw new Error("Could not locate Chrome or Edge executable for Playwright.");
  }

  const cwd = process.cwd();
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "vitara-slides-"));

  console.log(`Starting Next.js (dev) on ${baseUrl}...`);
  const nextCmd = path.join(cwd, "node_modules", "next", "dist", "bin", "next");
  const args = [nextCmd, "dev", "-H", "127.0.0.1", "-p", String(port)];

  const serverProc = spawn(process.execPath, args, {
    cwd,
    env: {
      ...process.env,
      NODE_ENV: "development",
      DATA_DIR: tmpDataDir,
      DATABASE_URL: "",
      SEED_DEMO_DATA: "true",
      NEXT_PUBLIC_APP_URL: baseUrl,
      GEMINI_API_KEY: "",
      OPENROUTER_API_KEY: "",
      OPENAI_API_KEY: "",
      NEON_AI_GATEWAY_TOKEN: "",
      BREVO_API_KEY: "",
      RESEND_API_KEY: "",
      SMTP_USER: "",
      SMTP_PASS: "",
      NOTIFICATION_WEBHOOK_URL: "",
      DIGEST_WEBHOOK_URL: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let serverLogs = "";
  serverProc.stdout.on("data", (chunk) => (serverLogs += chunk.toString()));
  serverProc.stderr.on("data", (chunk) => (serverLogs += chunk.toString()));

  let browser;
  try {
    const ready = await waitForServer(baseUrl, 45000);
    if (!ready) {
      throw new Error(`Next.js server failed to respond cleanly.\nLast health check: ${lastHealthError}\n${serverLogs}`);
    }

    browser = await chromium.launch({
      executablePath,
      headless: true,
      args: ["--disable-gpu", "--no-sandbox"],
    });

    // 1. Render crisp high-DPI RT monogram logo (transparent PNG, 512x512)
    const logoCtx = await browser.newContext({
      viewport: { width: 256, height: 256 },
      deviceScaleFactor: 2,
    });
    const logoPage = await logoCtx.newPage();
    await logoPage.setContent(
      `<!doctype html><html><body style="margin:0;padding:0;background:transparent;overflow:hidden;width:256px;height:256px;">${BRAND_LOGO_SVG}</body></html>`
    );
    await logoPage.screenshot({
      path: path.join(OUT_DIR, "brand-logo.png"),
      omitBackground: true,
    });
    await logoCtx.close();
    console.log("Saved brand-logo.png");

    // 2. Open Demo Mode workspace in crisp Light theme
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 2,
    });
    const page = await context.newPage();

    await page.addInitScript(() => {
      try {
        localStorage.setItem("vi-theme", "light");
        localStorage.setItem("vi-view-mode-v2", "board");
      } catch {
        // ignore
      }
    });

    // Authenticate into isolated Demo Mode as Product Team
    const authRes = await page.request.post(`${baseUrl}/api/auth/demo`, {
      data: { name: "Sarah Chen", team: "Product" },
    });
    if (!authRes.ok()) {
      throw new Error(`Demo auth failed: ${authRes.status()} ${await authRes.text()}`);
    }

    // Load workspace board and wait for real board columns/cards to render
    await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    await page.getByRole("tab", { name: "Board" }).waitFor({ state: "visible", timeout: 25000 });
    await page.locator('[data-tour="request-board"], [data-tour="request-list"], main').first().waitFor({ state: "visible", timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1200);

    // Dismiss any welcome modal/tour overlay if automatically shown
    const skipTour = page.getByRole("button", { name: /skip|close|got it/i }).first();
    if (await skipTour.isVisible().catch(() => false)) {
      const text = (await skipTour.textContent().catch(() => "")) || "";
      if (/skip|got it/i.test(text)) {
        await skipTour.click().catch(() => {});
        await page.waitForTimeout(300);
      }
    }

    // Ensure Light theme on documentElement
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "light";
      localStorage.setItem("vi-theme", "light");
    });
    await page.waitForTimeout(400);

    // Screenshot 1: Default Board view
    await page.screenshot({
      path: path.join(OUT_DIR, "board-view.png"),
      fullPage: false,
    });
    console.log("Saved board-view.png");

    // Seed a realistic tripartite message on O9 (isolated temp demo DB) so Group Chat looks rich
    const reqListRes = await page.request.get(`${baseUrl}/api/requests`);
    const reqListData = reqListRes.ok() ? await reqListRes.json() : { requests: [] };
    const requests = reqListData.requests || [];
    const targetReq =
      requests.find((r) => r.id === "O9") ||
      requests.find((r) => r.displacedById) ||
      requests.find((r) => (r.updates?.length || 0) >= 2) ||
      requests[0];

    if (targetReq) {
      console.log(`Using request ${targetReq.id} for detail/chat screenshot`);
      // Seed realistic follow-up + @VitaraAI summary in isolated temp demo DB
      await page.request.post(`${baseUrl}/api/requests/${targetReq.id}/messages`, {
        data: {
          body: "Hi Ops team — we shifted timing while O6 takes priority this sprint. @VitaraAI can you summarize current status and next steps?",
          actionRequired: true,
          invokeAi: true,
        },
      });
    }

    // Navigate directly to the request detail view
    if (targetReq) {
      await page.goto(`${baseUrl}/?request=${targetReq.id}`, {
        waitUntil: "networkidle",
      });
      await page.waitForTimeout(1000);

      // Capture Group Chat tab showing tripartite @VitaraAI collaboration
      const chatTab = page.getByRole("tab", { name: /Group Chat/i });
      if (await chatTab.isVisible().catch(() => false)) {
        await chatTab.click();
        await page.waitForTimeout(1000);
      }

      await page.screenshot({
        path: path.join(OUT_DIR, "detail-chat.png"),
        fullPage: false,
      });
      console.log("Saved detail-chat.png");

      // Also save overview with Timing Journey as optional reference
      const overviewTab = page.getByRole("tab", { name: /Overview/i });
      if (await overviewTab.isVisible().catch(() => false)) {
        await overviewTab.click();
        await page.waitForTimeout(600);
        await page.screenshot({
          path: path.join(OUT_DIR, "detail-overview.png"),
          fullPage: false,
        });
        console.log("Saved detail-overview.png");
      }

      // Close drawer cleanly
      await page.keyboard.press("Escape");
      await page.waitForTimeout(400);
      const closeBtn = page.getByRole("button", { name: /Close/i }).first();
      if (await closeBtn.isVisible().catch(() => false)) {
        await closeBtn.click().catch(() => {});
        await page.waitForTimeout(300);
      }
    }

    // Screenshot 3: Insights Dashboard
    await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    await page.waitForTimeout(700);
    const dashboardBtn = page.getByRole("button", { name: /Dashboard/i }).first();
    await dashboardBtn.click();
    await page.getByText(/Timing Coverage|Reason Coverage|Upcoming/i).first().waitFor({ state: "visible", timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1000);
    await page.screenshot({
      path: path.join(OUT_DIR, "insights-dashboard.png"),
      fullPage: false,
    });
    console.log("Saved insights-dashboard.png");

    await context.close();
  } finally {
    if (browser) await browser.close();
    await killProcessTree(serverProc);
    await removeDirSafely(tmpDataDir);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
