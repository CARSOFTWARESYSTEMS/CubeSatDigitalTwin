// H0 audit evidence: the current CT-REF-3U model in the standalone lab view.
import { chromium } from "playwright";
const base = process.argv[2] ?? "http://localhost:5173";
const out = process.argv[3];
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e).slice(0, 160)));
await page.goto(base + "/");
await page.waitForTimeout(5000);
const shot = async (n) => { await page.waitForTimeout(1800); await page.screenshot({ path: `${out}/${n}.png` }); };
const canvas = page.locator("canvas").first();
const box = await canvas.boundingBox();
const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
await shot("01-assembled");
const setRange = async (label, v) => page.evaluate(([label, v]) => {
  const l = [...document.querySelectorAll("label")].find((x) => x.textContent.trim().startsWith(label));
  const i = l.querySelector("input"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  set.call(i, String(v)); i.dispatchEvent(new Event("input", { bubbles: true }));
}, [label, v]);
await setRange("Exploded", 1);
await shot("02-exploded");
await page.getByLabel("X-ray").check();
await shot("03-exploded-xray");
await page.getByLabel("X-ray").uncheck();
// Zoom towards the exploded stack.
await page.mouse.move(cx, cy);
for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -300); await page.waitForTimeout(120); }
await shot("04-exploded-closeup");
for (let i = 0; i < 5; i++) { await page.mouse.wheel(0, -300); await page.waitForTimeout(120); }
await shot("05-exploded-macro");
await page.getByRole("button", { name: "Electrical Power System board" }).click();
await shot("06-eps-selected-inspector");
await page.getByRole("button", { name: "Close" }).click();
await page.getByRole("button", { name: "Battery pack (2S Li-ion)" }).click();
await shot("07-battery-selected-inspector");
await browser.close();
console.log(JSON.stringify({ errors }));
