// Browser support check for the web app: the main pages on phone, tablet and desktop browser engines.
//   iPhone, iPad (portrait, landscape)  → WebKit, the engine of every iOS and iPadOS browser
//   Android phone, Android tablet       → Chromium (Chrome, Edge, Samsung Internet)
//   Desktop                             → Chromium (Chrome, Edge on Windows and Mac), WebKit (Safari), Firefox
// Per page: HTTP 200, no script errors, no sideways scrolling, the site navigation and its logo, the menu
// opening on touch screens, a WebGL canvas on the 3D pages. Chromium also reports whether the site is
// installable as an app (Install / Add to Home Screen). Playwright's engines are close to, not the same as,
// the shipped browsers.
//
// Usage: node scripts/check-browsers.mjs [baseUrl=http://127.0.0.1:4180] [--webkit=<path>] [--chromium=<path>]
//          [--firefox=<path>] [--shots=<dir>]
// Serve a build first, e.g. `node scripts/serve-dist.mjs release/web 4180`. Exit code 1 when a check fails.
import { chromium, devices, firefox, webkit } from "playwright";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const opt = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const base = (args.find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:4180").replace(/\/$/, "");
const shots = opt("shots");
if (shots) mkdirSync(shots, { recursive: true });

const PAGES = ["/", "/platform", "/hardware", "/keynote", "/research", "/research/orientation-energy-autonomy",
  "/experiment/eclipse-survival", "/docs/battery", "/about", "/contact", "/subsystems/battery",
  // Battery Digital Twin B2: the four-pack virtual laboratory bench, results and 3D bench.
  "/subsystems/battery?ws=operate&packs=4", "/subsystems/battery?ws=hardware&packs=4"];
const THREE_D = new Set(["/", "/platform", "/hardware", "/keynote", "/research/orientation-energy-autonomy", "/experiment/eclipse-survival",
  "/subsystems/battery?ws=hardware&packs=4"]);

const PROFILES = [
  { name: "iPhone 15 (iOS)", engine: "webkit", device: devices["iPhone 15"] },
  { name: "iPad Pro 11 portrait (iPadOS)", engine: "webkit", device: devices["iPad Pro 11"] },
  { name: "iPad Pro 11 landscape (iPadOS)", engine: "webkit", device: devices["iPad Pro 11 landscape"] },
  { name: "Pixel 7 (Android)", engine: "chromium", device: devices["Pixel 7"], installable: true },
  { name: "Galaxy Tab S4 (Android tablet)", engine: "chromium", device: devices["Galaxy Tab S4"] },
  { name: "Desktop Chrome / Edge", engine: "chromium", device: { viewport: { width: 1440, height: 900 } }, installable: true },
  { name: "Desktop Safari", engine: "webkit", device: { viewport: { width: 1440, height: 900 } } },
  { name: "Desktop Firefox", engine: "firefox", device: { viewport: { width: 1440, height: 900 } } },
];
const ENGINES = { webkit, chromium, firefox };

const browsers = {};
async function browserFor(engine) {
  if (!browsers[engine]) {
    const executablePath = opt(engine);
    browsers[engine] = await ENGINES[engine].launch(executablePath ? { executablePath } : {}).catch((e) => ({ error: e.message.split("\n")[0] }));
  }
  return browsers[engine];
}

const results = [];
let failures = 0;
for (const profile of PROFILES) {
  const browser = await browserFor(profile.engine);
  if (browser.error) {
    results.push({ profile: profile.name, skipped: `${profile.engine} unavailable: ${browser.error}` });
    continue;
  }
  const { defaultBrowserType: _ignored, ...device } = profile.device;
  if (profile.engine === "firefox") delete device.isMobile;
  const context = await browser.newContext(device);
  const row = { profile: profile.name, engine: `${profile.engine} ${browser.version()}`, pages: {} };
  for (const path of PAGES) {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 160)); });
    const problems = [];
    try {
      const response = await page.goto(base + path, { waitUntil: "load", timeout: 60000 });
      if (response?.status() !== 200) problems.push(`HTTP ${response?.status()}`);
      await page.waitForTimeout(1500);
      // A 3D page mounts its canvas once its first run is computed: up to about 18 s after load on a busy machine
      // with headless software WebGL (the experiment page), so wait for it rather than sample a fixed moment.
      if (THREE_D.has(path)) await page.waitForSelector("canvas", { timeout: 30000 }).catch(() => {});
      const state = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        nav: !!document.querySelector("[data-nav='site']"),
        logo: document.querySelector(".ct-nav-brand")?.textContent?.trim() ?? "",
        canvas: document.querySelectorAll("canvas").length,
        menuButton: (() => { const s = document.querySelector(".ct-nav-menu > summary"); return !!s && s.getBoundingClientRect().width > 0; })(),
      }));
      if (state.overflow > 1) problems.push(`scrolls sideways by ${state.overflow}px`);
      if (!state.nav) problems.push("no site navigation");
      if (!state.logo) problems.push("no logo");
      if (THREE_D.has(path) && state.canvas === 0) problems.push("no 3D canvas");
      if (device.hasTouch && state.menuButton) {
        await page.locator(".ct-nav-menu > summary").first().tap();
        await page.waitForTimeout(300);
        if (!(await page.locator(".ct-nav-sheet").first().isVisible())) problems.push("menu does not open on tap");
        await page.locator(".ct-nav-menu > summary").first().tap();
      }
      if (shots && (path === "/" || path === "/docs/battery" || path.includes("packs="))) {
        await page.screenshot({ path: join(shots, `${profile.name.replace(/\W+/g, "-")}${path.replace(/\W+/g, "-")}.jpg`), type: "jpeg", quality: 70 });
      }
      row.pages[path] = { logo: state.logo, canvas: state.canvas };
    } catch (e) {
      problems.push(String(e.message).split("\n")[0]);
    }
    if (errors.length) problems.push(...errors.map((e) => `error: ${e}`));
    if (problems.length) {
      failures += problems.length;
      row.pages[path] = { ...row.pages[path], problems };
    }
    await page.close();
  }
  await context.close();
  if (profile.installable) {
    // Chromium never offers installation in a private session, so this check uses a throwaway profile.
    const profileDir = mkdtempSync(join(tmpdir(), "cubetwin-install-"));
    const executablePath = opt("chromium");
    const persistent = await chromium.launchPersistentContext(profileDir, { ...(executablePath ? { executablePath } : {}), ...device });
    const page = persistent.pages()[0] ?? await persistent.newPage();
    await page.goto(base + "/", { waitUntil: "load" });
    await page.waitForTimeout(1500);
    const cdp = await persistent.newCDPSession(page);
    const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
    const manifest = await cdp.send("Page.getAppManifest");
    row.installable = installabilityErrors.length === 0 ? "yes" : installabilityErrors.map((e) => e.errorId);
    row.manifestErrors = manifest.errors?.map((e) => e.message) ?? [];
    if (installabilityErrors.length || row.manifestErrors.length) failures++;
    await persistent.close();
    rmSync(profileDir, { recursive: true, force: true });
  }
  results.push(row);
}
for (const b of Object.values(browsers)) if (!b.error) await b.close();

for (const r of results) {
  if (r.skipped) { console.log(`- ${r.profile}: skipped (${r.skipped})`); continue; }
  const bad = Object.entries(r.pages).filter(([, p]) => p.problems);
  console.log(`${bad.length ? "✗" : "✓"} ${r.profile} [${r.engine}]: ${PAGES.length - bad.length}/${PAGES.length} pages clean` +
    (r.installable ? `; installable: ${Array.isArray(r.installable) ? r.installable.join(", ") : r.installable}` : ""));
  for (const [path, p] of bad) console.log(`    ${path}: ${p.problems.join("; ")}`);
  if (r.manifestErrors?.length) console.log(`    manifest: ${r.manifestErrors.join("; ")}`);
}
const logos = [...new Set(results.flatMap((r) => Object.values(r.pages ?? {}).map((p) => p.logo).filter(Boolean)))];
console.log(`Logos seen: ${logos.join(" | ")}`);
process.exit(failures ? 1 : 0);
