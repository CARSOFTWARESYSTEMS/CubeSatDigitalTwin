// The preview picture that a chat, a mail or a post shows for a shared link: 1200 × 630 JPEG, one per page that
// people share. Composed from CubeTwin's own renders (Earth imagery: NASA) and the page's own words.
//   node scripts/build-share-images.mjs
import { readFileSync, statSync } from "node:fs";
import { chromium } from "playwright";

const A = "assets", FONT = `"SF Pro Display", Inter, system-ui, -apple-system, "Segoe UI", sans-serif`;
/** name: [picture, position, size, title, line] */
const PAGES = {
  quantum: ["images/seo/cubetwin-quantum-lab.webp", "50% 22%", "cover", "CubeTwin<br>Quantum Lab", "Quantum computing for satellite engineering"],
  presentation: ["landing/hero-poster.webp", "50% 44%", "cover", "Satellite Digital<br>Engineering", "From first principles to orbit. 49 slides."],
  "concept-design": ["images/quantum/vision.webp", "150px 78%", "auto 108%", "Concept Design", "From an idea on Earth to a mission in space. A film in 49 scenes."],
  keynote: ["images/quantum/q01.webp", "250px 50%", "auto 104%", "Digital Twin<br>Keynote", "Orbit, sunlight, eclipse and energy"],
};
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
for (const [name, [file, at, size, title, line]] of Object.entries(PAGES)) {
  const bg = `data:image/webp;base64,${readFileSync(`${A}/${file}`).toString("base64")}`;
  await page.setContent(`<!doctype html><meta charset="utf-8"><style>
    body { margin: 0; width: 1200px; height: 630px; overflow: hidden; background: #000; color: #f5f7fa; font-family: ${FONT}; -webkit-font-smoothing: antialiased; }
    .bg { position: absolute; inset: 0; background: url(${bg}) ${at} / ${size} no-repeat; }
    .sh { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(0,0,0,.92) 0%, rgba(0,0,0,.72) 40%, rgba(0,0,0,0) 72%), linear-gradient(0deg, rgba(0,0,0,.6), rgba(0,0,0,0) 36%); }
    .top { position: absolute; left: 64px; top: 56px; font: 600 26px/1 ${FONT}; letter-spacing: -.02em; }
    h1 { position: absolute; left: 64px; bottom: 168px; margin: 0; font: 600 84px/1.02 ${FONT}; letter-spacing: -.045em; }
    p { position: absolute; left: 64px; bottom: 116px; margin: 0; font: 500 27px/1.2 ${FONT}; letter-spacing: -.015em; color: rgba(245,247,250,.82); }
    .by { bottom: 56px; font-size: 22px; color: rgba(245,247,250,.62); } .by b { color: #fff; font-weight: 600; }
  </style><div class="bg"></div><div class="sh"></div>${at.includes("px") ? `<div class="sh" style="background:linear-gradient(90deg, #000 22%, rgba(0,0,0,0) 46%)"></div>` : ""}<div class="top">CubeTwin</div><h1>${title}</h1><p>${line}</p><p class="by"><b>Sudarshana Karkala</b> &nbsp;·&nbsp; <b>Gamyaa</b> Aero Systems</p>`);
  await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300);
  const out = `${A}/images/seo/cubetwin-share-${name}.jpg`;
  await page.screenshot({ path: out, type: "jpeg", quality: 86 });
  console.log(out, `${Math.round(statSync(out).size / 1024)} KB`);
}
await browser.close();
