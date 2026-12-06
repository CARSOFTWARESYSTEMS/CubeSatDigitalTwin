// Multi-angle visual review of the CT-REF-3U model in the standalone lab view:
// assembled, exploded, x-ray, top/side/front, face normals, thermal view and the
// orbit stage, at desktop, tablet and phone sizes. JPEG to keep the evidence small.
// Usage: node scripts/capture-model.mjs [baseUrl] [outDir]   (app served by npm run preview)
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const base = (process.argv[2] ?? "http://localhost:4173").replace(/\/$/, "");
const out = process.argv[3] ?? "documentation/evidence/visual";
mkdirSync(out, { recursive: true });
const SIZES = [
  { n: "desktop-1440x900", width: 1440, height: 900 },
  { n: "tablet-768x1024", width: 768, height: 1024 },
  { n: "phone-390x844", width: 390, height: 844 },
];
const radio = (page, group, name) => page.getByRole("radiogroup", { name: group }).getByRole("radio", { name, exact: true }).click();
const box = (page, text) => page.locator("label", { hasText: text }).locator("input").first();
const STATES = [
  { id: "assembled-hero", apply: async () => {} },
  { id: "exploded", apply: async (p) => box(p, "Exploded").fill("1") },
  { id: "xray", apply: async (p) => box(p, "X-ray").check() },
  { id: "xray-exploded", apply: async (p) => { await box(p, "X-ray").check(); await box(p, "Exploded").fill("0.6"); } },
  { id: "top", apply: async (p) => radio(p, "Camera", "Top") },
  { id: "side", apply: async (p) => radio(p, "Camera", "Side") },
  { id: "front", apply: async (p) => radio(p, "Camera", "Front") },
  { id: "face-normals", apply: async (p) => box(p, "Face normals").check() },
  { id: "thermal-one-node", apply: async (p) => box(p, "Thermal view").check() },
  { id: "orbit", apply: async (p) => radio(p, "Stage", "Orbit") },
];

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const report = { base, browser: `Playwright Chromium ${browser.version()}`, shots: [], consoleErrors: [] };
for (const size of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.type() === "error") report.consoleErrors.push(`${size.n}: ${m.text().slice(0, 160)}`); });
  page.on("pageerror", (e) => report.consoleErrors.push(`${size.n}: ${String(e).slice(0, 160)}`));
  for (const st of STATES) {
    await page.goto(`${base}/platform`); // the lab view (the landing page is at /)
    await page.waitForSelector(".viewport canvas", { timeout: 60000 });
    await page.waitForTimeout(2500); // textures and environment map
    // The model controls (explode, x-ray, face normals, thermal) live in the dock's Model panel (design system, Dec 2026).
    await page.evaluate(() => document.querySelector(".pf-model")?.setAttribute("open", ""));
    await st.apply(page);
    await page.waitForTimeout(st.id === "orbit" ? 3000 : 1800); // damped explode / camera settle
    const file = `${out}/${size.n}-${st.id}.jpg`;
    await page.locator(".viewport").screenshot({ path: file, type: "jpeg", quality: 82 });
    report.shots.push(file);
    if (st.id === "assembled-hero") {
      const layout = `${out}/${size.n}-layout.jpg`;
      await page.screenshot({ path: layout, type: "jpeg", quality: 78, fullPage: true });
      report.shots.push(layout);
      report[`${size.n}-horizontalOverflowPx`] = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
    }
  }
  await ctx.close();
}
await browser.close();
writeFileSync(`${out}/capture-report.json`, JSON.stringify(report, null, 1) + "\n");
console.log(JSON.stringify({ shots: report.shots.length, consoleErrors: report.consoleErrors.length }));
