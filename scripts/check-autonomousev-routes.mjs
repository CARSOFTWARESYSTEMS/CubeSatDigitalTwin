// Host-specific checks of the CubeTwin routes in AutonomousEV, against a local
// `next start` with real hostnames mapped to 127.0.0.1. Signed-out visitor (the
// session API is stubbed), Google Analytics stubbed, clock advanced past the
// five-minute optional-login prompt.
// Usage: node scripts/check-autonomousev-routes.mjs <port> [outDir]
// Needs Playwright from this repository (npm ci).
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const [port = "3100", out = "documentation/evidence/autonomousev-r1"] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const HOSTS = ["autonomous.ev.engineer", "aerospace.ev.engineer", "aerospace.stellrspace.com", "aerospace.ishavasyam.org"];
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", `--host-resolver-rules=${HOSTS.map((h) => `MAP ${h} 127.0.0.1`).join(",")}`] });
const report = { browser: `Playwright Chromium ${browser.version()}`, port, routes: [], showcase: [], gate: null };
async function context() {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await ctx.route(/googletagmanager\.com|google-analytics\.com/, (r) => r.fulfill({ status: 204, body: "" }));
  await ctx.route("**/api/auth/session", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ authenticated: false }) }));
  return ctx;
}
const PATHS = ["/space/cubesat/keynote#1", "/space/cubesat/keynote#2.5", "/space/cubesat/keynote#8.4", "/space/cubesat/keynote#9.4", "/space/cubesat/keynote#10.4", "/space/cubesat/tutorial", "/space/cubesat/tutorial/orientation-energy-autonomy"];
for (const host of ["autonomous.ev.engineer", "aerospace.stellrspace.com"]) {
  for (const path of PATHS) {
    const ctx = await context();
    const page = await ctx.newPage();
    await page.clock.install();
    const errors = [], workers = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 160)); });
    page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
    page.on("worker", (w) => workers.push(w.url().split("/").pop()));
    const resp = await page.goto(`http://${host}:${port}${path}`, { waitUntil: "load" });
    await page.clock.runFor(7000);
    await page.waitForTimeout(path.endsWith("autonomy") ? 9000 : 4500);
    await page.clock.fastForward("05:05");
    await page.waitForTimeout(800);
    const info = await page.evaluate(() => ({
      h1: document.querySelector("h1")?.textContent ?? null,
      canvases: document.querySelectorAll("canvas").length,
      loginGate: /Login to view premium content/.test(document.body.innerText),
      loginPrompt: !!document.querySelector('[role="dialog"]') && /Login|Continue Browsing/i.test(document.body.innerText),
      checksPass: document.querySelectorAll(".ctk-check.pass").length, checksFail: document.querySelectorAll(".ctk-check.fail").length,
      flagshipMeanBusW: document.querySelector('#stage-6 [data-metric="meanBusW"]')?.getAttribute("data-value") ?? null,
      githubLinks: document.querySelectorAll('a[href*="github.com"]').length,
      stateCard: document.querySelector(".ctk-state-card b")?.textContent ?? null,
    }));
    const file = `${out}/routes-${host}-${path.replace(/[\/#.]+/g, "_")}.jpg`;
    await page.screenshot({ path: file, type: "jpeg", quality: 78 });
    report.routes.push({ host, path, status: resp && resp.status(), ...info, workers: [...new Set(workers)].length, errors });
    await ctx.close();
  }
}
for (const host of HOSTS) {
  const ctx = await context();
  const page = await ctx.newPage();
  const sp = host === "aerospace.ishavasyam.org" ? "/space" : "/space";
  const resp = await page.goto(`http://${host}:${port}${sp}`, { waitUntil: "load" });
  await page.waitForTimeout(2500);
  const row = page.locator("a", { hasText: "Explore CubeTwin" }).first();
  const hasRow = (await row.count()) > 0;
  if (hasRow) await row.scrollIntoViewIfNeeded();
  const links = await page.evaluate(() => [...document.querySelectorAll("a")].filter((a) => /Explore CubeTwin|^Keynote$/.test(a.textContent?.trim() ?? "")).map((a) => ({ text: a.textContent.trim(), href: a.getAttribute("href") })));
  report.showcase.push({ host, status: resp && resp.status(), links, githubLinksNearRow: await page.locator('a[href*="CubeSatDigitalTwin"]').count() });
  await ctx.close();
}
{
  const ctx = await context();
  const page = await ctx.newPage();
  await page.goto(`http://autonomous.ev.engineer:${port}/space/cubesat`);
  await page.waitForTimeout(2500);
  report.gate = { path: "/space/cubesat (signed out)", loginGateShown: (await page.getByText("Login to view premium content").count()) > 0 };
  await ctx.close();
}
await browser.close();
writeFileSync(`${out}/routes-report.json`, JSON.stringify(report, null, 1) + "\n");
for (const r of report.routes) console.log(JSON.stringify({ host: r.host, path: r.path, status: r.status, canvases: r.canvases, workers: r.workers, gate: r.loginGate, prompt: r.loginPrompt, pass: r.checksPass, fail: r.checksFail, flag: r.flagshipMeanBusW, gh: r.githubLinks, errors: r.errors.length }));
console.log(JSON.stringify({ showcase: report.showcase, gate: report.gate }));
