// Assemble Lab 01 as an independent, offline research package and a deterministic ZIP.
// Sources are the repository's single sources of truth (spec/, python/, apps/web build);
// nothing is hand-copied. Usage: node scripts/build-labs.mjs
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const NAME = "cubetwin-lab-01-orientation-energy";
const out = join(root, "dist/labs", NAME);
const zipPath = join(root, "dist/labs", `${NAME}.zip`);
const FIXED_TIME = new Date("2026-12-04T00:00:00Z");
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: root, encoding: "utf8", ...opts }).trim();
const sha = (buf) => createHash("sha256").update(buf).digest("hex");

rmSync(out, { recursive: true, force: true });
rmSync(zipPath, { force: true });
mkdirSync(out, { recursive: true });

const copy = (from, to = from, filter) => cpSync(join(root, from), join(out, to), { recursive: true, filter: (src) => !/__pycache__|\.pytest_cache|\.venv|\.DS_Store|\.hypothesis/.test(src) && (!filter || filter(src)) });

// 1. Hand-written lab files and repository-level files
copy("labs/lab-01-orientation-energy/README.md", "README.md");
copy("labs/lab-01-orientation-energy/lab01_orientation_energy.ipynb", "lab01_orientation_energy.ipynb");
copy("LICENSE");
copy("THIRD_PARTY_NOTICES.md");
copy("documentation/11-REFERENCES.md", "REFERENCES.md");

// 2. Specifications, parameters, fixtures
copy("spec");
const models = readdirSync(join(root, "spec/models")).filter((f) => f.endsWith(".md") && f !== "README.md").sort();
writeFileSync(join(out, "MODEL.md"), `# Mathematical models (L1)\n\nAuthoritative specifications, each with its credibility card, are in \`spec/models\`:\n\n${models.map((m) => `- [${m}](spec/models/${m})`).join("\n")}\n\nScientific corrections applied in R1 (thermal control volume, battery capacity semantics, attitude conventions, Sun and beta modes, event handling) are summarised in VALIDATION.md and documented in the CubeTwin repository's documentation/13-SCIENTIFIC-CORRECTIONS.md.\n`);

// 3. Python reference implementation, tests and lockfiles
copy("python/cubesat_twin");
copy("python/tests");
for (const f of ["pyproject.toml", "uv.lock", "requirements.txt", "README.md"]) copy(`python/${f}`);

// 4. Scenarios
mkdirSync(join(out, "scenarios"), { recursive: true });
const scen = JSON.parse(readFileSync(join(root, "spec/parameters/reference-3u.scenarios.json"), "utf8"));
writeFileSync(join(out, "scenarios/lab01.json"), JSON.stringify({
  lab: NAME, mission: scen.mission, parameterVersion: scen.version,
  attitudeComparison: { attitudes: ["sun-face", "sun-edge", "nadir", "tumbling"], betaDeg: [-80, -60, -40, -20, 0, 20, 40, 60, 80], durationOrbits: 1 },
  multiOrbit: { scenarios: scen.scenarios.map((s) => s.id), durationOrbits: 50 }, scenarios: scen.scenarios,
}, null, 2) + "\n");

// 5. Sample dataset (SIMULATED) produced by the package's own Python engine
mkdirSync(join(out, "data"), { recursive: true });
const py = `
import csv, sys
sys.path.insert(0, ${JSON.stringify(join(out, "python"))})
from cubesat_twin import apply_overrides, orbital_period, scenario_parameters, semi_major_axis, simulate
T = orbital_period(semi_major_axis(500e3))
with open(${JSON.stringify(join(out, "data/sample_soc_fifty_orbits.csv"))}, "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["# origin=SIMULATED engine=cubesat_twin(Python) mission=CT-REF-3U; not measured data"])
    w.writerow(["scenario", "t_s", "soc", "bus_w", "served_w", "shadow", "mode"])
    for sid in ["nominal", "nadir-science", "degraded-battery", "reduced-load"]:
        r = simulate(apply_overrides(scenario_parameters(sid), {"simulation": {"duration": 50 * T}}))
        for s in r["samples"][::30]:
            w.writerow([sid, f"{s['t']:.3f}", f"{s['soc']:.6f}", f"{s['busW']:.6f}", f"{s['servedW']:.6f}", int(s["shadow"]), s["mode"]])
`;
run("python3", ["-I", "-B", "-c", py]); // -B: no __pycache__ inside the package

// 6. Expected results
mkdirSync(join(out, "expected"), { recursive: true });
const solar = JSON.parse(readFileSync(join(root, "spec/fixtures/solar.json"), "utf8"));
const cross = JSON.parse(readFileSync(join(root, "spec/fixtures/crossruntime-reference.json"), "utf8"));
writeFileSync(join(out, "expected/expected_results.json"), JSON.stringify({
  orbitAverageBusW: {
    source: "spec/fixtures/solar.json — independent orbit-plane quadrature (scripts/generate_fixtures.py); tolerance rel 1e-5",
    cases: solar.cases.filter((c) => c.inputs.attitude).map((c) => ({ attitude: c.inputs.attitude, betaDeg: c.inputs.betaDeg, expectedW: c.expected.orbitAverageBusW })),
  },
  scenarios24h: {
    source: "spec/fixtures/crossruntime-reference.json — TypeScript engine outputs; Python must agree within rel 1e-9 (agreement, not independent verification)",
    cases: cross.cases.filter((c) => c.id.endsWith("-24h")).map((c) => ({ id: c.id, finalSoc: c.metrics.finalSoc, minSoc: c.metrics.minSoc, meanBusW: c.metrics.meanBusW, safeEntries: c.metrics.safeEntries })),
  },
}, null, 2) + "\n");

// 7. Validation statement
writeFileSync(join(out, "VALIDATION.md"), `# Verification and validation status

**Verification (does the code solve the equations?).** \`python/tests\` checks the Python implementation against independently derived fixtures (closed forms and a separate quadrature program that imports neither implementation), conservation of energy (ledger closure ≤ 1e-9 Wh), the thermal ledger identity, property-based invariants (Hypothesis), RK4 convergence order and agreement with the TypeScript engine (rel 1e-9). Run \`python -m pytest python/tests\` to reproduce.

**Validation (do the equations represent reality?).** None. No measured data from an identified physical asset exists for CT-REF-3U. CubeTwin's internal maturity for these models is M2 (integrated simulation). An operational, asset-specific Digital Twin requires asset data, synchronization and validation for a stated purpose.

**Scientific corrections applied in R1:** a single thermal control volume with a term-by-term ledger; explicit battery capacity semantics (nominal, effective, stored, SOH); complete attitude conventions (tumbling is a statistical average); mutually exclusive Sun models (ephemeris or analytical beta); and located versus sampled events stated explicitly. Heater coupling is off by default because a one-node model overstates heater energy.
`);

// 8. Interactive browser experiment: static build without self-links, plus route folders for static hosting
const webTmp = join(root, "dist/labs/.web");
rmSync(webTmp, { recursive: true, force: true });
run("npx", ["vite", "build", "--outDir", webTmp, "--emptyOutDir"], { cwd: join(root, "apps/web"), env: { ...process.env, VITE_CUBETWIN_PACKAGE: "1" } });
// The landing page's images (researcher portrait, EV.ENGINEER project visuals) are not MIT and stay out of the package;
// the social share image (og/) serves only the hosted site, so it stays out too;
// inside the package "/" opens the platform. The build manifest (.vite/) is read only by prerender.mjs at build time,
// and Vite does not write its entries in a fixed order, so it stays out of the package to keep the ZIP byte-identical.
cpSync(webTmp, join(out, "web"), { recursive: true, filter: (s) => !s.endsWith(".map") && !s.includes("/downloads") && !s.includes("/landing") && !s.includes("/earth/presentation") && !s.includes("/concept-design") && !/\/og(\/|$)/.test(s) && !/\/\.vite(\/|$)/.test(s) });
for (const r of ["platform", "research/orientation-energy-autonomy", "keynote", "research", "experiment/eclipse-survival"]) {
  mkdirSync(join(out, "web", r), { recursive: true });
  cpSync(join(out, "web/index.html"), join(out, "web", r, "index.html"));
}
rmSync(webTmp, { recursive: true, force: true });

// 9. Citation
writeFileSync(join(out, "CITATION.cff"), `cff-version: 1.2.0
message: "If you use this research package, please cite it as below."
title: "CubeTwin Lab 01: Why does spacecraft orientation determine energy autonomy?"
type: software
authors:
  - name: "CAR SOFTWARE SYSTEMS"
version: "0.1.0-local"
license: MIT
repository-code: "https://github.com/CARSOFTWARESYSTEMS/CubeSatDigitalTwin"
abstract: "Independent, offline research package from CubeTwin, a Digital Twin Research Platform. Educational and research software; simulated data; not flight software. This version is a local package that has not been released."
keywords: [CubeSat, digital twin, solar power, attitude, energy balance, verification]
`);

// 10. Manifest with provenance of an UNCOMMITTED snapshot
const files = [];
const walk = (d) => { for (const f of readdirSync(d).sort()) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files.push(p); } };
walk(out);
const entries = files.filter((f) => !f.endsWith("MANIFEST.json")).map((f) => ({ path: relative(out, f), sha256: sha(readFileSync(f)), bytes: statSync(f).size }));
const treeDigest = sha(entries.map((e) => `${e.path}\0${e.sha256}\n`).join(""));
const status = run("git", ["status", "--porcelain"]);
const lock = (p) => (existsSync(join(root, p)) ? sha(readFileSync(join(root, p))) : null);
const params = JSON.parse(readFileSync(join(root, "spec/parameters/reference-3u.json"), "utf8"));
const specVersions = Object.fromEntries(models.map((m) => [m, (readFileSync(join(root, "spec/models", m), "utf8").match(/^version: (.+)$/m) ?? [])[1]]));
writeFileSync(join(out, "MANIFEST.json"), JSON.stringify({
  package: NAME, labVersion: "0.1.0-local",
  source: {
    repository: "CARSOFTWARESYSTEMS/CubeSatDigitalTwin", baseCommit: run("git", ["rev-parse", "HEAD"]),
    workingTree: status ? "dirty" : "clean", changedPaths: status ? status.split("\n").length : 0,
    description: status ? "Snapshot of the base commit plus uncommitted changes; not a published revision." : "Clean checkout of the base commit.",
  },
  modelVersions: specVersions, parameterVersion: params.version,
  lockfiles: { "package-lock.json": lock("package-lock.json"), "python/uv.lock": lock("python/uv.lock"), "python/requirements.txt": lock("python/requirements.txt") },
  datasetProvenance: { "data/sample_soc_fifty_orbits.csv": "SIMULATED by python/cubesat_twin at package build time" },
  reproduction: "See README.md: python -m pytest python/tests; execute lab01_orientation_energy.ipynb; serve web/ with python -m http.server.",
  treeDigestSha256: treeDigest, files: entries,
  generated: { by: "scripts/build-labs.mjs", node: process.version, note: "Generation time is deliberately omitted so identical inputs give identical packages." },
}, null, 2) + "\n");

// 11. Deterministic ZIP: fixed timestamps, sorted entries, no extra attributes
for (const f of [...files, join(out, "MANIFEST.json")]) utimesSync(f, FIXED_TIME, FIXED_TIME);
const list = [...entries.map((e) => e.path), "MANIFEST.json"].sort().map((p) => `${NAME}/${p}`).join("\n");
execFileSync("zip", ["-X", "-q", "-@", zipPath], { cwd: dirname(out), input: list });
const zipSha = sha(readFileSync(zipPath));
mkdirSync(join(root, "assets/downloads"), { recursive: true });
cpSync(zipPath, join(root, "assets/downloads", `${NAME}.zip`));
writeFileSync(join(root, "assets/downloads", `${NAME}.zip.sha256`), `${zipSha}  ${NAME}.zip\n`);
console.log(JSON.stringify({ files: entries.length + 1, treeDigest, zip: relative(root, zipPath), zipBytes: statSync(zipPath).size, zipSha256: zipSha }, null, 1));
