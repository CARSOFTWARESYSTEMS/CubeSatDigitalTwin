import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

// Standalone, offline-capable CubeTwin app. Assets (Earth textures) are served
// from the repository's assets/ folder; nothing is fetched from a CDN.
export default defineConfig({
  plugins: [react()],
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
