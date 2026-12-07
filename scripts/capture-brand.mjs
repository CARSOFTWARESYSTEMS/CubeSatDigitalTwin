// Co-brand review (packages/experience/src/design/brand.ts): the navigation's left logo for every
// brand (cubetwin, gamyaa, evengineer) at phone, tablet and laptop/desktop sizes, on a page with the
// overlay bar (landing), a solid bar (tutorial) and a lesson, plus the compact bar inside full screen.
// Uses the dev-only ?brand= override. Checks: images load, the logo does not collide with the centre
// pill or the right-hand actions, the logo fits on one line, no horizontal overflow, no console errors.
// Usage: node scripts/capture-brand.mjs [outDir] [baseUrl]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const out = resolve(process.argv[2] ?? "documentation/evidence/premium/brand");
const base = (process.argv[3] ?? "http://127.0.0.1:5191").replace(/\/$/, "");
mkdirSync(out, { recursive: true });
const VIEWPORTS = [["phone-360", 360, 780], ["phone-390", 390, 844], ["tablet-portrait", 834, 1194], ["laptop-1100", 1100, 800], ["tablet-landscape", 1194, 834], ["laptop-1280", 1280, 800], ["laptop-1366", 1366, 768], ["desktop-1440", 1440, 900], ["desktop-1920", 1920, 1080]];
const PAGES = [["/", "landing"], ["/research", "tutorial"], ["/research/orientation-energy-autonomy", "lesson"]];
const BRANDS = ["gamyaa", "evengineer", "cubetwin"];
const b = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const res = [];
const shots = [];
for (const [vp, w, h] of VIEWPORTS) {
  for (const [path, name] of PAGES) {
    for (const brand of BRANDS) {
      const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 900 });
      const p = await ctx.newPage(); const errs = [];
      p.on("pageerror", (e) => errs.push(String(e)));
      p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
      await p.goto(`${base}${path}?brand=${brand}`, { waitUntil: "networkidle" });
      await p.waitForTimeout(1800);
      const info = await p.evaluate(() => {
        const nav = document.querySelector("[data-nav='site']");
        const a = nav?.querySelector(".ct-nav-brand");
        const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width && r.height && getComputedStyle(el).display !== "none" && getComputedStyle(el).visibility !== "hidden" ? { l: r.left, r: r.right, t: r.top, b: r.bottom } : null; };
        const ov = (x, y) => !!x && !!y && x.l < y.r - 1 && x.r > y.l + 1 && x.t < y.b - 1 && x.b > y.t + 1;
        const brand = box(a), pill = box(nav?.querySelector(".ct-nav-pill")), end = box(nav?.querySelector(".ct-nav-end"));
        const imgs = [...(a?.querySelectorAll("img") ?? [])].map((i) => ({ ok: i.complete && i.naturalWidth > 0, shown: getComputedStyle(i).display !== "none" }));
        const lines = [...(a?.querySelectorAll("span") ?? [])].map((s) => Math.round(s.getBoundingClientRect().height));
        return { cls: a?.className, brand, collidesPill: ov(brand, pill), collidesEnd: ov(brand, end), imgsOk: imgs.every((i) => i.ok || !i.shown), shownImgs: imgs.filter((i) => i.shown).length, maxLineH: Math.max(0, ...lines), overflow: document.documentElement.scrollWidth - window.innerWidth };
      });
      const pass = !info.collidesPill && !info.collidesEnd && info.imgsOk && info.maxLineH <= 26 && info.overflow <= 1 && errs.length === 0;
      res.push({ vp, page: name, brand, pass, ...info, errors: errs.slice(0, 3) });
      if (!pass) console.log("FAIL", vp, name, brand, JSON.stringify(info));
      const file = `${vp}-${name}-${brand}.jpg`;
      await p.screenshot({ path: `${out}/${file}`, quality: 75, type: "jpeg", clip: { x: 0, y: 0, width: w, height: Math.min(h, 96) } });
      shots.push(file);
      await ctx.close();
    }
  }
}
// Compact bar inside full screen (lesson hero), one size per class.
for (const [vp, w, h] of [["phone-390", 390, 844], ["desktop-1440", 1440, 900]]) {
  for (const brand of BRANDS) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    const p = await ctx.newPage();
    await p.goto(`${base}/research/orientation-energy-autonomy?brand=${brand}`, { waitUntil: "networkidle" });
    await p.waitForTimeout(2500);
    await p.locator("button[aria-label^='Full screen']").first().click().catch(() => {});
    await p.waitForTimeout(900);
    const fs = await p.evaluate(() => { const a = document.querySelector(".ctk-fs-on [data-nav='site'] .ct-nav-brand"); return a ? { cls: a.className, w: Math.round(a.getBoundingClientRect().width) } : null; });
    res.push({ vp, page: "fullscreen", brand, pass: !!fs, ...fs });
    const file = `${vp}-fullscreen-${brand}.jpg`;
    await p.screenshot({ path: `${out}/${file}`, quality: 75, type: "jpeg", clip: { x: 0, y: 0, width: w, height: 96 } });
    shots.push(file);
    await ctx.close();
  }
}
// Contact sheet: one row per viewport × page, the three brands side by side.
const html = `<!doctype html><body style="margin:0;background:#000;color:#aaa;font:12px system-ui;padding:8px;display:grid;gap:6px">${shots.filter((f) => !f.endsWith("-cubetwin.jpg")).map((f) => `<div><div>${f.replace(".jpg", "")}</div><img src="file://${out}/${f}" style="max-width:1000px;display:block;border:1px solid #222"></div>`).join("")}</body>`;
writeFileSync(`${out}/_sheet.html`, html);
const sp = await (await b.newContext({ viewport: { width: 1020, height: 600 } })).newPage();
await sp.goto(`file://${out}/_sheet.html`); await sp.waitForTimeout(600);
await sp.screenshot({ path: `${out}/brand-sheet.jpg`, fullPage: true, quality: 70, type: "jpeg" });
await b.close();
writeFileSync(`${out}/report.json`, JSON.stringify({ date: new Date().toISOString(), base, total: res.length, failed: res.filter((r) => !r.pass).length, results: res }, null, 1));
console.log(`brand review: ${res.filter((r) => r.pass).length}/${res.length} pass, ${shots.length} captures → ${out}`);
