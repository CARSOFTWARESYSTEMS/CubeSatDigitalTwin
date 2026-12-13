// Vite configuration of the standalone Battery Digital Twin. Inside the downloaded package the CubeTwin source files
// sit next to this file (packages/, spec/); in the CubeTwin repository this file is standalone/battery/vite.config.ts
// and the same files are two levels up. Either way the build uses those files as they are.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const here = fileURLToPath(new URL(".", import.meta.url));
const ROOT = existsSync(resolve(here, "packages/core/src")) ? here : resolve(here, "../..");
const pkg = JSON.parse(readFileSync(resolve(here, "package.json"), "utf8")) as { version: string };

export default defineConfig({
  root: here,
  publicDir: resolve(here, "public"),
  plugins: [react()],
  define: {
    // Read by the twin's Download dialog ("About this package") and the guide; the brand is the plain CubeTwin mark.
    "import.meta.env.VITE_CUBETWIN_STANDALONE": JSON.stringify("1"),
    "import.meta.env.VITE_CUBETWIN_RELEASE": JSON.stringify(pkg.version),
    "import.meta.env.VITE_CUBETWIN_BRAND": JSON.stringify("cubetwin"),
  },
  resolve: {
    alias: {
      "@repo": ROOT,
      "@cubetwin/core": resolve(ROOT, "packages/core/src/index.ts"),
      "@cubetwin/three": resolve(ROOT, "packages/three/src/index.ts"),
    },
  },
  server: { port: 5173, fs: { allow: [ROOT] } },
  preview: { port: 4173 },
  build: { outDir: resolve(here, "dist"), emptyOutDir: true, sourcemap: false, chunkSizeWarningLimit: 2000 },
});
