// Smoke check in Playwright's WebKit build (NOT native Safari: a different build,
// different defaults, no Safari UI). Loads the keynote, lesson and experiment, records
// console errors, WebGL availability and the flagship values for the traceability test.
// Usage: node scripts/smoke-webkit.mjs [baseUrl] [webkitExecutable]
import { webkit } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";

const base = (process.argv[2] ?? "http://localhost:4173").replace(/\/$/, "");
const executablePath = process.argv[3]; // optional: a WebKit build already in the Playwright cache
const OUT = "documentation/evidence/e2e/";
mkdirSync(OUT, { recursive: true });
const browser = await webkit.launch(executablePath ? { executablePath: executablePath.replace(/^~/, homedir()) } : {});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
page.on("pageerror", (e) => errors.push(`pageerror: ${String(e).slice(0, 200)}`));
const out = { engine: `Playwright WebKit ${browser.version()} (not native Safari)`, base, checks: {} };

await page.goto(`${base}/keynote#1`);
await page.waitForSelector(".ctk-builds li", { timeout: 60000 });
out.checks.webgl = await page.evaluate(() => { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); });
await page.keyboard.press("ArrowRight");
await page.waitForTimeout(300);
out.checks.keynoteArrowNavigates = (await page.evaluate(() => location.hash)) === "#1.2";
out.checks.keynoteCanvas = await page.locator("canvas").count();
await page.screenshot({ path: `${OUT}webkit-keynote-1.jpg`, type: "jpeg", quality: 78 });

await page.goto(`${base}/research/orientation-energy-autonomy`);
await page.waitForSelector("#stage-6 .ctk-flagship [data-metric=meanBusW]", { timeout: 90000 });
out.checks.lessonCanvas = await page.locator(".ctk-lesson-stage canvas").count();

await page.goto(`${base}/experiment/eclipse-survival`);
await page.waitForSelector(".ctk-flagship [data-metric=meanBusW]", { timeout: 90000 });
await page.waitForFunction(() => document.querySelector(".ctk-flagship")?.getAttribute("aria-busy") === "false", null, { timeout: 120000 });
const dom = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll(".ctk-flag-results [data-metric]")]
  .filter((e) => !/^(instant|pvFace)/.test(e.getAttribute("data-metric"))).map((e) => [e.getAttribute("data-metric"), Number(e.getAttribute("data-value"))])));
const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download configuration", exact: true }).click()]);
const config = JSON.parse(readFileSync(await dl.path(), "utf8")).config;
await page.screenshot({ path: `${OUT}webkit-experiment.jpg`, type: "jpeg", quality: 78 });
out.consoleErrors = errors;
await browser.close();
writeFileSync(`${OUT}webkit-smoke.json`, JSON.stringify(out, null, 1) + "\n");
writeFileSync(`${OUT}traceability-webkit.json`, JSON.stringify({ schema: "cubetwin.e2e-trace/1", base, site: "standalone", engine: out.engine, cases: [{ label: "initial (WebKit)", config, dom }] }, null, 1) + "\n");
console.log(JSON.stringify(out));
