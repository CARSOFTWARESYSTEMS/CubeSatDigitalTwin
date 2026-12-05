import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { OG_IMAGE, ROUTES, SITE_NAME, routeMeta, structuredData, type RouteMeta } from "./src/seo.ts";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Inside a downloaded lab package "/" opens the platform and nothing points at a hosted site.
const IN_PACKAGE = process.env.VITE_CUBETWIN_PACKAGE === "1";
// Absolute URLs (canonical, og:url, og:image, sitemap) need the public origin: SITE_URL if set, otherwise
// Vercel's production domain (VERCEL_PROJECT_PRODUCTION_URL, a system variable available during Vercel builds).
// Local builds have neither and emit relative URLs, no canonical and no sitemap.
const SITE_URL = IN_PACKAGE ? undefined
  : process.env.SITE_URL?.replace(/\/+$/, "") || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined);

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const abs = (p: string) => (SITE_URL ? new URL(p, `${SITE_URL}/`).toString() : p);
const START = "<!-- seo:start -->";
const END = "<!-- seo:end -->";

function headTags(meta: RouteMeta, root: boolean): string {
  const tags = [`<title>${esc(meta.title)}</title>`, `<meta name="description" content="${esc(meta.description)}" />`];
  if (!IN_PACKAGE) {
    if (SITE_URL) tags.push(`<link rel="canonical" href="${abs(meta.path)}" />`, `<meta property="og:url" content="${abs(meta.path)}" />`);
    tags.push(
      `<meta property="og:type" content="website" />`,
      `<meta property="og:site_name" content="${esc(SITE_NAME)}" />`,
      `<meta property="og:title" content="${esc(meta.title)}" />`,
      `<meta property="og:description" content="${esc(meta.description)}" />`,
      `<meta property="og:image" content="${abs(OG_IMAGE.path)}" />`,
      `<meta property="og:image:type" content="${OG_IMAGE.type}" />`,
      `<meta property="og:image:width" content="${OG_IMAGE.width}" />`,
      `<meta property="og:image:height" content="${OG_IMAGE.height}" />`,
      `<meta property="og:image:alt" content="${esc(OG_IMAGE.alt)}" />`,
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="${esc(meta.title)}" />`,
      `<meta name="twitter:description" content="${esc(meta.description)}" />`,
      `<meta name="twitter:image" content="${abs(OG_IMAGE.path)}" />`,
      `<meta name="twitter:image:alt" content="${esc(OG_IMAGE.alt)}" />`,
    );
    if (root) tags.push(`<script type="application/ld+json">${JSON.stringify(structuredData(SITE_URL)).replace(/</g, "\\u003c")}</script>`);
  }
  return `${START}\n    ${tags.join("\n    ")}\n    ${END}`;
}

// Search and social metadata: the root page's tags go into index.html; at build time every other route
// gets its own copy of index.html with its own tags (link previews do not run JavaScript), plus
// robots.txt and, when the public origin is known, sitemap.xml.
function seo(): Plugin {
  let outDir = "";
  return {
    name: "cubetwin-seo",
    configResolved(c) { outDir = join(c.root, c.build.outDir); },
    transformIndexHtml(html) {
      const root = IN_PACKAGE ? routeMeta("/platform")! : ROUTES[0]!;
      return html.replace(/<!-- seo:? [\s\S]*?<!-- \/seo -->/, headTags(root, !IN_PACKAGE));
    },
    writeBundle() {
      if (IN_PACKAGE) return;
      const index = readFileSync(join(outDir, "index.html"), "utf8");
      const block = new RegExp(`${START}[\\s\\S]*?${END}`);
      for (const meta of ROUTES.slice(1)) {
        mkdirSync(join(outDir, meta.path), { recursive: true });
        writeFileSync(join(outDir, meta.path, "index.html"), index.replace(block, headTags(meta, false)));
      }
      writeFileSync(join(outDir, "robots.txt"), `User-agent: *\nAllow: /\n${SITE_URL ? `\nSitemap: ${abs("/sitemap.xml")}\n` : ""}`);
      if (SITE_URL) {
        const urls = ROUTES.map((m) => `  <url><loc>${abs(m.path)}</loc><priority>${m.priority.toFixed(1)}</priority></url>`).join("\n");
        writeFileSync(join(outDir, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`);
      }
    },
  };
}

// Standalone, offline-capable CubeTwin app. Assets (Earth textures) are served
// from the repository's assets/ folder; nothing is fetched from a CDN.
export default defineConfig({
  plugins: [react(), seo()],
  publicDir: r("../../assets"),
  resolve: {
    alias: {
      "@cubetwin/core": r("../../packages/core/src/index.ts"),
      "@cubetwin/three": r("../../packages/three/src/index.ts"),
      "@cubetwin/experience": r("../../packages/experience/src/index.ts"),
    },
  },
  server: { port: 5173, strictPort: true, fs: { allow: [r("../..")] } },
  preview: { port: 4173, strictPort: true },
  build: { outDir: "dist", sourcemap: true, chunkSizeWarningLimit: 2000 },
});
