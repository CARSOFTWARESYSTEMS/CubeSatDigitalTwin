"use client";
// Chapter visuals 1–5. The 3D stages, diagrams and charts are the same as in the
// ten-slide Keynote; only their framing changed. Every engineering value comes from
// the engine (`nominal`, core functions) or the reference specification; the words
// on screen come from content.ts.
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { boxFaces, componentById, COMPONENTS, gaussian, referenceMission, solarArray, type SimulationResult } from "@cubetwin/core";
import { OrbitStage, SpacecraftStage } from "@cubetwin/three";
import { LineChart, Tex, V } from "../ui/primitives";
import type { ChapterVisualProps } from "./types";
import { StageOrFallback } from "./StageOrFallback";

/** Mission time that advances one orbit per `secondsPerOrbit` of wall time while `running` (engine trajectory replay). */
export function useOrbitClock(running: boolean, periodS: number, t0: number, secondsPerOrbit = 45) {
  const [t, setT] = useState(t0);
  useEffect(() => {
    if (!running) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      setT((x) => (x + (dt * periodS) / secondsPerOrbit) % periodS);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, periodS, secondsPerOrbit]);
  return t;
}

/**
 * A boxed visual (chart or diagram) placed above the words. `ar` is the drawing's
 * width / height: the box takes the largest size that fits (container query units).
 * `fluid` boxes (narrow screens) take the full width and the chart keeps its pixel height.
 */
export function Panel({ children, ar = 2, fluid, className }: { children: ReactNode; ar?: number; fluid?: boolean; className?: string }) {
  return (
    <div className={`ctk-vpanel${className ? ` ${className}` : ""}`}>
      <div className={`ctk-vbox${fluid ? " fluid" : ""}`} style={{ "--ar": ar } as CSSProperties}>{children}</div>
    </div>
  );
}

/** Chart geometry: on wide screens the 640-unit drawing scales up (its text with it); on narrow screens it is fluid. */
export const chartSize = (narrow: boolean, h = 270) => ({ height: narrow ? 300 : h, fluid: narrow, ar: narrow ? 1 : 640 / h });

export function eclipseBands(r: SimulationResult, tMax: number) {
  const bands: { from: number; to: number }[] = [];
  let start: number | null = null;
  for (const s of r.samples) {
    if (s.t > tMax) break;
    if (s.shadow && start === null) start = s.t;
    if (!s.shadow && start !== null) { bands.push({ from: start / 60, to: s.t / 60 }); start = null; }
  }
  if (start !== null) bands.push({ from: start / 60, to: tMax / 60 });
  return bands;
}

/* ------------------------------------------------------------------ 1 */
/** Chapter 1: true-scale orbit, then the spacecraft, then its x-ray with power flow. */
export function Ch1Visual({ scene, nominal, ctx }: ChapterVisualProps) {
  const v = scene.visual ?? "orbit";
  const orbit = v === "orbit";
  const t0 = nominal.samples[Math.min(nominal.samples.length - 1, 40)]!.t;
  const tOrbit = useOrbitClock(orbit && scene.dim !== "hidden" && !ctx.reducedMotion, nominal.metrics.periodS, t0);
  const label0 = "Earth and the CT-REF-3U orbit at true scale, seen across the day-night terminator; the spacecraft moves along the engine's trajectory.";
  const label1 = "True-scale view: the CT-REF-3U spacecraft above Earth's limb, lit by the Sun.";
  return (
    <div className="ctk-fill">
      <StageOrFallback ctx={ctx} label={orbit ? label0 : label1}>
        {orbit ? (
          <OrbitStage result={nominal} t={tOrbit} earth={ctx.earth} framing="terminator" subjectOffset={0.2} reducedMotion={ctx.reducedMotion}
            quality={ctx.quality} showShadowCylinder={false} hideNote label={label0} />
        ) : (
          <SpacecraftStage
            subjectOffset={0.2} result={nominal} t={t0} earth={ctx.earth} autoRotate={v === "craft"} reducedMotion={ctx.reducedMotion}
            xray={v === "xray"} explode={v === "xray" ? 0.25 : 0} showPowerFlow={v === "xray"} quality={ctx.quality} label={label1}
          />
        )}
      </StageOrFallback>
      {orbit && scene.kind === "caption" && ctx.webgl && <p className="ctk-vnote">Earth and orbit to scale · spacecraft enlarged about two million times</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ 2 */
const STATES = ["model", "simulator", "emulator", "shadow", "twin"] as const;
const STATE_NAME = ["digital model", "simulator", "emulator", "digital shadow", "digital twin"];

/** Chapter 2: the spacecraft as a digital model, simulator, emulator, digital shadow and digital twin. */
export function Ch2Visual({ scene, nominal, ctx }: ChapterVisualProps) {
  const state = Math.max(0, STATES.indexOf((scene.visual ?? "model") as (typeof STATES)[number]));
  const t0 = nominal.samples[Math.min(nominal.samples.length - 1, 40)]!.t;
  const tRun = useOrbitClock(state >= 1 && scene.dim !== "hidden" && !ctx.reducedMotion, nominal.metrics.periodS, t0, 60);
  const t = state === 0 ? t0 : tRun;
  const label = `CT-REF-3U shown as a ${STATE_NAME[state]}.`;
  return (
    <div className="ctk-fill">
      <StageOrFallback ctx={ctx} label={label}>
        <SpacecraftStage
          subjectOffset={0.16} subjectOffsetY={0.08} result={nominal} t={t} earth={ctx.earth} reducedMotion={ctx.reducedMotion} quality={ctx.quality}
          cameraPosition={[1.0, 0.37, 1.14]} autoRotate={state === 0}
          uniformColor={state === 0 ? "#8b97a6" : null} showPowerFlow={state >= 1} showSunVector={state >= 1}
          xray={state === 2} explode={state === 2 ? 0.3 : 0} selected={state === 2 ? "obc" : null} label={label}
        />
      </StageOrFallback>
      {state >= 3 && (
        <svg viewBox="0 0 300 54" className="ctk-flow" role="img" aria-label={state === 3 ? "Illustration: data flows one way, from an identified asset to the model." : "Illustration: data flows both ways between an identified asset and the model."}>
          <rect x="2" y="12" width="104" height="30" rx="6" className="ctk-node-asset" /><text x="54" y="31" textAnchor="middle">identified asset</text>
          <rect x="194" y="12" width="104" height="30" rx="6" className="ctk-node-model" /><text x="246" y="31" textAnchor="middle">model</text>
          <path d="M110 22 H188 l-6 -4 M188 22 l-6 4" className="ctk-arrow" />
          {state === 4 && <path d="M190 34 H112 l6 -4 M112 34 l6 4" className="ctk-arrow gold" />}
        </svg>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ 3 */
/** Chapter 3: the incidence diagram with its angle slider, the equation, then bus power over one orbit with synthetic measurements. */
export function Ch3Visual({ scene, nominal, ctx }: ChapterVisualProps) {
  const [theta, setTheta] = useState(0);
  const p = useMemo(() => referenceMission(), []);
  const faces = useMemo(() => boxFaces(p.structure.dimensions, p.solar.cellAreaPerLongFace), [p]);
  const cos = Math.max(0, Math.cos((theta * Math.PI) / 180));
  const out = solarArray(faces, [cos, 0, 0, 0, 0, 0], false, { irradianceWm2: p.environment.solarIrradiance, cellEfficiency: p.solar.cellEfficiency, conversionEfficiency: p.solar.conversionEfficiency });
  const T = nominal.metrics.periodS;
  const bus = useMemo(() => nominal.samples.filter((s) => s.t <= T).map((s) => ({ x: s.t / 60, y: s.busW })), [nominal, T]);
  // SYNTHETIC: engine bus power + Gaussian noise (sigma 0.18 W, fixed seed), regenerated only when the run changes.
  const meas = useMemo(() => {
    const g = gaussian(20261204);
    return nominal.samples.filter((s) => s.t <= T).filter((_, i) => i % 18 === 0).map((s) => ({ x: s.t / 60, y: s.busW + 0.18 * g() }));
  }, [nominal, T]);
  const bands = useMemo(() => eclipseBands(nominal, T), [nominal, T]);
  const v = scene.visual ?? "incidence";
  const cs = chartSize(ctx.narrow);

  if (v === "incidence") return (
    <Panel ar={ctx.narrow ? 0.75 : 2.1} className="ctk-incidence-panel">
      <div className="ctk-incidence-grid" onPointerDown={ctx.onInteract}>
        <svg viewBox="0 0 300 200" className="ctk-incidence" role="img" aria-label={`Sunlight arriving at ${theta} degrees to the face normal`}>
          <defs><linearGradient id="ctkCell" x1="0" x2="1"><stop offset="0" stopColor="#1d3a7a" /><stop offset="1" stopColor="#0d1f4a" /></linearGradient></defs>
          <rect x="120" y="40" width="16" height="140" fill="url(#ctkCell)" stroke="#94a3b8" strokeWidth="0.5" />
          <line x1="136" y1="110" x2="200" y2="110" stroke="#22d3ee" strokeWidth="1.5" strokeDasharray="4 3" />
          <text x="204" y="114" className="ctk-small">n̂</text>
          {[-30, 0, 30].map((dy) => {
            const a = (theta * Math.PI) / 180;
            const x0 = 136 + 150 * Math.cos(a), y0 = 110 + dy - 150 * Math.sin(a);
            return <line key={dy} x1={x0} y1={y0} x2={136} y2={110 + dy} stroke="#fbbf24" strokeWidth="2" opacity={cos > 0 ? 0.9 : 0.25} />;
          })}
          <text x="150" y="30" className="ctk-small">θ = {theta}°</text>
        </svg>
        <div className="ctk-readout">
          <V v={out.busW} unit="W" src="ENGINE" big />
          <label className="ctk-slider">Sun angle θ <b>{theta}°</b>
            <input data-analytics-id="slides-a-input-1" data-analytics-event="parameter_change" type="range" min={0} max={120} value={theta} onChange={(e) => { setTheta(+e.target.value); ctx.onInteract(); }} aria-valuetext={`${theta} degrees`} />
          </label>
        </div>
      </div>
    </Panel>
  );
  if (v === "equation") return (
    <Panel ar={ctx.narrow ? 0.9 : 2.6} className="ctk-eq-panel">
      <div className="ctk-eq">
        <Tex block>{`P_{bus} = \\eta_{conv}\\, S\\, A_{cell}\\, \\eta_{cell} \\max(0, \\cos\\theta)`}</Tex>
        <div className="ctk-eq-result"><span>θ = {theta}°</span><V v={out.busW} unit="W" src="ENGINE" big /></div>
      </div>
    </Panel>
  );
  return (
    <Panel ar={cs.ar} fluid={cs.fluid}>
      <LineChart
        title="Bus power over one orbit: engine prediction and synthetic measurements"
        xLabel="minutes" yLabel="W" yMin={0} height={cs.height} fluid={cs.fluid} bands={bands}
        series={[
          { id: "model", label: "Engine prediction", color: "#22d3ee", points: bus },
          ...(v === "measured" ? [{ id: "meas", label: "SYNTHETIC measurements (σ 0.18 W)", color: "#fbbf24", points: meas, markers: true }] : []),
        ]}
      />
    </Panel>
  );
}

/* ------------------------------------------------------------------ 4 */
/** Chapter 4: closed, exploded, x-ray with power flow, then a selectable exploded view with a part inspector. */
export function Ch4Visual({ scene, nominal, ctx }: ChapterVisualProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [browse, setBrowse] = useState(false);
  const v = scene.visual ?? "closed";
  const selecting = v === "select";
  const comp = selecting && selected ? componentById(selected) : null;
  const t = nominal.samples[60]!.t;
  const pick = (id: string | null) => { setSelected(id); if (id) ctx.onInteract(); };
  return (
    <div className="ctk-fill">
      <StageOrFallback ctx={ctx} label="Exploded view of the CT-REF-3U spacecraft">
        <SpacecraftStage
          subjectOffset={0.12} result={nominal} t={t} earth={ctx.earth} explode={v === "exploded" ? 1 : selecting ? 0.65 : 0} xray={v === "power"}
          showPowerFlow={v === "power" || selecting} selected={selecting ? selected : null} hovered={selecting ? hovered : null}
          onSelect={(id) => { if (selecting) pick(id); }} onHover={(id) => { if (selecting) setHovered(id); }}
          reducedMotion={ctx.reducedMotion} quality={ctx.quality} autoRotate={v === "closed"} cameraPosition={[0.5, 0.18, 0.62]}
          label="Exploded view of the CT-REF-3U spacecraft. Select a component to inspect it."
        />
      </StageOrFallback>
      {selecting && (
        <div className="ctk-parts" data-interactive>
          <button data-analytics-id="slides-a-button-1" data-analytics-event="feature_use" className="ctk-parts-toggle" aria-expanded={browse} aria-controls="ctk-parts-list" onClick={() => setBrowse((b) => !b)}>{browse ? "Hide parts" : "Browse parts"}</button>
          {browse && (
            <div id="ctk-parts-list" className="ctk-parts-list" role="group" aria-label="Components">
              {COMPONENTS.map((c) => <button data-analytics-id="slides-a-button-2" data-analytics-event="feature_use" key={c.id} className={selected === c.id ? "on" : ""} aria-pressed={selected === c.id} onClick={() => pick(c.id)}>{c.name}</button>)}
            </div>
          )}
        </div>
      )}
      {comp && (
        <aside className="ctk-inspector" aria-live="polite" data-interactive>
          <button data-analytics-id="slides-a-button-3" data-analytics-event="feature_use" className="ctk-x" onClick={() => setSelected(null)} aria-label="Close inspector">×</button>
          <div className="ctk-eyebrow">{comp.subsystem}</div>
          <h3>{comp.name}</h3>
          <p>{comp.purpose}</p>
          <details>
            <summary data-analytics-id="slides-a-summary-1" data-analytics-event="feature_open">Engineering detail</summary>
            <dl>
              <dt>Physics</dt><dd>{comp.principles.join(" · ")}</dd>
              <dt>Models</dt><dd className="ctk-mono">{comp.models.join(", ") || "Not modelled in L1"}</dd>
              <dt>Interfaces</dt><dd>{comp.interfaces.map((i) => `${i.kind}: ${i.label}`).join(" · ")}</dd>
              <dt>Failure modes</dt><dd>{comp.failureModes.join(" · ")}</dd>
            </dl>
            <p className="ctk-muted ctk-small">{comp.representation}</p>
          </details>
        </aside>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ 5 */
const LIFECYCLE = ["Mission concept", "Requirements", "Architecture", "Hardware", "Firmware", "Flight software", "Ground software", "Integration", "Verification", "Validation"];
const PHASES = ["concept", "hardware", "software", "integration"] as const;
const STEP_FOR_PHASE = [1, 8, 13, null] as const;
const LIFE_FOR_PHASE = [2, 4, 7, 10];

/** Chapter 5: guided assembly, one life-cycle phase per sub-slide, with a ten-stage life-cycle bar. */
export function Ch5Visual({ scene, nominal, ctx }: ChapterVisualProps) {
  const phase = Math.max(0, PHASES.indexOf((scene.visual ?? "concept") as (typeof PHASES)[number]));
  const t = nominal.samples[60]!.t;
  const shown = LIFE_FOR_PHASE[phase]!;
  return (
    <div className="ctk-fill">
      <StageOrFallback ctx={ctx} label="Guided assembly of the CT-REF-3U spacecraft">
        <SpacecraftStage
          subjectOffset={0.2} result={nominal} t={t} earth={ctx.earth} assemblyStep={STEP_FOR_PHASE[phase] ?? null} explode={phase < 3 ? 0.35 : 0}
          reducedMotion={ctx.reducedMotion} quality={ctx.quality} autoRotate cameraPosition={[0.55, 0.22, 0.6]} showHarness
          label="Guided assembly of the CT-REF-3U spacecraft"
        />
      </StageOrFallback>
      <ol className="ctk-lifebar" aria-label={`Engineering life cycle: ${LIFECYCLE.slice(0, shown).join(", ")} reached, of ${LIFECYCLE.length} stages`}>
        {LIFECYCLE.map((s, i) => <li key={s} className={i < shown ? "on" : ""} title={`${i + 1}. ${s}`}><span className="ctk-sr">{s}</span></li>)}
      </ol>
    </div>
  );
}
