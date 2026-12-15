// Prerender step of `npm run build` (after the client build and the SSR build of src/entry-server.tsx).
// Writes one HTML file per route with its own head tags and, depending on the route's render mode,
// its content (hydrate, static) or a <noscript> summary (client); then 404.html, robots.txt,
// sitemap.xml, llms.txt and, when configured, the IndexNow key file. Removes dist-ssr at the end.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "dist");
const ssrDir = join(here, "dist-ssr");
const ssr = await import(pathToFileURL(join(ssrDir, "entry-server.js")).href);

const env = process.env;
if (env.VITE_CUBETWIN_PACKAGE === "1") throw new Error("prerender.mjs is for the hosted site; lab packages are built by scripts/build-labs.mjs.");
const ctx = ssr.headContextFromEnv(env);
const siteUrl = ctx.siteUrl;
const manifest = JSON.parse(readFileSync(join(dist, ".vite/manifest.json"), "utf8"));
const analytics = manifest["src/analytics-entry.ts"];
if (!analytics) throw new Error("Missing analytics entry in build manifest");
const analyticsTags = [...(analytics.css ?? []).map(f => `<link rel="stylesheet" href="/${f}" />`), `<script type="module" src="/${analytics.file}"></script>`].join("\n");
const template = readFileSync(join(dist, "index.html"), "utf8");
const block = new RegExp(`${ssr.SEO_START}[\\s\\S]*?${ssr.SEO_END}`);
if (!block.test(template)) throw new Error("dist/index.html has no seo block; was it built by vite.config.ts?");
if (!template.includes('<div id="root"></div>')) throw new Error('dist/index.html has no empty <div id="root"></div>.');
if (!template.includes('<meta charset="UTF-8" />')) throw new Error('dist/index.html has no <meta charset="UTF-8" /> (the static pages\' logo line goes after it).');

// Content stays visible without JavaScript: the landing page's scroll reveals start hidden.
const NOSCRIPT_STYLE = "<noscript><style>.lp-reveal{opacity:1!important;transform:none!important}</style></noscript>";

function page(meta, { noindex = false } = {}) {
  let html = template.replace(block, ssr.headTags(meta, { ...ctx, noindex, faq: ssr.faqFor(meta.path) }));
  const lp = meta.kind !== "app" && meta.kind !== "learning" && meta.kind !== "tutorial";
  if (lp) html = html.replace('<html lang="en">', '<html lang="en" class="lp-root">');
  if (meta.render === "hydrate") {
    html = html.replace('<div id="root"></div>', `<div id="root" data-prerender="hydrate" data-path="${meta.path}">${ssr.renderPage(meta.path)}</div>`).replace("</head>", `  ${NOSCRIPT_STYLE}\n  </head>`);
  } else if (meta.render === "static") {
    html = html.replace('<div id="root"></div>', `<div id="root" data-prerender="static">${noindex ? ssr.renderPage("/404") : ssr.renderPage(meta.path)}</div>`)
      // No app on static pages: drop the app entry and its preloads; keep the stylesheet.
      .replace(/\s*<script type="module"[^>]*><\/script>/g, "")
      .replace(/\s*<link rel="modulepreload"[^>]*>/g, "")
      // One inline line marks <html data-brand> on a co-branded host before the page is drawn (design/brand.ts).
      .replace('<meta charset="UTF-8" />', `<meta charset="UTF-8" />\n    ${ssr.hostBrandScript()}`);
  } else {
    const summary = ssr.renderNoscript(meta.path);
    if (summary) html = html.replace('<div id="root"></div>', `<noscript>${summary}</noscript>\n    <div id="root"></div>`);
  }
  return html.replace("</head>", `${analyticsTags}\n</head>`);
}

const write = (rel, text) => { const f = join(dist, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text); return rel; };
const written = [];
for (const meta of ssr.ROUTES) written.push(write(meta.path === "/" ? "index.html" : join(meta.path, "index.html"), page(meta)));
written.push(write("404.html", page(ssr.NOT_FOUND, { noindex: true })));
written.push(write("robots.txt", ssr.robotsTxt(siteUrl, ssr.trainingPolicyFromEnv(env))));
written.push(write("llms.txt", ssr.llmsTxt(siteUrl, ssr.llmsFacts())));
if (siteUrl) written.push(write("sitemap.xml", ssr.sitemapXml(siteUrl)));
const indexNow = ssr.indexNowKeyFromEnv(env);
if (indexNow) written.push(write(`${indexNow}.txt`, indexNow));

rmSync(join(dist, ".vite"), { recursive: true, force: true });
rmSync(ssrDir, { recursive: true, force: true });
console.log(`prerender: ${written.length} files${siteUrl ? ` for ${siteUrl}` : " (no SITE_URL: relative URLs, no canonical, no sitemap)"}`);
for (const w of written) console.log(`  ${w}`);
