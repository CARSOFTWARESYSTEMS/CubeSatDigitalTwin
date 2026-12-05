// Simulation runtime measurement (not a pass/fail test): writes artifacts/simulation-timing.json.
// Run: CUBETWIN_TIMING=1 npx vitest run scripts/time-simulation.test.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { test } from "vitest";
import { applyOverrides, orbitalPeriod, scenarioParameters, semiMajorAxis, simulate } from "@cubetwin/core";

test.runIf(process.env.CUBETWIN_TIMING === "1")("simulation runtime", () => {
  const T = orbitalPeriod(semiMajorAxis(500e3));
  const cases = [
    { name: "nominal, 24 h, dt 10 s", id: "nominal", dur: 86400 },
    { name: "nadir-science, 24 h, dt 10 s", id: "nadir-science", dur: 86400 },
    { name: "nadir-science, 50 orbits, dt 10 s", id: "nadir-science", dur: 50 * T },
    { name: "nominal, 14 days, dt 10 s", id: "nominal", dur: 14 * 86400 },
  ];
  const out = cases.map((c) => {
    const p = applyOverrides(scenarioParameters(c.id), { simulation: { duration: c.dur } });
    simulate(p); // warm-up
    const runs: number[] = [];
    let samples = 0;
    for (let i = 0; i < 5; i++) { const t0 = performance.now(); const r = simulate(p); runs.push(performance.now() - t0); samples = r.samples.length; }
    runs.sort((a, b) => a - b);
    return { case: c.name, samples, medianMs: runs[2], minMs: runs[0], maxMs: runs[4] };
  });
  mkdirSync("artifacts", { recursive: true });
  writeFileSync("artifacts/simulation-timing.json", JSON.stringify({ runtime: `Node ${process.version} (Vitest)`, results: out }, null, 1));
});
