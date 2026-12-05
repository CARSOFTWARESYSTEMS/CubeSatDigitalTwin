// Landing page review captures at three sizes: hero (viewport) and full page after
// scrolling (so scroll reveals have run). Reports overflow and console errors.
// Usage: node scripts/capture-landing.mjs [baseUrl] [outDir]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:5173";
const out = process.argv[3] ?? "documentation/evidence/landing";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const report = [];
for (const vp of [{ n: "desktop-1440", w: 1440, h: 900 }, { n: "tablet-768", w: 768, h: 1024 }, { n: "phone-390", w: 390, h: 844, mobile: true }]) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: vp.mobile ? 2 : 1, isMobile: !!vp.mobile, hasTouch: !!vp.mobile });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${base}/`);
  await page.waitForTimeout(6000);
  await page.screenshot({ path: `${out}/${vp.n}-hero.png` });
  // A real wheel gesture over the hero must scroll the page (the 3D hero must not capture it).
  await page.mouse.move(vp.w / 2, vp.h / 2);
  await page.mouse.wheel(0, 600);
  await page.waitForTimeout(600);
  const wheelScrolled = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => window.scrollTo(0, 0));
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < H; y += Math.round(vp.h * 0.6)) { await page.evaluate((v) => window.scrollTo(0, v), y); await page.waitForTimeout(180); }
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.scrollTo(0, 0));
  // A full-page capture enlarges the viewport; pin viewport-relative heights to the real viewport first.
  await page.addStyleTag({ content: `.lp-hero{min-height:${vp.h}px!important}.lp-stage{height:${vp.mobile ? Math.round(vp.h * 0.64) + "px" : "100%"}!important}` });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/${vp.n}-full.png`, fullPage: true, scale: "css" });
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth,
    hidden: [...document.querySelectorAll(".lp-reveal:not(.in)")].length,
    canvases: document.querySelectorAll("canvas").length,
    links: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")),
  }));
  if (vp.mobile) {
    await page.click(".lp-menu-btn");
    await page.waitForTimeout(400);
    await page.screenshot({ path: `${out}/${vp.n}-menu.png` });
  }
  report.push({ viewport: vp.n, wheelScrolled, overflowX: metrics.scrollWidth > metrics.innerWidth, ...metrics, consoleErrors: errors });
  await ctx.close();
}
await browser.close();
console.log(JSON.stringify(report, null, 1));
