// Visual QA for the Keynote: screenshots of every slide and build, console errors,
// and an automated overlap / clipped-text audit. Usage:
//   node scripts/capture-keynote.mjs [baseUrl] [outDir]
// Expects the app running (npm run dev, or npm run preview).
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:5173";
const out = process.argv[3] ?? "artifacts/keynote";
mkdirSync(out, { recursive: true });
const BUILDS = [4, 6, 5, 4, 4, 4, 4, 4, 4, 4];
const SIZES = [
  { name: "desktop-1440", width: 1440, height: 900, all: true },
  { name: "laptop-1280", width: 1280, height: 800, all: false },
  { name: "tablet-768", width: 768, height: 1024, all: false },
  { name: "phone-390", width: 390, height: 844, all: false },
];

const audit = () => {
  const issues = [];
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && +cs.opacity > 0.05; };
  // Clipped text: elements whose text overflows horizontally without a scroll container intent.
  for (const el of document.querySelectorAll(".ctk-keynote h1, .ctk-keynote h3, .ctk-builds li, .ctk-caption, .ctk-kpis span, .ctk-check, .ctk-pillar p, .ctk-rung-k, .ctk-rung-d, .ctk-lifecycle li, .ctk-tools button")) {
    if (!vis(el)) continue;
    if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflowX !== "auto") issues.push({ type: "clipped", text: el.textContent.slice(0, 60) });
  }
  // Overlap between the title block and floating panels or the caption.
  const tb = document.querySelector(".ctk-titleblock");
  const others = [...document.querySelectorAll(".ctk-inspector, .ctk-model-card, .ctk-split, .ctk-cred, .ctk-closing, .ctk-flag-slide, .ctk-graph-wrap, .ctk-comp-index, .ctk-lifecycle, .ctk-caption, .ctk-tools")];
  if (tb && vis(tb) && getComputedStyle(tb).position === "absolute") {
    const a = tb.getBoundingClientRect();
    // Only the text lines count, not the empty box.
    const lines = [...tb.querySelectorAll("h1, li")].map((e) => e.getBoundingClientRect());
    for (const o of others) {
      if (!vis(o)) continue;
      const b = o.getBoundingClientRect();
      for (const l of lines) {
        const ix = Math.min(l.right, b.right) - Math.max(l.left, b.left), iy = Math.min(l.bottom, b.bottom) - Math.max(l.top, b.top);
        if (ix > 4 && iy > 4) { issues.push({ type: "overlap", with: o.className.split(" ")[0], area: Math.round(ix * iy) }); break; }
      }
    }
    void a;
  }
  if (document.documentElement.scrollWidth > window.innerWidth + 1) issues.push({ type: "horizontal-overflow", by: document.documentElement.scrollWidth - window.innerWidth });
  return issues;
};

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const report = [];
for (const size of SIZES) {
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${base}/keynote#1`);
  await page.waitForSelector(".ctk-builds li", { timeout: 30000 });
  for (let s = 1; s <= 10; s++) {
    const builds = size.all ? Array.from({ length: BUILDS[s - 1] }, (_, i) => i + 1) : [BUILDS[s - 1]];
    for (const b of builds) {
      await page.evaluate(([s, b]) => { window.location.hash = `#${s}.${b}`; }, [s, b]);
      await page.waitForTimeout(s === 8 || s === 9 ? 3500 : 2200);
      const file = `${out}/${size.name}-s${String(s).padStart(2, "0")}-b${b}.png`;
      await page.screenshot({ path: file });
      const issues = await page.evaluate(audit);
      report.push({ size: size.name, slide: s, build: b, file, issues });
    }
  }
  report.push({ size: size.name, consoleErrors: errors });
  await ctx.close();
}
await browser.close();
writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
const problems = report.filter((r) => (r.issues && r.issues.length) || (r.consoleErrors && r.consoleErrors.length));
console.log(`captures: ${report.filter((r) => r.file).length}; entries with issues: ${problems.length}`);
for (const p of problems) console.log(JSON.stringify(p).slice(0, 300));
