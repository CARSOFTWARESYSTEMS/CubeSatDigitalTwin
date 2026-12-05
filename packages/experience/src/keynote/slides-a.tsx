"use client";
// Slides 1–5. Every engineering value comes from the engine (`nominal`, core
// functions) or the reference specification; captions come from content.ts.
import { useEffect, useMemo, useState } from "react";
import { boxFaces, componentById, COMPONENTS, referenceMission, sampleIndexAt, solarArray, syntheticSoc, gaussian, type SimulationResult } from "@cubetwin/core";
import { OrbitStage, SpacecraftStage } from "@cubetwin/three";
import { LineChart, Tex, V, Badge } from "../ui/primitives";
import type { SlideProps } from "./types";
import { StageOrFallback } from "./StageOrFallback";

/* ------------------------------------------------------------------ 1 */
/** Mission time that advances one orbit per `secondsPerOrbit` of wall time while `running` (engine trajectory replay). */
function useOrbitClock(running: boolean, periodS: number, t0: number, secondsPerOrbit = 45) {
  const [t, setT] = useState(t0);
  useEffect(() => {
    if (!running) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setT((x) => (x + (dt * periodS) / secondsPerOrbit) % periodS);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, periodS, secondsPerOrbit]);
  return t;
}

export function SlideUnderstand({ build, nominal, ctx }: SlideProps) {
  const t0 = nominal.samples[Math.min(nominal.samples.length - 1, 40)]!.t;
  const tOrbit = useOrbitClock(build === 0 && !ctx.reducedMotion, nominal.metrics.periodS, t0);
  const label0 = "Earth and the CT-REF-3U orbit at true scale, seen across the day-night terminator; the spacecraft moves along the engine's trajectory.";
  const label1 = "True-scale view: the CT-REF-3U spacecraft above Earth's limb, lit by the Sun.";
  return (
    <div className="ctk-full">
      <StageOrFallback ctx={ctx} label={build === 0 ? label0 : label1}>
        {build === 0 ? (
          <OrbitStage result={nominal} t={tOrbit} earth={ctx.earth} framing="terminator" subjectOffset={0.2} reducedMotion={ctx.reducedMotion}
            quality={ctx.quality} showShadowCylinder={false} hideNote label={label0} />
        ) : (
          <SpacecraftStage
            subjectOffset={0.2} result={nominal} t={t0} earth={ctx.earth} autoRotate={build < 2} reducedMotion={ctx.reducedMotion}
            xray={build >= 2} explode={build >= 2 ? 0.25 : 0} showPowerFlow={build >= 2} quality={ctx.quality} label={label1}
          />
        )}
      </StageOrFallback>
      <div className="ctk-scrim" />
      {build === 0 && ctx.webgl && <p className="ctk-scale-note">Earth and orbit to scale · spacecraft enlarged about two million times so it can be seen</p>}
    </div>
  );
}

/* ------------------------------------------------------------------ 2 */
const LADDER = [
  { k: "Digital model", flow: "none", d: "Geometry and data. No exchange with an asset." },
  { k: "Simulator", flow: "time", d: "Predicts behaviour over time from physical laws." },
  { k: "Emulator", flow: "interface", d: "Imitates an interface so real software can run." },
  { k: "Digital shadow", flow: "one-way", d: "Asset data flows into the model, one way." },
  { k: "Digital twin", flow: "two-way", d: "Two-way exchange with an identified asset, validated for a purpose." },
] as const;

/** What the spacecraft stage shows in each of the five states (storyboard A.2, slide 2). */
function StateCard({ state, nominal, t }: { state: number; nominal: SimulationResult; t: number }) {
  const s = nominal.samples[sampleIndexAt(nominal.samples, t)]!;
  if (state === 0) return <div className="ctk-state-card"><b>Digital model</b><span>Geometry and parameters only. Nothing moves; nothing flows.</span></div>;
  if (state === 1) return (
    <div className="ctk-state-card"><b>Simulator</b>
      <span>The engine moves the model through its orbit: T+{(t / 60).toFixed(0)} min, {s.shadow ? "in eclipse" : "in sunlight"}, array → bus <V v={s.busW} unit="W" src="ENGINE" />, battery <V v={s.soc * 100} unit="%" d={1} src="ENGINE" />.</span>
    </div>
  );
  if (state === 2) return (
    <div className="ctk-state-card"><b>Emulator <Badge tone="gold">CONCEPT ILLUSTRATION</Badge></b>
      <span>The on-board computer (outlined) would run its real flight software against an emulated interface. CubeTwin R1 contains no emulator.</span>
    </div>
  );
  return (
    <div className="ctk-state-card"><b>{state === 3 ? "Digital shadow" : "Digital twin"} <Badge tone="gold">ILLUSTRATION</Badge></b>
      <svg viewBox="0 0 300 54" aria-hidden="true" className="ctk-state-flow">
        <rect x="2" y="12" width="104" height="30" rx="6" className="ctk-node-asset" /><text x="54" y="31" textAnchor="middle">identified asset</text>
        <rect x="194" y="12" width="104" height="30" rx="6" className="ctk-node-model" /><text x="246" y="31" textAnchor="middle">model</text>
        <path d="M110 22 H188 l-6 -4 M188 22 l-6 4" className="ctk-arrow" />
        {state === 4 && <path d="M190 34 H112 l6 -4 M112 34 l6 4" className="ctk-arrow gold" />}
      </svg>
      <span>{state === 3 ? "Data would flow one way, from one identified spacecraft into the model." : "Data in, decisions out, for one identified spacecraft, validated for a stated purpose."} No physical asset is connected to CubeTwin today.</span>
    </div>
  );
}

export function SlideDefinitions({ build, nominal, ctx }: SlideProps) {
  const state = Math.min(build, 4);
  const t0 = nominal.samples[Math.min(nominal.samples.length - 1, 40)]!.t;
  const tRun = useOrbitClock(state >= 1 && !ctx.reducedMotion, nominal.metrics.periodS, t0, 60);
  const t = state === 0 ? t0 : tRun;
  return (
    <>
      <div className="ctk-full ctk-full-states" aria-hidden={!ctx.webgl}>
        <StageOrFallback ctx={ctx} label={`CT-REF-3U shown as a ${LADDER[state]!.k.toLowerCase()}.`}>
          <SpacecraftStage
            subjectOffset={-0.25} subjectOffsetY={0.08} result={nominal} t={t} earth={ctx.earth} reducedMotion={ctx.reducedMotion} quality={ctx.quality}
            cameraPosition={[1.0, 0.37, 1.14]} autoRotate={state === 0}
            uniformColor={state === 0 ? "#8b97a6" : null} showPowerFlow={state >= 1} showSunVector={state >= 1}
            xray={state === 2} explode={state === 2 ? 0.3 : 0} selected={state === 2 ? "obc" : null}
            label={`CT-REF-3U shown as a ${LADDER[state]!.k.toLowerCase()}.`}
          />
        </StageOrFallback>
        {ctx.webgl && <StateCard state={state} nominal={nominal} t={t} />}
      </div>
      <div className="ctk-split">
        <div className="ctk-ladder" role="list" aria-label="Digital model, simulator, emulator, digital shadow, digital twin">
          {LADDER.map((l, i) => {
            const on = build >= i;
            const here = Math.min(build, 4) === i;
            return (
              <div key={l.k} role="listitem" className={`ctk-rung${on ? " on" : ""}${here ? " here" : ""}`}>
                <div className="ctk-rung-k">{String(i + 1).padStart(2, "0")} · {l.k}</div>
                <div className="ctk-rung-d">{l.d}</div>
                <svg viewBox="0 0 220 40" className="ctk-rung-flow" aria-hidden="true">
                  <rect x="4" y="10" width="62" height="20" rx="4" className="ctk-node-model" />
                  <text x="35" y="24" textAnchor="middle">model</text>
                  {l.flow !== "none" && l.flow !== "time" && <><rect x="154" y="10" width="62" height="20" rx="4" className="ctk-node-asset" /><text x="185" y="24" textAnchor="middle">{l.flow === "interface" ? "software" : "asset"}</text></>}
                  {l.flow === "time" && <path d="M70 20 h70 l-6 -5 M140 20 l-6 5" className="ctk-arrow" />}
                  {l.flow === "time" && <text x="105" y="12" textAnchor="middle" className="ctk-small">t → t + Δt</text>}
                  {l.flow === "interface" && <path d="M70 20 H150" className="ctk-arrow dashed" />}
                  {(l.flow === "one-way" || l.flow === "two-way") && <path d="M150 16 H72 l6 -4 M72 16 l6 4" className="ctk-arrow" />}
                  {l.flow === "two-way" && <path d="M70 25 H148 l-6 -4 M148 25 l-6 4" className="ctk-arrow gold" />}
                </svg>
              </div>
            );
          })}
        </div>
        <div className={`ctk-status-card${build >= 5 ? " on" : ""}`} aria-hidden={build < 5}>
          <Badge tone="gold">Status</Badge>
          <p>CubeTwin today: <b>M2, integrated simulation</b>. An operational, asset-specific Digital Twin requires data from an identified physical asset, synchronization and validation for a stated purpose.</p>
          <p className="ctk-muted">AI tools may assist analysis inside physical bounds. They do not replace the physics.</p>
        </div>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ 3 */
export function SlidePhysics({ build, nominal, ctx }: SlideProps) {
  const [theta, setTheta] = useState(0);
  const p = useMemo(() => referenceMission(), []);
  const faces = useMemo(() => boxFaces(p.structure.dimensions, p.solar.cellAreaPerLongFace), [p]);
  const cos = Math.max(0, Math.cos((theta * Math.PI) / 180));
  const out = solarArray(faces, [cos, 0, 0, 0, 0, 0], false, { irradianceWm2: p.environment.solarIrradiance, cellEfficiency: p.solar.cellEfficiency, conversionEfficiency: p.solar.conversionEfficiency });
  const T = nominal.metrics.periodS;
  const orbitSamples = nominal.samples.filter((s) => s.t <= T);
  const bus = orbitSamples.map((s) => ({ x: s.t / 60, y: s.busW }));
  // SYNTHETIC: engine bus power + Gaussian noise (sigma 0.18 W, fixed seed), regenerated only when the run changes.
  const meas = useMemo(() => {
    const g = gaussian(20261204);
    return nominal.samples.filter((s) => s.t <= T).filter((_, i) => i % 18 === 0).map((s) => ({ x: s.t / 60, y: s.busW + 0.18 * g() }));
  }, [nominal, T]);
  const bands = eclipseBands(nominal, T);
  return (
    <div className="ctk-split">
      <div className="ctk-panel" onPointerDown={ctx.onInteract}>
        <svg viewBox="0 0 300 200" className="ctk-incidence" role="img" aria-label={`Sunlight arriving at ${theta} degrees to the face normal`}>
          <defs><linearGradient id="ctkCell" x1="0" x2="1"><stop offset="0" stopColor="#1d3a7a" /><stop offset="1" stopColor="#0d1f4a" /></linearGradient></defs>
          <rect x="120" y="40" width="16" height="140" fill="url(#ctkCell)" stroke="#94a3b8" strokeWidth="0.5" />
          <line x1="136" y1="110" x2="200" y2="110" stroke="#22d3ee" strokeWidth="1.5" strokeDasharray="4 3" />
          <text x="204" y="114" className="ctk-small">n̂</text>
          {[-30, 0, 30].map((dy) => {
            const a = (theta * Math.PI) / 180;
            const x0 = 136 + 150 * Math.cos(a), y0 = 110 + dy - 150 * Math.sin(a);
            return <line key={dy} x1={x0} y1={y0} x2={136} y2={110 + dy} stroke="#fbbf24" strokeWidth="2" opacity={cos > 0 ? 0.9 : 0.25} markerEnd="" />;
          })}
          <text x="150" y="30" className="ctk-small">θ = {theta}°</text>
        </svg>
        <label className="ctk-slider">Angle between Sun and face normal, θ
          <input type="range" min={0} max={120} value={theta} onChange={(e) => { setTheta(+e.target.value); ctx.onInteract(); }} aria-valuetext={`${theta} degrees`} />
        </label>
        <div className={`ctk-reveal${build >= 1 ? " on" : ""}`}>
          <Tex block>{`P_{bus} = \\eta_{conv}\\, S\\, A_{cell}\\, \\eta_{cell} \\max(0, \\cos\\theta)`}</Tex>
          <Tex block>{`= ${p.solar.conversionEfficiency} \\times ${p.environment.solarIrradiance} \\times ${p.solar.cellAreaPerLongFace} \\times ${p.solar.cellEfficiency} \\times ${cos.toFixed(3)}`}</Tex>
          <div className="ctk-result">= <V v={out.busW} unit="W" src="ENGINE" big /></div>
        </div>
      </div>
      <div className={`ctk-panel ctk-reveal${build >= 2 ? " on" : ""}`}>
        <LineChart
          title="Bus power over one orbit: engine prediction and synthetic measurements"
          xLabel="minutes" yLabel="W" yMin={0} height={240} bands={bands}
          series={[
            { id: "model", label: "Engine prediction", color: "#22d3ee", points: bus },
            ...(build >= 2 ? [{ id: "meas", label: "SYNTHETIC measurements (σ 0.18 W)", color: "#fbbf24", points: meas, markers: true }] : []),
          ]}
        />
        <div className="ctk-chips">
          <Badge tone={build >= 3 ? "cyan" : "muted"}>Calibrate on one dataset</Badge>
          <Badge tone={build >= 3 ? "cyan" : "muted"}>Validate on another</Badge>
          <Badge tone={build >= 4 ? "gold" : "muted"}>AI: learn residuals, inside physical bounds</Badge>
        </div>
      </div>
    </div>
  );
}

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

/* ------------------------------------------------------------------ 4 */
export function SlideInside({ build, nominal, ctx }: SlideProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const comp = selected ? componentById(selected) : null;
  const t = nominal.samples[60]!.t;
  return (
    <div className="ctk-full">
      <StageOrFallback ctx={ctx} label="Exploded view of the CT-REF-3U spacecraft">
        <SpacecraftStage
          subjectOffset={0.12} result={nominal} t={t} earth={ctx.earth} explode={build === 1 ? 1 : build >= 3 ? 0.65 : 0} xray={build === 2}
          showPowerFlow={build >= 2} selected={selected} hovered={hovered} onSelect={(id) => { setSelected(id); ctx.onInteract(); }} onHover={setHovered}
          reducedMotion={ctx.reducedMotion} quality={ctx.quality} autoRotate={build === 0} cameraPosition={[0.5, 0.18, 0.62]}
          label="Exploded view of the CT-REF-3U spacecraft. Select a component to inspect it."
        />
      </StageOrFallback>
      <div className="ctk-comp-index" aria-label="Components">
        {COMPONENTS.map((c) => (
          <button key={c.id} className={selected === c.id ? "on" : ""} onClick={() => { setSelected(c.id); ctx.onInteract(); }}>{c.name}</button>
        ))}
      </div>
      {comp && (
        <aside className="ctk-inspector" aria-live="polite">
          <button className="ctk-x" onClick={() => setSelected(null)} aria-label="Close inspector">×</button>
          <div className="ctk-eyebrow">{comp.subsystem}</div>
          <h3>{comp.name}</h3>
          <p>{comp.purpose}</p>
          <dl>
            <dt>Physics</dt><dd>{comp.principles.join(" · ")}</dd>
            <dt>Models</dt><dd className="ctk-mono">{comp.models.join(", ") || "Not modelled in L1"}</dd>
            <dt>Interfaces</dt><dd>{comp.interfaces.map((i) => `${i.kind}: ${i.label}`).join(" · ")}</dd>
            <dt>Failure modes</dt><dd>{comp.failureModes.join(" · ")}</dd>
          </dl>
          <p className="ctk-muted ctk-small">{comp.representation}</p>
        </aside>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ 5 */
const LIFECYCLE = ["Mission concept", "Requirements", "Architecture", "Hardware", "Firmware", "Flight software", "Ground software", "Integration", "Verification", "Validation"];
const STEP_FOR_BUILD = [1, 8, 13, null] as const;
const LIFE_FOR_BUILD = [2, 4, 7, 10];

export function SlideBuild({ build, nominal, ctx }: SlideProps) {
  const t = nominal.samples[60]!.t;
  const shown = LIFE_FOR_BUILD[Math.min(build, 3)]!;
  return (
    <div className="ctk-full">
      <StageOrFallback ctx={ctx} label="Guided assembly of the CT-REF-3U spacecraft">
        <SpacecraftStage
          subjectOffset={0.2} result={nominal} t={t} earth={ctx.earth} assemblyStep={STEP_FOR_BUILD[Math.min(build, 3)] ?? null} explode={build < 3 ? 0.35 : 0}
          reducedMotion={ctx.reducedMotion} quality={ctx.quality} autoRotate cameraPosition={[0.55, 0.22, 0.6]} showHarness
          label="Guided assembly of the CT-REF-3U spacecraft"
        />
      </StageOrFallback>
      <ol className="ctk-lifecycle" aria-label="Engineering life cycle">
        {LIFECYCLE.map((s, i) => <li key={s} className={i < shown ? "on" : ""}><span>{String(i + 1).padStart(2, "0")}</span>{s}</li>)}
      </ol>
    </div>
  );
}

/** Synthetic SOC for slide 7 (re-exported for the slide-b module). */
export const socSynthetic = (r: SimulationResult) => syntheticSoc(r, { periodS: 240, sigma: 0.02, seed: 20261204 });
