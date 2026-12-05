// Records the animated project visuals of the Space page (the owner's site) as seamless
// frame sequences, stepping the page clock so every frame is exact (no dropped frames).
// Usage: node scripts/capture-project-loops.mjs <outDir> [key ...]
// Then encode with scripts/encode-project-loops.sh. Analytics requests are answered locally.
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const SOURCE = "https://aerospace.ev.engineer/space";
// index in "Learn by building mission-ready thinking"; loop seconds; frames per second; crossfade seconds.
// Turntable loops are one full turn (2π / rate, rates from the Space page's stage table); the Earth
// scene's orbits are not commensurate, so it loops one LEO orbit with a crossfade.
const SCENES = {
  "space-applications": { index: 0, seconds: (2 * Math.PI) / 0.35, fps: 20, crossfade: 1.2 },
  "satellite-engineering": { index: 1, seconds: (2 * Math.PI) / 0.14, fps: 20 },
  "space-station": { index: 5, seconds: (2 * Math.PI) / 0.08, fps: 15 },
  "rocket-engine-digital-twin": { index: 7, seconds: (2 * Math.PI) / 0.12, fps: 15 },
  "rocket-engine-digital-twin-advanced": { index: 8, seconds: (2 * Math.PI) / 0.1, fps: 15 },
};
const out = process.argv[2];
const only = process.argv.slice(3);
const maxFrames = Number(process.env.MAX_FRAMES ?? Infinity);
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const [key, sc] of Object.entries(SCENES)) {
  if (only.length && !only.includes(key)) continue;
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await ctx.route(/google-analytics\.com|googletagmanager\.com|analytics\.google\.com|doubleclick\.net/, (r) => r.fulfill({ status: 204, body: "" }));
  const page = await ctx.newPage();
  await page.clock.install();
  await page.goto(SOURCE, { waitUntil: "networkidle", timeout: 90000 });
  const li = page.locator("#simulations ol > li").nth(sc.index);
  await li.scrollIntoViewIfNeeded();
  const frame = li.locator("figure > div").first();
  await page.waitForTimeout(6000); // models, textures, first frames (clock running naturally)
  await page.clock.pauseAt(Date.now() + 1000);
  await page.clock.runFor(4000); // turntable easing reaches its steady drift
  const extra = sc.crossfade ?? 0;
  const n = Math.min(maxFrames, Math.round((sc.seconds + extra) * sc.fps));
  const dir = `${out}/${key}`;
  mkdirSync(dir, { recursive: true });
  for (let f = 0; f < n; f++) {
    await frame.screenshot({ path: `${dir}/${String(f).padStart(5, "0")}.png` });
    await page.clock.runFor(1000 / sc.fps);
  }
  console.log(JSON.stringify({ key, frames: n, fps: sc.fps, loopSeconds: sc.seconds, crossfade: extra }));
  await ctx.close();
}
await browser.close();
