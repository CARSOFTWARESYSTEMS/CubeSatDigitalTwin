// Scientific regression check of /experiment/eclipse-survival (documentation/19, §14): for a fixed set of
// configurations, every engine value the page shows (data-metric attributes, unrounded) and a hash of the
// downloaded run JSON (metrics, energy ledger, per-orbit summary, events, configuration). Run it against the
// build before and after a UI change and compare the two files: any difference must be explained.
//
// Usage: node scripts/experiment-regression.mjs <baseUrl> <out.json>
//        node scripts/experiment-regression.mjs --compare <before.json> <after.json>
import { chromium } from "playwright";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

if (process.argv[2] === "--compare") {
  const [a, b] = [process.argv[3], process.argv[4]].map((f) => JSON.parse(readFileSync(f, "utf8")));
  let diffs = 0, values = 0;
  for (const ca of a.cases) {
    const cb = b.cases.find((x) => x.label === ca.label);
    if (!cb) { console.log(`MISSING  ${ca.label}`); diffs++; continue; }
    for (const [k, v] of Object.entries(ca.metrics)) { values++; if (cb.metrics[k] !== v) { diffs++; console.log(`DIFF  ${ca.label}  ${k}: ${v} → ${cb.metrics[k]}`); } }
    for (const k of Object.keys(cb.metrics)) if (!(k in ca.metrics)) console.log(`NEW   ${ca.label}  ${k} = ${cb.metrics[k]}`);
    if (ca.runHash !== cb.runHash) { diffs++; console.log(`DIFF  ${ca.label}  run JSON hash`); }
    if (JSON.stringify(ca.compare) !== JSON.stringify(cb.compare)) { diffs++; console.log(`DIFF  ${ca.label}  comparison table`); }
  }
  console.log(`${a.cases.length} cases, ${values} values and ${a.cases.length} run files compared: ${diffs} differences`);
  process.exit(diffs ? 1 : 0);
}

const base = (process.argv[2] ?? "http://127.0.0.1:4180").replace(/\/$/, "");
const out = process.argv[3] ?? "experiment-regression.json";
const radio = (page, name) => page.locator(".ctk-flagship").getByRole("radio", { name, exact: true }).click();
const range = (page, label, v) => page.locator(".ctk-flagship label", { hasText: label }).locator("input[type=range]").fill(String(v));
const CASES = [
  { label: "nominal · 1 orbit (page default)", steps: [] },
  { label: "nominal · 15 orbits", steps: [(p) => radio(p, "15 orbits")] },
  { label: "nominal · 50 orbits", steps: [(p) => radio(p, "50 orbits")] },
  { label: "nominal · 7 days", steps: [(p) => radio(p, "7 days")] },
  { label: "nominal · 14 days", steps: [(p) => radio(p, "14 days")] },
  { label: "increased demand, nadir · 15 orbits", steps: [(p) => radio(p, "Increased demand, nadir"), (p) => radio(p, "15 orbits")] },
  { label: "degraded battery · 15 orbits", steps: [(p) => radio(p, "Degraded battery"), (p) => radio(p, "15 orbits")] },
  { label: "reduced power · 15 orbits", steps: [(p) => radio(p, "Reduced power"), (p) => radio(p, "15 orbits")] },
  { label: "nominal · 15 orbits · tumbling", steps: [(p) => radio(p, "15 orbits"), (p) => p.locator(".ctk-flagship label", { hasText: "Attitude" }).locator("select").selectOption("tumbling")] },
  { label: "nominal · 15 orbits · SOH 50 %", steps: [(p) => radio(p, "15 orbits"), (p) => range(p, "Battery state of health", 0.5)] },
  { label: "nominal · 15 orbits · payload duty 60 %", steps: [(p) => radio(p, "15 orbits"), (p) => range(p, "Payload duty", 0.6)] },
  { label: "nominal · 15 orbits · four attitudes", steps: [(p) => radio(p, "15 orbits"), (p) => p.locator(".ctk-flagship").getByRole("radio", { name: "Compare four attitudes" }).click()] },
  { label: "nominal · 15 orbits · four scenarios", steps: [(p) => radio(p, "15 orbits"), (p) => p.locator(".ctk-flagship").getByRole("radio", { name: "Compare four scenarios" }).click()] },
];

const idle = (page) => page.waitForFunction(() => document.querySelector(".ctk-flagship")?.getAttribute("aria-busy") === "false", null, { timeout: 180000 });
const browser = await chromium.launch();
const cases = [];
for (const c of CASES) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 200)); });
  await page.goto(`${base}/experiment/eclipse-survival`, { waitUntil: "load" });
  await idle(page);
  for (const s of c.steps) { await s(page); await idle(page); }
  // Unrounded engine values on the page; instant (time-dependent) readouts are excluded.
  const metrics = await page.evaluate(() => {
    const o = {};
    for (const e of document.querySelectorAll(".ctk-flagship [data-metric]")) {
      const k = e.getAttribute("data-metric");
      if (/^(instant|pvFace)/.test(k)) continue;
      const v = Number(e.getAttribute("data-value"));
      if (k in o && o[k] !== v) o[`${k}#conflict`] = v; else o[k] = v;
    }
    return o;
  });
  const compare = await page.locator(".ctk-compare tbody tr").allInnerTexts().catch(() => []);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.locator(".ctk-flagship").getByRole("button", { name: "Download run (JSON)", exact: true }).click()]);
  const run = JSON.parse(readFileSync(await dl.path(), "utf8"));
  const stable = { config: run.config, metrics: run.metrics, ledger: run.ledger, orbits: run.orbits, events: run.events, params: run.parameters ?? run.params };
  const runHash = createHash("sha256").update(JSON.stringify(stable)).digest("hex");
  cases.push({ label: c.label, metrics, compare, runHash, runFile: dl.suggestedFilename(), consoleErrors: errors });
  console.log(`${c.label}: ${Object.keys(metrics).length} values, run ${runHash.slice(0, 12)}${compare.length ? `, ${compare.length} comparison rows` : ""}${errors.length ? `, ${errors.length} console errors` : ""}`);
  await ctx.close();
}
await browser.close();
writeFileSync(out, JSON.stringify({ base, date: new Date().toISOString(), cases }, null, 1));
