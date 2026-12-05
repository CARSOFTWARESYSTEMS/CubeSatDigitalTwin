// Search, social and documentation images, captured from the running CubeTwin app (never stock or
// AI-generated): the platform's own CT-REF-3U render, its exploded and x-ray views, face normals,
// thermal and orbit views, the platform UI and the eclipse-survival experiment. Branded compositions
// (cover, Open Graph image, subsystems, logo) are laid out in HTML with the site's design tokens.
//
// Usage (a production build served locally, e.g. node scripts/serve-dist.mjs apps/web/dist 4180):
//   node --experimental-strip-types scripts/capture-seo-images.mjs http://localhost:4180
// Writes assets/images/seo/*.{webp,png} and assets/images/docs/*.webp, then prints sizes.
// Sizes must match apps/web/src/seo/images.ts (checked by apps/web/src/seo/seo.test.ts).
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const base = (process.argv[2] ?? "http://localhost:4180").replace(/\/$/, "");
const root = fileURLToPath(new URL("..", import.meta.url));
const SEO = join(root, "assets/images/seo");
const DOCS = join(root, "assets/images/docs");
const TMP = join(tmpdir(), `cubetwin-seo-${process.pid}`);
for (const d of [SEO, DOCS, TMP]) mkdirSync(d, { recursive: true });

const { COMPONENTS } = await import("../packages/core/src/components.ts");
const FAVICON = readFileSync(join(root, "assets/favicon.svg"), "utf8");

const T = {
  bg: "#03060b", ink: "#f4f7fb", ink2: "#c9d3df", muted: "#8e9bad", faint: "#5f6b7c", accent: "#67e8f9", hair: "rgba(203,213,225,0.14)",
  // Single quotes: these stacks go inside style="…" attributes.
  display: `'SF Pro Display', 'Inter Display', Inter, system-ui, -apple-system, 'Segoe UI', sans-serif`,
  text: `'SF Pro Text', Inter, system-ui, -apple-system, 'Segoe UI', sans-serif`,
  mono: `'SF Mono', 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace`,
};
const dataUrl = (file) => `data:image/png;base64,${readFileSync(file).toString("base64")}`;
const svgUrl = `data:image/svg+xml;base64,${Buffer.from(FAVICON).toString("base64")}`;
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

let cwebp = null;
try { execFileSync("cwebp", ["-version"], { stdio: "ignore" }); cwebp = "cwebp"; } catch { /* Chromium fallback */ }

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });

/** PNG → WebP at the given size (cwebp when installed, else Chromium's encoder). */
async function toWebp(png, out, w, h, q = 84) {
  if (cwebp) { execFileSync(cwebp, ["-quiet", "-q", String(q), "-m", "6", "-sharp_yuv", "-resize", String(w), String(h), png, "-o", out]); return; }
  const page = await browser.newPage();
  const b64 = await page.evaluate(async ({ src, w, h, q }) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, w, h);
    return c.toDataURL("image/webp", q / 100).split(",")[1];
  }, { src: dataUrl(png), w, h, q });
  writeFileSync(out, Buffer.from(b64, "base64"));
  await page.close();
}

/** Render an HTML composition to PNG at an exact size. */
async function compose(html, w, h, file) {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:${T.bg};-webkit-font-smoothing:antialiased}</style></head><body>${html}</body></html>`, { waitUntil: "load" });
  await page.waitForTimeout(250);
  await page.screenshot({ path: file, type: "png" });
  await page.close();
  return file;
}

// The platform: side panels are 280 + 320 px wide; the header height is measured once.
const radio = (page, group, name) => page.getByRole("radiogroup", { name: group }).getByRole("radio", { name, exact: true }).click();
const box = (page, text) => page.locator("label", { hasText: text }).locator("input").first();
let headerH = null;
async function platform({ cssW, cssH, dpr, apply, clean = true, target = "canvas" }) {
  if (headerH === null) {
    const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await p.goto(`${base}/platform`); await p.waitForSelector(".viewport canvas", { timeout: 60000 });
    headerH = await p.evaluate(() => Math.round(document.querySelector(".viewport").getBoundingClientRect().top));
    await p.close();
  }
  const ctx = await browser.newContext({ viewport: { width: cssW + 600, height: cssH + headerH }, deviceScaleFactor: dpr });
  const page = await ctx.newPage();
  await page.goto(`${base}/platform`);
  await page.waitForSelector(".viewport canvas", { timeout: 60000 });
  await page.addStyleTag({ content: `.ctk-fs-btn{display:none!important}${clean ? ".hud{display:none!important}" : ""}` });
  await page.waitForTimeout(2500); // textures and environment map
  await apply(page);
  await page.waitForTimeout(2200); // damped explode and camera settle
  const file = join(TMP, `p-${Math.random().toString(36).slice(2)}.png`);
  await page.locator(target === "canvas" ? ".viewport canvas" : ".viewport").first().screenshot({ path: file });
  await ctx.close();
  return file;
}
const noFlow = (p) => box(p, "Power flow").uncheck();

const out = [];
const record = (file) => { out.push(file); return file; };

// 1. Hero render for the cover and the Open Graph image (assembled, no overlays).
const hero = await platform({ cssW: 720, cssH: 560, dpr: 2, apply: noFlow });

const heroLayout = (w, h, s) => {
  const rw = Math.round(h * 720 / 560); // the render keeps its aspect, right-aligned
  const edge = ((w - rw) / w) * 100; // its left edge, in % of the width: fully covered so no seam shows
  return `
  <img src="${dataUrl(hero)}" style="position:absolute;right:0;top:0;height:${h}px;width:${rw}px;object-fit:cover">
  <div style="position:absolute;inset:0;background:linear-gradient(90deg,${T.bg} 0%,${T.bg} ${(edge + 2).toFixed(1)}%,rgba(3,6,11,.86) ${(edge + 9).toFixed(1)}%,rgba(3,6,11,.45) ${(edge + 20).toFixed(1)}%,rgba(3,6,11,0) ${(edge + 34).toFixed(1)}%),linear-gradient(0deg,rgba(3,6,11,.75) 0%,rgba(3,6,11,0) 28%)"></div>
  <div style="position:absolute;left:${Math.round(84 * s)}px;top:${Math.round(66 * s)}px;display:flex;align-items:center;gap:${Math.round(14 * s)}px;font:600 ${Math.round(26 * s)}px/1 ${T.display};letter-spacing:-.02em;color:${T.ink}">
    <img src="${svgUrl}" style="width:${Math.round(42 * s)}px;height:${Math.round(42 * s)}px">CubeTwin</div>
  <div style="position:absolute;left:${Math.round(84 * s)}px;top:50%;transform:translateY(-46%);width:${Math.round(720 * s)}px">
    <div style="font:500 ${Math.round(15 * s)}px/1.4 ${T.mono};letter-spacing:.22em;text-transform:uppercase;color:${T.accent};margin-bottom:${Math.round(26 * s)}px">Spacecraft engineering · Digital Twin research</div>
    <div style="font:650 ${Math.round(150 * s)}px/.9 ${T.display};letter-spacing:-.05em;color:${T.ink}">CubeTwin</div>
    <div style="margin-top:${Math.round(22 * s)}px;font:500 ${Math.round(50 * s)}px/1.1 ${T.display};letter-spacing:-.03em;color:${T.ink}">CubeSat Digital Twin</div>
    <div style="margin-top:${Math.round(22 * s)}px;font:400 ${Math.round(27 * s)}px/1.3 ${T.display};letter-spacing:-.01em;color:${T.ink2}">From First Principles to Digital Twins.</div>
    <div style="margin-top:${Math.round(38 * s)}px;width:${Math.round(64 * s)}px;height:2px;background:#22d3ee;border-radius:2px"></div>
  </div>
  <div style="position:absolute;right:${Math.round(40 * s)}px;bottom:${Math.round(26 * s)}px;font:400 ${Math.max(12, Math.round(14 * s))}px/1.3 ${T.text};color:rgba(203,213,225,.6)">CT-REF-3U rendered by the CubeTwin engine · Earth imagery: NASA</div>`;
};

const coverPng = await compose(heroLayout(1600, 900, 1), 1600, 900, join(TMP, "cover.png"));
await toWebp(coverPng, record(join(SEO, "cubetwin-cubesat-digital-twin.webp")), 1600, 900, 86);
await compose(heroLayout(1200, 630, 0.72), 1200, 630, record(join(SEO, "cubetwin-og-image.png")));

// 2. Exploded view, full bleed with a small label.
const exploded = await platform({ cssW: 800, cssH: 450, dpr: 2, apply: async (p) => { await noFlow(p); await box(p, "Exploded").fill("1"); } });
const label = (title, sub) => `<div style="position:absolute;left:44px;bottom:38px;padding:14px 18px;border-radius:12px;background:rgba(3,6,11,.72);border:1px solid ${T.hair};backdrop-filter:blur(8px)">
  <div style="font:500 13px/1.4 ${T.mono};letter-spacing:.16em;text-transform:uppercase;color:${T.accent}">CubeTwin · CT-REF-3U</div>
  <div style="margin-top:6px;font:600 26px/1.2 ${T.display};letter-spacing:-.02em;color:${T.ink}">${title}</div>
  ${sub ? `<div style="margin-top:4px;font:400 15px/1.4 ${T.text};color:${T.ink2}">${sub}</div>` : ""}</div>`;
const explodedPng = await compose(`<img src="${dataUrl(exploded)}" style="position:absolute;inset:0;width:1600px;height:900px">${label("Exploded view of a 3U CubeSat", "Rendered by the CubeTwin engine · Earth imagery: NASA")}`, 1600, 900, join(TMP, "exploded.png"));
await toWebp(explodedPng, record(join(SEO, "cubetwin-exploded-view.webp")), 1600, 900);

// 3. Subsystems: the x-ray view beside the registry's subsystem list.
const xray = await platform({ cssW: 840, cssH: 860, dpr: 1.2, apply: async (p) => { await noFlow(p); await box(p, "X-ray").check(); } });
const NAMES = { structure: "Structure", power: "Electrical power (EPS)", avionics: "Avionics", adcs: "Attitude determination & control", comms: "Communications", thermal: "Thermal control", payload: "Payload" };
const groups = Object.keys(NAMES).map((s) => [NAMES[s], COMPONENTS.filter((c) => c.subsystem === s)]).filter(([, c]) => c.length);
const legend = groups.map(([name, cs]) => `<div style="margin-top:16px"><div style="font:500 12px/1.4 ${T.mono};letter-spacing:.14em;text-transform:uppercase;color:${T.accent}">${esc(name)}</div>
  <div style="margin-top:4px;font:400 16px/1.42 ${T.text};color:${T.ink2}">${cs.map((c) => esc(c.name)).join(" · ")}</div></div>`).join("");
const subsystemsPng = await compose(`
  <img src="${dataUrl(xray)}" style="position:absolute;left:0;top:0;width:900px;height:900px;object-fit:cover">
  <div style="position:absolute;left:720px;top:0;width:180px;height:900px;background:linear-gradient(90deg,rgba(3,6,11,0),${T.bg})"></div>
  <div style="position:absolute;left:900px;top:0;width:700px;height:900px;background:${T.bg}"></div>
  <div style="position:absolute;left:950px;top:64px;width:600px">
    <div style="display:flex;align-items:center;gap:12px;font:600 22px/1 ${T.display};color:${T.ink}"><img src="${svgUrl}" style="width:34px;height:34px">CubeTwin</div>
    <div style="margin-top:30px;font:650 44px/1.05 ${T.display};letter-spacing:-.035em;color:${T.ink}">Satellite subsystems</div>
    <div style="margin-top:10px;font:400 18px/1.4 ${T.text};color:${T.muted}">CT-REF-3U, ${COMPONENTS.length} components from the CubeTwin component registry</div>
    ${legend}
  </div>
  <div style="position:absolute;left:44px;bottom:30px;font:400 14px/1.3 ${T.text};color:rgba(203,213,225,.62)">X-ray view · rendered by the CubeTwin engine · Earth imagery: NASA</div>`, 1600, 900, join(TMP, "subsystems.png"));
await toWebp(subsystemsPng, record(join(SEO, "cubetwin-satellite-subsystems.webp")), 1600, 900);

// 4. The platform UI as it opens (defaults), at 1600 x 900.
{
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(`${base}/platform`); await page.waitForSelector(".viewport canvas", { timeout: 60000 }); await page.waitForTimeout(4000);
  const f = join(TMP, "platform.png"); await page.screenshot({ path: f }); await ctx.close();
  await toWebp(f, record(join(SEO, "cubetwin-engineering-platform.webp")), 1600, 900, 88);
}

// 5. Documentation figures: the 3D view with the engine's HUD (simulated values) visible.
const docView = async (apply) => platform({ cssW: 1067, cssH: 600, dpr: 1.5, clean: false, target: "viewport", apply });
await toWebp(await docView((p) => box(p, "Face normals").check()), record(join(DOCS, "cubetwin-solar-face-normals.webp")), 1600, 900, 86);
await toWebp(await docView((p) => box(p, "Thermal view").check()), record(join(DOCS, "cubetwin-thermal-one-node.webp")), 1600, 900, 86);
await toWebp(await docView(async (p) => { await radio(p, "Stage", "Orbit"); await p.waitForTimeout(1500); }), record(join(DOCS, "cubetwin-orbit-eclipse.webp")), 1600, 900, 86);

// 6. The eclipse-survival experiment once its first run is displayed.
{
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  await page.goto(`${base}/experiment/eclipse-survival`);
  await page.waitForSelector('.ctk-flagship [data-metric="meanBusW"]', { timeout: 90000 });
  await page.waitForFunction(() => document.querySelector(".ctk-flagship")?.getAttribute("aria-busy") === "false", null, { timeout: 120000 });
  await page.addStyleTag({ content: ".ctk-fs-btn{display:none!important}" });
  await page.waitForTimeout(2500);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(800);
  const f = join(TMP, "experiment.png"); await page.screenshot({ path: f }); await ctx.close();
  await toWebp(f, record(join(DOCS, "cubetwin-eclipse-survival-experiment.webp")), 1600, 900, 88);
}

// 7. Logo: the favicon glyph and the wordmark, 512 x 512.
await compose(`<div style="position:absolute;inset:0;display:grid;place-items:center;background:${T.bg}">
  <div style="display:grid;justify-items:center;gap:30px"><img src="${svgUrl}" style="width:250px;height:250px">
  <div style="font:650 76px/1 ${T.display};letter-spacing:-.04em;color:${T.ink}">CubeTwin</div></div></div>`, 512, 512, record(join(SEO, "cubetwin-logo.png")));

await browser.close();
rmSync(TMP, { recursive: true, force: true });
for (const f of out) {
  let dims = "";
  try { dims = execFileSync("sips", ["-g", "pixelWidth", "-g", "pixelHeight", f]).toString().match(/\d+/g)?.slice(-2).join(" × ") ?? ""; } catch { /* sips is macOS-only */ }
  console.log(`${f.replace(root, "")}  ${dims}  ${(statSync(f).size / 1024).toFixed(0)} KB`);
}
console.log(cwebp ? "WebP: cwebp" : "WebP: Chromium encoder");
