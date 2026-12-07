// Measures every derivation equation (KaTeX glyph boxes) against its column at the research level.
// Usage: WAIT=1500 node scripts/probe-equations.mjs http://127.0.0.1:5191 360 <slug> [<slug>...]   (Q="?preview=1" for unaccepted lessons)
import { chromium } from "playwright";
const [base, w, ...slugs] = process.argv.slice(2);
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: +w, height: 844 }, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem("cubetwin.level", "research"); } catch { /* */ } });
const p = await ctx.newPage();
for (const slug of slugs) {
  await p.goto(`${base}/research/${slug}${process.env.Q ?? ""}`, { waitUntil: "networkidle" });
  // lessons that compute in workers show a loading shell first: wait for the real Derive stage
  await p.waitForSelector("#derive", { timeout: 90000 });
  await p.evaluate(() => document.getElementById("derive")?.scrollIntoView());
  await p.waitForTimeout(300);
  for (const btn of await p.locator("#derive button", { hasText: "Show all" }).all()) await btn.click().catch(() => {});
  await p.waitForTimeout(+process.env.WAIT || 200);
  const r = await p.evaluate(() => [...document.querySelectorAll(".ct-deriv-eq")].map((e) => {
    const box = e.getBoundingClientRect();
    let right = box.left;
    e.querySelectorAll(".katex-html .base").forEach((x) => { right = Math.max(right, x.getBoundingClientRect().right); });
    return Math.round(right - box.left - e.clientWidth) + "@" + (e.firstElementChild.style.fontSize || "1") + "/" + e.clientWidth + "/" + e.firstElementChild.offsetWidth;
  }));
  const bad = r.map((d, i) => parseInt(d) > 1 ? `#${i + 1}+${d}px` : null).filter(Boolean);
  console.log(slug.padEnd(42), r.length, "equations", bad.length ? "OVERFLOW " + bad.join(" ") : "ok");
}
await b.close();
