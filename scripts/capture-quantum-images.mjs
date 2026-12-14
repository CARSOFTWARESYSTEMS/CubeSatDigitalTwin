// Every picture of the Quantum Lab page, rendered by CubeTwin itself. Needs a running dev server and cwebp.
//   node scripts/capture-quantum-images.mjs [--base=http://localhost:5173] [--only=q01,vision,poster]
//  - q01 … q10 and vision: one moment of a Concept Design scene (or a Presentation still), without its words
//  - poster: the page's own live view, shown until the live one is ready (wide, and tall for narrow windows)
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, statSync } from "node:fs";
import { chromium } from "playwright";

const opt = (k, d) => process.argv.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3) ?? d;
const base = opt("base", "http://localhost:5173"), only = opt("only", "")?.split(",").filter(Boolean), out = "assets/images/quantum";
const wanted = (k) => !only.length || only.includes(k);
mkdirSync(out, { recursive: true });

/** key: [film scene, second, width, height, crop x, y, width, height (fractions of the picture; optional)] */
const FILM = {
  q01: [14, 4], q02: [7, 5], q03: [38, 8], q04: [28, 8], q05: [41, 8], q06: [19, 9], q07: [17, 5], q08: [39, 12], q09: [38, 12],
  vision: [2, 4],
};
const CROP = { q07: [0.16, 0.2, 0.62, 0.62] };
const webp = (file, q = 82) => { execFileSync("cwebp", ["-quiet", "-q", String(q), `${file}.png`, "-o", `${file}.webp`]); rmSync(`${file}.png`); console.log(`${file}.webp`, `${Math.round(statSync(`${file}.webp`).size / 1024)} KB`); };

const browser = await chromium.launch({ channel: "chrome", args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--mute-audio"] });
for (const [key, [scene, t]] of Object.entries(FILM)) {
  if (!wanted(key)) continue;
  const c = CROP[key], size = key === "vision" ? { width: 1440, height: 810 } : { width: 800, height: 500 };
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: c ? 2.4 : key === "vision" ? 4 / 3 : 1.5 });
  await page.goto(`${base}/concept-design?still=0#${scene}`);
  await page.waitForSelector(".cd[data-ready]", { timeout: 90000 });
  await page.waitForTimeout(1500);
  await page.addStyleTag({ content: ".cd > :not(.cd-stage) { display: none !important; }" });
  await page.evaluate((x) => window.__cdFrame.settle(x), t);
  await page.waitForTimeout(400);
  const clip = c ? { x: size.width * c[0], y: size.height * c[1], width: size.width * c[2], height: size.width * c[2] * 0.625 } : undefined;
  await page.screenshot({ path: `${out}/${key}.png`, ...(clip ? { clip } : {}) });
  webp(`${out}/${key}`);
  await page.close();
}
if (wanted("q10")) {
  // The payload's optics, from the Presentation's still (no words in it).
  const page = await browser.newPage({ viewport: { width: 1200, height: 750 } });
  await page.setContent(`<body style="margin:0;background:#000"><img src="${base}/presentation/stills/payload.webp" style="width:1200px;height:750px;object-fit:cover;object-position:34% 50%">`);
  await page.waitForFunction(() => document.images[0].complete && document.images[0].naturalWidth > 0);
  await page.screenshot({ path: `${out}/q10.png` }); webp(`${out}/q10`); await page.close();
}
if (wanted("poster")) for (const [width, height, scale, name] of [[1440, 900, 4 / 3, ""], [768, 1024, 1.25, "-tall"]]) {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale, reducedMotion: "reduce" });
  await page.goto(`${base}/quantum`);
  await page.waitForSelector(".qu-poster.hidden", { state: "attached", timeout: 90000 });
  await page.waitForTimeout(5000); // the Earth's picture files finish loading
  await page.addStyleTag({ content: "[data-nav], .ct-nav, .qu-hero > :not(.qu-stage), .qu-scrim, .qu-poster, .ct-wa-fab { visibility: hidden !important; }" });
  const file = `assets/images/seo/cubetwin-quantum-lab${name}`;
  await page.locator(".qu-stage").screenshot({ path: `${file}.png`, animations: "disabled" }); webp(file, 84);
  await page.close();
}
await browser.close();
