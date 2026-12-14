// Stills of the film "Concept Design" (/concept-design): exact frames of its 49 scenes, with their words and drawings.
//   node scripts/capture-concept-design.mjs [--base=http://localhost:5173] [--scenes=2,13] [--at=poster|0.2,0.5,0.8|12s] [--size=1440x810] [--scale=1] [--out=DIR] [--sheet] [--webp]
// --at: the still's own moment, fractions of the scene's length, or seconds. --webp writes the page's fallback stills
// (assets/concept-design/stills). Needs the app running and a GPU (headless Chromium with Metal).
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

const opt = (k, d) => { const a = process.argv.find((x) => x === `--${k}` || x.startsWith(`--${k}=`)); return a ? a.split("=").slice(1).join("=") || true : d; };
const base = opt("base", "http://localhost:5173"), webp = opt("webp", false), [w, h] = String(opt("size", "1440x810")).split("x").map(Number), scale = +opt("scale", 1);
const out = resolve(String(opt("out", webp ? "assets/concept-design/stills" : "artifacts/concept-design"))), at = String(opt("at", "poster"));
const scenes = opt("scenes", null) ? String(opt("scenes", "")).split(",").flatMap((x) => { const [a, b] = x.split("-").map(Number); return b ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a]; }) : Array.from({ length: 49 }, (_, i) => i + 1);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale, ...(opt("touch", false) ? { hasTouch: true, isMobile: true } : {}) });
const errors = []; page.on("pageerror", (e) => errors.push(String(e))); page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
const shots = [];
for (const n of scenes) {
  if (n === scenes[0]) await page.goto(`${base}/concept-design?still=0#${n}`, { waitUntil: "load" }); else await page.evaluate((x) => { window.location.hash = `#${x}`; }, n);
  const t0 = Date.now();
  try { await page.waitForFunction((x) => document.querySelector(`.cd[data-scene="${x}"][data-ready]`) && window.__cdFrame && window.__cdTimes, n, { timeout: 90000 }); } catch { errors.push(`scene ${n}: not ready`); continue; }
  await page.waitForFunction(() => getComputedStyle(document.querySelector(".cd-stage")).opacity === "1");
  const ready = Date.now() - t0, { poster, length } = await page.evaluate((x) => window.__cdTimes(x), n);
  const times = at === "poster" ? [poster] : at.split(",").map((x) => (x.endsWith("s") ? +x.slice(0, -1) : +x * length));
  for (const [i, t] of times.entries()) {
    // Settle twice: the overlay measures itself on the first frame.
    await page.evaluate((x) => { window.__cdFrame.settle(x); }, t); await page.evaluate((x) => new Promise((ok) => requestAnimationFrame(() => { window.__cdFrame.settle(x); ok(); })), t);
    const name = `${out}/${String(n).padStart(2, "0")}${times.length > 1 ? `-${i + 1}` : ""}`;
    await page.evaluate(() => document.querySelector(".cd").classList.add("idle"));
    if (webp) await page.addStyleTag({ content: ".cd-logo, .cd-bar { display: none !important; }" }); else await page.addStyleTag({ content: ".cd-bar { display: none !important; }" });
    await page.screenshot({ path: `${name}.png` }); shots.push(`${name}.png`);
    if (webp) { execFileSync("cwebp", ["-quiet", "-q", "82", `${name}.png`, "-o", `${name}.webp`]); rmSync(`${name}.png`); }
  }
  console.log(`scene ${n}  ready ${ready} ms  length ${length.toFixed(1)} s  at ${times.map((x) => x.toFixed(1)).join(", ")}`);
}
if (errors.length) console.log(`problems (${errors.length}):\n${[...new Set(errors)].slice(0, 12).join("\n")}`);
await browser.close();
if (opt("sheet", false) && !webp && shots.length) {
  const cols = +opt("cols", 3), sw = +opt("sheetwidth", 640);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...shots.flatMap((s) => ["-i", s]), "-filter_complex", `${shots.map((_, i) => `[${i}:v]scale=${sw}:-2[v${i}]`).join(";")};${shots.map((_, i) => `[v${i}]`).join("")}${shots.length > 1 ? `xstack=inputs=${shots.length}:layout=${shots.map((_, i) => { const c = i % cols, r = Math.floor(i / cols); return `${c ? Array.from({ length: c }, (_, k) => `w${k}`).join("+") : 0}_${r ? Array.from({ length: r }, () => "h0").join("+") : 0}`; }).join("|")}:fill=black` : "null"}[o]`, "-map", "[o]", "-frames:v", "1", "-q:v", "3", `${out}/sheet.jpg`]);
  console.log(`${out}/sheet.jpg`);
}
