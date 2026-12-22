import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { chromium } from "playwright-core";

function parseArgs(argv) {
  const args = {
    out: "public/tour/clearline-tour.mp4",
    theme: "light",
    url: "http://127.0.0.1:3000",
  };
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === "--out" && argv[i + 1]) {
      args.out = argv[++i];
    } else if (token === "--theme" && argv[i + 1]) {
      const val = argv[++i];
      if (val === "light" || val === "dark") args.theme = val;
    } else if (token === "--url" && argv[i + 1]) {
      args.url = argv[++i].replace(/\/+$/, "");
    }
  }
  return args;
}

function findBrowserExecutable() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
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

function findFfmpegExecutable() {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }

  // Try PATH
  try {
    execFileSync("ffmpeg", ["-version"], { stdio: "ignore" });
    return "ffmpeg";
  } catch {
    // not on PATH
  }

  // Try Python imageio_ffmpeg
  for (const py of ["python", "python3"]) {
    try {
      const out = execFileSync(
        py,
        ["-c", "import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())"],
        { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
      ).trim();
      if (out && fs.existsSync(out)) return out;
    } catch {
      // continue
    }
  }

  // Common Windows fallbacks
  const winFallbacks = [
    "C:\\Program Files\\Win Screen Recorder\\ffmpeg.exe",
    "C:\\Program Files (x86)\\Cisdem VideoPaw\\ffmpeg.exe",
  ];
  for (const candidate of winFallbacks) {
    if (fs.existsSync(candidate)) return candidate;
  }

  throw new Error(
    "Could not find ffmpeg. Install ffmpeg or set FFMPEG_PATH to your ffmpeg executable."
  );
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
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const outMp4 = path.resolve(process.cwd(), args.out);
  fs.mkdirSync(path.dirname(outMp4), { recursive: true });

  const ffmpegBin = findFfmpegExecutable();
  const browserExe = findBrowserExecutable();
  console.log(`[tour] ffmpeg: ${ffmpegBin}`);
  console.log(`[tour] browser: ${browserExe ?? "playwright channel:chrome"}`);
  console.log(`[tour] theme: ${args.theme}`);
  console.log(`[tour] output: ${outMp4}`);

  let baseUrl = args.url;
  let devServer = null;

  if (!(await isServerReady(baseUrl))) {
    const port = 3099;
    baseUrl = `http://127.0.0.1:${port}`;
    console.log(`[tour] No server at ${args.url}; starting temporary Next server at ${baseUrl}...`);
    const isWin = process.platform === "win32";
    const cmd = isWin ? "cmd.exe" : "npx";
    const cmdArgs = isWin
      ? ["/c", "npx", "next", "start", "-H", "127.0.0.1", "-p", String(port)]
      : ["next", "start", "-H", "127.0.0.1", "-p", String(port)];

    devServer = spawn(cmd, cmdArgs, {
      stdio: "inherit",
      env: { ...process.env },
    });

    const ready = await waitForServer(baseUrl, 45000);
    if (!ready) {
      throw new Error(
        `Temporary server at ${baseUrl} did not become ready. Run "npm run build" first or start "npm run dev" and pass --url.`
      );
    }
  } else {
    console.log(`[tour] Using running server at ${baseUrl}`);
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "clearline-tour-"));
  let browser = null;

  try {
    browser = await chromium.launch({
      headless: true,
      ...(browserExe ? { executablePath: browserExe } : { channel: "chrome" }),
      args: [
        "--disable-gpu-sandbox",
        "--enable-webgl",
        "--ignore-gpu-blocklist",
        "--no-sandbox",
      ],
    });

    // Step A: Unrecorded context to authenticate as demo Product Team persona
    console.log("[tour] Creating demo session...");
    const authContext = await browser.newContext();
    const authRes = await authContext.request.post(`${baseUrl}/api/auth/demo`, {
      data: { name: "Sarah Chen", team: "Product", role: "product" },
    });
    if (!authRes.ok()) {
      throw new Error(
        `Failed to create demo session: HTTP ${authRes.status()} ${await authRes.text()}`
      );
    }
    const storageState = await authContext.storageState();
    await authContext.close();

    // Step B: Recorded 1920x1080 context
    console.log("[tour] Starting 1920x1080 recording...");
    const recStartedAt = Date.now();
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
      storageState,
      recordVideo: {
        dir: tmpDir,
        size: { width: 1920, height: 1080 },
      },
    });

    const page = await context.newPage();
    const video = page.video();
    const tourUrl = `${baseUrl}/?tour=record&theme=${args.theme}`;
    await page.goto(tourUrl, { waitUntil: "networkidle", timeout: 45000 });

    await page.waitForFunction(() => window.__CLEARLINE_TOUR_STARTED__ === true, {
      timeout: 30000,
    });
    const trimStartSec = Math.max(0, (Date.now() - recStartedAt) / 1000 - 0.12);
    console.log(`[tour] Tour started (trim start: ${trimStartSec.toFixed(2)}s). Recording 28s choreography...`);

    await page.waitForFunction(() => window.__CLEARLINE_TOUR_DONE__ === true, {
      timeout: 55000,
    });

    console.log("[tour] Holding final outro frame...");
    await page.waitForTimeout(900);

    await page.close();
    await context.close();

    const webmPath = await video.path();
    if (!webmPath || !fs.existsSync(webmPath)) {
      throw new Error("Playwright did not produce a recorded .webm file.");
    }

    console.log(`[tour] Transcoding ${path.basename(webmPath)} -> ${args.out}...`);
    execFileSync(
      ffmpegBin,
      [
        "-y",
        "-ss",
        trimStartSec.toFixed(2),
        "-i",
        webmPath,
        "-c:v",
        "libx264",
        "-crf",
        "18",
        "-preset",
        "medium",
        "-pix_fmt",
        "yuv420p",
        "-movflags",
        "+faststart",
        "-an",
        outMp4,
      ],
      { stdio: "pipe" }
    );

    const stat = fs.statSync(outMp4);
    const sizeMb = (stat.size / (1024 * 1024)).toFixed(2);
    console.log(`[tour] Done! Saved ${outMp4} (${sizeMb} MB)`);
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (devServer) {
      if (process.platform === "win32") {
        spawn("taskkill", ["/pid", String(devServer.pid), "/T", "/F"], {
          stdio: "ignore",
        });
      } else {
        devServer.kill("SIGTERM");
      }
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("[tour] ERROR:", err);
  process.exit(1);
});
