// Visual review captures for the premium design system (documentation/PREMIUM-VISUAL-REVIEW.md).
// Usage: node scripts/capture-premium.mjs <baseUrl> <outDir> [set]
//   set: lesson | pages | tutorial | all (default all)
// Records console errors and horizontal overflow per capture in <outDir>/report.json.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const base = (process.argv[2] ?? "http://127.0.0.1:5191").replace(/\/$/, "");
const out = (process.argv[3] ?? "documentation/evidence/premium/review").replace(/\/?$/, "/");
const set = process.argv[4] ?? "all";
mkdirSync(out, { recursive: true });
const SIZES = { desktop: [1440, 900], laptop: [1280, 800], tablet: [834, 1112], phone: [390, 844] };
const report = [];
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });

async function open(size, path, init) {
  const [w, h] = SIZES[size];
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 240)); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${String(e).slice(0, 240)}`));
  await page.goto(base + path, { waitUntil: "networkidle" }).catch(() => {});
  return { ctx, page, errors };
}
async function shot(page, errors, name) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.screenshot({ path: `${out}${name}.jpg`, quality: 72 });
  report.push({ name, overflowPx: overflow, errors: [...errors] });
  console.log(`${overflow > 1 ? "OVERFLOW " + overflow + "px " : ""}${errors.length ? "ERRORS " + errors.length + " " : ""}${name}`);
}

const lessonSlug = process.argv[5] ?? "orientation-energy-autonomy";
if (set === "lesson" || set === "all") {
  for (const size of ["desktop", "laptop", "phone"]) {
    const { ctx, page, errors } = await open(size, `/research/${lessonSlug}${process.argv[6] ? "?" + process.argv[6] : ""}`);
    await page.waitForTimeout(4500);
    await shot(page, errors, `${size}-${lessonSlug.slice(0, 18)}-hero`);
    for (const st of ["wonder", "observe", "understand", "derive", "implement", "experiment", "validate", "research", "check"]) {
      await page.evaluate((id) => document.getElementById(id)?.scrollIntoView({ block: "start" }), st);
      if (st === "wonder") await page.locator(".l14-predict button").nth(1).click().catch(() => {});
      await page.waitForTimeout(st === "experiment" ? 5000 : 1800);
      await shot(page, errors, `${size}-${lessonSlug.slice(0, 18)}-${st}`);
    }
    await ctx.close();
  }
}
if (set === "pages" || set === "all") {
  for (const size of ["desktop", "laptop", "phone"]) {
    for (const [path, name] of [["/", "landing"], ["/platform", "platform"], ["/hardware", "hardware"], ["/research", "tutorial"], ["/experiment/eclipse-survival", "experiment"], ["/keynote", "keynote"], ["/docs", "docs"]]) {
      const { ctx, page, errors } = await open(size, path);
      await page.waitForTimeout(4000);
      await shot(page, errors, `${size}-${name}`);
      await ctx.close();
    }
  }
}
if (set === "tutorial") {
  for (const size of ["desktop", "laptop", "tablet", "phone"]) {
    const { ctx, page, errors } = await open(size, "/research");
    await page.waitForTimeout(3500);
    await shot(page, errors, `${size}-tutorial-hero`);
    await page.evaluate(() => document.getElementById("journey")?.scrollIntoView({ block: "start" }));
    await page.waitForTimeout(1200);
    await shot(page, errors, `${size}-tutorial-journey`);
    await page.locator("[data-chapter='5'] button[aria-expanded]").first().click().catch(() => {});
    await page.waitForTimeout(900);
    await shot(page, errors, `${size}-tutorial-chapter5`);
    await ctx.close();
  }
}
writeFileSync(`${out}report.json`, JSON.stringify(report, null, 1));
await browser.close();
