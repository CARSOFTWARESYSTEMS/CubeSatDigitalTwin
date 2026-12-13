// Extract "#region excerpt:<name>" blocks from the TS and Python sources into
// packages/experience/src/generated/excerpts.json, so the Keynote and lessons
// show the REAL source (with file and line numbers) without bundler raw imports.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { relative } from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const files = [
  "packages/core/src/solar.ts", "packages/core/src/eclipse.ts", "packages/core/src/orbit.ts", "packages/core/src/simulate.ts",
  "packages/core/src/thermal.ts", "packages/core/src/spacecraft.ts", "packages/core/src/sun.ts",
  "packages/core/src/estimation.ts", "packages/core/src/synthetic.ts", "packages/core/src/fit.ts", "packages/core/src/sensors.ts", "packages/core/src/flightsw.ts", "packages/core/src/kepler.ts", "packages/core/src/frames.ts", "packages/core/src/integrators.ts", "packages/core/src/perturbations.ts", "packages/core/src/shadow.ts", "packages/core/src/solar-spectrum.ts", "packages/core/src/eps/pv.ts", "packages/core/src/eps/buck.ts", "packages/core/src/eps/battery-ecm.ts", "packages/core/src/battery-twin/pack-twin.ts", "packages/core/src/battery-twin/network.ts", "packages/core/src/battery-lab.ts", "packages/core/src/ecm-estimation.ts", "packages/core/src/battery-ageing.ts", "packages/core/src/power-chain.ts", "packages/core/src/survival.ts", "packages/core/src/eps/load-switch.ts", "packages/core/src/thermal-optics.ts", "packages/core/src/thermal-network.ts", "packages/core/src/thermal-3u.ts", "packages/core/src/thermal-coupled.ts", "packages/core/src/attitude-dynamics.ts", "packages/core/src/obc.ts",
  "python/cubesat_twin/solar.py", "python/cubesat_twin/eclipse.py", "python/cubesat_twin/orbit.py", "python/cubesat_twin/simulate.py",
  "python/cubesat_twin/thermal.py", "python/cubesat_twin/spacecraft.py", "python/cubesat_twin/sun.py",
];
const out = {};
for (const f of files) {
  const lines = readFileSync(root + f, "utf8").split("\n");
  const lang = f.endsWith(".py") ? "py" : "ts";
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/#region excerpt:([\w-]+)/);
    if (!m) continue;
    const end = lines.findIndex((l, k) => k > i && l.includes(`#endregion excerpt:${m[1]}`));
    if (end < 0) throw new Error(`Unclosed excerpt ${m[1]} in ${f}`);
    (out[m[1]] ??= {})[lang] = { path: relative(root, root + f), firstLine: i + 2, lastLine: end, code: lines.slice(i + 1, end).join("\n") };
  }
}
const sorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
writeFileSync(root + "packages/experience/src/generated/excerpts.json", JSON.stringify(sorted, null, 1) + "\n");
// The battery engineering guide (and the standalone battery package) carries only the battery excerpts.
const BATTERY = ["ecm-step", "ecm-pack", "bms", "pack-run", "pack-twin", "network-solve", "cc-discharge", "ekf", "ageing", "lstsq", "eclipse"];
const battery = Object.fromEntries(BATTERY.map((k) => { if (!sorted[k]?.ts) throw new Error(`Battery excerpt ${k} missing`); return [k, { ts: sorted[k].ts }]; }));
writeFileSync(root + "packages/experience/src/generated/battery-excerpts.json", JSON.stringify(battery, null, 1) + "\n");
console.log("excerpts:", Object.keys(sorted).join(", "));
