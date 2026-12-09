// Rendering performance: frame time, frame rate, WebGL draw calls and triangles per
// frame, and JS heap, measured in Chromium with the Mac's GPU (ANGLE Metal).
// Usage: node scripts/measure-performance.mjs http://localhost:4173 [outFile]   (npm run preview)
// The page's canvas count is reported; with several canvases the GPU stats cover all of them.
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const base = process.argv[2] ?? "http://localhost:4173";
const outFile = process.argv[3] ?? "artifacts/performance.json";
const ONLY = process.env.ONLY;
const radio = (group, name) => (page) => page.getByRole("radiogroup", { name: group }).getByRole("radio", { name, exact: true }).click();
const SCENES_ALL = [
  { name: "Lab view, assembled (/platform)", path: "/platform", dpr: 1 },
  { name: "Lab view, orbit stage", path: "/platform", dpr: 1, setup: radio("Stage", "Orbit") },
  { name: "Lab view, normals + thermal", path: "/platform", dpr: 1, setup: async (page) => { await page.evaluate(() => document.querySelector(".pf-model")?.setAttribute("open", "")); for (const t of ["Face normals", "Thermal view"]) await page.locator("label", { hasText: t }).locator("input").first().check(); } },
  { name: "Hardware Explorer, assembled (/hardware)", path: "/hardware", dpr: 1 },
  { name: "Battery Digital Twin, hardware workspace (pack only)", path: "/subsystems/battery#battery", dpr: 1 },
  // B2 virtual laboratory bench: P1 rendered once, P2–P4 clones sharing its geometry and materials.
  { name: "Battery bench, 2 packs", path: "/subsystems/battery?ws=hardware&packs=2#battery", dpr: 1 },
  { name: "Battery bench, 3 packs", path: "/subsystems/battery?ws=hardware&packs=3#battery", dpr: 1 },
  { name: "Battery bench, 4 packs", path: "/subsystems/battery?ws=hardware&packs=4#battery", dpr: 1 },
  { name: "Battery bench, 4 packs, DPR 2", path: "/subsystems/battery?ws=hardware&packs=4#battery", dpr: 2 },
  { name: "Hardware Explorer, EPS MCU selected (exploded + cutaway)", path: "/hardware#eps%3AU801", dpr: 1 },
  { name: "Hardware Explorer, x-ray + internals + power flow", path: "/hardware", dpr: 1, setup: async (page) => { for (const t of ["X-ray", "Internals"]) await page.getByRole("toolbar", { name: "3D view" }).getByRole("button", { name: t, exact: true }).click(); } },
  { name: "Keynote slide 1 orbit opening", path: "/keynote#1", dpr: 1 },
  { name: "Keynote slide 1 close-up (true-scale Earth)", path: "/keynote#1.2", dpr: 1 },
  { name: "Keynote slide 1 close-up, DPR 2", path: "/keynote#1.2", dpr: 2 },
  { name: "Keynote slide 2 simulator state (animated)", path: "/keynote#2.2", dpr: 1 },
  { name: "Keynote slide 2 emulator state (x-ray)", path: "/keynote#2.3", dpr: 1 },
  { name: "Keynote slide 4 exploded + power flow", path: "/keynote#4.3", dpr: 1 },
  { name: "Keynote slide 5 assembly", path: "/keynote#5.2", dpr: 1 },
  { name: "Lesson (3D + charts)", path: "/research/orientation-energy-autonomy", dpr: 1 },
  // The experiment page before and after its workstation redesign (documentation/19): the view switch and the dock's
  // Play button exist only after it; before, the orbit view sat below the results with Play in its scrubber.
  { name: "Experiment (orbit view + charts)", path: "/experiment/eclipse-survival", dpr: 1, setup: async (page) => { await xpView(page, "Orbit"); await page.locator(".ctk-orbit-frame canvas").scrollIntoViewIfNeeded(); } },
  { name: "Experiment, replay playing (default view)", path: "/experiment/eclipse-survival", dpr: 1, setup: async (page) => { await page.locator(".ctk-orbit-frame canvas").scrollIntoViewIfNeeded(); await xpPlay(page); } },
  { name: "Experiment, spacecraft view (first screen)", path: "/experiment/eclipse-survival", dpr: 1, requires: ".xp-views" },
  { name: "Experiment, spacecraft view, DPR 2", path: "/experiment/eclipse-survival", dpr: 2, requires: ".xp-views" },
  { name: "Experiment, spacecraft view playing, DPR 2", path: "/experiment/eclipse-survival", dpr: 2, requires: ".xp-views", setup: (page) => xpPlay(page) },
];
async function xpView(page, name) { const r = page.locator(".xp-views").getByRole("radio", { name, exact: true }); if (await r.count()) await r.click(); }
async function xpPlay(page) {
  const dock = page.locator(".ctk-flagship .ct-dock").getByRole("button", { name: "Play", exact: true });
  if (await dock.count()) await dock.click(); else await page.locator(".ctk-scrub button", { hasText: "Play" }).click();
}
const SCENES = ONLY ? SCENES_ALL.filter((s) => s.name.includes(ONLY)) : SCENES_ALL;
const init = () => {
  const stats = { calls: 0, tris: 0 };
  window.__gl = stats;
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    const p = C.prototype;
    for (const fn of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
      const orig = p[fn];
      if (!orig) continue;
      p[fn] = function (mode, a, b, c, d) {
        stats.calls++;
        const count = fn.startsWith("drawArrays") ? b : a;
        const inst = fn.endsWith("Instanced") ? (fn === "drawArraysInstanced" ? c : d) : 1;
        if (mode === 4) stats.tris += (count / 3) * (inst || 1);
        return orig.apply(this, arguments);
      };
    }
  }
};
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const results = [];
for (const sc of SCENES) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: sc.dpr });
  await ctx.addInitScript(init);
  const page = await ctx.newPage();
  await page.goto(base + sc.path, { waitUntil: "load" });
  await page.waitForTimeout(Number(process.env.WARMUP_MS ?? 5000));
  if (sc.requires && !(await page.locator(sc.requires).count())) { console.log(`${sc.name.padEnd(42)} skipped: ${sc.requires} not on this build`); await ctx.close(); continue; }
  if (sc.setup) { await sc.setup(page); await page.waitForTimeout(2500); }
  const r = await page.evaluate(async () => {
    const gl = document.querySelector("canvas")?.getContext("webgl2");
    const renderer = gl ? (() => { const d = gl.getExtension("WEBGL_debug_renderer_info"); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); })() : null;
    const s = window.__gl; s.calls = 0; s.tris = 0;
    const times = [];
    let last = performance.now();
    const t0 = last;
    await new Promise((res) => { const f = (now) => { times.push(now - last); last = now; if (now - t0 < 6000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    const frames = times.length;
    const sorted = [...times].sort((a, b) => a - b);
    return {
      renderer, frames, seconds: (last - t0) / 1000, fps: frames / ((last - t0) / 1000),
      meanFrameMs: times.reduce((a, b) => a + b, 0) / frames, p95FrameMs: sorted[Math.floor(0.95 * frames)],
      drawCallsPerFrame: s.calls / frames, trianglesPerFrame: Math.round(s.tris / frames),
      jsHeapMB: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null,
      effectiveDpr: (() => { const c = document.querySelector("canvas"); return c ? c.width / c.clientWidth : null; })(),
      canvases: document.querySelectorAll("canvas").length,
    };
  });
  results.push({ scene: sc.name, path: sc.path, viewport: "1440x900", deviceScaleFactor: sc.dpr, ...r });
  console.log(`${sc.name.padEnd(42)} ${r.fps.toFixed(1)} fps  mean ${r.meanFrameMs.toFixed(2)} ms  p95 ${r.p95FrameMs.toFixed(2)} ms  draws ${r.drawCallsPerFrame.toFixed(0)}  tris ${r.trianglesPerFrame}  heap ${r.jsHeapMB?.toFixed(0)} MB  dpr ${r.effectiveDpr?.toFixed(2)}`);
  await ctx.close();
}
const version = browser.version();
await browser.close();
writeFileSync(outFile, JSON.stringify({ browser: `Chromium ${version} (Playwright, headless, ANGLE Metal)`, results }, null, 1));
console.log("browser", version);
