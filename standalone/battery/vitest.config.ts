// Tests of the standalone Battery Digital Twin: the battery engine's own tests, the guide's integrity tests and the
// package's examples (package-files.json lists them by repository path; in the package they keep those paths, except
// this package's own src/, which is at the top).
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const here = fileURLToPath(new URL(".", import.meta.url));
const inPackage = existsSync(resolve(here, "packages/core/src"));
const ROOT = inPackage ? here : resolve(here, "../..");
const files = JSON.parse(readFileSync(resolve(here, "package-files.json"), "utf8")) as { tests: string[] };
const tests = files.tests.map((t) => (inPackage ? t.replace(/^standalone\/battery\//, "") : t));

export default defineConfig({
  root: ROOT,
  resolve: {
    alias: {
      "@repo": ROOT,
      "@cubetwin/core": resolve(ROOT, "packages/core/src/index.ts"),
      "@cubetwin/three": resolve(ROOT, "packages/three/src/index.ts"),
      "@cubetwin/spec": resolve(ROOT, "spec"),
    },
  },
  test: { include: tests, environment: "node", testTimeout: 30_000 },
});
