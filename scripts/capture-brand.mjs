// Co-brand check (design/brand.ts): nav brand on the Gamyaa host vs the default, via the dev-only ?brand= override.
// Usage: node scripts/capture-brand.mjs <outDir>   (dev server on 127.0.0.1:5191)
import { chromium } from "playwright";
const out = process.argv[2], base = "http://127.0.0.1:5191";
const b = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const res = [];
for (const [w, h, tag] of [[1440, 900, "desktop-1440"], [390, 844, "phone-390"]]) {
  for (const [path, name] of [["/", "landing"], ["/tutorial", "tutorial"], ["/lesson/firmware-sensors-interfaces", "lesson"]]) {
    for (const brand of ["gamyaa", "cubetwin"]) {
      const ctx = await b.newContext({ viewport: { width: w, height: h } });
      const p = await ctx.newPage(); const errs = [];
      p.on("pageerror", (e) => errs.push(String(e)));
      p.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
      await p.goto(`${base}${path}?brand=${brand}`, { waitUntil: "networkidle" });
      await p.waitForTimeout(2500);
      const info = await p.evaluate(() => { const a = document.querySelector("[data-nav='site'] .ct-nav-brand"); const imgs = [...(a?.querySelectorAll("img") ?? [])]; return { cls: a?.className, label: a?.getAttribute("aria-label"), text: a?.textContent?.trim(), imgs: imgs.map((i) => ({ ok: i.complete && i.naturalWidth > 0, vis: getComputedStyle(i).display !== "none", w: Math.round(i.getBoundingClientRect().width) })) }; });
      res.push({ tag, name, brand, ...info, errs: errs.length });
      if (brand === "gamyaa") await p.screenshot({ path: `${out}/${tag}-${name}-gamyaa.jpg`, quality: 70, type: "jpeg", clip: { x: 0, y: 0, width: w, height: Math.min(h, 140) } });
      await ctx.close();
    }
  }
}
await b.close();
console.log(JSON.stringify(res, null, 0).replace(/\},\{/g, "},\n{"));
