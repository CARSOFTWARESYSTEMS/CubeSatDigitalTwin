// Before/after captures of the Hardware Explorer and the experiment's orbit view (documentation/19).
// Usage: node scripts/capture-hardware.mjs <baseUrl> <outDir> <prefix>
// Records console errors and horizontal overflow per capture in <outDir>/<prefix>-report.json.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const base = (process.argv[2] ?? "http://127.0.0.1:5191").replace(/\/$/, "");
const out = (process.argv[3] ?? "documentation/evidence/stability").replace(/\/?$/, "/");
const prefix = process.argv[4] ?? "after";
mkdirSync(out, { recursive: true });
const report = [];
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const tb = (page, name) => page.getByRole("toolbar", { name: "3D view" }).getByRole("button", { name, exact: true }).click();
const setRange = (page, t, v) => page.evaluate(([t, v]) => {
  const input = [...document.querySelectorAll("label")].find((l) => l.textContent?.trim().startsWith(t))?.querySelector("input[type=range]");
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, String(v));
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, [t, v]);

const SHOTS = [
  { name: "hardware-assembled", path: "/hardware" },
  { name: "hardware-exploded", path: "/hardware", setup: (p) => setRange(p, "Explode", 1) },
  { name: "hardware-eps-mcu-closeup", path: "/hardware#eps%3AU801" },
  { name: "hardware-solar-cell-closeup", path: "/hardware#solar-px%2Fcell-1" },
  { name: "hardware-battery-closeup", path: "/hardware#battery%3AB1" },
  { name: "hardware-xray-internals", path: "/hardware", setup: async (p) => { await tb(p, "X-ray"); await tb(p, "Internals"); } },
  { name: "hardware-cinematic", path: "/hardware", setup: (p) => tb(p, "Cinematic") },
  { name: "hardware-phone", path: "/hardware", size: [390, 844] },
  { name: "experiment-orbit", path: "/experiment/eclipse-survival", scrollTo: ".ctk-orbit-frame" },
];

for (const s of SHOTS) {
  const [w, h] = s.size ?? [1440, 900];
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 240)); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${String(e).slice(0, 240)}`));
  await page.goto(base + s.path, { waitUntil: "load" });
  await page.locator("canvas").first().waitFor({ state: "attached", timeout: 60000 });
  await page.waitForTimeout(3500);
  if (s.setup) { await s.setup(page); await page.waitForTimeout(3000); }
  if (s.scrollTo) { await page.locator(s.scrollTo).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(3000); }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.screenshot({ path: `${out}${prefix}-${s.name}.jpg`, quality: 80 });
  report.push({ name: s.name, overflowPx: overflow, errors });
  console.log(`${prefix}-${s.name}${overflow > 1 ? ` OVERFLOW ${overflow}px` : ""}${errors.length ? ` ERRORS ${errors.length}` : ""}`);
  await ctx.close();
}
await browser.close();
writeFileSync(`${out}${prefix}-report.json`, JSON.stringify({ base, date: new Date().toISOString(), report }, null, 2));
