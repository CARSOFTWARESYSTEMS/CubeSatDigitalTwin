// Screenshots of every stage of the flagship lesson at desktop and phone sizes.
// Usage: node scripts/capture-lesson.mjs [baseUrl] [outDir]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const base = process.argv[2] ?? "http://localhost:5173";
const out = process.argv[3] ?? "artifacts/lesson";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const errors = [];
for (const vp of [{ n: "desktop-1440", width: 1440, height: 900 }, { n: "phone-390", width: 390, height: 844 }]) {
  const page = await (await browser.newContext({ viewport: { width: vp.width, height: vp.height } })).newPage();
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${vp.n}: ${m.text().slice(0, 160)}`); });
  page.on("pageerror", (e) => errors.push(`${vp.n}: ${String(e).slice(0, 160)}`));
  await page.goto(`${base}/research/orientation-energy-autonomy`);
  await page.waitForTimeout(5000);
  await page.getByRole("radio", { name: /Research level/ }).click();
  await page.getByRole("button", { name: /Pointing at Earth loses about half/ }).click();
  await page.waitForTimeout(8000); // the research level runs a 68-run beta sweep in the worker
  for (let i = 1; i <= 8; i++) {
    await page.evaluate((n) => document.getElementById(`stage-${n}`)?.scrollIntoView({ block: "start" }), i);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${out}/${vp.n}-stage-${i}.png` });
  }
}
await browser.close();
console.log(JSON.stringify({ consoleErrors: errors }));
