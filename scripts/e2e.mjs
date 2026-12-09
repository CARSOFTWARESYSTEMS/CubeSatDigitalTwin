// Browser end-to-end checks for the CubeTwin Keynote, lesson and flagship experiment.
// Playwright Chromium (GPU via ANGLE/Metal on macOS). Results and the traceability
// record go to documentation/evidence/e2e/; scripts/e2e-trace.test.ts then re-runs the
// engine in Node for each recorded configuration and compares it with the values the
// page displayed.
//
// Usage:
//   node scripts/e2e.mjs [baseUrl] [--site=standalone|autonomousev]
//   standalone (default): the Vite app (npm run build && npm run preview → http://localhost:4173)
//   autonomousev: AutonomousEV routes under /space/cubesat (Google Analytics is stubbed)
import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const args = process.argv.slice(2);
const base = (args.find((a) => !a.startsWith("--")) ?? "http://localhost:4173").replace(/\/$/, "");
const site = (args.find((a) => a.startsWith("--site=")) ?? "--site=standalone").slice(7);
// --map-host=name: resolve that hostname to 127.0.0.1 (test a host-specific site against a local `next start`).
const mapHosts = args.filter((a) => a.startsWith("--map-host=")).map((a) => a.slice(11));
const tag = args.find((a) => a.startsWith("--tag="))?.slice(6) ?? (site === "standalone" ? "" : site);
const OUT = fileURLToPath(new URL("../documentation/evidence/e2e/", import.meta.url));
mkdirSync(OUT, { recursive: true });
const R = site === "autonomousev"
  ? { keynote: "/space/cubesat/keynote", lesson: "/space/cubesat/research/orientation-energy-autonomy", experiment: "/space/cubesat/research/orientation-energy-autonomy" }
  : { keynote: "/keynote", lesson: "/research/orientation-energy-autonomy", experiment: "/experiment/eclipse-survival" };
// The research study page. The standalone site renders it with the research-study shell (stages
// wonder … research, decision D24); the host's vendored snapshot still renders the earlier lesson
// page. Both carry the same capabilities: a 3D stage with face normals and a no-WebGL fallback, the
// one-node thermal view, and the flagship experiment inside the page.
const LESSON = site === "autonomousev"
  ? { stage: ".ctk-lesson-stage", fallback: ".ctk-lesson-stage .ctk-fallback", flagship: "#stage-6",
      thermal: (page) => page.locator(".ctk-lesson-stage label", { hasText: "Thermal view" }).locator("input").check() }
  : { stage: ".l14-visual", fallback: ".l14-visual .l14-fallback", flagship: "#experiment",
      // Thermal view is on while the research stage is the one in view (LessonShell IntersectionObserver).
      thermal: (page) => page.locator("#research").scrollIntoViewIfNeeded() };
// Approved slide titles (R1 authorization §11): the transcript must contain all ten.
const TITLES = [
  "Can we understand a spacecraft without touching it?", "A Digital Twin is more than a simulation.", "Physics. Mathematics. Data.", "Inside a CubeSat.",
  "How do we build it?", "From physical laws to executable models.", "Connect the model to reality.", "Will it survive the next eclipse — and the next fifty?",
  "How do we know the model is credible?", "Build. Experiment. Reproduce.",
];

const results = [];
const check = (name, pass, detail = {}) => { results.push({ name, pass: !!pass, ...detail }); console.log(`${pass ? "PASS" : "FAIL"}  ${name}${pass ? "" : "  " + JSON.stringify(detail).slice(0, 300)}`); };
const safely = async (name, fn) => { try { await fn(); } catch (e) { check(name, false, { error: String(e).slice(0, 300) }); } };

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist", ...(mapHosts.length ? [`--host-resolver-rules=${mapHosts.map((h) => `MAP ${h} 127.0.0.1`).join(",")}`] : [])] });
const consoleErrors = {};
async function newPage(label, opts = {}, init) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, ...opts });
  if (site === "autonomousev") {
    await ctx.route(/googletagmanager\.com|google-analytics\.com/, (r) => r.fulfill({ status: 204, body: "" }));
    // Signed-out visitor without calling the login service.
    await ctx.route("**/api/auth/session", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ authenticated: false }) }));
  }
  if (init) await ctx.addInitScript(init);
  const page = await ctx.newPage();
  consoleErrors[label] = [];
  page.on("console", (m) => { if (m.type() === "error") consoleErrors[label].push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => consoleErrors[label].push(`pageerror: ${String(e).slice(0, 200)}`));
  return page;
}
const hashOf = (page) => page.evaluate(() => location.hash);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFlagshipIdle(page, scope = "") {
  await page.waitForSelector(`${scope} .ctk-flagship [data-metric="meanBusW"]`, { timeout: 60000 });
  await page.waitForFunction((s) => document.querySelector(`${s} .ctk-flagship`)?.getAttribute("aria-busy") === "false", scope, { timeout: 120000 });
}
const metrics = (page, scope = "") => page.evaluate((s) => Object.fromEntries([...document.querySelectorAll(`${s} .ctk-flag-results [data-metric]`)]
  .filter((e) => !/^(instant|pvFace)/.test(e.getAttribute("data-metric"))).map((e) => [e.getAttribute("data-metric"), Number(e.getAttribute("data-value"))])), scope);
async function download(page, buttonText) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.getByRole("button", { name: buttonText, exact: true }).click()]);
  return { name: dl.suggestedFilename(), text: readFileSync(await dl.path(), "utf8") };
}

/* --------------------------------------------------------------- keynote */
const speechInit = () => {
  window.__spoken = [];
  if (window.speechSynthesis) { window.speechSynthesis.speak = (u) => window.__spoken.push(u.text); window.speechSynthesis.cancel = () => {}; }
};
{
  const page = await newPage("keynote", {}, speechInit);
  await page.goto(`${base}${R.keynote}#1`);
  await page.waitForSelector(".ctk-slide[data-ready]", { timeout: 60000 });
  await safely("keynote: keyboard navigation", async () => {
    const seen = [];
    for (const key of ["ArrowRight", " ", "ArrowLeft", "5", "End", "Home", "ArrowDown", "PageUp"]) { await page.keyboard.press(key); await sleep(250); seen.push([key, await hashOf(page)]); }
    const expect = [["ArrowRight", "#1.2"], [" ", "#1.3"], ["ArrowLeft", "#1.2"], ["5", "#5"], ["End", "#10"], ["Home", "#1"], ["ArrowDown", "#1.2"], ["PageUp", "#1"]];
    check("keynote: keyboard navigation (arrows, space, digits, Home/End, PageUp/Down)", JSON.stringify(seen) === JSON.stringify(expect), { seen, expect });
  });
  await safely("keynote: deep links", async () => {
    const out = [];
    for (const [h, chapter, title] of [["#3", 3, TITLES[2]], ["#8.3", 8, TITLES[7]], ["#10.4", 10, TITLES[9]]]) {
      await page.goto(`${base}${R.keynote}${h}`);
      await page.waitForSelector(".ctk-slide[data-ready]", { timeout: 60000 });
      const label = await page.locator("section.ctk-slide").getAttribute("aria-label");
      const part = h.includes(".") ? h.split(".")[1] : "1";
      out.push({ h, label, ok: label?.startsWith(`Chapter ${chapter} of 10: ${title} Part ${part} of `) && (await hashOf(page)) === h });
    }
    check("keynote: deep links #n and #n.s open the chapter and sub-slide", out.every((o) => o.ok), { out });
  });
  await page.goto(`${base}${R.keynote}#1`);
  await page.waitForSelector(".ctk-slide[data-ready]", { timeout: 60000 });
  await safely("keynote: overlays", async () => {
    const out = {};
    for (const [key, name] of [["o", "overview"], ["d", "details"], ["t", "transcript"], ["?", "help"]]) {
      await page.keyboard.press(key);
      const dlg = page.locator(`[role="dialog"][aria-label="${name}"]`);
      out[name] = await dlg.isVisible();
      if (name === "transcript") { const text = await dlg.innerText(); out.transcriptHasAllTitles = TITLES.every((t) => text.includes(t)); }
      if (name === "details") out.detailsMentionsModel = /model/i.test(await dlg.innerText());
      await page.keyboard.press("Escape");
      out[`${name}Closed`] = !(await dlg.isVisible());
    }
    check("keynote: overview, scientific details, transcript and help overlays open and close", Object.values(out).every(Boolean), out);
  });
  await safely("keynote: captions", async () => {
    await page.keyboard.press("c");
    const cap = page.locator(".ctk-caption");
    const on = await cap.isVisible(), text = on ? (await cap.innerText()).trim() : "";
    await page.keyboard.press("c");
    const off = !(await cap.isVisible());
    check("keynote: captions toggle with C and show the sub-slide text", on && text.length > 20 && off, { on, text: text.slice(0, 120), off });
  });
  await safely("keynote: narration", async () => {
    await page.keyboard.press("n");
    await sleep(300);
    const spoken = await page.evaluate(() => window.__spoken.slice());
    const caption = (await page.locator(".ctk-caption").innerText().catch(() => "")).trim();
    await page.keyboard.press("n");
    check("keynote: narration speaks the caption through browser speech synthesis (stubbed)", spoken.length >= 1 && spoken.at(-1) === caption, { spoken: spoken.map((s) => s.slice(0, 80)), caption: caption.slice(0, 80) });
  });
  await safely("keynote: autoplay advances", async () => {
    await page.goto(`${base}${R.keynote}#1`);
    await page.waitForSelector(".ctk-slide[data-ready]", { timeout: 60000 });
    await page.keyboard.press("k");
    const t0 = Date.now();
    await page.waitForFunction(() => location.hash !== "#1", null, { timeout: 20000 });
    const ms = Date.now() - t0;
    await page.keyboard.press("k");
    check("keynote: autoplay (K) advances to the next sub-slide", true, { advancedAfterMs: ms, hash: await hashOf(page) });
  });
  await safely("keynote: autoplay pauses on interaction", async () => {
    await page.goto(`${base}${R.keynote}#3.3`);
    await page.waitForSelector(".ctk-slider input", { timeout: 60000 });
    await page.keyboard.press("k");
    const before = await page.locator(".ctk-tools button").first().innerText();
    await page.locator(".ctk-slider input").fill("40");
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    const after = await page.locator(".ctk-tools button").first().innerText();
    await sleep(8000);
    const hash = await hashOf(page);
    await page.keyboard.press("k");
    check("keynote: a scientific interaction pauses autoplay", before === "Pause" && after === "Resume" && hash === "#3.3", { before, after, hashAfter8s: hash });
  });
  await safely("keynote: full screen", async () => {
    await page.keyboard.press("f");
    await sleep(500);
    const on = await page.evaluate(() => !!document.fullscreenElement);
    await page.evaluate(() => document.fullscreenElement && document.exitFullscreen());
    await sleep(300);
    const off = await page.evaluate(() => !document.fullscreenElement);
    check("keynote: F enters and leaves full screen", on && off, { on, off });
  });
  await safely("keynote: chapter 10 lab package link", async () => {
    await page.goto(`${base}${R.keynote}#10.5`);
    await page.waitForSelector(".ctk-ctas", { timeout: 60000 });
    const link = page.locator("a.ctk-cta", { hasText: "Download the lab package" });
    const count = await link.count();
    if (site === "autonomousev") { check("keynote: website shows no package link on the closing sub-slide", count === 0, { count }); return; }
    const href = await link.getAttribute("href");
    const zip = await page.request.get(new URL(href, base).toString());
    const body = await zip.body();
    const shaFile = await page.request.get(new URL(`${href}.sha256`, base).toString());
    const expected = (await shaFile.text()).split(/\s+/)[0];
    const actual = createHash("sha256").update(body).digest("hex");
    check("keynote: lab ZIP link returns 200, a ZIP file and the published SHA-256", zip.status() === 200 && body.subarray(0, 4).toString("latin1") === "PK\u0003\u0004" && expected === actual,
      { href, status: zip.status(), bytes: body.length, sha256: actual, expected });
  });
  check("keynote: GitHub links in the UI", (await page.locator('a[href*="github.com"]').count()) === 0, { note: "decision D17: none allowed" });
  await page.context().close();
}

/* --------------------------------------------------------- reduced motion */
{
  const page = await newPage("reduced-motion", { reducedMotion: "reduce" });
  await page.goto(`${base}${R.keynote}#1`);
  await page.waitForSelector(".ctk-slide[data-ready]", { timeout: 60000 });
  check("reduced motion: the keynote switches to its reduced-motion mode", (await page.locator(".ctk-keynote.reduced").count()) === 1);
  await page.context().close();
}

/* ------------------------------------------------------------- no WebGL */
{
  const noWebGL = () => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...a) { return /webgl/i.test(String(type)) ? null : orig.call(this, type, ...a); };
  };
  const page = await newPage("no-webgl", {}, noWebGL);
  await page.goto(`${base}${R.keynote}#1`);
  await page.waitForSelector(".ctk-slide[data-ready]", { timeout: 60000 });
  const keynoteFallback = await page.locator(".ctk-fallback").first().innerText().catch(() => "");
  await page.goto(`${base}${R.lesson}`);
  await page.waitForSelector(LESSON.stage, { timeout: 60000 });
  const lessonFallback = await page.locator(LESSON.fallback).innerText().catch(() => "");
  let schematic = 0;
  if (site === "standalone") {
    await page.goto(`${base}${R.experiment}`);
    await waitFlagshipIdle(page);
    schematic = await page.locator(".ctk-orbit-svg").count();
  }
  const canvases = await page.locator("canvas").count();
  check("no WebGL: keynote, lesson and experiment fall back to schematics with engine values", /3D is unavailable/.test(keynoteFallback) && /3D is unavailable/.test(lessonFallback) && (site !== "standalone" || schematic === 1) && canvases === 0,
    { keynoteFallback: keynoteFallback.slice(0, 80), lessonFallback: lessonFallback.slice(0, 80), orbitSchematic: schematic, canvases });
  await page.context().close();
}

/* ------------------------------------------------------ flagship experiment */
const trace = { schema: "cubetwin.e2e-trace/1", base, site, cases: [] };
{
  const page = await newPage("experiment");
  await page.goto(`${base}${R.experiment}`);
  const scope = site === "autonomousev" ? "#stage-6" : "";
  await waitFlagshipIdle(page, scope);
  const flag = page.locator(`${scope} .ctk-flagship`);
  const m1 = await metrics(page, scope);
  const cfg1 = await download(page, "Download configuration");
  const run1 = await download(page, "Download run (JSON)");
  const csv1 = await download(page, "Download samples (CSV)");
  const runDoc = JSON.parse(run1.text);
  const csvLines = csv1.text.trimEnd().split("\n");
  trace.cases.push({ label: "initial", config: JSON.parse(cfg1.text).config, dom: m1, csvDataRows: csvLines.length - 2, runMetrics: runDoc.metrics });
  check("flagship: downloads (configuration, run JSON, CSV) are labelled SIMULATED and consistent with the page",
    JSON.parse(cfg1.text).schema === "cubetwin.flagship-config/1" && runDoc.schema === "cubetwin.flagship-run/1" && runDoc.origin === "SIMULATED"
      && csvLines[0].startsWith("# origin=SIMULATED") && csvLines[1].includes("cos_theta_+X") && runDoc.metrics.meanBusW === m1.meanBusW,
    { files: [cfg1.name, run1.name, csv1.name], csvRows: csvLines.length - 2 });

  await safely("flagship: parameter change", async () => {
    await flag.getByRole("radio", { name: "Degraded battery" }).click();
    await flag.getByRole("radio", { name: "15 orbits" }).click();
    await waitFlagshipIdle(page, scope);
    const m2 = await metrics(page, scope);
    const changed = ["meanBusW", "minSocPct", "meanOrbitBalanceWh", "effectiveWh"].filter((k) => m1[k] !== m2[k]);
    const cfg2 = await download(page, "Download configuration");
    trace.cases.push({ label: "degraded battery, 15 orbits", config: JSON.parse(cfg2.text).config, dom: m2 });
    check("flagship: changing scenario and duration changes the computed outputs", changed.length === 4, { before: m1, after: m2 });
    // Slider: battery state of health
    await flag.locator("label", { hasText: "Battery state of health" }).locator("input").fill("0.5");
    await waitFlagshipIdle(page, scope);
    const m3 = await metrics(page, scope);
    const cfg3 = await download(page, "Download configuration");
    trace.cases.push({ label: "degraded battery, 15 orbits, SOH 0.5 (slider)", config: JSON.parse(cfg3.text).config, dom: m3 });
    check("flagship: the state-of-health slider changes effective capacity", Math.abs(m3.effectiveWh - 0.5 * JSON.parse(cfg3.text).config.capacityWh) < 1e-12, { effectiveWh: m3.effectiveWh });
  });

  await safely("flagship: import validation", async () => {
    const input = page.locator(`${scope} .ctk-file input`);
    const msgAfter = async (file, re) => {
      await input.setInputFiles(file);
      await page.waitForFunction(([s, src]) => new RegExp(src).test(document.querySelector(`${s} .ctk-import-msg`)?.textContent ?? ""), [scope, re.source], { timeout: 15000 });
      return page.locator(`${scope} .ctk-import-msg`).innerText();
    };
    const msg1 = await msgAfter({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from("{ not json") }, /not valid JSON/);
    const bad = JSON.parse(cfg1.text); bad.config.soh = 2; bad.config.extra = 1;
    const msg2 = await msgAfter({ name: "out-of-range.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(bad)) }, /config\.soh/);
    const msg3 = await msgAfter({ name: "initial.config.json", mimeType: "application/json", buffer: Buffer.from(cfg1.text) }, /Imported/);
    await waitFlagshipIdle(page, scope);
    const m4 = await metrics(page, scope);
    check("flagship: import rejects invalid JSON and out-of-range fields, and a valid file reproduces the run",
      /not valid JSON/.test(msg1) && /config\.soh/.test(msg2) && /Unknown field config\.extra/.test(msg2) && /Imported/.test(msg3) && JSON.stringify(m4) === JSON.stringify(m1),
      { msg1, msg2, msg3 });
  });

  if (site === "standalone") {
    await safely("flagship: long run and comparison", async () => {
      const t0 = Date.now();
      await flag.getByRole("radio", { name: "14 days" }).click();
      await flag.getByRole("radio", { name: "Compare four scenarios" }).click();
      await waitFlagshipIdle(page, scope);
      const rows = await page.locator(".ctk-compare tbody tr").count();
      const m5 = await metrics(page, scope);
      const cfg5 = await download(page, "Download configuration");
      trace.cases.push({ label: "14 days, four-scenario comparison (main run)", config: JSON.parse(cfg5.text).config, dom: m5 });
      check("flagship: 14-day run with a four-scenario comparison completes", rows === 4, { rows, ms: Date.now() - t0 });
    });
    await safely("flagship: orbit view and instant explorer", async () => {
      await page.getByRole("button", { name: "Lowest SOC" }).click();
      const canvas = await page.locator(".ctk-orbit-frame canvas").count();
      const faces = await page.locator(".ctk-instant .ctk-faces tbody tr").count();
      // The full-screen control: the frame's corner button, or (experiment page) the same control in the replay dock.
      const fsBtn = await page.locator(".ctk-orbit-frame button[aria-label^='Full screen']").count();
      check("flagship: 3D orbit view, per-face table and full-screen control are present", canvas === 1 && faces === 4 && fsBtn === 1, { canvas, faces, fsBtn });
    });
  }
  await page.context().close();
}

/* ------------------------------------------------------------------ lesson */
{
  const page = await newPage("lesson");
  await page.goto(`${base}${R.lesson}`);
  await waitFlagshipIdle(page, LESSON.flagship);
  await page.locator(LESSON.stage).scrollIntoViewIfNeeded();
  await page.waitForSelector(`${LESSON.stage} canvas`, { timeout: 60000 });
  const canvas = await page.locator(`${LESSON.stage} canvas`).count();
  const labels = await page.locator(".ctk-normal-label").count();
  await LESSON.thermal(page);
  await page.waitForSelector(".ctk-thermal-legend", { timeout: 15000 }).catch(() => {});
  await sleep(500);
  const legend = await page.locator(".ctk-thermal-legend").innerText().catch(() => "");
  check("lesson: 3D stage with face normals, thermal view labelled one-node, flagship inside", canvas >= 1 && labels === 4 && /one-node/i.test(legend), { canvas, normalLabels: labels, legend: legend.slice(0, 80) });
  await page.context().close();
}

/* ---------------------------------------------------- Battery Digital Twin (B1) */
if (site === "standalone") {
  const page = await newPage("battery-twin");
  // The Hardware Explorer's Battery Pack offers the twin, with the selected component carried over.
  await page.goto(`${base}/hardware#battery`);
  const cta = await page.getByRole("link", { name: "Launch Battery Digital Twin" }).first().getAttribute("href", { timeout: 30000 }).catch(() => null);
  await page.goto(`${base}/subsystems/battery`);
  await page.waitForSelector(".bt-readout", { timeout: 60000 });
  await page.getByRole("radio", { name: "CC/CV charge" }).click();
  await page.getByRole("button", { name: "Run simulation" }).click();
  await page.waitForFunction(() => [...document.querySelectorAll(".bt-events li")].some((li) => /Charge terminated/.test(li.textContent ?? "")), null, { timeout: 30000 });
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export JSON" }).click()]);
  const doc = JSON.parse(readFileSync(await dl.path(), "utf8"));
  const residual = Math.abs(doc.ledgerResidualJ) / Math.max(1, Math.abs(doc.ledger.chemicalJ));
  const charged = doc.samples.at(-1).soc.every((x) => x > 0.9) && doc.samples.some((x) => x.iA < 0);
  const research = await page.locator(".bt-research").innerText();
  await page.getByRole("radio", { name: "Hardware workspace" }).click();
  await page.waitForSelector(".bt-stage canvas, .bt-stage .ctk-fallback", { timeout: 60000 });
  // The CTA's deep link opens the Hardware workspace with the component selected.
  await page.goto(`${base}/subsystems/battery#battery%3AU1`);
  await page.waitForSelector(".bt-stage canvas, .bt-stage .ctk-fallback", { timeout: 60000 });
  const deepLink = await page.locator(".bt-side .bt-state").first().innerText().catch(() => "");
  check("battery twin: CTA from the Battery Pack, CC/CV run with BMS events, SIMULATED JSON export with a closed ledger, research service not contacted, hardware stage",
    cta === "/subsystems/battery#battery" && doc.record.provenance === "SIMULATED" && doc.record.model.id === "battery.thevenin.l2" && residual < 1e-9 && charged
      && /Connect to the local research service|not connected/.test(research) && (await page.locator(".bt-stage canvas").count()) >= 1 && /BMS mode/.test(deepLink),
    { cta, provenance: doc.record.provenance, residual, charged, research: research.slice(0, 80), deepLink: deepLink.slice(0, 80) });
  await page.context().close();
}

/* ------------------------------------------- Battery Digital Twin (B2) · multi-pack virtual laboratory bench */
// The bench trace (re-run in Node by scripts/e2e-trace.test.ts): the configuration the page exported, the export's
// events, ledgers and residuals, every 30th sample and the last, and values the page displayed.
const benchTrace = { cases: [] };
const benchSpot = (doc) => ({ samples: doc.samples.filter((_, i) => i % 30 === 0 || i === doc.samples.length - 1).map((s) => ({ i: doc.samples.indexOf(s), ...s })),
  sampleCount: doc.samples.length, events: doc.events, ledgers: doc.ledgers, aggregate: doc.aggregate, bus: doc.bus, residuals: doc.residuals });
if (site === "standalone") {
  const page = await newPage("battery-bench");
  const exportJson = async () => {
    const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export JSON", exact: true }).click()]);
    return { doc: JSON.parse(readFileSync(await dl.path(), "utf8")) };
  };
  const circuitLabel = () => page.locator(".bt-bench").first().getAttribute("aria-label");
  // Three packs, default discharge: unequal current sharing from the seeded spread, KCL/KVL residuals, exact ledgers.
  await page.goto(`${base}/subsystems/battery?ws=operate&packs=3`);
  await page.waitForSelector(".bt-packs .bt-pack", { timeout: 60000 });
  await page.waitForFunction(() => /Run n2-/.test(document.querySelector(".bt-head")?.textContent ?? ""), null, { timeout: 30000 });
  const cards = await page.locator(".bt-packs .bt-pack").count();
  const busField = await page.getByLabel("Bus current (A)").inputValue();
  const shared = await exportJson();
  const label0 = await circuitLabel();
  const kclOk = shared.doc.samples.every((s) => Math.abs(s.packs.filter((p) => p.connected).reduce((a, p) => a + p.iA, 0) - s.busA) <= 1e-9
    && s.packs.every((p) => !p.connected || Math.abs(p.terminalV - s.busV) <= 1e-9));
  const i0 = shared.doc.samples[1].packs.map((p) => p.iA);
  const unequal = Math.max(...i0) - Math.min(...i0) > 1e-3;
  const agg = shared.doc.aggregate, aggClosure = Math.abs(shared.doc.residuals.aggregateClosureJ) / Math.max(1, Math.abs(agg.chemicalJ));
  check("battery bench: 3 packs in parallel, bus current scaled, unequal sharing, KCL/KVL within 1e-9 on every sample, closed aggregate ledger, versioned SIMULATED export",
    cards === 3 && busField === "4.2" && shared.doc.schema === "cubetwin.battery-network-run/1" && shared.doc.record.provenance === "SIMULATED"
      && shared.doc.record.topology.packs.join() === "P1,P2,P3" && shared.doc.config.packCount === 3 && kclOk && unequal
      && shared.doc.residuals.maxKclA <= 1e-9 && shared.doc.residuals.maxKvlV <= 1e-9 && aggClosure < 1e-9 && /P1 [0-9.]+ A, P2 [0-9.]+ A, P3 [0-9.]+ A/.test(label0 ?? ""),
    { cards, busField, schema: shared.doc.schema, kclOk, unequal, i0, residuals: shared.doc.residuals, aggClosure, label0 });
  benchTrace.cases.push({ label: "3 packs, default discharge", config: shared.doc.config, runId: shared.doc.record.runId, spot: benchSpot(shared.doc), dom: { circuitAtStart: label0 } });

  // A weak cell entered at 10 % beside packs at 90 %: the page warns before the run that the packs trip at connection.
  await page.locator(".bt-overrides summary").click();
  await page.getByLabel("P3.B1 initial SOC (%)").fill("10");
  const inrushWarning = await page.locator(".bt-warn", { hasText: "At connection" }).innerText({ timeout: 10000 }).catch(() => "");
  // Pack isolation: identical cells at 50 %, the weak P3.B1 at 10 % (research input), 6 A bus discharge.
  await page.locator(".bt-config label.wide", { hasText: "Cells" }).locator("select").selectOption("identical");
  await page.getByLabel("Initial SOC (%)", { exact: true }).fill("50");
  await page.getByLabel("Bus current (A)").fill("6");
  const inrushAfter = await page.locator(".bt-warn", { hasText: "trip at t = 0" }).count();
  await page.getByRole("button", { name: "Run simulation" }).click();
  await page.waitForFunction(() => [...document.querySelectorAll(".bt-events li")].some((li) => /P3.*Isolated from the bench bus/.test(li.textContent ?? "")), null, { timeout: 30000 });
  const iso = await exportJson();
  const evIso = iso.doc.events.find((e) => e.pack === "P3" && e.kind === "isolated");
  const after = iso.doc.samples.find((s) => s.tS > evIso.tS + 1);
  const isoOk = !!evIso && after && !after.packs[2].connected && after.packs[2].iA === 0 && after.packs[0].connected && after.packs[1].connected
    && Math.abs(after.packs[0].iA + after.packs[1].iA - after.busA) <= 1e-9 && !iso.doc.events.some((e) => e.pack === "P3" && e.kind === "reconnected");
  const csv = await download(page, "Export CSV");
  const csvOk = csv.text.startsWith("# schema: cubetwin.battery-network-run/1") && /\n# topology: /.test(csv.text) && /P3_current_A/.test(csv.text);
  check("battery bench: connection-trip warning before the run; under-voltage in P3 isolates that pack only, currents redistribute, no automatic reconnection, CSV export",
    isoOk && csvOk && iso.doc.config.overrides["P3.B1"].initialSoc === 0.1 && /trip at t = 0/.test(inrushWarning) && inrushAfter === 0,
    { inrushWarning: inrushWarning.slice(0, 160), inrushAfter, evIso, after: after && after.packs.map((p) => [p.id, p.connected, p.iA]), csvHead: csv.text.slice(0, 80) });
  benchTrace.cases.push({ label: "3 packs, identical cells at 50 %, P3.B1 at 10 %, 6 A bus discharge (isolation)", config: iso.doc.config, runId: iso.doc.record.runId, spot: benchSpot(iso.doc), dom: { circuitAtStart: await circuitLabel() } });

  // Instance-qualified deep link, instance selection, and back to the one-pack (B1) twin.
  await page.goto(`${base}/subsystems/battery?ws=hardware&packs=2#battery%3AU1%40P2`);
  await page.waitForSelector(".bt-stage canvas, .bt-stage .ctk-fallback", { timeout: 60000 });
  await page.waitForFunction(() => /P2/.test(document.querySelector(".bt-side .bt-state")?.textContent ?? ""), null, { timeout: 30000 });
  const side = await page.locator(".bt-side .bt-state").first().innerText();
  const p2 = await page.getByRole("radiogroup", { name: "Pack instance" }).getByRole("radio", { checked: true }).innerText();
  await page.getByRole("radiogroup", { name: "Pack instance" }).getByRole("radio").first().click();
  await sleep(300);
  const p1Url = await page.evaluate(() => location.search + location.hash);
  // The bench keeps the stage's full-screen control: the canvas fills the screen and returns.
  const canvasW = () => page.locator(".bt-stage canvas").first().evaluate((c) => c.getBoundingClientRect().width);
  const w0 = await canvasW();
  await page.getByRole("button", { name: "Full screen: battery bench model" }).click();
  await page.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 5000 }).catch(() => {});
  await sleep(600);
  const wFs = await canvasW(), fsOn = await page.evaluate(() => !!document.fullscreenElement);
  await page.getByRole("button", { name: "Exit full screen: battery bench model" }).click();
  await sleep(600);
  const fsOff = await page.evaluate(() => !document.fullscreenElement), w1 = await canvasW();
  await page.getByRole("radiogroup", { name: "Battery packs" }).getByRole("radio", { name: "1 pack", exact: true }).click();
  await page.waitForFunction(() => !/packs=/.test(location.search), null, { timeout: 15000 });
  const oneUrl = await page.evaluate(() => location.search + location.hash);
  const chip = await page.locator(".bt-head .bt-chips").innerText();
  check("battery bench: deep link #battery:U1@P2 opens the bench with P2 inspected; P1 keeps the unqualified ID; full screen works; one pack restores the B1 twin and URL",
    /P2/.test(side) && /bench instance/.test(side) && /BMS mode/.test(side) && /P2/.test(p2) && p1Url === "?ws=hardware&packs=2#battery%3AU1"
      && fsOn && fsOff && wFs > w0 && Math.abs(w1 - w0) < 2
      && oneUrl === "?ws=hardware#battery%3AU1" && /CUBETWIN CIRCUIT AND BMS MODEL/i.test(chip) && !/MULTI-PACK/i.test(chip) && (await page.locator(".bt-stage canvas").count()) >= 1,
    { side: side.slice(0, 120), p2, p1Url, fullScreen: { w0, wFs, w1, fsOn, fsOff }, oneUrl, chip: chip.slice(0, 80) });
  await page.context().close();

  // The stage's corner controls stay clear of the site's fixed contact button (which never moves) and of each
  // other: at phone width with the stage's bottom edge at the bottom of the screen, and at desktop width.
  const corner = [];
  for (const [w, h, mobile] of [[390, 844, true], [1440, 900, false]]) {
    const cp = await newPage(`battery corner ${w}`, { viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 3 : 1 });
    await cp.goto(`${base}/subsystems/battery?ws=hardware&packs=4`);
    await cp.waitForSelector(".bt-dock .ct-dock", { timeout: 60000 });
    corner.push(await cp.evaluate((width) => {
      const s = document.querySelector(".bt-stage").getBoundingClientRect();
      window.scrollBy(0, s.bottom - window.innerHeight);
      const r = (e) => e.getBoundingClientRect();
      const meet = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
      const fab = document.querySelector(".ct-wa-fab"), fs = document.querySelector(".ctk-fs-btn");
      const controls = [...document.querySelectorAll(".bt-dock .ct-dock > *")].filter((e) => e.getClientRects().length);
      const hits = [];
      for (const c of [...controls, fs]) if (fab && c && meet(r(c), r(fab))) hits.push(`contact button over ${c.getAttribute("aria-label") || c.className}`);
      for (const c of controls) if (fs && meet(r(c), r(fs))) hits.push(`full-screen button over ${c.className}`);
      return { width, fab: !!fab, fs: !!fs, controls: controls.length, hits };
    }, w));
    await cp.context().close();
  }
  check("battery stage: playback dock and full-screen button clear of the fixed contact button and of each other (390 px, stage bottom at the screen's bottom; 1440 px)",
    corner.every((c) => c.fab && c.fs && c.controls >= 4 && c.hits.length === 0), { corner });
  writeFileSync(`${OUT}battery-bench-trace${tag ? `-${tag}` : ""}.json`, JSON.stringify(benchTrace, null, 1) + "\n");
}

await browser.close();
const errorsTotal = Object.values(consoleErrors).reduce((a, e) => a + e.length, 0);
check("console: no errors or page errors on any page", errorsTotal === 0, { consoleErrors });
writeFileSync(`${OUT}traceability${tag ? `-${tag}` : ""}.json`, JSON.stringify(trace, null, 1) + "\n");
const summary = { run: new Date().toISOString(), base, site, browser: `Playwright Chromium ${browser.version()}`, passed: results.filter((r) => r.pass).length, failed: results.filter((r) => !r.pass).length, results, consoleErrors };
writeFileSync(`${OUT}e2e-results${tag ? `-${tag}` : ""}.json`, JSON.stringify(summary, null, 1) + "\n");
console.log(JSON.stringify({ passed: summary.passed, failed: summary.failed }));
process.exit(summary.failed ? 1 : 0);
