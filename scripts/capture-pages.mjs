// Visual review captures: every path × viewport × brand, viewport and full-page, plus layout checks
// (horizontal overflow, the floating WhatsApp button overlapping another control, nav overflow).
//   node scripts/capture-pages.mjs <base> <outDir> <path,path,...> [brand,brand,...]
// Brands are previewed with ?brand= (development server only). Optional environment:
//   VP=phone-390,laptop-1280   only these viewports      FULL=0   skip the full-page shots
// A page that fails (a timeout on a heavy 3D page) is reported and the run continues.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const [base = "http://127.0.0.1:5191", out = "documentation/evidence/contact", pathsArg = "/contact", brandsArg = "evengineer,gamyaa"] = process.argv.slice(2);
const ALL_VIEWPORTS = [
  { id: "phone-360", width: 360, height: 740, mobile: true },
  { id: "phone-390", width: 390, height: 844, mobile: true },
  { id: "tablet-820", width: 820, height: 1180, mobile: true },
  { id: "tablet-1180", width: 1180, height: 820, mobile: true },
  { id: "laptop-1280", width: 1280, height: 800 },
  { id: "desktop-1440", width: 1440, height: 900 },
  { id: "wide-1920", width: 1920, height: 1080 },
];
const VIEWPORTS = process.env.VP ? ALL_VIEWPORTS.filter((v) => process.env.VP.split(",").includes(v.id)) : ALL_VIEWPORTS;
const FULL = process.env.FULL !== "0";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const line = (r) => `${r.error ? "FAIL " : r.overflowX > 1 || r.fabs !== 1 || r.navClash || r.pillOverflow > 1 || r.fabHits.length ? "CHECK" : "ok   "} ${r.name}${r.error ? ` ${r.error}` : ` overflowX=${r.overflowX} fabs=${r.fabs} nav=${r.navMode}${r.navClash ? " CLASH" : ""}${r.pillOverflow > 1 ? ` pillOverflow=${r.pillOverflow}` : ""}${r.fabHits.length ? ` fabOver=[${r.fabHits.join("; ")}]` : ""}`}`;
for (const brand of brandsArg.split(",")) for (const path of pathsArg.split(",")) for (const vp of VIEWPORTS) {
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.mobile ? 2 : 1, isMobile: !!vp.mobile, hasTouch: !!vp.mobile });
  const page = await ctx.newPage();
  const name = `${brand}-${path.replace(/^\//, "").replace(/[/?=&]+/g, "_") || "home"}-${vp.id}`;
  try {
  const url = `${base}${path}${path.includes("?") ? "&" : "?"}brand=${brand}`;
  await page.goto(url, { waitUntil: "networkidle", timeout: 90000 });
  await page.waitForTimeout(1800);
  await page.screenshot({ path: join(out, `${name}.png`), timeout: 60000 });
  if (FULL && (vp.id === "phone-390" || vp.id === "desktop-1440" || vp.id === "tablet-820")) await page.screenshot({ path: join(out, `${name}-full.png`), fullPage: true, timeout: 60000 });
  const checks = await page.evaluate(() => {
    const doc = document.documentElement;
    const overflowX = doc.scrollWidth - doc.clientWidth;
    const fab = document.querySelector(".ct-wa-fab")?.getBoundingClientRect();
    const fabs = document.querySelectorAll(".ct-wa-fab").length;
    const hits = [];
    if (fab) {
      for (const el of document.querySelectorAll("a, button, input, select, summary, [role=slider], [role=tab], [role=radio]")) {
        if (el.closest(".ct-wa-fab")) continue;
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        if (r.width === 0 || r.height === 0 || s.visibility === "hidden" || s.display === "none") continue;
        if (r.right > fab.left && r.left < fab.right && r.bottom > fab.top && r.top < fab.bottom) hits.push(`${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30)}"`);
      }
    }
    const pill = document.querySelector(".ct-nav-pill");
    const pillBox = pill && getComputedStyle(pill).display !== "none" ? pill.getBoundingClientRect() : null;
    const brandBox = document.querySelector(".ct-nav-brand")?.getBoundingClientRect();
    const endBox = document.querySelector(".ct-nav-end")?.getBoundingClientRect();
    const navClash = pillBox && brandBox && endBox ? (pillBox.left < brandBox.right + 4 || pillBox.right > endBox.left - 4) : false;
    const pillOverflow = pill ? pill.scrollWidth - pill.clientWidth : 0;
    return { overflowX, fabs, fabHits: hits, navClash, pillOverflow, navMode: pillBox ? "pill" : "menu" };
  });
  console.log(line({ name, ...checks }));
  } catch (e) {
    console.log(line({ name, error: String(e.message || e).split("\n")[0] }));
  }
  await ctx.close();
}
await browser.close();
