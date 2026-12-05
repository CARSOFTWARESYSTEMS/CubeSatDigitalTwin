"use client";
// Slides 6–10.
import { useMemo, useState } from "react";
import {
  eclipseFraction, kalmanSoc, MATURITY_STATEMENT, MODEL_COUPLINGS, MODEL_REGISTRY, orbitalPeriod, sampleIndexAt, scenarioParameters,
  semiMajorAxis, simulate, syntheticSoc, applyOverrides, R_EARTH, J_PER_WH, type SimulationResult,
} from "@cubetwin/core";
import orbitFx from "../../../../spec/fixtures/orbit.json";
import eclipseFx from "../../../../spec/fixtures/eclipse.json";
import solarFx from "../../../../spec/fixtures/solar.json";
import excerpts from "../generated/excerpts.json";
import Flagship from "../flagship/Flagship";
import { useScenario } from "../useSimulation";
import { Badge, Code, LineChart, Tex, V } from "../ui/primitives";
import type { SlideProps } from "./types";

/* ------------------------------------------------------------------ 6 */
const NODE_POS: Record<string, [number, number]> = {
  "orbit.circular.l1": [110, 70], "environment.sun.l1": [110, 310], "environment.eclipse.cylindrical.l1": [345, 70],
  "attitude.kinematic.l1": [345, 310], "solar.body-mounted.l1": [560, 190], "eps.balance-modes.l1": [775, 70],
  "battery.energy.l1": [775, 310], "thermal.one-node.l1": [955, 190],
};
const SHORT: Record<string, string> = {
  "orbit.circular.l1": "Orbit", "environment.sun.l1": "Sun", "environment.eclipse.cylindrical.l1": "Eclipse", "attitude.kinematic.l1": "Attitude",
  "solar.body-mounted.l1": "Solar array", "eps.balance-modes.l1": "EPS and modes", "battery.energy.l1": "Battery", "thermal.one-node.l1": "Thermal",
};
const NW = 160, NH = 58;
function edgePath(a: [number, number], b: [number, number]) {
  const [x1, y1] = a, [x2, y2] = b;
  if (Math.abs(x2 - x1) < 10) { const up = y2 < y1; return `M${x1},${y1 + (up ? -NH / 2 : NH / 2)} L${x2},${y2 + (up ? NH / 2 : -NH / 2)}`; }
  if (x2 < x1) return `M${x1 - NW / 2},${y1 - 10} C${x1 - 90},${y1 - 70} ${x2 + 90},${y2 + 70} ${x2 + NW / 2},${y2 + 10}`;
  const sx = x1 + NW / 2, ex = x2 - NW / 2, mx = (sx + ex) / 2;
  return `M${sx},${y1} C${mx},${y1} ${mx},${y2} ${ex},${y2}`;
}
const NODE_BUILD: Record<string, number> = {
  "orbit.circular.l1": 0, "environment.sun.l1": 0, "environment.eclipse.cylindrical.l1": 0, "attitude.kinematic.l1": 1,
  "solar.body-mounted.l1": 1, "eps.balance-modes.l1": 2, "battery.energy.l1": 2, "thermal.one-node.l1": 3,
};
const EXCERPT_FOR: Record<string, keyof typeof excerpts> = {
  "orbit.circular.l1": "orbit", "environment.sun.l1": "sun", "environment.eclipse.cylindrical.l1": "eclipse", "attitude.kinematic.l1": "attitude",
  "solar.body-mounted.l1": "solar", "battery.energy.l1": "battery", "eps.balance-modes.l1": "battery", "thermal.one-node.l1": "thermal",
};

export function SlideLawsToCode({ build, nominal, ctx }: SlideProps) {
  const [sel, setSel] = useState<string | null>(null);
  const [lang, setLang] = useState<"ts" | "py">("ts");
  const s = nominal.samples[sampleIndexAt(nominal.samples, 1500)]!;
  const live: Record<string, string> = {
    "orbit.circular.l1": `|r| = ${(Math.hypot(...s.r) / 1000).toFixed(0)} km`,
    "environment.sun.l1": `β = ${s.betaDeg.toFixed(1)}°`,
    "environment.eclipse.cylindrical.l1": s.shadow ? "shadow" : "sunlit",
    "attitude.kinematic.l1": s.attitude,
    "solar.body-mounted.l1": `${s.busW.toFixed(2)} W`,
    "eps.balance-modes.l1": `${s.mode} · ${s.loadW.toFixed(2)} W`,
    "battery.energy.l1": `SOC ${(s.soc * 100).toFixed(1)} %`,
    "thermal.one-node.l1": `${(s.temperatureK - 273.15).toFixed(1)} °C`,
  };
  const card = sel ? MODEL_REGISTRY.find((m) => m.id === sel) : null;
  const ex = sel ? excerpts[EXCERPT_FOR[sel]!] : null;
  return (
    <div className="ctk-graph-wrap">
      <svg viewBox="0 0 1060 380" className="ctk-graph" role="img" aria-label="Model graph: orbit, Sun, eclipse, attitude, solar, power system, battery and thermal models and the quantities that flow between them">
        <defs><marker id="ctkArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10z" fill="#67e8f9" /></marker></defs>
        {MODEL_COUPLINGS.filter((e) => NODE_POS[e.from] && NODE_POS[e.to]).map((e, i) => {
          const a = NODE_POS[e.from]!, b = NODE_POS[e.to]!;
          const vis = Math.max(NODE_BUILD[e.from]!, NODE_BUILD[e.to]!) <= build;
          const hot = sel !== null && (e.from === sel || e.to === sel);
          const lx = (a[0] + b[0]) / 2, ly = (a[1] + b[1]) / 2 + (b[0] < a[0] ? 52 : Math.abs(b[0] - a[0]) < 10 ? 0 : -8);
          return (
            <g key={i} className={`ctk-edge${vis ? " on" : ""}${hot ? " hot" : ""}`}>
              <path d={edgePath(a, b)} markerEnd="url(#ctkArr)" className={b[0] < a[0] ? "back" : ""} />
              {hot && <text x={Math.abs(b[0] - a[0]) < 10 ? lx + 8 : lx} y={ly} textAnchor={Math.abs(b[0] - a[0]) < 10 ? "start" : "middle"}>{e.quantity}</text>}
            </g>
          );
        })}
        {Object.entries(NODE_POS).map(([id, [x, y]]) => {
          const m = MODEL_REGISTRY.find((r) => r.id === id)!;
          const vis = NODE_BUILD[id]! <= build;
          return (
            <g key={id} className={`ctk-gnode${vis ? " on" : ""}${sel === id ? " sel" : ""}`} transform={`translate(${x - NW / 2},${y - NH / 2})`}
              role="button" tabIndex={vis ? 0 : -1} aria-label={`${m.name}: ${live[id]}. Show equation and code.`}
              onClick={() => { if (vis) { setSel(id); ctx.onInteract(); } }} onKeyDown={(e) => { if (vis && (e.key === "Enter" || e.key === " ")) { e.stopPropagation(); e.preventDefault(); setSel(id); ctx.onInteract(); } }}>
              <rect width={NW} height={NH} rx="12" />
              <text x={NW / 2} y="24" textAnchor="middle" className="t">{SHORT[id]}</text>
              <text x={NW / 2} y="44" textAnchor="middle" className="v">{live[id]}</text>
            </g>
          );
        })}
      </svg>
      <p className="ctk-muted ctk-small">Values on the nodes: engine state at T+{(s.t / 60).toFixed(0)} min of the nominal run (origin SIMULATED). Select a model to see what flows in and out, its equations and its code.</p>
      {card && ex && (
        <aside className="ctk-model-card" aria-live="polite">
          <button className="ctk-x" onClick={() => setSel(null)} aria-label="Close model card">×</button>
          <div className="ctk-eyebrow">{card.id} · v{card.version} · {card.verification} · validation: {card.validation}</div>
          <h3>{card.name}</h3>
          {card.equations.map((q) => <Tex key={q} block>{q}</Tex>)}
          <div className="ctk-tabs" role="tablist">
            <button role="tab" aria-selected={lang === "ts"} className={lang === "ts" ? "on" : ""} onClick={() => setLang("ts")}>TypeScript</button>
            <button role="tab" aria-selected={lang === "py"} className={lang === "py" ? "on" : ""} onClick={() => setLang("py")}>Python</button>
          </div>
          {ex[lang] && <Code code={ex[lang]!.code} path={ex[lang]!.path} firstLine={ex[lang]!.firstLine} lang={lang === "ts" ? "TypeScript" : "Python"} />}
          <p className="ctk-muted ctk-small">Limitations: {card.limitations.join("; ")}.</p>
        </aside>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ 7 */
export function SlideReality({ build }: SlideProps) {
  const r = useScenario("nadir-science");
  const data = useMemo(() => {
    if (!r) return null;
    const z = syntheticSoc(r, { periodS: 240, sigma: 0.02, seed: 20261204 });
    const k = kalmanSoc(r, z, { x0: 0.6, p0: 0.04, q: 2e-9, r: 0.02 });
    return { z, k };
  }, [r]);
  return (
    <div className="ctk-split">
      <svg viewBox="0 0 420 330" className="ctk-pipeline" role="img" aria-label="Concept: laboratory demonstrator, sensors, microcontroller, serial link, ground software, time alignment, estimator, model. Conceptual; no hardware is connected.">
        {["Lab demonstrator (concept)", "Sensors: V, I, T", "Microcontroller", "Serial packets", "Ground software", "Time alignment", "Estimator", "Model state"].map((t, i) => (
          <g key={t} className={`ctk-pipe${(i < 4 ? 0 : i < 6 ? 1 : 2) <= build ? " on" : ""}`} transform={`translate(${i % 2 === 0 ? 20 : 220},${20 + Math.floor(i / 2) * 76})`}>
            <rect width="180" height="48" rx="10" />
            <text x="90" y="29" textAnchor="middle">{t}</text>
          </g>
        ))}
        <text x="210" y="322" textAnchor="middle" className="ctk-warn-text">CONCEPT · SYNTHETIC DATA · NO HARDWARE CONNECTED</text>
      </svg>
      <div className="ctk-panel">
        {data && r ? (
          <LineChart
            title="State of charge: engine prediction, synthetic measurements and Kalman estimate"
            xLabel="hours" yLabel="SOC %" yMin={20} yMax={85}
            series={[
              { id: "model", label: "Engine SOC (SIMULATED)", color: "#22d3ee", points: r.samples.filter((_, i) => i % 6 === 0).map((s) => ({ x: s.t / 3600, y: s.soc * 100 })) },
              ...(build >= 1 ? [{ id: "z", label: "SYNTHETIC measurements (σ 2 % SOC)", color: "#fbbf24", markers: true, points: data.z.map((p) => ({ x: p.t / 3600, y: p.value * 100 })) }] : []),
              ...(build >= 2 ? [{ id: "k", label: "Kalman estimate ± 2σ", color: "#a78bfa", points: data.k.map((p) => ({ x: p.t / 3600, y: p.estimate * 100 })), band: data.k.map((p) => ({ x: p.t / 3600, lo: (p.estimate - 2 * p.sigma) * 100, hi: (p.estimate + 2 * p.sigma) * 100 })) }] : []),
            ]}
          />
        ) : <p className="ctk-muted">Computing…</p>}
        <p className="ctk-muted ctk-small">One-state Kalman filter: prediction from the engine’s energy rate, update from synthetic measurements, deliberately wrong initial estimate (60 %). A method demonstration, not a connection to a spacecraft.</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ 8 */
const FLAG_PRESETS = [
  { scenario: "nominal", orbits: 1, compare: false },
  { scenario: "nominal", orbits: 15, compare: true },
  { scenario: "nadir-science", orbits: 50, compare: true },
  { scenario: "degraded-battery", orbits: 50, compare: false },
];
export function SlideSurvive({ build, ctx }: SlideProps) {
  return (
    <div className="ctk-flag-slide" onKeyDown={(e) => { if (e.key === " " || e.key.startsWith("Arrow")) e.stopPropagation(); }}>
      <Flagship preset={FLAG_PRESETS[Math.min(build, 3)]} onInteract={ctx.onInteract} compact />
    </div>
  );
}

/* ------------------------------------------------------------------ 9 */
interface Check { name: string; expected: number; computed: number; tol: number; unit: string; basis: string }

function liveChecks(nominal: SimulationResult): Check[] {
  const orbit500 = (orbitFx.cases as { name: string; inputs: { altitudeM?: number }; expected: { periodS?: number } }[]).find((c) => c.inputs.altitudeM === 500e3 && c.expected.periodS)!;
  const ecl = (eclipseFx.cases as { inputs: { altitudeM: number; betaDeg?: number }; expected: { fraction?: number } }[]).find((c) => c.inputs.altitudeM === 500e3 && c.inputs.betaDeg === 0)!;
  const sun = (solarFx.cases as { name: string; expected: { orbitAverageBusW?: number } }[]).find((c) => c.name === "orbit-average bus power sun-face beta=0")!;
  const T = orbitalPeriod(semiMajorAxis(500e3));
  const first = nominal.orbits[0]!;
  const a = simulate(applyOverrides(scenarioParameters("nominal"), { simulation: { duration: 1200 } }));
  const b = simulate(applyOverrides(scenarioParameters("nominal"), { simulation: { duration: 1200 } }));
  const same = JSON.stringify(a.samples) === JSON.stringify(b.samples) ? 0 : 1;
  return [
    { name: "Orbital period, 500 km", expected: orbit500.expected.periodS!, computed: T, tol: 1e-12 * orbit500.expected.periodS!, unit: "s", basis: "closed form T = 2π√(a³/μ)" },
    { name: "Eclipse fraction, β = 0°", expected: ecl.expected.fraction!, computed: eclipseFraction(semiMajorAxis(500e3), 0, R_EARTH), tol: 1e-12, unit: "", basis: "cylindrical-shadow closed form" },
    { name: "Eclipse time in orbit 1 (located events)", expected: ecl.expected.fraction! * T, computed: first.eclipseS, tol: 0.004, unit: "s", basis: "closed form vs bisection-located events" },
    { name: "Orbit-average power, Sun-pointing", expected: sun.expected.orbitAverageBusW!, computed: (first.generatedWh * J_PER_WH) / (first.endS - first.startS), tol: 1e-5 * sun.expected.orbitAverageBusW!, unit: "W", basis: "independent orbit-plane quadrature" },
    { name: "Energy closure over the run", expected: 0, computed: nominal.ledger.electricalResidualJ / J_PER_WH, tol: 1e-9, unit: "Wh", basis: "conservation of energy" },
    { name: "Deterministic replay", expected: 0, computed: same, tol: 0, unit: "", basis: "two runs, byte-identical" },
  ];
}

export function SlideCredible({ build, nominal }: SlideProps) {
  const checks = useMemo(() => liveChecks(nominal), [nominal]);
  const val = useMemo(() => {
    // SYNTHETIC "observations": a hidden truth model with different cell and conversion efficiency, plus noise.
    const truth = simulate(applyOverrides(scenarioParameters("nominal"), { solar: { cellEfficiency: 0.265, conversionEfficiency: 0.87 }, simulation: { duration: 3 * nominal.metrics.periodS } }));
    const model = simulate(applyOverrides(scenarioParameters("nominal"), { simulation: { duration: 3 * nominal.metrics.periodS } }));
    const z = syntheticSoc(truth, { periodS: 300, sigma: 0.004, seed: 4242 });
    const pred = z.map((p) => model.samples[sampleIndexAt(model.samples, p.t)]!.soc);
    const res = z.map((p, i) => ({ x: p.t / 3600, y: (p.value - pred[i]!) * 100 }));
    const rmse = Math.sqrt(res.reduce((s, r) => s + r.y * r.y, 0) / res.length);
    return { model, z, res, rmse };
  }, [nominal]);
  return (
    <div className="ctk-cred">
      <div className={`ctk-checks ctk-reveal on`} role="table" aria-label="Live verification checks">
        {checks.map((c) => {
          const pass = Math.abs(c.computed - c.expected) <= c.tol;
          return (
            <div key={c.name} role="row" className={`ctk-check ${pass ? "pass" : "fail"}`}>
              <span role="cell" className="ctk-check-mark">{pass ? "PASS" : "FAIL"}</span>
              <span role="cell"><b>{c.name}</b><small>{c.basis}</small></span>
              <span role="cell" className="ctk-mono">|Δ| = {Math.abs(c.computed - c.expected).toExponential(1)} {c.unit} ≤ {c.tol.toExponential(0)}</span>
            </div>
          );
        })}
        <p className="ctk-muted ctk-small">Computed in this browser now, against values from <span className="ctk-mono">spec/fixtures</span> that were derived independently of the engine.</p>
      </div>
      <div className={`ctk-panel ctk-reveal${build >= 1 ? " on" : ""}`}>
        <LineChart
          title="Residuals between synthetic observations and the model"
          xLabel="hours" yLabel="Δ SOC %"
          series={[{ id: "res", label: `Residual (SYNTHETIC observations), RMSE ${val.rmse.toFixed(2)} % SOC`, color: "#fbbf24", markers: true, points: val.res }]}
          height={170}
        />
        <p className="ctk-muted ctk-small">The “observations” come from a hidden truth model with lower cell and conversion efficiency plus noise. A drift in the residuals reveals the model error. No measured data exists yet.</p>
      </div>
      <div className={`ctk-maturity ctk-reveal${build >= 2 ? " on" : ""}`} aria-label="Internal maturity levels">
        {["M0 Geometry", "M1 Physics model", "M2 Integrated simulation", "M3 Data-connected", "M4 Validated twin", "M5 Predictive twin"].map((m, i) => (
          <div key={m} className={i === 2 ? "here" : i < 2 ? "done" : ""}>{m}{i === 2 && <Badge tone="cyan">CubeTwin R1</Badge>}</div>
        ))}
        <p className="ctk-muted ctk-small">{MATURITY_STATEMENT}</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ 10 */
export function SlideReproduce({ build, ctx }: SlideProps) {
  const L = ctx.links;
  const items = [
    { k: "Tutorial", d: "From first principles to code", href: L.tutorial, cta: "Explore Tutorial" },
    { k: "Research laboratory", d: "Sweeps, sensitivity, uncertainty", href: undefined, cta: "Planned · R5" },
    { k: "Source code", d: "TypeScript and Python, one specification", href: L.localPackage, cta: L.localPackage ? "Download local package" : "Download planned with the public release" },
    { k: "Hardware", d: "Laboratory demonstrator", href: undefined, cta: "Planned · R4" },
  ];
  return (
    <div className="ctk-closing">
      <div className="ctk-pillars">
        {items.map((it, i) => (
          <div key={it.k} className={`ctk-pillar${build >= Math.min(i, 2) ? " on" : ""}`}>
            <h3>{it.k}</h3>
            <p>{it.d}</p>
            {it.href ? <a href={it.href} className="ctk-cta" {...(it.href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{it.cta}</a> : <span className="ctk-planned">{it.cta}</span>}
          </div>
        ))}
      </div>
      {L.repository && (
        <p className="ctk-muted ctk-small">
          Repository: <a href={L.repository} target="_blank" rel="noopener noreferrer">{L.repository.replace("https://", "")}</a>. {L.repositoryNote}
        </p>
      )}
      <p className={`ctk-closing-line${build >= 3 ? " on" : ""}`}>From First Principles to Digital Twins.</p>
    </div>
  );
}

export { V };
