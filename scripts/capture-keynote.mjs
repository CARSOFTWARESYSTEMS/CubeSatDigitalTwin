// Visual QA for the Keynote (chapters and sub-slides): a screenshot of every sub-slide at
// desktop, tablet and phone sizes, an automated layout audit, console errors, and one
// contact sheet (JPEG) per chapter and size. Usage:
//   node scripts/capture-keynote.mjs [baseUrl] [--out=dir] [--sheets=dir] [--chapters=1,2] [--sizes=desktop,phone]
// Expects the app running (npm run dev, or npm run preview). Full captures go to --out
// (default artifacts/keynote, not committed); contact sheets and report.json go to --sheets
// (default documentation/evidence/keynote).
//
// Audit per sub-slide: document overflow; words outside the viewport or clipped; words
// overlapping the navigation, toolbar or honesty note; more than three text items; the
// smallest slide-text size (the rule is ≥ 28 px on desktop for slide words).
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const args = process.argv.slice(2);
const opt = (k, d) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = (args.find((a) => !a.startsWith("--")) ?? "http://localhost:5173").replace(/\/$/, "");
const out = opt("out", "artifacts/keynote");
const sheets = opt("sheets", "documentation/evidence/keynote");
const only = opt("chapters", "")?.split(",").filter(Boolean).map(Number);
const sizesOnly = opt("sizes", "")?.split(",").filter(Boolean);
mkdirSync(out, { recursive: true });
mkdirSync(sheets, { recursive: true });
const SIZES = [
  { name: "desktop-1440", width: 1440, height: 900, desktop: true },
  { name: "tablet-820", width: 820, height: 1180 },
  { name: "phone-390", width: 390, height: 844 },
];

const audit = (desktop) => {
  const issues = [];
  const vw = window.innerWidth, vh = window.innerHeight;
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && +cs.opacity > 0.05 && !el.closest(".ctk-sr, [aria-hidden='true']"); };
  const items = [...document.querySelectorAll(".ctk-layer-text .ctk-opener, .ctk-w-caption p, .ctk-w-term h2, .ctk-w-term p, .ctk-hero-v, .ctk-hero-line, .ctk-w-points li.on, .ctk-w-statement p, .ctk-w-closing p, .ctk-ctas, .ctk-tagline")].filter(vis);
  if (items.length > 3) issues.push({ type: "more-than-3-text-items", count: items.length, items: items.map((e) => e.textContent.slice(0, 40)) });
  const chrome = [...document.querySelectorAll(".ctk-nav, .ctk-tools, .ctk-honest, .ctk-brand")].filter((e) => e.getBoundingClientRect().width > 0);
  let minFont = Infinity;
  for (const el of items) {
    const r = el.getBoundingClientRect();
    if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) issues.push({ type: "outside-viewport", text: el.textContent.slice(0, 50), rect: [r.left, r.top, r.right, r.bottom].map(Math.round) });
    if (el.scrollWidth > el.clientWidth + 2) issues.push({ type: "clipped", text: el.textContent.slice(0, 50) });
    for (const c of chrome) {
      const b = c.getBoundingClientRect();
      const ix = Math.min(r.right, b.right) - Math.max(r.left, b.left), iy = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
      if (ix > 2 && iy > 2) issues.push({ type: "overlaps-chrome", with: c.className.split(" ")[0], text: el.textContent.slice(0, 40) });
    }
    if (!el.matches(".ctk-tagline, .ctk-ctas")) minFont = Math.min(minFont, parseFloat(getComputedStyle(el.matches(".ctk-hero-v") ? el.querySelector(".ctk-hero-num") : el).fontSize));
  }
  if (desktop && minFont < 28) issues.push({ type: "slide-text-below-28px", px: minFont });
  // Visual panels (charts, diagrams) must stay inside the viewport and clear of the words.
  for (const p of document.querySelectorAll(".ctk-vpanel, .ctk-sheet")) {
    if (!vis(p)) continue;
    const b = p.getBoundingClientRect();
    if (b.right > vw + 1 || b.bottom > vh + 1 || b.left < -1 || b.top < -1) issues.push({ type: "panel-outside-viewport", rect: [b.left, b.top, b.right, b.bottom].map(Math.round) });
    if (p.closest(".ctk-layer-visual")?.getAttribute("data-dim") !== "none") continue;
    for (const el of items) {
      const r = el.getBoundingClientRect();
      const ix = Math.min(r.right, b.right) - Math.max(r.left, b.left), iy = Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top);
      if (ix > 4 && iy > 4) issues.push({ type: "words-overlap-panel", text: el.textContent.slice(0, 40) });
    }
  }
  if (document.documentElement.scrollWidth > vw + 1) issues.push({ type: "horizontal-overflow", by: document.documentElement.scrollWidth - vw });
  return { issues, items: items.length, minFont: Number.isFinite(minFont) ? minFont : null };
};

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const report = [];
const shots = {};
for (const size of SIZES) {
  if (sizesOnly.length && !sizesOnly.some((k) => size.name.startsWith(k))) continue;
  const ctx = await browser.newContext({ viewport: { width: size.width, height: size.height }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await page.goto(`${base}/keynote#1`);
  await page.waitForSelector(".ctk-slide[data-ready]", { timeout: 60000 });
  for (let c = 1; c <= 10; c++) {
    if (only.length && !only.includes(c)) continue;
    await page.evaluate((c) => { window.location.hash = `#${c}`; }, c);
    await page.waitForTimeout(400);
    const steps = Number(await page.locator(".ctk-slide").getAttribute("data-steps"));
    for (let s = 1; s <= steps; s++) {
      await page.evaluate(([c, s]) => { window.location.hash = `#${c}.${s}`; }, [c, s]);
      await page.mouse.move(5, size.height / 2); // keep the chrome visible (it hides when idle)
      const scene = await page.locator(".ctk-slide").getAttribute("data-scene");
      await page.waitForTimeout(s === 1 ? 2600 : /orbit1|attitudes|fifty|degraded|try|lessons/.test(scene ?? "") ? 3800 : 1700);
      const file = `${out}/${size.name}-c${String(c).padStart(2, "0")}-s${String(s).padStart(2, "0")}.jpg`;
      await page.screenshot({ path: file, type: "jpeg", quality: 82 });
      const a = await page.evaluate(audit, !!size.desktop);
      report.push({ size: size.name, chapter: c, step: s, scene, file, ...a });
      (shots[`${size.name}|${c}`] ??= []).push({ file, s, scene });
    }
  }
  report.push({ size: size.name, consoleErrors: errors });
  await ctx.close();
}

// Contact sheets: every sub-slide of a chapter on one image, per size.
const sheetCtx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
const sp = await sheetCtx.newPage();
for (const [key, list] of Object.entries(shots)) {
  const [sizeName, c] = key.split("|");
  const size = SIZES.find((x) => x.name === sizeName);
  const cols = size.width > size.height ? 4 : 6, w = Math.floor((1600 - 24 - (cols - 1) * 12) / cols);
  const tiles = list.map((t) => `<figure><img src="data:image/jpeg;base64,${readFileSync(resolve(t.file)).toString("base64")}" style="width:${w}px"><figcaption>#${c}.${t.s} · ${t.scene}</figcaption></figure>`).join("");
  await sp.setContent(`<body style="margin:0;padding:12px;background:#111;font:12px system-ui;color:#aaa;display:flex;flex-wrap:wrap;gap:12px;width:1576px">${tiles}</body><style>figure{margin:0}img{display:block;border:1px solid #333}figcaption{padding:4px 0}</style>`);
  const h = await sp.evaluate(() => document.body.scrollHeight);
  await sp.setViewportSize({ width: 1600, height: h });
  await sp.screenshot({ path: `${sheets}/${sizeName}-chapter-${c.padStart(2, "0")}.jpg`, type: "jpeg", quality: 80 });
}
await browser.close();
writeFileSync(`${sheets}/report.json`, JSON.stringify(report.map((r) => ({ ...r, file: r.file?.replace(/^.*\//, "") })), null, 1));
const problems = report.filter((r) => (r.issues && r.issues.length) || (r.consoleErrors && r.consoleErrors.length));
console.log(`captures: ${report.filter((r) => r.file).length}; entries with issues: ${problems.length}`);
for (const p of problems) console.log(JSON.stringify({ size: p.size, c: p.chapter, s: p.step, scene: p.scene, issues: p.issues, consoleErrors: p.consoleErrors }).slice(0, 400));
