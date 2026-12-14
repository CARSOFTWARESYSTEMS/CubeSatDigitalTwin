// SEO checks against a served production build (node scripts/serve-dist.mjs apps/web/dist 4180, built
// with SITE_URL set). HTTP: status codes, content types, canonical URLs, unique titles and descriptions,
// robots meta, JSON-LD, crawlable HTML before JavaScript, internal links, images, robots.txt,
// sitemap.xml, llms.txt, 404s, trailing-slash redirects and crawler user agents. Browser: console
// errors, hydration and horizontal overflow at 1440, 768 and 390 px.
//
// Usage: node scripts/seo-check.mjs [baseUrl=http://localhost:4180] [--origin=https://cubetwin.ev.engineer] [--out=docs/seo/evidence/seo-check.json]
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const args = process.argv.slice(2);
const base = (args.find((a) => !a.startsWith("--")) ?? "http://localhost:4180").replace(/\/$/, "");
const origin = (args.find((a) => a.startsWith("--origin="))?.slice(9) ?? "https://cubetwin.ev.engineer").replace(/\/$/, "");
const out = args.find((a) => a.startsWith("--out="))?.slice(6) ?? "docs/seo/evidence/seo-check.json";
const local = (u) => u.replace(origin, base);

const results = [];
const check = (name, pass, detail) => { results.push({ name, pass: !!pass, ...(detail === undefined ? {} : { detail }) }); console.log(`${pass ? "PASS" : "FAIL"}  ${name}${pass || detail === undefined ? "" : "  " + JSON.stringify(detail).slice(0, 400)}`); };
const get = async (u, init = {}) => { const r = await fetch(u, { redirect: "manual", ...init }); return { status: r.status, type: r.headers.get("content-type") ?? "", cache: r.headers.get("cache-control") ?? "", location: r.headers.get("location"), body: await r.text() }; };
const meta = (html, re) => html.match(re)?.[1];
const textWords = (html) => html.replace(/<head>[\s\S]*?<\/head>/, "").replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;

// ---------------------------------------------------------------- robots, sitemap, llms
const robots = await get(`${base}/robots.txt`);
check("robots.txt: 200 text/plain", robots.status === 200 && robots.type.startsWith("text/plain"), robots.status);
check("robots.txt: references the sitemap", robots.body.includes(`Sitemap: ${origin}/sitemap.xml`));
check("robots.txt: no Disallow for search or AI-search crawlers", !robots.body.split("# AI model training")[0].includes("Disallow"));
for (const ua of ["Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "GPTBot", "ClaudeBot", "Google-Extended"]) {
  check(`robots.txt: group for ${ua}`, robots.body.includes(`User-agent: ${ua}\n`));
}

const sm = await get(`${base}/sitemap.xml`);
check("sitemap.xml: 200 XML", sm.status === 200 && /xml/.test(sm.type), sm.status);
let xmlOk = null;
try { execFileSync("xmllint", ["--noout", "-"], { input: sm.body, stdio: ["pipe", "ignore", "pipe"] }); xmlOk = true; } catch (e) { xmlOk = e.code === "ENOENT" ? null : false; }
check("sitemap.xml: well-formed XML (xmllint)", xmlOk !== false, xmlOk === null ? "xmllint not installed; skipped" : undefined);
const locs = [...sm.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const imageLocs = [...sm.body.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)].map((m) => m[1]);
check("sitemap.xml: URLs are absolute on the canonical origin", locs.length > 0 && locs.every((u) => u.startsWith(`${origin}/`)), locs.filter((u) => !u.startsWith(`${origin}/`)));
check("sitemap.xml: no private, asset, download or API paths", !locs.some((u) => /\/(assets|downloads|api)\/|\.(zip|map|json)$|\/404/.test(u)));
check("sitemap.xml: every URL has lastmod", (sm.body.match(/<lastmod>/g) ?? []).length === locs.length);

const llms = await get(`${base}/llms.txt`);
check("llms.txt: 200 text/plain", llms.status === 200 && llms.type.startsWith("text/plain"), llms.status);

// ---------------------------------------------------------------- pages
const pages = {};
for (const loc of locs) {
  const r = await get(local(loc));
  const html = r.body;
  const path = new URL(loc).pathname;
  const ld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch { return null; } });
  const rootHtml = html.match(/<div id="root"[^>]*>([\s\S]*)<\/div>\s*<\/body>/)?.[1] ?? "";
  const noscript = html.match(/<noscript>([\s\S]*?)<\/noscript>\s*<div id="root">/)?.[1] ?? "";
  pages[path] = {
    status: r.status, type: r.type, html,
    title: meta(html, /<title>([^<]*)<\/title>/), description: meta(html, /<meta name="description" content="([^"]*)"/),
    canonical: meta(html, /<link rel="canonical" href="([^"]*)"/), robots: meta(html, /<meta name="robots" content="([^"]*)"/),
    ogImage: meta(html, /<meta property="og:image" content="([^"]*)"/), ld,
    prerender: meta(html, /<div id="root" data-prerender="([^"]*)"/) ?? "client",
    words: textWords(rootHtml || noscript), h1: /<h1[\s>]/.test(rootHtml || noscript),
    gtag: (html.match(/googletagmanager\.com\/gtag\/js/g) ?? []).length,
  };
}
const P = Object.entries(pages);
check("pages: every sitemap URL returns 200 text/html", P.every(([, p]) => p.status === 200 && p.type.startsWith("text/html")), P.filter(([, p]) => p.status !== 200).map(([k, p]) => [k, p.status]));
check("pages: canonical equals the sitemap URL", P.every(([path, p]) => p.canonical === new URL(path, `${origin}/`).toString()), P.filter(([path, p]) => p.canonical !== new URL(path, `${origin}/`).toString()).map(([k, p]) => [k, p.canonical]));
check("pages: unique titles", new Set(P.map(([, p]) => p.title)).size === P.length);
check("pages: unique descriptions", new Set(P.map(([, p]) => p.description)).size === P.length);
check("pages: no noindex", P.every(([, p]) => p.robots && !p.robots.includes("noindex")), P.filter(([, p]) => p.robots?.includes("noindex")).map(([k]) => k));
check("pages: max-image-preview:large", P.every(([, p]) => p.robots?.includes("max-image-preview:large")));
check("pages: JSON-LD present and parses", P.every(([, p]) => p.ld.length === 1 && p.ld[0] && Array.isArray(p.ld[0]["@graph"])), P.filter(([, p]) => !(p.ld.length === 1 && p.ld[0])).map(([k]) => k));
check("pages: h1 in the HTML before JavaScript (content or <noscript>)", P.every(([, p]) => p.h1), P.filter(([, p]) => !p.h1).map(([k]) => k));
check("pages: crawlable text before JavaScript (≥ 150 words)", P.every(([, p]) => p.words >= 150), Object.fromEntries(P.map(([k, p]) => [k, p.words])));
check("pages: at most one analytics loader per page", P.every(([, p]) => p.gtag <= 1));
// Static pages carry the small analytics script only, never the app.
const appScripts = (p) => [...p.html.matchAll(/<script type="module"[^>]*src="([^"]*)"/g)].map((m) => m[1]).filter((src) => !/\/analytics-[^/]*\.js$/.test(src));
check("pages: static pages ship no app bundle", P.filter(([, p]) => p.prerender === "static").every(([, p]) => appScripts(p).length === 0), P.filter(([, p]) => p.prerender === "static" && appScripts(p).length).map(([k, p]) => [k, appScripts(p)]));

// ---------------------------------------------------------------- 404s and redirects
for (const p of ["/does-not-exist", "/research/unknown-slug", "/experiment/unknown", "/docs/unknown-page", "/assets/missing.js", "/platform/extra"]) {
  const r = await get(`${base}${p}`);
  check(`404: ${p}`, r.status === 404, r.status);
}
const nf = await get(`${base}/does-not-exist`);
check("404: branded HTML page with noindex and links home", /text\/html/.test(nf.type) && nf.body.includes("noindex") && nf.body.includes('href="/"'));
const slash = await get(`${base}/docs/battery/`);
check("trailing slash: 308 to the canonical path", slash.status === 308 && slash.location === "/docs/battery", [slash.status, slash.location]);
// Legacy addresses of the tutorial-oriented site: permanent redirects that keep the query string.
for (const [from, to] of [["/tutorial", "/research"], ["/lesson", "/research"], ["/lesson/orientation-energy-autonomy?x=1", "/research/orientation-energy-autonomy?x=1"]]) {
  const r = await get(`${base}${from}`);
  check(`legacy redirect: ${from} → ${to}`, r.status === 308 && r.location === to, [r.status, r.location]);
}

// ---------------------------------------------------------------- crawler user agents
for (const ua of ["Googlebot/2.1 (+http://www.google.com/bot.html)", "Mozilla/5.0 (compatible; bingbot/2.0)", "GPTBot/1.1", "OAI-SearchBot/1.0", "ClaudeBot/1.0", "Claude-SearchBot/1.0", "PerplexityBot/1.0"]) {
  const r = await get(`${base}/docs/solar-array`, { headers: { "user-agent": ua } });
  check(`user agent ${ua.split("/")[0]}: 200 with the same HTML`, r.status === 200 && r.body === pages["/docs/solar-array"]?.html);
}

// ---------------------------------------------------------------- internal links and images
const hrefs = new Set();
const imgs = new Set();
for (const [, p] of P) {
  for (const m of p.html.matchAll(/href="(\/[^"#?]*)/g)) if (!/\.(css|js|svg|png|webmanifest)$/.test(m[1])) hrefs.add(m[1]);
  for (const m of p.html.matchAll(/<img [^>]*src="([^"]+)"/g)) imgs.add(m[1]);
  if (p.ogImage) imgs.add(p.ogImage);
  for (const m of JSON.stringify(p.ld).matchAll(/"contentUrl":"([^"]+)"/g)) imgs.add(m[1]);
}
for (const u of imageLocs) imgs.add(u);
const broken = [];
for (const h of hrefs) { const r = await get(`${base}${h}`); if (r.status !== 200) broken.push([h, r.status]); }
check(`internal links: ${hrefs.size} distinct links resolve with 200`, broken.length === 0, broken);
const badImg = [];
for (const src of imgs) {
  const r = await fetch(local(src.startsWith("/") ? `${base}${src}` : src), { method: "GET" });
  const type = r.headers.get("content-type") ?? "";
  await r.arrayBuffer();
  if (r.status !== 200 || !type.startsWith("image/")) badImg.push([src, r.status, type]);
}
check(`images: ${imgs.size} image URLs return 200 with an image content type`, badImg.length === 0, badImg);
const og = await fetch(`${base}/images/seo/cubetwin-og-image.png`);
check("images: Open Graph image cached for a day", (og.headers.get("cache-control") ?? "").includes("max-age=86400"), og.headers.get("cache-control"));

// ---------------------------------------------------------------- browser
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const browserPaths = ["/", "/platform", "/hardware", "/keynote", "/research", "/research/orientation-energy-autonomy", "/experiment/eclipse-survival", "/docs", "/docs/orbit-and-eclipse", "/docs/battery", "/about", "/contact", "/does-not-exist"];
const sizes = [{ n: "desktop", width: 1440, height: 900 }, { n: "tablet", width: 768, height: 1024 }, { n: "phone", width: 390, height: 844 }];
const errors = {};
const overflow = {};
for (const s of sizes) {
  const ctx = await browser.newContext({ viewport: { width: s.width, height: s.height } });
  for (const p of browserPaths) {
    const page = await ctx.newPage();
    const errs = [];
    page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
    page.on("pageerror", (e) => errs.push(`pageerror: ${String(e).slice(0, 200)}`));
    await page.goto(`${base}${p}`, { waitUntil: "load" });
    await page.waitForTimeout(p === "/" || p === "/platform" || p === "/hardware" || p.startsWith("/experiment") || p.startsWith("/research/") ? 3500 : 1200);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    // A missing resource (the 404 page's own status) is not an error of the page.
    errors[`${s.n} ${p}`] = errs.filter((e) => !(p === "/does-not-exist" && /404/.test(e)));
    overflow[`${s.n} ${p}`] = ov;
    await page.close();
  }
  await ctx.close();
}
check("browser: no console errors on any page at three sizes", Object.values(errors).every((e) => e.length === 0), Object.fromEntries(Object.entries(errors).filter(([, e]) => e.length)));
check("browser: no horizontal overflow at 1440, 768 and 390 px", Object.values(overflow).every((v) => v <= 0), Object.fromEntries(Object.entries(overflow).filter(([, v]) => v > 0)));
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
  const page = await ctx.newPage();
  const seen = {};
  for (const p of ["/", "/research", "/docs/thermal-control", "/about", "/contact", "/platform", "/hardware"]) {
    await page.goto(`${base}${p}`, { waitUntil: "load" });
    seen[p] = await page.evaluate(() => ({ h1: document.querySelector("h1")?.textContent?.trim().slice(0, 60) ?? null, visibleText: document.body.innerText.length }));
  }
  check("no JavaScript: pages show their h1 and text", Object.values(seen).every((v) => v.h1 && v.visibleText > 300), seen);
  await ctx.close();
}
await browser.close();

const passed = results.filter((r) => r.pass).length;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ run: new Date().toISOString(), base, origin, passed, failed: results.length - passed, results }, null, 1) + "\n");
console.log(JSON.stringify({ passed, failed: results.length - passed, out }));
process.exitCode = results.length === passed ? 0 : 1;
