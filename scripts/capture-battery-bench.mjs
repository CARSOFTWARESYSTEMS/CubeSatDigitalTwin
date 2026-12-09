// Screenshots of the Battery Digital Twin's B2 virtual laboratory bench for documentation/evidence/b2/:
// one to four packs in operation, the four-pack 3D bench, inspection of one pack instance, unequal current sharing,
// pack isolation, the aggregate and per-pack ledgers, and phone layouts. Every value shown is computed by the page.
//
// Usage: node scripts/capture-battery-bench.mjs <base-url> [outDir=documentation/evidence/b2]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const base = (process.argv[2] ?? "http://127.0.0.1:4180").replace(/\/$/, "");
const out = process.argv[3] ?? "documentation/evidence/b2";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const errors = [];

async function open(path, { width = 1440, height = 1000, dpr = 1 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, reducedMotion: "reduce" });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${path}: ${e}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${path}: ${m.text()}`); });
  await page.goto(base + path, { waitUntil: "load" });
  await page.waitForFunction(() => /Run [ln]2-/.test(document.querySelector(".bt-head")?.textContent ?? ""), null, { timeout: 60000 });
  await page.waitForTimeout(2500);
  return page;
}
const shot = async (page, name, opts = {}) => { await page.screenshot({ path: join(out, name), type: "jpeg", quality: 82, ...opts }); console.log("wrote", name); };
/** Moves the shared timeline to t (seconds). */
const seek = async (page, tS) => {
  await page.locator(".bt-dock input[type=range], .bt-results input[type=range]").first().fill(String(tS));
  await page.evaluate(() => { document.activeElement?.blur(); window.scrollTo(0, 0); });
  await page.waitForTimeout(600);
};
/** Full-page clips: the fixed site navigation would be drawn over the clip, so it is hidden for them. */
const hideNav = (page) => page.addStyleTag({ content: "[data-nav='site'], .ct-nav { visibility: hidden !important; }" });
/** A page-coordinate clip from the top of `top` to the bottom of `bottom` (full-page screenshot). */
async function clipBetween(page, top, bottom, pad = 8) {
  const a = await page.locator(top).first().evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width }; });
  const b = await page.locator(bottom).first().evaluate((e) => { const r = e.getBoundingClientRect(); return r.bottom + scrollY; });
  return { x: Math.max(0, a.x - pad), y: Math.max(0, a.y - pad), width: a.w + 2 * pad, height: b - a.y + 2 * pad };
}
const ui = {
  overrides: (page) => page.locator(".bt-overrides summary").click(),
  cell: (page, label, v) => page.getByLabel(label, { exact: true }).fill(String(v)),
  run: async (page) => { await page.getByRole("button", { name: "Run simulation" }).click(); await page.waitForTimeout(1500); },
};

// 1–4 packs in operation, 30 simulated minutes into the default discharge.
for (const n of [1, 2, 3, 4]) {
  const page = await open(`/subsystems/battery?ws=operate${n > 1 ? `&packs=${n}` : ""}`);
  await seek(page, 1800);
  await shot(page, `b2-operate-${n}-pack${n > 1 ? "s" : ""}.jpg`);
  await page.context().close();
}

// The four-pack 3D bench, and the inspection of one cell of one instance (P3 · B1).
{
  let page = await open("/subsystems/battery?ws=hardware&packs=4#battery");
  await shot(page, "b2-hardware-4-packs.jpg");
  await page.context().close();
  page = await open("/subsystems/battery?ws=hardware&packs=4#battery%3AB1%40P3");
  await seek(page, 1800);
  await shot(page, "b2-hardware-inspect-P3-B1.jpg");
  await page.context().close();
}

// Unequal current sharing: P2 with both cells at R0 = 80 mΩ and P3.B1 at 2.2 Ah (research inputs), 3 packs.
{
  const page = await open("/subsystems/battery?ws=operate&packs=3");
  await ui.overrides(page);
  await ui.cell(page, "P2.B1 R0 (mΩ)", 80); await ui.cell(page, "P2.B2 R0 (mΩ)", 80); await ui.cell(page, "P3.B1 capacity (Ah)", 2.2);
  await ui.run(page);
  await seek(page, 1800);
  await hideNav(page);
  await shot(page, "b2-unequal-sharing.jpg", { fullPage: true, clip: await clipBetween(page, ".bt-results", ".bt-charts .bt-card, .bt-charts > *") });
  await page.context().close();
}

// Pack isolation: identical cells at 50 %, P3.B1 at 10 %, 6 A bus discharge; the timeline is moved to just after the
// isolation event (the events list seeks). Results, ledgers and the 3D bench at that instant.
{
  const page = await open("/subsystems/battery?ws=operate&packs=3");
  await page.locator(".bt-config label.wide", { hasText: "Cells" }).locator("select").selectOption("identical");
  await page.getByLabel("Initial SOC (%)", { exact: true }).fill("50");
  await page.getByLabel("Bus current (A)").fill("6");
  await ui.overrides(page);
  await ui.cell(page, "P3.B1 initial SOC (%)", 10);
  await ui.run(page);
  await page.locator(".bt-events li", { hasText: /P3.*Isolated/ }).getByRole("button").click();
  await page.waitForTimeout(400);
  const t = await page.evaluate(() => Number(document.querySelector(".bt-dock input[type=range], .bt-results input[type=range]")?.value));
  await seek(page, t + 60);
  const nav = await hideNav(page);
  await shot(page, "b2-isolation-results.jpg", { fullPage: true, clip: await clipBetween(page, ".bt-results", ".bt-results .bt-card.ct-glass:has(.bt-bench)") });
  await shot(page, "b2-ledgers.jpg", { fullPage: true, clip: await clipBetween(page, ".bt-run .bt-card", ".bt-run .bt-export") });
  await nav.evaluate((e) => e.remove());
  await page.getByRole("radiogroup", { name: "Workspace" }).getByRole("radio", { name: "Hardware workspace" }).click();
  await page.waitForTimeout(3000);
  await page.getByRole("radiogroup", { name: "Pack instance" }).getByRole("radio").nth(2).click();
  await page.waitForTimeout(1200);
  await shot(page, "b2-isolation-hardware.jpg");
  await page.context().close();
}

// Phone (390 × 844, DPR 2): four packs, Operate (readings first) and the 3D bench (two columns on a portrait stage).
{
  let page = await open("/subsystems/battery?ws=operate&packs=4", { width: 390, height: 844, dpr: 2 });
  await seek(page, 1800);
  await page.locator(".bt-readout").first().scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollBy(0, -80));
  await shot(page, "b2-phone-operate-4-packs.jpg");
  await page.locator(".bt-packs").first().scrollIntoViewIfNeeded();
  await shot(page, "b2-phone-pack-cards.jpg");
  await page.context().close();
  page = await open("/subsystems/battery?ws=hardware&packs=4#battery", { width: 390, height: 844, dpr: 2 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await hideNav(page);
  await page.waitForTimeout(800);
  await shot(page, "b2-phone-hardware-4-packs.jpg", { fullPage: true, clip: await clipBetween(page, ".bt-head", ".bt-stage", 0) });
  await page.context().close();
}
await browser.close();
console.log(errors.length ? `console errors:\n${errors.join("\n")}` : "console errors: none");
process.exit(errors.length ? 1 : 0);
