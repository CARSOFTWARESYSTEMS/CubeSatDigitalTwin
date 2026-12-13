import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@cubetwin/core": r("./packages/core/src/index.ts"),
      "@cubetwin/three": r("./packages/three/src/index.ts"),
      "@cubetwin/experience": r("./packages/experience/src/index.ts"),
      "@cubetwin/spec": r("./spec"),
      "@repo": r("."),
    },
  },
  test: {
    include: ["packages/*/src/**/*.test.{ts,tsx}", "apps/web/src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts", "standalone/*/src/**/*.test.ts"],
    environment: "node",
    testTimeout: 30_000,
  },
});
