// Keynote controls on phones, tablets and desktop (B0.1, PF-03 and PF-05): the site menu, the presentation
// toolbar (Autoplay, Captions, Overview, More, full screen), the slide navigation and the floating WhatsApp
// button must each keep their own touch target. For every profile:
//   · every control is present and inside the viewport (toolbar items may sit in its horizontal scroll area);
//   · no two controls overlap;
//   · each control is the topmost element at its centre (a tap reaches it);
//   · the menu opens, Captions toggles, Overview opens and More opens when tapped or clicked.
// Usage: node scripts/check-keynote-layout.mjs [baseUrl=http://127.0.0.1:4180] [--webkit=<path>] [--chromium=<path>]
// Exit code 1 when a check fails. Playwright engines with device emulation, not physical devices.
import { chromium, devices, webkit } from "playwright";

const args = process.argv.slice(2);
const opt = (name) => args.find((a) => a.startsWith(`--${name}=`))?.slice(name.length + 3);
const base = (args.find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:4180").replace(/\/$/, "");
const strip = ({ defaultBrowserType, ...d }) => d;
const PROFILES = [
  ["iPhone SE", "webkit"], ["iPhone 15", "webkit"], ["iPhone 15 landscape", "webkit"],
  ["iPad Pro 11", "webkit"], ["iPad Pro 11 landscape", "webkit"],
  ["Galaxy S9+", "chromium"], ["Pixel 7", "chromium"], ["Pixel 7 landscape", "chromium"],
  ["Galaxy Tab S4", "chromium"], ["Galaxy Tab S4 landscape", "chromium"],
  ["Desktop 1440", "chromium", { viewport: { width: 1440, height: 900 } }],
  ["Desktop 1440 (WebKit)", "webkit", { viewport: { width: 1440, height: 900 } }],
];
const CONTROLS = [
  ["site menu", ".ct-nav-menu > summary"],
  ["Autoplay", ".ctk-tools > button:nth-of-type(1)"],
  ["Captions", ".ctk-tools > button:nth-of-type(2)"],
  ["Overview", ".ctk-tools > button:nth-of-type(3)"],
  ["More", ".ctk-tools .ctk-more > button"],
  ["full screen", ".ctk-tools > button[aria-label=\"Full screen\"]"],
  ["previous slide", ".ctk-nav > button:first-of-type"],
  ["next slide", ".ctk-nav > button:last-of-type"],
  ["WhatsApp", ".ct-wa-fab"],
];

const launchers = { webkit, chromium };
// Chromium renders WebGL with the GPU, as in e2e.mjs: headless Chromium's default software renderer drew the
// Keynote at about 3 fps, so a tap could take longer than the 4 s timeout on a busy machine (B2 report §13).
const GPU_ARGS = ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"];
const browsers = {};
let failures = 0;
for (const [name, engine, custom] of PROFILES) {
  browsers[engine] ??= await launchers[engine].launch({ ...(opt(engine) ? { executablePath: opt(engine) } : {}), ...(engine === "chromium" ? { args: GPU_ARGS } : {}) });
  const ctx = await browsers[engine].newContext(custom ?? strip(devices[name]));
  const page = await ctx.newPage();
  const problems = [];
  await page.goto(`${base}/keynote#1`, { waitUntil: "load" });
  await page.waitForSelector(".ctk-slide[data-ready]", { timeout: 60000 });
  await page.waitForTimeout(800);
  // The presentation chrome hides after idle; a pointer move wakes it (as a reader's first touch does).
  await page.mouse.move(5, 5);
  await page.waitForTimeout(300);
  const layout = await page.evaluate((controls) => {
    // Overlaps are measured at one scroll position of the toolbar (it scrolls sideways on narrow screens);
    // a toolbar item only counts against other controls where it is visible inside the toolbar.
    const tools = document.querySelector(".ctk-tools");
    if (tools) tools.scrollLeft = 0;
    const tv = tools?.getBoundingClientRect();
    const box = (r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
    const out = {};
    for (const [label, sel] of controls) {
      const el = document.querySelector(sel);
      if (!el) { out[label] = null; continue; }
      const r = box(el.getBoundingClientRect());
      const inTools = !!tools && tools.contains(el);
      const vis = inTools ? { l: Math.max(r.l, tv.left), t: Math.max(r.t, tv.top), r: Math.min(r.r, tv.right), b: Math.min(r.b, tv.bottom) } : r;
      out[label] = { ...r, inTools, vis };
    }
    // Reachability: scroll each control into view (as a reader would) and hit-test its centre.
    for (const [label, sel] of controls) {
      const el = document.querySelector(sel);
      if (!el) continue;
      el.scrollIntoView({ block: "nearest", inline: "nearest" });
      const r = el.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      Object.assign(out[label], { hit: !!top && (top === el || el.contains(top)), hitBy: top ? `${top.tagName.toLowerCase()}.${String(top.className).split(" ")[0]}` : null,
        reach: { l: r.left, t: r.top, r: r.right, b: r.bottom } });
    }
    if (tools) tools.scrollLeft = 0;
    return { vw: innerWidth, vh: innerHeight, out };
  }, CONTROLS);
  const boxes = Object.entries(layout.out);
  for (const [label, b] of boxes) {
    if (!b) { problems.push(`${label}: missing`); continue; }
    const q = b.reach;
    if (q.l < -0.5 || q.t < -0.5 || q.r > layout.vw + 0.5 || q.b > layout.vh + 0.5) problems.push(`${label}: outside the viewport`);
    if (!b.hit) problems.push(`${label}: covered by ${b.hitBy}`);
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const [la, a] = boxes[i], [lb, c] = boxes[j];
    if (!a || !c) continue;
    const A = a.inTools && c.inTools ? a : a.vis, C = a.inTools && c.inTools ? c : c.vis;
    const w = Math.min(A.r, C.r) - Math.max(A.l, C.l), h = Math.min(A.b, C.b) - Math.max(A.t, C.t);
    if (w > 0.5 && h > 0.5) problems.push(`${la} overlaps ${lb} (${w.toFixed(0)} × ${h.toFixed(0)} px)`);
  }
  // Interactions: tap on touch profiles, click on desktop.
  const touch = !!(custom ?? strip(devices[name])).hasTouch;
  const act = (sel) => (touch ? page.locator(sel).first().tap({ timeout: 4000 }) : page.locator(sel).first().click({ timeout: 4000 }));
  const tryAct = async (label, sel, verify) => {
    try { await page.mouse.move(5, 5); await act(sel); await page.waitForTimeout(250); if (!(await verify())) problems.push(`${label}: no effect`); }
    catch (e) { problems.push(`${label}: ${String(e.message).split("\n").find((l) => /intercept|outside|not visible/.test(l))?.trim() ?? String(e.message).split("\n")[0]}`); }
  };
  await tryAct("site menu tap", ".ct-nav-menu > summary", () => page.locator(".ct-nav-sheet").first().isVisible());
  await page.keyboard.press("Escape");
  await tryAct("Captions tap", ".ctk-tools > button:nth-of-type(2)", async () => (await page.locator(".ctk-tools > button:nth-of-type(2)").getAttribute("aria-pressed")) === "true");
  await tryAct("Overview tap", ".ctk-tools > button:nth-of-type(3)", async () => (await page.locator("[role=dialog]").count()) > 0);
  await page.keyboard.press("Escape");
  await tryAct("More tap", ".ctk-tools .ctk-more > button", async () => (await page.locator("#ctk-more-menu").count()) > 0);
  failures += problems.length;
  console.log(`${problems.length ? "✗" : "✓"} ${name} [${engine}] ${layout.vw}×${layout.vh}${problems.length ? `\n    ${problems.join("\n    ")}` : ""}`);
  await ctx.close();
}
for (const b of Object.values(browsers)) await b.close();
process.exit(failures ? 1 : 0);
