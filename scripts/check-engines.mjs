// Cross-engine check of /hardware and /experiment/eclipse-survival on a served production build
// (documentation/19, §11): WebGL, canvas size, a non-blank stage, the toolbar groups and the X-ray toggle,
// horizontal overflow, the engine's mean bus power and console errors, at 1440×900 and 390×844.
//
// Usage: node scripts/check-engines.mjs [baseUrl=http://127.0.0.1:4180] [outDir=documentation/evidence/stability/browsers]
//   ENGINES=chromium,chrome,firefox,webkit   pick engines (default: all four; "chrome" is the installed Google Chrome)
//   FIREFOX_PATH, WEBKIT_PATH                 executables when the cached Playwright builds differ from the expected ones
// Playwright WebKit is not native Safari.
import { chromium, firefox, webkit } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const base = (process.argv[2] ?? "http://127.0.0.1:4180").replace(/\/$/, "");
const out = (process.argv[3] ?? "documentation/evidence/stability/browsers").replace(/\/?$/, "/");
mkdirSync(out, { recursive: true });
const GPU = ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"];
const ALL = [
  ["chromium", () => chromium.launch({ args: GPU })],
  ["chrome", () => chromium.launch({ channel: "chrome", args: GPU })],
  ["firefox", () => firefox.launch(process.env.FIREFOX_PATH ? { executablePath: process.env.FIREFOX_PATH } : {})],
  ["webkit", () => webkit.launch(process.env.WEBKIT_PATH ? { executablePath: process.env.WEBKIT_PATH } : {})],
];
const pick = process.env.ENGINES?.split(",");
const engines = pick ? ALL.filter(([n]) => pick.includes(n)) : ALL;

const canvasSize = (page, sel) => page.evaluate((sel) => {
  const c = document.querySelector(sel);
  if (!c) return null;
  const r = c.getBoundingClientRect();
  return { w: Math.round(r.width), h: Math.round(r.height), bufW: c.width, bufH: c.height };
}, sel);
// Share of lit pixels (R+G+B > 60) in an element screenshot, decoded by the page's own image decoder.
async function litShare(page, locator) {
  const png = (await locator.screenshot({ type: "png" })).toString("base64");
  return page.evaluate(async (b64) => {
    const im = new Image(); im.src = `data:image/png;base64,${b64}`; await im.decode();
    const k = document.createElement("canvas"); k.width = 200; k.height = Math.max(1, Math.round((200 * im.height) / im.width));
    const x = k.getContext("2d"); x.drawImage(im, 0, 0, k.width, k.height);
    const d = x.getImageData(0, 0, k.width, k.height).data; let lit = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 60) lit++;
    return +(lit / (d.length / 4)).toFixed(3);
  }, png);
}

const results = [];
for (const [name, launch] of engines) {
  let browser;
  try { browser = await launch(); } catch (e) { results.push({ engine: name, error: `launch: ${String(e).split("\n")[0].slice(0, 200)}` }); console.log(name, "launch failed"); continue; }
  const version = browser.version();
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h } });
    const page = await ctx.newPage();
    const errors = [];
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
    page.on("pageerror", (e) => errors.push(`pageerror: ${String(e).slice(0, 200)}`));
    const rec = { engine: name, version, viewport: `${w}x${h}`, checks: {} };
    try {
      await page.goto(`${base}/hardware`, { waitUntil: "load" });
      await page.locator("canvas").first().waitFor({ state: "attached", timeout: 60000 });
      await page.waitForTimeout(5000);
      rec.checks.hwWebgl = await page.evaluate(() => { const c = document.querySelector("canvas"); return !!(c?.getContext("webgl2") ?? c?.getContext("webgl")); });
      rec.checks.hwCanvas = await canvasSize(page, "canvas");
      const tb = page.getByRole("toolbar", { name: "3D view" });
      rec.checks.hwToolbarGroups = await tb.getByRole("group").count();
      if (w > 1100) {
        const xray = tb.getByRole("button", { name: "X-ray", exact: true });
        await xray.click(); await page.waitForTimeout(800);
        rec.checks.hwXrayPressed = await xray.getAttribute("aria-pressed");
        await xray.click();
      }
      rec.checks.hwOverflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await page.screenshot({ path: `${out}${name}-hardware-${w}.jpg`, type: "jpeg", quality: 70 });
      rec.checks.hwStageLitShare = await litShare(page, page.locator("canvas").first());

      await page.goto(`${base}/experiment/eclipse-survival`, { waitUntil: "load" });
      await page.waitForFunction(() => document.querySelector(".ctk-flagship")?.getAttribute("aria-busy") === "false", null, { timeout: 120000 });
      await page.locator(".ctk-orbit-frame").first().scrollIntoViewIfNeeded();
      await page.waitForTimeout(4000);
      rec.checks.expOrbitCanvas = await canvasSize(page, ".ctk-orbit-frame canvas");
      rec.checks.expMeanBusW = await page.evaluate(() => document.querySelector(".ctk-flagship [data-metric=meanBusW]")?.getAttribute("data-value") ?? null);
      rec.checks.expOverflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      await page.locator(".ctk-orbit-frame").first().screenshot({ path: `${out}${name}-experiment-orbit-${w}.jpg`, type: "jpeg", quality: 70 });
      rec.checks.expOrbitLitShare = await litShare(page, page.locator(".ctk-orbit-frame canvas").first());
      // The workstation layout (after the redesign): the first screen, and the orbit view behind the view switch.
      if (await page.locator(".xp-views").count()) {
        await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(800);
        await page.screenshot({ path: `${out}${name}-experiment-${w}.jpg`, type: "jpeg", quality: 70 });
        await page.locator(".xp-views").getByRole("radio", { name: "Orbit", exact: true }).click(); await page.waitForTimeout(3000);
        rec.checks.expOrbitViewLitShare = await litShare(page, page.locator(".ctk-orbit-frame canvas").first());
        rec.checks.expViewNote = await page.locator(".xp-view-note").innerText().catch(() => null);
      }
    } catch (e) { rec.error = String(e).split("\n")[0].slice(0, 240); }
    rec.consoleErrors = errors;
    results.push(rec);
    console.log(`${name} ${version} ${w}x${h} ${rec.error ? `ERROR ${rec.error}` : "ok"}${errors.length ? ` console errors ${errors.length}` : ""}`);
    await ctx.close();
  }
  await browser.close();
}
writeFileSync(`${out}browsers.json`, JSON.stringify({ base, date: new Date().toISOString(), note: "Playwright Chromium, Firefox and WebKit builds and the installed Google Chrome. Playwright WebKit is not native Safari.", results }, null, 1));
