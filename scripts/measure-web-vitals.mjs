// Lab measurement of Core Web Vitals (LCP, CLS, INP from one scripted interaction) plus FCP,
// total blocking time and transfer sizes, in Playwright Chromium with Lighthouse-like profiles:
//   mobile:  412 x 823 at DPR 2.625, "Slow 4G" (150 ms RTT, 1.6 Mbit/s down, 750 kbit/s up), 4x CPU slowdown
//   desktop: 1350 x 940 at DPR 1, 40 ms RTT, 10 Mbit/s, no CPU slowdown
// These are LAB numbers from one machine, not field data (Chrome UX Report); report them as such.
//
// Usage: node scripts/measure-web-vitals.mjs <baseUrl> <out.json> [--runs=3] [--paths=/,/docs]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const args = process.argv.slice(2);
const base = (args.find((a) => !a.startsWith("--")) ?? "http://localhost:4180").replace(/\/$/, "");
const out = args.filter((a) => !a.startsWith("--"))[1] ?? "web-vitals.json";
const runs = Number(args.find((a) => a.startsWith("--runs="))?.slice(7) ?? 3);
const pathArg = args.find((a) => a.startsWith("--paths="))?.slice(8);

// One interaction per page: a real control where one exists, otherwise a tap on body text.
const DEFAULT_PAGES = [
  { path: "/", interact: { mobile: ".lp-menu-btn", desktop: ".lp-lede" } },
  { path: "/platform", interact: { mobile: "label:has-text('X-ray') input", desktop: "label:has-text('X-ray') input" } },
  { path: "/keynote", interact: { mobile: "body", desktop: "body" }, key: "ArrowRight" },
  { path: "/research", interact: { mobile: "h1", desktop: "h1" } },
  { path: "/research/orientation-energy-autonomy", interact: { mobile: "h1", desktop: "h1" } },
  { path: "/experiment/eclipse-survival", interact: { mobile: "h1", desktop: "h1" } },
];
const pages = pathArg ? pathArg.split(",").map((p) => DEFAULT_PAGES.find((d) => d.path === p) ?? { path: p, interact: { mobile: "h1", desktop: "h1" } }) : DEFAULT_PAGES;

const PROFILES = {
  mobile: {
    context: { viewport: { width: 412, height: 823 }, deviceScaleFactor: 2.625, isMobile: true, hasTouch: true,
      userAgent: "Mozilla/5.0 (Linux; Android 11; moto g power (2022)) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/151.0.0.0 Mobile Safari/537.36" },
    network: { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 },
    cpu: 4,
  },
  desktop: {
    context: { viewport: { width: 1350, height: 940 }, deviceScaleFactor: 1 },
    network: { offline: false, latency: 40, downloadThroughput: (10 * 1024 * 1024) / 8, uploadThroughput: (10 * 1024 * 1024) / 8 },
    cpu: 1,
  },
};

// Installed before any page script: collects LCP, layout shifts (session windows), paint, long tasks and event timing.
const observe = () => {
  const w = window;
  w.__cwv = { lcp: null, lcpEl: null, shifts: [], fcp: null, longTasks: [], events: [] };
  const po = (type, cb, opts = {}) => { try { new PerformanceObserver((l) => l.getEntries().forEach(cb)).observe({ type, buffered: true, ...opts }); } catch { /* unsupported */ } };
  po("largest-contentful-paint", (e) => {
    w.__cwv.lcp = e.startTime;
    const el = e.element;
    w.__cwv.lcpEl = el ? `${el.tagName.toLowerCase()}${el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/).join(".") : ""}${e.url ? " " + e.url.replace(location.origin, "") : ""}` : (e.url || null);
  });
  po("layout-shift", (e) => { if (!e.hadRecentInput) w.__cwv.shifts.push({ t: e.startTime, v: e.value }); });
  po("paint", (e) => { if (e.name === "first-contentful-paint") w.__cwv.fcp = e.startTime; });
  po("longtask", (e) => w.__cwv.longTasks.push({ t: e.startTime, d: e.duration }));
  po("event", (e) => { if (e.interactionId) w.__cwv.events.push({ name: e.name, d: e.duration, id: e.interactionId }); }, { durationThreshold: 16 });
  po("first-input", (e) => w.__cwv.events.push({ name: e.name, d: e.duration, id: e.interactionId || -1 }));
};

function cls(shifts) {
  // Largest session window: gaps < 1 s, windows ≤ 5 s.
  let best = 0, cur = 0, start = -1, last = -1;
  for (const s of shifts) {
    if (start < 0 || s.t - last > 1000 || s.t - start > 5000) { cur = 0; start = s.t; }
    cur += s.v; last = s.t; best = Math.max(best, cur);
  }
  return best;
}
const median = (xs) => { const a = xs.filter((x) => x != null).sort((p, q) => p - q); return a.length ? a[Math.floor((a.length - 1) / 2)] : null; };

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const results = [];
for (const [profileName, profile] of Object.entries(PROFILES)) {
  for (const pg of pages) {
    const samples = [];
    for (let i = 0; i < runs; i++) {
      const ctx = await browser.newContext(profile.context);
      await ctx.addInitScript(observe);
      const page = await ctx.newPage();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
      await cdp.send("Network.emulateNetworkConditions", profile.network);
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: profile.cpu });
      const errors = [];
      page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
      const res = await page.goto(base + pg.path, { waitUntil: "load", timeout: 180000 });
      await page.waitForTimeout(5000); // late LCP candidates (3D hero, lazy chunks) and long tasks
      // The interaction: INP is the slowest interaction's event-to-next-paint duration.
      try {
        if (pg.key) await page.keyboard.press(pg.key);
        else await page.locator(pg.interact[profileName]).first().click({ timeout: 10000, force: true, noWaitAfter: true });
      } catch (e) { errors.push(`interaction: ${String(e).slice(0, 120)}`); }
      await page.waitForTimeout(1500);
      const m = await page.evaluate(() => {
        const c = window.__cwv;
        const res = performance.getEntriesByType("resource");
        const nav = performance.getEntriesByType("navigation")[0];
        const by = (re) => res.filter((r) => re.test(r.name) || re.test(r.initiatorType)).reduce((a, r) => a + (r.transferSize || 0), 0);
        const perId = {};
        for (const e of c.events) perId[e.id] = Math.max(perId[e.id] ?? 0, e.d);
        return {
          lcp: c.lcp, lcpEl: c.lcpEl, fcp: c.fcp, shifts: c.shifts, longTasks: c.longTasks,
          inp: Object.values(perId).length ? Math.max(...Object.values(perId)) : null,
          ttfb: nav ? nav.responseStart : null,
          bytes: { html: nav ? nav.transferSize : 0, js: by(/\.js(\?|$)/), css: by(/\.css(\?|$)/), img: by(/\.(webp|png|jpe?g|svg|avif)(\?|$)/), font: by(/\.(woff2?|ttf)(\?|$)/), media: by(/\.(mp4|webm)(\?|$)/), total: res.reduce((a, r) => a + (r.transferSize || 0), 0) + (nav ? nav.transferSize : 0) },
          requests: res.length + 1,
        };
      });
      const fcp = m.fcp ?? 0;
      const tbt = m.longTasks.filter((t) => t.t + t.d > fcp).reduce((a, t) => a + Math.max(0, t.d - 50), 0);
      samples.push({ status: res?.status(), lcp: m.lcp, lcpEl: m.lcpEl, fcp: m.fcp, cls: cls(m.shifts), inp: m.inp, tbt, ttfb: m.ttfb, bytes: m.bytes, requests: m.requests, errors });
      await ctx.close();
    }
    const r = {
      profile: profileName, path: pg.path, status: samples[0]?.status,
      lcpMs: median(samples.map((s) => s.lcp)), fcpMs: median(samples.map((s) => s.fcp)), cls: median(samples.map((s) => s.cls)),
      inpMs: median(samples.map((s) => s.inp)), tbtMs: median(samples.map((s) => s.tbt)), ttfbMs: median(samples.map((s) => s.ttfb)),
      lcpElement: samples.at(-1)?.lcpEl, transferKB: Object.fromEntries(Object.entries(samples.at(-1)?.bytes ?? {}).map(([k, v]) => [k, Math.round(v / 102.4) / 10])),
      requests: samples.at(-1)?.requests, runs: samples.length, errors: [...new Set(samples.flatMap((s) => s.errors))],
    };
    results.push(r);
    const f = (x, d = 0) => (x == null ? "—" : x.toFixed(d));
    console.log(`${profileName.padEnd(7)} ${pg.path.padEnd(38)} LCP ${f(r.lcpMs).padStart(6)} ms  FCP ${f(r.fcpMs).padStart(6)}  CLS ${f(r.cls, 3)}  INP ${f(r.inpMs).padStart(4)}  TBT ${f(r.tbtMs).padStart(5)}  ${String(r.transferKB.total).padStart(7)} KB  ${r.lcpElement ?? ""}`);
  }
}
await browser.close();
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ run: new Date().toISOString(), base, runs, browser: "Playwright Chromium", note: "Lab measurement; not field (CrUX) data.", profiles: PROFILES, results }, null, 1) + "\n");
console.log(`wrote ${out}`);
