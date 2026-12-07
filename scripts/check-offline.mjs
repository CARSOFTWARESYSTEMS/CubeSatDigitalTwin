// Offline check: load pages from a local static server with every non-local request
// blocked, and report blocked requests, console errors and whether content rendered.
// Usage: node scripts/check-offline.mjs http://localhost:8765 /research/orientation-energy-autonomy/ /keynote/#8 /research/
import { chromium } from "playwright";
const [base, ...paths] = process.argv.slice(2);
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const blocked = [];
await ctx.route("**/*", (route) => {
  const u = new URL(route.request().url());
  if (u.hostname === "localhost" || u.hostname === "127.0.0.1") return route.continue();
  blocked.push(u.href); return route.abort();
});
const results = [];
for (const p of paths) {
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text().slice(0, 160)); });
  page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
  await page.goto(base + p, { waitUntil: "load" });
  await page.waitForTimeout(6000);
  const info = await page.evaluate(() => ({ h1: document.querySelector("h1")?.textContent ?? null, canvases: document.querySelectorAll("canvas").length, text: document.body.innerText.length }));
  results.push({ path: p, ...info, errors });
  await page.close();
}
await browser.close();
console.log(JSON.stringify({ blockedExternalRequests: blocked, results }, null, 1));
