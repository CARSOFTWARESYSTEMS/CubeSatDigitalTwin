// Navigation regression tests (Phase 1, documentation/PREMIUM-NAVIGATION-RCA.md).
// For every page and every product destination, at laptop, desktop and phone sizes:
//   · the shared navigation exists and marks the current page;
//   · each destination link is the topmost element at its centre (no overlay intercepts it) and
//     its target is at least 40 × 40 CSS px on desktop (WCAG 2.2 asks for 24 × 24);
//   · mouse click, keyboard (Tab to the link, Enter) and touch (phone) navigate to the destination;
//   · ⌘/Ctrl-click opens a new tab; Back and Forward work; direct URLs render the right page;
//   · inside a full-screen stage a compact navigation is present and navigates.
// Usage: node scripts/e2e-nav.mjs [baseUrl] [--quick]
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const base = (args.find((a) => !a.startsWith("--")) ?? "http://localhost:4173").replace(/\/$/, "");
const quick = args.includes("--quick");
const PAGES = ["/", "/platform", "/hardware", "/research", "/research/orientation-energy-autonomy", "/experiment/eclipse-survival", "/keynote", "/quantum", "/docs", "/contact"];
const DEST = { Platform: "/platform", Hardware: "/hardware", Research: "/research", Experiments: "/experiment/eclipse-survival", Keynote: "/keynote", "Quantum Lab": "/quantum", Docs: "/docs", "Contact Us": "/contact" };
const DESKTOP = quick ? [[1280, 800]] : [[1280, 800], [1366, 768], [1440, 900], [1920, 1080]];
const results = [];
const check = (name, pass, detail = {}) => { results.push({ name, pass: !!pass, ...detail }); if (!pass) console.log(`FAIL  ${name}  ${JSON.stringify(detail).slice(0, 260)}`); };
const norm = (u) => new URL(u).pathname.replace(/\/+$/, "") || "/";
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });

async function ready(page) {
  await page.waitForSelector("[data-nav='site']", { timeout: 30000 });
  await page.mouse.move(200, 300); // the Keynote hides its chrome when idle; any movement shows it
  await page.waitForTimeout(400);
}
/**
 * Call before clicking a link; await the result after. The links are plain <a href>, so a link to the current page
 * reloads it: the URL already matches, and waiting for it would let the next goto collide with that reload
 * ("interrupted by another navigation"). For that link, wait for the reload's load event instead.
 */
function arrival(page, from, href) {
  if (href !== from) return () => page.waitForURL((u) => norm(u.href) === href, { timeout: 8000 }).then(() => true, () => false);
  const reloaded = page.waitForEvent("load", { timeout: 8000 }).then(() => norm(page.url()) === href, () => false);
  return () => reloaded;
}
/** The visible link for a destination: the pill on wide windows, otherwise via the menu. */
async function linkFor(page, href) {
  const nav = page.locator("[data-nav='site']").last();
  const pill = nav.locator(`.ct-nav-pill a[href="${href}"]`);
  if (await pill.isVisible().catch(() => false)) return pill;
  const summary = nav.locator(".ct-nav-menu > summary");
  if (await summary.isVisible().catch(() => false)) {
    const open = await nav.locator(".ct-nav-menu").evaluate((d) => d.open);
    if (!open) await summary.click();
    const item = nav.locator(`.ct-nav-sheet a[href="${href}"]`);
    await item.waitFor({ state: "visible", timeout: 3000 });
    return item;
  }
  return null;
}

for (const [w, h] of DESKTOP) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  const page = await ctx.newPage();
  for (const from of PAGES) {
    for (const [label, href] of Object.entries(DEST)) {
      const tag = `${w}x${h} ${from} → ${label}`;
      await page.goto(base + from, { waitUntil: "domcontentloaded" });
      await ready(page);
      const current = await page.locator("[data-nav='site'] [aria-current='page']").first().getAttribute("href").catch(() => null);
      if (label === "Platform") check(`${w}x${h} ${from}: current page marked`, from === "/" || current !== null, { current });
      const link = await linkFor(page, href);
      if (!link) { check(`${tag}: link present`, false); continue; }
      const box = await link.boundingBox();
      const hit = await link.evaluate((a) => { const r = a.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!e && (e === a || a.contains(e)); });
      check(`${tag}: topmost at its centre`, hit);
      check(`${tag}: target ≥ 40 px`, box && box.height >= 40 && box.width >= 40, { box });
      const arrived = arrival(page, from, href);
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      const ok = await arrived();
      check(`${tag}: mouse click navigates`, ok, { at: norm(page.url()) });
    }
  }
  // Keyboard: Tab through the page from the top until the destination is focused, then Enter.
  for (const from of quick ? ["/platform", "/keynote"] : PAGES) {
    for (const [label, href] of Object.entries(DEST)) {
      if (href === from) continue;
      await page.goto(base + from, { waitUntil: "domcontentloaded" });
      await ready(page);
      let reached = false;
      for (let i = 0; i < 30 && !reached; i++) { await page.keyboard.press("Tab"); reached = await page.evaluate((h) => document.activeElement?.getAttribute("href") === h && !!document.activeElement.closest(".ct-nav-pill"), href); }
      if (!reached) {
        // Narrow windows: the destinations are in the menu. Focus the menu, open it with Enter, then Tab.
        await page.goto(base + from, { waitUntil: "domcontentloaded" }); await ready(page);
        for (let i = 0; i < 30; i++) { await page.keyboard.press("Tab"); if (await page.evaluate(() => document.activeElement?.tagName === "SUMMARY")) break; }
        await page.keyboard.press("Enter");
        for (let i = 0; i < 12 && !reached; i++) { await page.keyboard.press("Tab"); reached = await page.evaluate((h) => document.activeElement?.getAttribute("href") === h, href); }
      }
      check(`${w}x${h} ${from} → ${label}: reachable with Tab`, reached);
      if (!reached) continue;
      const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
      check(`${w}x${h} ${from} → ${label}: visible focus`, outline !== "none", { outline });
      await page.keyboard.press("Enter");
      check(`${w}x${h} ${from} → ${label}: Enter navigates`, await page.waitForURL((u) => norm(u.href) === href, { timeout: 8000 }).then(() => true, () => false));
    }
    if (quick) continue;
  }
  await ctx.close();
}

// New tab, back/forward, direct URLs (one desktop size).
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  await page.goto(base + "/platform", { waitUntil: "domcontentloaded" }); await ready(page);
  const mod = process.platform === "darwin" ? "Meta" : "Control";
  const [popup] = await Promise.all([ctx.waitForEvent("page", { timeout: 8000 }).catch(() => null), page.locator(`.ct-nav-pill a[href="${DEST.Keynote}"]`).click({ modifiers: [mod] })]);
  check("⌘/Ctrl-click opens a new tab", !!popup && (await popup.waitForURL((u) => norm(u.href) === DEST.Keynote, { timeout: 8000 }).then(() => true, () => false)));
  check("⌘/Ctrl-click keeps the current tab", norm(page.url()) === "/platform");
  await popup?.close();
  await page.locator(`.ct-nav-pill a[href="${DEST.Research}"]`).click();
  await page.waitForURL((u) => norm(u.href) === "/research");
  await page.goBack(); check("Back returns to the previous page", await page.waitForURL((u) => norm(u.href) === "/platform", { timeout: 8000 }).then(() => true, () => false));
  await page.goForward(); check("Forward returns again", await page.waitForURL((u) => norm(u.href) === "/research", { timeout: 8000 }).then(() => true, () => false));
  for (const href of Object.values(DEST)) {
    const res = await page.goto(base + href, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-nav='site']", { timeout: 30000 }).catch(() => {});
    const marked = await page.locator("[data-nav='site'] [aria-current='page']").count();
    check(`direct URL ${href} renders with the navigation`, res && res.status() < 400 && marked > 0, { status: res?.status(), marked });
  }
  // Full screen: the stage's compact navigation navigates.
  await page.goto(base + "/platform", { waitUntil: "domcontentloaded" }); await ready(page);
  await page.waitForSelector(".viewport canvas", { timeout: 60000 });
  await page.getByRole("button", { name: /Full screen: spacecraft stage/ }).click();
  await page.waitForTimeout(800);
  const fsNav = page.locator(".ctk-fs-on [data-nav='site']");
  check("full screen shows a compact navigation", (await fsNav.count()) === 1);
  await fsNav.locator(".ct-nav-menu > summary").click();
  await fsNav.locator(`.ct-nav-sheet a[href="${DEST.Experiments}"]`).click();
  check("navigation from full screen works", await page.waitForURL((u) => norm(u.href) === DEST.Experiments, { timeout: 8000 }).then(() => true, () => false));
  await ctx.close();
}

// Touch (phone): open the menu and tap each destination.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  for (const from of quick ? ["/platform"] : PAGES) {
    for (const [label, href] of Object.entries(DEST)) {
      await page.goto(base + from, { waitUntil: "domcontentloaded" }); await ready(page);
      const nav = page.locator("[data-nav='site']").last();
      await nav.locator(".ct-nav-menu > summary").tap();
      const item = nav.locator(`.ct-nav-sheet a[href="${href}"]`);
      const visible = await item.waitFor({ state: "visible", timeout: 3000 }).then(() => true, () => false);
      check(`phone ${from} → ${label}: menu item visible`, visible);
      if (!visible) continue;
      const box = await item.boundingBox();
      check(`phone ${from} → ${label}: target ≥ 44 px tall`, box && box.height >= 44, { box });
      const arrived = arrival(page, from, href);
      await item.tap();
      check(`phone ${from} → ${label}: tap navigates`, await arrived());
    }
  }
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.pass);
const out = new URL("../documentation/evidence/premium/", import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL("e2e-nav.json", out), JSON.stringify({ base, date: new Date().toISOString(), total: results.length, failed: failed.length, results }, null, 1));
console.log(`navigation: ${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
