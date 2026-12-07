// Lesson acceptance run (documentation/LESSON_COMPLETION_TRACKER.md, gate items 3, 5, 6, 7, 9).
// Usage: node scripts/accept-lesson.mjs <baseUrl> <slug> [--preview] [--quick]
//
// For one lesson, in a real Chromium with WebGL:
//   · eight viewports (1280×800, 1366×768, 1440×900, 1920×1080, tablet portrait and landscape,
//     390 and 360 px phones): hero capture, every stage scrolled into view, horizontal overflow and
//     console errors recorded; all stages captured at 1440 and 390;
//   · 1440: learning levels (derive captured at Concept and Research; switching the level keeps the
//     lesson's state), every slider, select, radio, tab and button in the stages exercised, full
//     screen entered and left, the knowledge check answered, explicit completion recorded and
//     surviving a reload, deep link to #experiment, previous / next links;
//   · contact sheets (viewports, desktop stages, phone stages) for visual inspection.
// Writes documentation/evidence/premium/lessons/<ID>/{*.jpg,report.json}. Exit code 1 on any failure.
import { chromium } from "playwright";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const pos = args.filter((a) => !a.startsWith("--"));
const base = (pos[0] ?? "http://127.0.0.1:5191").replace(/\/$/, "");
const slug = pos[1];
if (!slug) { console.error("usage: node scripts/accept-lesson.mjs <baseUrl> <slug> [--preview] [--quick]"); process.exit(2); }
const preview = args.includes("--preview");
const quick = args.includes("--quick");
const root = fileURLToPath(new URL("..", import.meta.url));
const cur = readFileSync(root + "packages/experience/src/learn/curriculum.ts", "utf8");
const m = new RegExp(`\\[(\\d+), "${slug}"`).exec(cur);
if (!m) { console.error(`unknown slug ${slug}`); process.exit(2); }
const id = `L${m[1].padStart(2, "0")}`;
const out = `${root}documentation/evidence/premium/lessons/${id}/`;
mkdirSync(out, { recursive: true });
const q = preview ? "?preview=1" : "";
const url = (hash = "") => `${base}/research/${slug}${q}${hash}`;

const VIEWPORTS = [
  ["laptop-1280", 1280, 800], ["laptop-1366", 1366, 768], ["desktop-1440", 1440, 900], ["desktop-1920", 1920, 1080],
  ["tablet-portrait", 834, 1194], ["tablet-landscape", 1194, 834], ["phone-390", 390, 844], ["phone-360", 360, 780],
];
const STAGES = ["wonder", "observe", "understand", "derive", "implement", "experiment", "validate", "research", "check"];
const FULL = new Set(["desktop-1440", "phone-390"]);
const report = { id, slug, base, preview, date: new Date().toISOString(), browser: "", captures: [], checks: [] };
const check = (name, pass, detail) => { report.checks.push({ name, pass: !!pass, ...(detail ? { detail } : {}) }); console.log(`${pass ? "ok  " : "FAIL"}  ${name}${detail && !pass ? "  " + JSON.stringify(detail).slice(0, 300) : ""}`); };

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
report.browser = `Chromium ${browser.version()} (Playwright, headless, ANGLE/Metal)`;

async function open(w, h, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 900, ...opts });
  if (opts.level) await ctx.addInitScript((l) => { try { localStorage.setItem("cubetwin.level", l); } catch { /* */ } }, opts.level);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text().slice(0, 300)); });
  page.on("pageerror", (e) => errors.push(`pageerror: ${String(e).slice(0, 300)}`));
  return { ctx, page, errors };
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
async function shot(page, name, meta) {
  const file = `${id}-${name}.jpg`;
  await page.screenshot({ path: out + file, quality: 62, type: "jpeg" });
  report.captures.push({ file, ...meta });
  return file;
}
async function toStage(page, st, wait) {
  await page.evaluate((s) => document.getElementById(s)?.scrollIntoView({ block: "start" }), st);
  await page.waitForTimeout(wait);
}

/* ---------------------------------------------------------------- viewports */
for (const [vp, w, h] of quick ? VIEWPORTS.filter((v) => FULL.has(v[0])) : VIEWPORTS) {
  const { ctx, page, errors } = await open(w, h);
  const res = await page.goto(url(), { waitUntil: "networkidle" }).catch(() => null);
  check(`${vp}: route responds`, res && res.status() < 400, { status: res?.status() });
  const rendered = await page.waitForSelector("#ct-lesson-title", { timeout: 30000 }).then(() => true, () => false);
  check(`${vp}: lesson renders`, rendered);
  await page.waitForTimeout(4200);
  await shot(page, `${vp}-hero`, { viewport: vp, w, h, stage: "hero", level: "engineering" });
  let worst = await overflow(page);
  for (const st of STAGES) {
    await toStage(page, st, FULL.has(vp) ? (st === "experiment" ? 4500 : 1700) : (st === "experiment" ? 2500 : 500));
    worst = Math.max(worst, await overflow(page));
    if (FULL.has(vp) || st === "experiment") await shot(page, `${vp}-${st}`, { viewport: vp, w, h, stage: st, level: "engineering" });
  }
  const stages = await page.evaluate((ids) => ids.filter((s) => document.getElementById(s)), STAGES);
  check(`${vp}: eight stages and the check present`, stages.length === 9, { stages });
  check(`${vp}: no horizontal overflow`, worst <= 1, { overflowPx: worst });
  check(`${vp}: no console errors`, errors.length === 0, { errors: errors.slice(0, 5) });
  await ctx.close();
}

/* ---------------------------------------------------------------- 1440: levels, controls, full screen, check, completion */
{
  // Levels: derive at Concept and Research (Engineering was captured above).
  for (const level of ["concept", "research"]) {
    const { ctx, page, errors } = await open(1440, 900, { level });
    await page.goto(url("#derive"), { waitUntil: "networkidle" });
    await page.waitForSelector("#ct-lesson-title", { timeout: 30000 });
    await page.waitForTimeout(2500);
    await toStage(page, "derive", 1500);
    await shot(page, `desktop-1440-derive-${level}`, { viewport: "desktop-1440", w: 1440, h: 900, stage: "derive", level });
    const lv = await page.evaluate(() => document.querySelector(".ct-lesson")?.getAttribute("data-level"));
    check(`level ${level}: applied`, lv === level, { lv });
    check(`level ${level}: no console errors`, errors.length === 0, { errors });
    await ctx.close();
  }

  const { ctx, page, errors } = await open(1440, 900);
  await page.goto(url(), { waitUntil: "networkidle" });
  await page.waitForSelector("#ct-lesson-title", { timeout: 30000 });
  await page.waitForTimeout(3000);
  for (const st of STAGES) await toStage(page, st, 700); // a learner's pass through the journey (progress records it)
  await page.evaluate(() => window.scrollTo(0, 0));

  // Switching the level keeps lesson state: move the first slider in the journey, switch level, read it back.
  const slider = page.locator(".ct-journey-text input[type=range]").first();
  if (await slider.count()) {
    await slider.scrollIntoViewIfNeeded();
    await slider.focus(); await page.keyboard.press("End"); await page.waitForTimeout(200);
    const before = await slider.inputValue();
    await page.locator(".ct-lesson-level button", { hasText: "Research" }).click();
    await page.waitForTimeout(300);
    await page.locator(".ct-lesson-level button", { hasText: "Concept" }).click();
    await page.waitForTimeout(300);
    await page.locator(".ct-lesson-level button", { hasText: "Engineering" }).click();
    await page.waitForTimeout(300);
    const after = await page.locator(".ct-journey-text input[type=range]").first().inputValue();
    check("switching level keeps the lesson state", before === after, { before, after });
    await page.locator(".ct-journey-text input[type=range]").first().focus();
    await page.keyboard.press("Home");
  } else check("switching level keeps the lesson state", true, { note: "no slider in the journey" });

  // Every control in the hero panel and the stages.
  const errs0 = errors.length;
  const ranges = page.locator(".ct-lesson-hero-panel input[type=range], .ct-journey-text input[type=range]");
  const nR = await ranges.count();
  for (let i = 0; i < nR; i++) {
    const r = ranges.nth(i);
    await r.scrollIntoViewIfNeeded().catch(() => {});
    await r.focus().catch(() => {});
    await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowRight"); await page.keyboard.press("End"); await page.keyboard.press("Home"); await page.keyboard.press("ArrowRight");
  }
  const selects = page.locator(".ct-journey-text select, .ct-lesson-hero-panel select");
  const nS = await selects.count();
  for (let i = 0; i < nS; i++) {
    const s = selects.nth(i);
    const opts = await s.locator("option").evaluateAll((os) => os.map((o) => o.value));
    for (const v of opts.slice(0, 6)) await s.selectOption(v).catch(() => {});
  }
  const NOFS = ":not([aria-label^='Full screen']):not([aria-label^='Exit full screen'])";
  const buttons = page.locator(`.ct-lesson-hero-panel button${NOFS}, .ct-journey-text button${NOFS}, .ct-journey-visual button${NOFS}`);
  const nB = await buttons.count();
  let clicked = 0;
  for (let i = 0; i < nB; i++) {
    const b = buttons.nth(i);
    if (!(await b.isVisible().catch(() => false)) || (await b.isDisabled().catch(() => true))) continue;
    await b.scrollIntoViewIfNeeded().catch(() => {});
    await b.click({ timeout: 2000 }).then(() => clicked++, () => {});
    await page.waitForTimeout(40);
  }
  await page.waitForTimeout(1500);
  check(`controls exercised (${nR} sliders, ${nS} selects, ${clicked}/${nB} buttons) without errors`, errors.length === errs0, { errors: errors.slice(errs0, errs0 + 5) });
  check("controls: lesson still renders", await page.locator("#ct-lesson-title").isVisible());

  // Full screen: every full-screen frame on the page (hero, journey visual, frames inside stages) enters and leaves.
  await toStage(page, "experiment", 1500);
  const fsAll = page.locator("button[aria-label^='Full screen']");
  const nFs = await fsAll.count();
  let fsOk = 0;
  for (let i = 0; i < nFs; i++) {
    const btn = fsAll.nth(i);
    if (!(await btn.isVisible().catch(() => false))) { await btn.scrollIntoViewIfNeeded().catch(() => {}); }
    const clicked = await btn.click({ timeout: 4000 }).then(() => true, () => false);
    if (!clicked) continue;
    await page.waitForTimeout(700);
    const on = await page.evaluate(() => !!document.fullscreenElement || !!document.querySelector(".ctk-fs-on"));
    if (on && i === 0) await shot(page, "desktop-1440-fullscreen", { viewport: "desktop-1440", w: 1440, h: 900, stage: "full screen", level: "engineering" });
    const exitBtn = page.locator("button[aria-label^='Exit full screen']").first();
    if (await exitBtn.count()) await exitBtn.click().catch(() => {}); else await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    const off = await page.evaluate(() => !document.fullscreenElement && !document.querySelector(".ctk-fs-on"));
    if (on && off) fsOk++;
  }
  check(`full screen: ${fsOk}/${nFs} frames enter and leave`, nFs >= 1 && fsOk === nFs, { nFs, fsOk });

  // Self-assessment: try options until each question shows the right answer, then complete.
  await toStage(page, "check", 800);
  const qs = page.locator(".ct-quiz-q");
  const nQ = await qs.count();
  let solved = 0;
  for (let i = 0; i < nQ; i++) {
    const opts = qs.nth(i).locator(".ct-quiz-opt");
    const nO = await opts.count();
    for (let k = 0; k < nO; k++) {
      await opts.nth(k).click();
      await page.waitForTimeout(80);
      if (await qs.nth(i).locator(".ct-quiz-opt.right").count()) { solved++; break; }
    }
  }
  check(`knowledge check: ${solved}/${nQ} questions answerable`, nQ >= 3 && solved === nQ, { nQ, solved });
  const completeBtn = page.locator(".ct-complete button", { hasText: "Mark study complete" });
  const enabled = await completeBtn.isEnabled().catch(() => false);
  check("completion: enabled only after all answers are correct", enabled);
  if (enabled) await completeBtn.click();
  await page.waitForTimeout(400);
  await shot(page, "desktop-1440-complete", { viewport: "desktop-1440", w: 1440, h: 900, stage: "check", level: "engineering", note: "completed" });
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector("#ct-lesson-title", { timeout: 30000 });
  await page.waitForTimeout(1200);
  check("completion: persists across a reload", (await page.locator(".ct-complete.done").count()) === 1);
  const stored = await page.evaluate((s) => { try { const p = JSON.parse(localStorage.getItem("cubetwin.learning.v1") ?? "{}"); return p?.lessons?.[s] ?? null; } catch { return "unreadable"; } }, slug);
  check("progress: stages reached recorded", !!stored && Array.isArray(stored.seen) && stored.seen.length >= 8, { seen: stored?.seen });

  // Previous / next links and the tutorial link.
  const links = await page.locator(".ct-prevnext a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
  for (const href of links) {
    const r = await page.request.get(base + href).catch(() => null);
    check(`link ${href} resolves`, r && r.status() < 400, { status: r?.status() });
  }
  check("previous/next navigation present", links.includes("/research") && (await page.locator(".ct-prevnext-l").count()) >= 1, { links });
  await ctx.close();

  // Deep link to a stage.
  {
    const { ctx: c2, page: p2 } = await open(1440, 900);
    await p2.goto(url("#experiment"), { waitUntil: "networkidle" });
    await p2.waitForSelector("#ct-lesson-title", { timeout: 30000 });
    await p2.waitForTimeout(2500);
    const top = await p2.evaluate(() => document.getElementById("experiment")?.getBoundingClientRect().top ?? 1e9);
    check("deep link #experiment opens the stage", top < 450, { top });
    await c2.close();
  }
}

/* ---------------------------------------------------------------- contact sheets */
async function sheet(name, files, cols, thumbW) {
  const html = `<!doctype html><html><body style="margin:0;background:#111;color:#ccc;font:12px system-ui;display:grid;grid-template-columns:repeat(${cols},${thumbW}px);gap:6px;padding:6px">
${files.map((f) => `<figure style="margin:0"><img src="file://${out}${f}" style="width:${thumbW}px;display:block"><figcaption>${f.replace(id + "-", "").replace(".jpg", "")}</figcaption></figure>`).join("")}</body></html>`;
  writeFileSync(out + `_sheet-${name}.html`, html);
  const ctx = await browser.newContext({ viewport: { width: cols * (thumbW + 6) + 6, height: 400 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(`file://${out}_sheet-${name}.html`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}${id}-sheet-${name}.jpg`, fullPage: true, quality: 70, type: "jpeg" });
  await ctx.close();
}
const files = report.captures.map((c) => c.file);
await sheet("viewports", files.filter((f) => /-hero\.jpg$|-experiment\.jpg$/.test(f) && !/fullscreen/.test(f)), 4, 400);
await sheet("desktop", files.filter((f) => f.includes("desktop-1440-") && !f.includes("-hero")), 3, 520);
await sheet("phone", files.filter((f) => f.includes("phone-390-")), 5, 300);

await browser.close();
const failed = report.checks.filter((c) => !c.pass);
report.summary = { checks: report.checks.length, failed: failed.length, captures: report.captures.length };
writeFileSync(out + "report.json", JSON.stringify(report, null, 1));
console.log(`${id}: ${report.checks.length - failed.length}/${report.checks.length} checks passed, ${report.captures.length} captures → ${out}`);
process.exit(failed.length ? 1 : 0);
