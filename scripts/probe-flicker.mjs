// Temporal-stability probe for the 3D stages (flicker, z-fighting shimmer, flashes, resizes).
//
// Every rendered WebGL frame is read back in the page (right after the frame's draw calls, before
// compositing) and compared with the two frames before it. A pixel "reverses" when its luminance
// jumps by more than THRESH one way and then more than THRESH the other way on the next frame:
// smooth camera motion changes pixels monotonically, while z-fighting, shadow acne, texture
// shimmer and blinking overlays flip them back and forth. A frame whose mean luminance differs
// from both neighbours by more than FLASH is counted as a flash (a black/white frame).
// Also recorded: canvas drawing-buffer size changes (DPR steps, resizes) and frame times.
//
// Usage: node scripts/probe-flicker.mjs <base-url> <out-dir> [label] [--only <substring>] [--video]
//   writes <out-dir>/<label>-flicker.json and one heat map PNG per scene (red = reversing pixels).
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const args = process.argv.slice(2);
const base = args[0] ?? "http://127.0.0.1:5191";
const outDir = args[1] ?? "artifacts/flicker";
const label = args[2] && !args[2].startsWith("--") ? args[2] : "run";
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;
const video = args.includes("--video");
const FRAMES = Number(process.env.FRAMES ?? 150);
mkdirSync(outDir, { recursive: true });

const THRESH = 24, FLASH = 18;

const init = ({ THRESH, FLASH }) => {
  const S = { armed: false, target: null, dirty: false, ts: -1, cur: null, prev: null, prev2: null, w: 0, h: 0, frames: 0, rev: 0, revMax: 0, changed: 0,
    flashes: 0, blanks: 0, means: [], times: [], sizes: [], heat: null, last: null, scratch: null };
  window.__flk = S;
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    for (const fn of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
      const orig = C.prototype[fn];
      if (!orig) continue;
      C.prototype[fn] = function () { if (S.armed && this.canvas === S.target) S.dirty = true; return orig.apply(this, arguments); };
    }
  }
  const lum = (c) => {
    const W = c.width, H = c.height;
    if (!S.scratch || S.scratch.width !== W || S.scratch.height !== H) { S.scratch = new OffscreenCanvas(W, H); S.ctx = S.scratch.getContext("2d", { willReadFrequently: true }); }
    S.ctx.clearRect(0, 0, W, H);
    S.ctx.drawImage(c, 0, 0);
    const d = S.ctx.getImageData(0, 0, W, H).data, out = new Uint8Array(W * H);
    for (let i = 0, j = 0; j < out.length; i += 4, j++) out[j] = (d[i] * 54 + d[i + 1] * 183 + d[i + 2] * 19) >> 8;
    S.last = d;
    return out;
  };
  const finish = () => {
    const f = S.cur;
    if (!f) return;
    S.cur = null;
    const n = f.l.length;
    if (S.prev && (S.prev.length !== n)) { S.prev = S.prev2 = null; }
    let mean = 0; for (let i = 0; i < n; i += 7) mean += f.l[i]; mean /= Math.ceil(n / 7);
    // A blank frame: the canvas shows (almost) nothing right after a frame that showed the scene.
    if (mean < 1.5 && S.means.length && S.means.at(-1) > 8) S.blanks++;
    S.means.push(mean);
    if (S.prev && S.prev2) {
      const a = S.prev2, b = S.prev, c = f.l;
      if (!S.heat || S.heat.length !== n) S.heat = new Uint16Array(n);
      let rev = 0, ch = 0;
      for (let i = 0; i < n; i++) {
        const d1 = b[i] - a[i], d2 = c[i] - b[i];
        if (d2 > THRESH || d2 < -THRESH) ch++;
        if ((d1 > THRESH && d2 < -THRESH) || (d1 < -THRESH && d2 > THRESH)) { rev++; S.heat[i]++; }
      }
      S.rev += rev; S.changed += ch; S.revMax = Math.max(S.revMax, rev / n); S.frames++;
      const m = S.means, k = m.length - 1;
      if (Math.abs(m[k - 1] - m[k - 2]) > FLASH && Math.abs(m[k - 1] - m[k]) > FLASH && Math.sign(m[k - 1] - m[k - 2]) === Math.sign(m[k - 1] - m[k])) S.flashes++;
    }
    S.prev2 = S.prev; S.prev = f.l; S.w = f.w; S.h = f.h;
  };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((ts) => {
    if (S.armed && ts !== S.ts) { finish(); S.ts = ts; S.times.push(ts); }
    cb(ts);
    if (S.armed && S.dirty && S.target) {
      S.dirty = false;
      const c = S.target;
      const key = `${c.width}x${c.height}`;
      if (S.sizes.at(-1)?.key !== key) S.sizes.push({ key, at: S.times.length });
      S.cur = { l: lum(c), w: c.width, h: c.height };
    }
  });
  window.__flkArm = (sel) => {
    const c = document.querySelector(sel);
    Object.assign(S, { target: c, armed: !!c, frames: 0, rev: 0, revMax: 0, changed: 0, flashes: 0, blanks: 0, means: [], times: [], sizes: [], heat: null, prev: null, prev2: null, cur: null, ts: -1 });
    return !!c;
  };
  window.__flkStop = () => {
    finish();
    S.armed = false;
    const n = S.w * S.h || 1, dts = S.times.slice(1).map((t, i) => t - S.times[i]).sort((a, b) => a - b);
    return {
      size: `${S.w}x${S.h}`, framesCompared: S.frames,
      reversalsPpm: Math.round((S.rev / Math.max(1, S.frames) / n) * 1e6),
      worstFrameReversalsPpm: Math.round(S.revMax * 1e6),
      changedPct: +((S.changed / Math.max(1, S.frames) / n) * 100).toFixed(3),
      flashes: S.flashes, blankFrames: S.blanks,
      bufferSizes: S.sizes.map((s) => s.key),
      meanFrameMs: dts.length ? +(dts.reduce((a, b) => a + b, 0) / dts.length).toFixed(2) : null,
      p95FrameMs: dts.length ? +dts[Math.floor(dts.length * 0.95)].toFixed(2) : null,
    };
  };
  window.__flkHeat = () => {
    if (!S.heat || !S.last) return null;
    const W = S.w, H = S.h, c = new OffscreenCanvas(W, H), g = c.getContext("2d"), img = g.createImageData(W, H);
    let max = 1; for (const v of S.heat) max = Math.max(max, v);
    for (let i = 0, j = 0; j < S.heat.length; i += 4, j++) {
      const l = (S.last[i] * 54 + S.last[i + 1] * 183 + S.last[i + 2] * 19) >> 8, h = S.heat[j] ? 0.35 + 0.65 * Math.min(1, S.heat[j] / Math.max(4, max * 0.5)) : 0;
      img.data[i] = Math.round(l * 0.45 * (1 - h) + 255 * h); img.data[i + 1] = Math.round(l * 0.45 * (1 - h) + 40 * h); img.data[i + 2] = Math.round(l * 0.45 * (1 - h) + 40 * h); img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c.convertToBlob({ type: "image/png" }).then((b) => b.arrayBuffer()).then((ab) => Array.from(new Uint8Array(ab)));
  };
};

const tb = (page, name) => page.getByRole("toolbar", { name: "3D view" }).getByRole("button", { name, exact: true }).click();
const setRange = (page, labelText, v) => page.evaluate(([t, v]) => {
  const input = [...document.querySelectorAll("label")].find((l) => l.textContent?.trim().startsWith(t))?.querySelector("input[type=range]");
  if (!input) throw new Error(`no range ${t}`);
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(input, String(v));
  input.dispatchEvent(new Event("input", { bubbles: true }));
}, [labelText, v]);
/** Slow drag across the canvas centre while frames are captured (orbit the camera by hand). */
const drag = async (page, sel, px = 60, ms = 3000) => {
  const b = await page.locator(sel).first().boundingBox();
  const x = b.x + b.width * 0.5, y = b.y + b.height * 0.55;
  await page.mouse.move(x, y); await page.mouse.down();
  const steps = Math.round(ms / 20);
  for (let i = 1; i <= steps; i++) { await page.mouse.move(x + (px * i) / steps, y + (px * 0.15 * i) / steps); await page.waitForTimeout(20); }
  await page.mouse.up();
};

const HW = ".ctk-hw-canvas canvas";
// The experiment page before and after the workstation redesign (documentation/19): the view switch and the
// dock's Play button exist only after it; the older page had one orbit view with a Play button in its scrubber.
const xpView = async (p, name) => { const r = p.locator(".xp-views").getByRole("radio", { name, exact: true }); if (await r.count()) { await r.click(); await p.waitForTimeout(1500); } };
const xpPlay = async (p) => {
  const dock = p.locator(".ctk-flagship .ct-dock").getByRole("button", { name: "Play", exact: true });
  if (await dock.count()) await dock.click(); else await p.locator(".ctk-scrub button", { hasText: "Play" }).click();
};
/** Places the replay 15 simulated minutes before the first eclipse, then plays (the entry falls inside the probe window). */
const xpBeforeEclipse = async (p) => {
  await p.locator(".ctk-flagship").getByRole("button", { name: "First eclipse", exact: true }).click();
  const r = p.locator(".ctk-flagship .ct-dock input[type=range]");
  await r.fill(String(Math.max(0, Number(await r.inputValue()) - 900)));
  await xpPlay(p);
};
const SCENES = [
  { name: "hardware-assembled-static", path: "/hardware", canvas: HW, motion: "none" },
  { name: "hardware-assembled-turntable", path: "/hardware", canvas: HW, setup: (p) => tb(p, "Turntable"), motion: "turntable" },
  { name: "hardware-exploded-turntable", path: "/hardware", canvas: HW, setup: async (p) => { await setRange(p, "Explode", 1); await tb(p, "Turntable"); }, motion: "turntable" },
  { name: "hardware-eps-mcu-cutaway-turntable", path: "/hardware#eps%3AU801", canvas: HW, setup: (p) => tb(p, "Turntable"), motion: "turntable" },
  { name: "hardware-xray-internals-turntable", path: "/hardware", canvas: HW, setup: async (p) => { await tb(p, "X-ray"); await tb(p, "Internals"); await tb(p, "Turntable"); }, motion: "turntable" },
  { name: "hardware-cinematic-turntable", path: "/hardware", canvas: HW, setup: async (p) => { await tb(p, "Cinematic"); await p.waitForTimeout(2500); await tb(p, "Turntable"); }, motion: "turntable" },
  { name: "hardware-resize-during-render", path: "/hardware", canvas: HW, motion: "resize" },
  { name: "hardware-play-orbit-power-flow", path: "/hardware", canvas: HW, setup: async (p) => { await setRange(p, "Explode", 0.6); await p.getByRole("button", { name: "Play orbit" }).click(); }, motion: "none (animation)" },
  { name: "experiment-orbit-drag", path: "/experiment/eclipse-survival", canvas: ".ctk-orbit-frame canvas", scroll: true, setup: (p) => xpView(p, "Orbit"), motion: "drag" },
  { name: "experiment-orbit-play", path: "/experiment/eclipse-survival", canvas: ".ctk-orbit-frame canvas", scroll: true, setup: async (p) => { await xpView(p, "Orbit"); await xpPlay(p); }, motion: "none (animation)" },
  { name: "experiment-craft-drag", path: "/experiment/eclipse-survival", canvas: ".xp-frame canvas", requires: ".xp-views", motion: "drag" },
  { name: "experiment-craft-eclipse-entry-play", path: "/experiment/eclipse-survival", canvas: ".xp-frame canvas", requires: ".xp-views", setup: xpBeforeEclipse, motion: "none (animation through eclipse entry)" },
  { name: "experiment-craft-resize", path: "/experiment/eclipse-survival", canvas: ".xp-frame canvas", requires: ".xp-views", motion: "resize" },
  { name: "platform-close-drag", path: "/platform", canvas: ".pf-stage canvas", motion: "drag" },
  // Battery Digital Twin (B1): the pack isolated in the twin's hardware workspace, static and orbit-dragged.
  { name: "battery-twin-static", path: "/subsystems/battery#battery", canvas: ".bt-canvas canvas", motion: "none" },
  { name: "battery-twin-drag", path: "/subsystems/battery#battery%3AB1", canvas: ".bt-canvas canvas", motion: "drag" },
  // B2 virtual laboratory bench (two to four pack instances), static, orbit-dragged and resized.
  { name: "battery-bench-2-static", path: "/subsystems/battery?ws=hardware&packs=2#battery", canvas: ".bt-canvas canvas", motion: "none" },
  { name: "battery-bench-4-static", path: "/subsystems/battery?ws=hardware&packs=4#battery", canvas: ".bt-canvas canvas", motion: "none" },
  { name: "battery-bench-4-drag", path: "/subsystems/battery?ws=hardware&packs=4#battery%3AB1%40P3", canvas: ".bt-canvas canvas", motion: "drag" },
  { name: "battery-bench-4-resize", path: "/subsystems/battery?ws=hardware&packs=4#battery", canvas: ".bt-canvas canvas", motion: "resize" },
].filter((s) => !only || s.name.includes(only));

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const results = [];
for (const sc of SCENES) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, ...(video ? { recordVideo: { dir: join(outDir, `video-${label}`), size: { width: 1440, height: 900 } } } : {}) });
  await ctx.addInitScript(init, { THRESH, FLASH });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(base + sc.path, { waitUntil: "load" });
  if (sc.requires && !(await page.locator(sc.requires).first().waitFor({ state: "attached", timeout: 20000 }).then(() => true, () => false))) {
    console.log(JSON.stringify({ scene: sc.name, skipped: `${sc.requires} not on this build` }));
    await ctx.close();
    continue;
  }
  await page.locator(sc.canvas).first().waitFor({ state: "attached", timeout: 60000 });
  if (sc.scroll) await page.locator(sc.canvas).first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(4000);
  if (sc.setup) await sc.setup(page);
  await page.waitForTimeout(2500);
  await page.evaluate((s) => window.__flkArm(s), sc.canvas);
  if (sc.motion === "drag") await drag(page, sc.canvas);
  else if (sc.motion === "resize") {
    // Window resizes (as on entering and leaving full screen): the drawing buffer is reallocated each time.
    for (const [w, h] of [[1180, 820], [1440, 900], [1280, 760], [1440, 900]]) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(700); }
  }
  else await page.waitForFunction((n) => window.__flk.frames >= n, FRAMES, { timeout: 60000, polling: 200 }).catch(() => {});
  const r = await page.evaluate(() => window.__flkStop());
  const heat = await page.evaluate(() => window.__flkHeat());
  const heatFile = `${label}-${sc.name}-heat.png`;
  if (heat) writeFileSync(join(outDir, heatFile), Buffer.from(heat));
  const row = { scene: sc.name, motion: sc.motion, ...r, heatMap: heat ? heatFile : null, consoleErrors: errors.length };
  results.push(row);
  console.log(JSON.stringify(row));
  await ctx.close();
}
await browser.close();
writeFileSync(join(outDir, `${label}-flicker.json`), JSON.stringify({ base, label, date: new Date().toISOString(), viewport: "1440x900 @1x", thresholds: { reversal: THRESH, flash: FLASH }, results }, null, 2));
