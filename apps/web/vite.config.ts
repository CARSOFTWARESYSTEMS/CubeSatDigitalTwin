import { defineConfig, loadEnv, type Plugin } from "vite";
import { analyticsConfig } from "./src/analytics/config.ts";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { headContextFromEnv } from "./src/seo/env.ts";
import { headTags } from "./src/seo/head.ts";
import { ROUTES, routeMeta } from "./src/seo/routes.ts";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Inside a downloaded lab package "/" opens the platform and nothing points at a hosted site.
const IN_PACKAGE = process.env.VITE_CUBETWIN_PACKAGE === "1";

// Search and social metadata (src/seo/). This plugin writes the root page's head tags into
// index.html for the dev server and the client build. `npm run build` then runs prerender.mjs,
// which writes every route's HTML (head tags, prerendered content or a <noscript> summary),
// 404.html, robots.txt, sitemap.xml and llms.txt from the SSR build of src/entry-server.tsx.
function seo(): Plugin {
  return {
    name: "cubetwin-seo",
    transformIndexHtml(html) {
      const meta = IN_PACKAGE ? routeMeta("/platform")! : ROUTES[0]!;
      return html.replace(/<!-- seo:? [\s\S]*?<!-- \/seo -->/, headTags(meta, headContextFromEnv(process.env)));
    },
  };
}

// Standalone, offline-capable CubeTwin app. Assets (Earth textures) are served
// from the repository's assets/ folder; nothing is fetched from a CDN.
export default defineConfig(({ isSsrBuild, mode, command }) => {
  const env = { ...loadEnv(mode, r("."), ""), ...process.env };
  const scan = (p: string): string[] => readdirSync(p, { withFileTypes: true }).flatMap(e => e.isDirectory() ? scan(join(p, e.name)) : /\.(tsx?|json)$/.test(e.name) ? [readFileSync(join(p, e.name), "utf8")] : []);
  const source = [...scan(r("src")), ...scan(r("../../packages/experience/src"))].join("\n");
  const ctas = [...source.matchAll(/data-cta="([a-zA-Z0-9_-]+)"/g)].map(m => m[1]!);
  const hosts = [...source.matchAll(/https:\/\/([a-zA-Z0-9.-]+)/g)].map(m => m[1]!);
  return ({
  define: { __CT_ANALYTICS_CONFIG__: JSON.stringify(analyticsConfig(env, command === "build", ctas, hosts)) },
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
  build: isSsrBuild
    // Build-time renderer only (dist-ssr is deleted by prerender.mjs): no public assets, no source maps.
    ? { outDir: "dist-ssr", copyPublicDir: false, sourcemap: false, emptyOutDir: true }
    : { outDir: "dist", sourcemap: true, manifest: true, rollupOptions: { input: { main: r("index.html"), analytics: r("src/analytics-entry.ts") } }, chunkSizeWarningLimit: 2000 },
});
});
