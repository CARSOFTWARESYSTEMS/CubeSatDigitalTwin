"use client";
// Chapter visuals 6–9 (chapter 10 is words only). The model graph, pipeline,
// charts and live checks are the same as in the ten-slide Keynote, re-framed.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  applyOverrides, MODEL_COUPLINGS, MODEL_REGISTRY, sampleIndexAt, scenarioParameters, simulate, syntheticSoc,
} from "@cubetwin/core";
import excerpts from "../generated/excerpts.json";
import Flagship from "../flagship/Flagship";
import { useScenario } from "../useSimulation";
import { Code, LineChart, Tex } from "../ui/primitives";
import { checkPasses, liveChecks, realityData } from "./facts";
import { chartSize, Panel } from "./slides-a";
import type { ChapterVisualProps } from "./types";

/* ------------------------------------------------------------------ 6 */
type XY = [number, number];
const WIDE: Record<string, XY> = {
  "orbit.circular.l1": [110, 70], "environment.sun.l1": [110, 310], "environment.eclipse.cylindrical.l1": [345, 70],
  "attitude.kinematic.l1": [345, 310], "solar.body-mounted.l1": [560, 190], "eps.balance-modes.l1": [775, 70],
  "battery.energy.l1": [775, 310], "thermal.one-node.l1": [955, 190],
};
/** Portrait layout for narrow screens: the same graph, top to bottom. */
const TALL: Record<string, XY> = {
  "orbit.circular.l1": [100, 44], "environment.sun.l1": [300, 44], "environment.eclipse.cylindrical.l1": [100, 180],
  "attitude.kinematic.l1": [300, 180], "solar.body-mounted.l1": [200, 316], "eps.balance-modes.l1": [100, 452],
  "battery.energy.l1": [300, 452], "thermal.one-node.l1": [200, 588],
};
const SHORT: Record<string, string> = {
  "orbit.circular.l1": "Orbit", "environment.sun.l1": "Sun", "environment.eclipse.cylindrical.l1": "Eclipse", "attitude.kinematic.l1": "Attitude",
  "solar.body-mounted.l1": "Solar array", "eps.balance-modes.l1": "EPS and modes", "battery.energy.l1": "Battery", "thermal.one-node.l1": "Thermal",
};
const NW = 160, NH = 58;
function wideEdge(a: XY, b: XY) {
  const [x1, y1] = a, [x2, y2] = b;
  if (Math.abs(x2 - x1) < 10) { const up = y2 < y1; return `M${x1},${y1 + (up ? -NH / 2 : NH / 2)} L${x2},${y2 + (up ? NH / 2 : -NH / 2)}`; }
  if (x2 < x1) return `M${x1 - NW / 2},${y1 - 10} C${x1 - 90},${y1 - 70} ${x2 + 90},${y2 + 70} ${x2 + NW / 2},${y2 + 10}`;
  const sx = x1 + NW / 2, ex = x2 - NW / 2, mx = (sx + ex) / 2;
  return `M${sx},${y1} C${mx},${y1} ${mx},${y2} ${ex},${y2}`;
}
/** Straight edge between node borders; `side` offsets the two directions of a two-way coupling. */
function tallEdge(a: XY, b: XY, side: number) {
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  const t = Math.min(NW / 2 / (Math.abs(dx) || 1e-9), NH / 2 / (Math.abs(dy) || 1e-9)) * len;
  const ux = dx / len, uy = dy / len, ox = -uy * 7 * side, oy = ux * 7 * side;
  return `M${a[0] + ux * t + ox},${a[1] + uy * t + oy} L${b[0] - ux * (t + 2) + ox},${b[1] - uy * (t + 2) + oy}`;
}
const NODE_BUILD: Record<string, number> = {
  "orbit.circular.l1": 0, "environment.sun.l1": 0, "environment.eclipse.cylindrical.l1": 0, "attitude.kinematic.l1": 1,
  "solar.body-mounted.l1": 1, "eps.balance-modes.l1": 2, "battery.energy.l1": 2, "thermal.one-node.l1": 3,
};
const EXCERPT_FOR: Record<string, keyof typeof excerpts> = {
  "orbit.circular.l1": "orbit", "environment.sun.l1": "sun", "environment.eclipse.cylindrical.l1": "eclipse", "attitude.kinematic.l1": "attitude",
  "solar.body-mounted.l1": "solar", "battery.energy.l1": "battery", "eps.balance-modes.l1": "battery", "thermal.one-node.l1": "thermal",
};

/** Chapter 6: the model graph, built up in four steps; in the last step a node opens its equations and code. */
export function Ch6Visual({ scene, nominal, ctx }: ChapterVisualProps) {
  const [sel, setSel] = useState<string | null>(null);
  const [lang, setLang] = useState<"ts" | "py">("ts");
  const build = Math.max(0, ["g0", "g1", "g2", "g3"].indexOf(scene.visual ?? "g0"));
  const selecting = !!scene.interactive;
  const P = ctx.narrow ? TALL : WIDE;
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
  const active = selecting ? sel : null;
  const card = active ? MODEL_REGISTRY.find((m) => m.id === active) : null;
  // Some excerpts are TypeScript-only (e.g. the estimator), so the Python tab is optional.
  const ex = active ? (excerpts as Record<string, Partial<Record<"ts" | "py", { code: string; path: string; firstLine: number }>>>)[EXCERPT_FOR[active]!] : null;
  const pairs = new Set(MODEL_COUPLINGS.map((e) => `${e.from}>${e.to}`));
  const choose = (id: string) => { setSel(id); ctx.onInteract(); };
  return (
    <>
      <Panel ar={ctx.narrow ? 400 / 640 : 1060 / 380} className="ctk-graph-panel">
        <svg viewBox={ctx.narrow ? "0 0 400 640" : "0 0 1060 380"} className={`ctk-graph${ctx.narrow ? " tall" : ""}`} role="img"
          aria-label="Model graph: orbit, Sun, eclipse, attitude, solar, power system, battery and thermal models and the quantities that flow between them">
          <defs><marker id="ctkArr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10z" fill="#67e8f9" /></marker></defs>
          {MODEL_COUPLINGS.filter((e) => P[e.from] && P[e.to]).map((e, i) => {
            const a = P[e.from]!, b = P[e.to]!;
            const vis = Math.max(NODE_BUILD[e.from]!, NODE_BUILD[e.to]!) <= build;
            const hot = active !== null && (e.from === active || e.to === active);
            const d = ctx.narrow ? tallEdge(a, b, pairs.has(`${e.to}>${e.from}`) ? 1 : 0) : wideEdge(a, b);
            const lx = (a[0] + b[0]) / 2, ly = (a[1] + b[1]) / 2 + (ctx.narrow ? -6 : b[0] < a[0] ? 52 : Math.abs(b[0] - a[0]) < 10 ? 0 : -8);
            const vertical = !ctx.narrow && Math.abs(b[0] - a[0]) < 10;
            return (
              <g key={i} className={`ctk-edge${vis ? " on" : ""}${hot ? " hot" : ""}`}>
                <path d={d} markerEnd="url(#ctkArr)" className={!ctx.narrow && b[0] < a[0] ? "back" : ""} />
                {hot && <text x={vertical ? lx + 8 : lx} y={ly} textAnchor={vertical ? "start" : "middle"}>{e.quantity}</text>}
              </g>
            );
          })}
          {Object.entries(P).map(([id, [x, y]]) => {
            const m = MODEL_REGISTRY.find((r) => r.id === id)!;
            const vis = NODE_BUILD[id]! <= build;
            const can = vis && selecting;
            return (
              <g key={id} className={`ctk-gnode${vis ? " on" : ""}${active === id ? " sel" : ""}${can ? " can" : ""}`} transform={`translate(${x - NW / 2},${y - NH / 2})`}
                {...(can ? { role: "button", tabIndex: 0, "aria-label": `${m.name}: ${live[id]}. Show equation and code.` } : { "aria-hidden": !vis })}
                onClick={() => { if (can) choose(id); }}
                onKeyDown={(ev) => { if (can && (ev.key === "Enter" || ev.key === " ")) { ev.stopPropagation(); ev.preventDefault(); choose(id); } }}>
                <rect width={NW} height={NH} rx="12" />
                <text x={NW / 2} y="24" textAnchor="middle" className="t">{SHORT[id]}</text>
                <text x={NW / 2} y="44" textAnchor="middle" className="v">{live[id]}</text>
              </g>
            );
          })}
        </svg>
      </Panel>
      {card && ex && (
        <aside className="ctk-model-card" aria-live="polite" data-interactive>
          <button data-analytics-id="slides-b-button-1" data-analytics-event="feature_use" className="ctk-x" onClick={() => setSel(null)} aria-label="Close model card">×</button>
          <div className="ctk-eyebrow">{card.id} · v{card.version} · {card.verification} · validation: {card.validation}</div>
          <h3>{card.name}</h3>
          {card.equations.map((q) => <Tex key={q} block>{q}</Tex>)}
          <div className="ctk-tabs" role="tablist">
            <button data-analytics-id="slides-b-button-2" data-analytics-event="tab_select" role="tab" aria-selected={lang === "ts"} className={lang === "ts" ? "on" : ""} onClick={() => setLang("ts")}>TypeScript</button>
            <button data-analytics-id="slides-b-button-3" data-analytics-event="tab_select" role="tab" aria-selected={lang === "py"} className={lang === "py" ? "on" : ""} onClick={() => setLang("py")}>Python</button>
          </div>
          {ex[lang] && <Code code={ex[lang]!.code} path={ex[lang]!.path} firstLine={ex[lang]!.firstLine} lang={lang === "ts" ? "TypeScript" : "Python"} />}
          <p className="ctk-muted ctk-small">Limitations: {card.limitations.join("; ")}.</p>
        </aside>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ 7 */
const PIPELINE = ["Lab demonstrator", "Sensors: V, I, T", "Microcontroller", "Serial packets", "Ground software", "Time alignment", "Estimator", "Model state"];

/** Chapter 7: the concept pipeline, then state of charge: engine prediction, synthetic measurements, Kalman estimate. */
export function Ch7Visual({ scene, ctx }: ChapterVisualProps) {
  const r = useScenario("nadir-science");
  const data = useMemo(() => (r ? realityData(r) : null), [r]);
  const v = scene.visual ?? "pipeline";
  const cs = chartSize(ctx.narrow);
  if (v === "pipeline") return (
    <Panel ar={420 / 300} className="ctk-pipe-panel">
      <svg viewBox="0 0 420 300" className="ctk-pipeline" role="img" aria-label="Concept: laboratory demonstrator, sensors, microcontroller, serial link, ground software, time alignment, estimator, model. Conceptual; no hardware is connected.">
        {PIPELINE.map((t, i) => (
          <g key={t} className="ctk-pipe on" transform={`translate(${i % 2 === 0 ? 20 : 220},${10 + Math.floor(i / 2) * 74})`}>
            <rect width="180" height="50" rx="10" />
            <text x="90" y="30" textAnchor="middle">{t}</text>
          </g>
        ))}
      </svg>
    </Panel>
  );
  return (
    <Panel ar={cs.ar} fluid={cs.fluid}>
      {data && r ? (
        <LineChart
          title="State of charge: engine prediction, synthetic measurements and Kalman estimate"
          xLabel="hours" yLabel="SOC %" yMin={20} yMax={85} height={cs.height} fluid={cs.fluid}
          series={[
            { id: "model", label: "Engine SOC (SIMULATED)", color: "#22d3ee", points: r.samples.filter((_, i) => i % 6 === 0).map((s) => ({ x: s.t / 3600, y: s.soc * 100 })) },
            ...(v === "noisy" || v === "kalman" ? [{ id: "z", label: "SYNTHETIC measurements (σ 2 % SOC)", color: "#fbbf24", markers: true, points: data.z.map((p) => ({ x: p.t / 3600, y: p.value * 100 })) }] : []),
            ...(v === "kalman" ? [{ id: "k", label: "Kalman estimate ± 2σ", color: "#a78bfa", points: data.k.map((p) => ({ x: p.t / 3600, y: p.estimate * 100 })), band: data.k.map((p) => ({ x: p.t / 3600, lo: (p.estimate - 2 * p.sigma) * 100, hi: (p.estimate + 2 * p.sigma) * 100 })) }] : []),
          ]}
        />
      ) : <p className="ctk-muted" role="status">Computing…</p>}
    </Panel>
  );
}

/* ------------------------------------------------------------------ 8 */
const FLAG_PRESETS: Record<string, { scenario: string; orbits: number; compare: "off" | "attitudes" }> = {
  orbit1: { scenario: "nominal", orbits: 1, compare: "off" },
  attitudes15: { scenario: "nominal", orbits: 15, compare: "attitudes" },
  fifty: { scenario: "nadir-science", orbits: 50, compare: "attitudes" },
  degraded: { scenario: "degraded-battery", orbits: 50, compare: "off" },
  try: { scenario: "degraded-battery", orbits: 50, compare: "off" },
};

/** Chapter 8: the eclipse-survival experiment's live state-of-charge chart; in one step, two of its controls. */
export function Ch8Visual({ scene, ctx }: ChapterVisualProps) {
  const v = scene.visual ?? "orbit1";
  const controls = v === "try";
  const cs = chartSize(ctx.narrow, 260);
  return (
    <Panel ar={cs.ar} fluid={cs.fluid} className={`ctk-flag-panel${controls ? " with-controls" : ""}`}>
      {/* The "try" instance starts fresh from its preset every time; the other steps share one instance. */}
      <Flagship key={controls ? "try" : "auto"} preset={FLAG_PRESETS[v] ?? FLAG_PRESETS.orbit1} onInteract={ctx.onInteract} stage={{ controls, height: cs.height, fluid: cs.fluid }} />
    </Panel>
  );
}

/* ------------------------------------------------------------------ 9 */
const MATURITY = [["M0", "Geometry"], ["M1", "Physics model"], ["M2", "Integrated simulation"], ["M3", "Data-connected"], ["M4", "Validated twin"], ["M5", "Predictive twin"]] as const;

/** Chapter 9: the live verification checks (behind a button), residuals of synthetic observations, and the maturity strip. */
export function Ch9Visual({ scene, nominal, ctx }: ChapterVisualProps) {
  const [open, setOpen] = useState(false);
  const checks = useMemo(() => liveChecks(nominal), [nominal]);
  const v = scene.visual ?? "none";
  const val = useMemo(() => {
    if (v !== "residuals") return null;
    // SYNTHETIC "observations": a hidden truth model with different cell and conversion efficiency, plus noise.
    const truth = simulate(applyOverrides(scenarioParameters("nominal"), { solar: { cellEfficiency: 0.265, conversionEfficiency: 0.87 }, simulation: { duration: 3 * nominal.metrics.periodS } }));
    const model = simulate(applyOverrides(scenarioParameters("nominal"), { simulation: { duration: 3 * nominal.metrics.periodS } }));
    const z = syntheticSoc(truth, { periodS: 300, sigma: 0.004, seed: 4242 });
    const res = z.map((p) => ({ x: p.t / 3600, y: (p.value - model.samples[sampleIndexAt(model.samples, p.t)]!.soc) * 100 }));
    const rmse = Math.sqrt(res.reduce((s, r) => s + r.y * r.y, 0) / res.length);
    return { res, rmse };
  }, [nominal, v]);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) closeRef.current?.focus(); }, [open]);
  const cs = chartSize(ctx.narrow, 230);

  if (v === "checks") return (
    <>
      <button data-analytics-id="slides-b-button-4" data-analytics-event="feature_use" className="ctk-checks-btn" aria-expanded={open} aria-controls="ctk-checks-sheet" onClick={() => { setOpen(true); ctx.onInteract(); }}>Show the checks</button>
      {open && (
        <div id="ctk-checks-sheet" className="ctk-sheet" role="dialog" aria-label="Live verification checks" data-interactive onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setOpen(false); } }}>
          <button data-analytics-id="slides-b-button-5" data-analytics-event="feature_use" ref={closeRef} className="ctk-x" onClick={() => setOpen(false)} aria-label="Close the checks">×</button>
          <div className="ctk-checks" role="table" aria-label="Live verification checks">
            {checks.map((c) => {
              const pass = checkPasses(c);
              return (
                <div key={c.name} role="row" className={`ctk-check ${pass ? "pass" : "fail"}`}>
                  <span role="cell" className="ctk-check-mark">{pass ? "PASS" : "FAIL"}</span>
                  <span role="cell"><b>{c.name}</b><small>{c.basis}</small></span>
                  <span role="cell" className="ctk-mono">|Δ| = {Math.abs(c.computed - c.expected).toExponential(1)} {c.unit} ≤ {c.tol.toExponential(0)}</span>
                </div>
              );
            })}
          </div>
          <p className="ctk-muted ctk-small">Computed in this browser now, against values from <span className="ctk-mono">spec/fixtures</span> that were derived independently of the engine.</p>
        </div>
      )}
    </>
  );
  if (v === "residuals" && val) return (
    <Panel ar={cs.ar} fluid={cs.fluid}>
      <LineChart
        title="Residuals between synthetic observations and the model" xLabel="hours" yLabel="Δ SOC %" height={cs.height} fluid={cs.fluid}
        series={[{ id: "res", label: `Residual (SYNTHETIC observations), RMSE ${val.rmse.toFixed(2)} % SOC`, color: "#fbbf24", markers: true, points: val.res }]}
      />
    </Panel>
  );
  if (v === "maturity") return (
    <Panel ar={ctx.narrow ? 1.2 : 3.6} className="ctk-maturity-panel">
      <ol className="ctk-mstrip" aria-label="CubeTwin internal maturity levels, M0 to M5; CubeTwin is at M2, integrated simulation">
        {MATURITY.map(([k, name], i) => (
          <li key={k} className={i === 2 ? "here" : i < 2 ? "done" : ""}>
            <b>{k}</b>{i === 2 ? <span>{name}</span> : <span className="ctk-sr">{name}</span>}
          </li>
        ))}
      </ol>
    </Panel>
  );
  return null;
}
