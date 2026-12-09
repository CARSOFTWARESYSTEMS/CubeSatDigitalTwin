// GPU resource cleanup of the Battery Digital Twin's virtual laboratory bench (B2).
//
// Counts live WebGL objects (buffers, textures, programs, vertex arrays, framebuffers) and WebGL contexts by
// instrumenting their create/delete calls, then drives the twin's own controls: the pack count is cycled
// 1 → 2 → 3 → 4 → 1 and the workspace Hardware → Operate → Hardware, several times. A leak shows as live counts
// that keep growing cycle after cycle; correct cleanup returns them to the same plateau. The JS heap is read after
// a forced garbage collection (Chromium started with --expose-gc).
//
// Usage: node scripts/measure-battery-bench.mjs <base-url> [outFile] [cycles]
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const base = process.argv[2] ?? "http://127.0.0.1:4173";
const outFile = process.argv[3] ?? "artifacts/battery-bench-cleanup.json";
const CYCLES = Number(process.argv[4] ?? 5);

const init = () => {
  // Objects are counted per context: a lost (released) context frees all of its objects at once, so its counts drop out.
  const KEYS = ["buffer", "texture", "program", "vertexArray", "framebuffer", "renderbuffer"];
  const per = new Map(), stats = { contexts: 0, contextsLost: 0 };
  const of = (gl) => { let c = per.get(gl); if (!c) { c = Object.fromEntries(KEYS.map((k) => [k, 0])); per.set(gl, c); } return c; };
  window.__glLive = () => {
    const sum = Object.fromEntries(KEYS.map((k) => [k, 0]));
    for (const [gl, c] of per) if (!gl.isContextLost()) for (const k of KEYS) sum[k] += c[k];
    return { ...sum, contexts: stats.contexts, contextsLost: stats.contextsLost, contextsLive: [...per.keys()].filter((gl) => !gl.isContextLost()).length };
  };
  const pairs = [["createBuffer", "deleteBuffer", "buffer"], ["createTexture", "deleteTexture", "texture"], ["createProgram", "deleteProgram", "program"],
    ["createVertexArray", "deleteVertexArray", "vertexArray"], ["createFramebuffer", "deleteFramebuffer", "framebuffer"], ["createRenderbuffer", "deleteRenderbuffer", "renderbuffer"]];
  for (const C of [window.WebGL2RenderingContext, window.WebGLRenderingContext]) {
    if (!C) continue;
    for (const [mk, rm, key] of pairs) {
      const c = C.prototype[mk], d = C.prototype[rm];
      if (c) C.prototype[mk] = function () { const o = c.apply(this, arguments); if (o) of(this)[key]++; return o; };
      if (d) C.prototype[rm] = function (o) { if (o) of(this)[key]--; return d.apply(this, arguments); };
    }
  }
  const gc = HTMLCanvasElement.prototype.getContext;
  const seen = new WeakSet();
  HTMLCanvasElement.prototype.getContext = function (type) {
    const ctx = gc.apply(this, arguments);
    if (ctx && /webgl/.test(String(type)) && !seen.has(ctx)) {
      seen.add(ctx); stats.contexts++; of(ctx);
      this.addEventListener("webglcontextlost", () => { stats.contextsLost++; });
    }
    return ctx;
  };
};

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", "--js-flags=--expose-gc", "--enable-precise-memory-info"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await ctx.addInitScript(init);
const page = await ctx.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });

const snap = async (label) => {
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    if (typeof window.gc === "function") window.gc();
    return { ...window.__glLive(), canvases: document.querySelectorAll("canvas").length, jsHeapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null };
  });
  return { at: label, ...r };
};
const packs = (n) => page.getByRole("radiogroup", { name: "Battery packs" }).getByRole("radio", { name: n === 1 ? "1 pack" : `${n} packs in parallel`, exact: true }).click();
const ws = (name) => page.getByRole("radiogroup", { name: "Workspace" }).getByRole("radio", { name: `${name} workspace`, exact: true }).click();

await page.goto(`${base}/subsystems/battery?ws=hardware#battery`, { waitUntil: "load" });
await page.locator(".bt-canvas canvas").first().waitFor({ state: "attached", timeout: 60000 });
await page.waitForTimeout(4000);
const rows = [await snap("start · 1 pack")];
for (let c = 1; c <= CYCLES; c++) {
  for (const n of [2, 3, 4]) { await packs(n); rows.push(await snap(`cycle ${c} · ${n} packs`)); }
  await ws("Operate"); rows.push(await snap(`cycle ${c} · Operate (no canvas)`));
  await ws("Hardware"); await page.waitForTimeout(1500);
  await packs(1); rows.push(await snap(`cycle ${c} · 1 pack`));
}
for (const r of rows) console.log(`${r.at.padEnd(30)} buffers ${String(r.buffer).padStart(5)}  textures ${String(r.texture).padStart(4)}  programs ${String(r.program).padStart(3)}  VAOs ${String(r.vertexArray).padStart(4)}  contexts live ${r.contextsLive} (created ${r.contexts}, released ${r.contextsLost})  canvases ${r.canvases}  heap ${r.jsHeapMB} MB`);
const ofKind = (k) => rows.filter((r) => r.at.startsWith("cycle") && r.at.endsWith(` · ${k}`));
const growth = (k, key) => { const s = ofKind(k); return s.length > 1 ? s.at(-1)[key] - s[0][key] : 0; };
const summary = Object.fromEntries(["2 packs", "3 packs", "4 packs", "Operate (no canvas)", "1 pack"].map((k) => [k, Object.fromEntries(["buffer", "texture", "program", "vertexArray", "jsHeapMB"].map((key) => [key, +growth(k, key).toFixed(1)]))]));
console.log("growth from cycle 1 to cycle", CYCLES, JSON.stringify(summary));
console.log("console errors", errors.length);
const version = browser.version();
await browser.close();
writeFileSync(outFile, JSON.stringify({ browser: `Chromium ${version} (Playwright, headless, ANGLE Metal, --expose-gc, precise memory info)`, base, cycles: CYCLES, rows, growthFromCycle1: summary, consoleErrors: errors }, null, 1));
