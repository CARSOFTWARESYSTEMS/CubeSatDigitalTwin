// Social share image and icons for the hosted site, composed from the CubeTwin hero render
// (assets/landing/hero-poster.webp: CT-REF-3U rendered by the CubeTwin engine; Earth imagery NASA).
// Usage: node scripts/build-seo-images.mjs
// Writes assets/og/cubetwin-og.jpg (1200 x 630), assets/favicon.svg, assets/favicon-32.png,
// assets/apple-touch-icon.png (180 x 180) and assets/icon-512.png.
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const assets = `${root}assets`;
mkdirSync(`${assets}/og`, { recursive: true });

// A 3U CubeSat glyph: aluminium top, two solar faces split into three units, two antennas.
const FAVICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#03060b"/>
  <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="13.25" fill="none" stroke="#67e8f9" stroke-opacity="0.35" stroke-width="1.5"/>
  <path d="M19 19 9 11M45 19l10-8" stroke="#cbd5e1" stroke-width="1.6" stroke-linecap="round"/>
  <path d="M32 12 45 19 32 26 19 19Z" fill="#94a3b8"/>
  <path d="M19 19 32 26V54L19 47Z" fill="#1e40af"/>
  <path d="M32 26 45 19V47L32 54Z" fill="#2563eb"/>
  <path d="M19 28.3 32 35.3M19 37.7 32 44.7M32 35.3 45 28.3M32 44.7 45 37.7" stroke="#03060b" stroke-width="1.4"/>
  <path d="M32 12 45 19V47L32 54 19 47V19ZM19 19 32 26 45 19M32 26V54" fill="none" stroke="#e2e8f0" stroke-width="1.5" stroke-linejoin="round"/>
</svg>
`;
writeFileSync(`${assets}/favicon.svg`, FAVICON);

const hero = `data:image/webp;base64,${readFileSync(`${assets}/landing/hero-poster.webp`).toString("base64")}`;
const DISPLAY = `"SF Pro Display", "Inter Display", Inter, system-ui, -apple-system, "Segoe UI", sans-serif`;
const MONO = `"SF Mono", "JetBrains Mono", ui-monospace, Menlo, Consolas, monospace`;
const OG = `<!doctype html><html><head><meta charset="utf-8"><style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #03060b; -webkit-font-smoothing: antialiased; }
  .bg { position: absolute; inset: 0; background: url(${hero}) 50% 44% / cover no-repeat; }
  .scrim { position: absolute; inset: 0; background:
      linear-gradient(90deg, rgba(3,6,11,0.94) 0%, rgba(3,6,11,0.82) 34%, rgba(3,6,11,0.25) 62%, rgba(3,6,11,0) 78%),
      linear-gradient(0deg, rgba(3,6,11,0.7) 0%, rgba(3,6,11,0) 30%); }
  .brand { position: absolute; left: 72px; top: 58px; display: flex; align-items: center; gap: 14px; font: 600 26px/1 ${DISPLAY}; letter-spacing: -0.02em; color: #f8fafc; }
  .brand img { width: 40px; height: 40px; }
  .copy { position: absolute; left: 72px; top: 178px; width: 620px; }
  .eyebrow { font: 500 15px/1.4 ${MONO}; letter-spacing: 0.2em; text-transform: uppercase; color: #67e8f9; margin-bottom: 22px; }
  h1 { margin: 0; font: 700 96px/0.95 ${DISPLAY}; letter-spacing: -0.045em; color: #f8fafc; }
  p { margin: 26px 0 0; font: 400 31px/1.25 ${DISPLAY}; letter-spacing: -0.015em; color: #cbd5e1; }
  .note { position: absolute; right: 40px; bottom: 26px; font: 400 14px/1.3 ${DISPLAY}; color: rgba(203,213,225,0.62); }
  .rule { position: absolute; left: 72px; bottom: 58px; width: 64px; height: 2px; background: #22d3ee; border-radius: 2px; }
</style></head><body>
  <div class="bg"></div><div class="scrim"></div>
  <div class="brand"><img src="data:image/svg+xml;base64,${Buffer.from(FAVICON).toString("base64")}" alt="">CubeTwin</div>
  <div class="copy">
    <div class="eyebrow">Spacecraft engineering &amp; Digital Twin research</div>
    <h1>CubeSat<br>Digital Twin</h1>
    <p>From First Principles to Digital Twins.</p>
  </div>
  <div class="rule"></div>
  <div class="note">CT-REF-3U rendered by the CubeTwin engine · Earth imagery: NASA</div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(OG, { waitUntil: "load" });
await page.waitForTimeout(300);
await page.screenshot({ path: `${assets}/og/cubetwin-og.jpg`, type: "jpeg", quality: 88 });
for (const [name, size] of [["favicon-32.png", 32], ["apple-touch-icon.png", 180], ["icon-512.png", 512]]) {
  const icon = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  await icon.setContent(`<html><body style="margin:0;background:transparent">${FAVICON.replace("<svg ", `<svg width="${size}" height="${size}" `)}</body></html>`);
  await icon.screenshot({ path: `${assets}/${name}`, omitBackground: true });
}
await browser.close();
console.log("wrote assets/og/cubetwin-og.jpg, assets/favicon.svg, favicon-32.png, apple-touch-icon.png, icon-512.png");
