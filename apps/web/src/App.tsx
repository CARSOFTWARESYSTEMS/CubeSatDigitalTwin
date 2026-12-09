import { trackEvent } from "../../../packages/analytics/src";
import { useAnalyticsToggle } from "../../../packages/analytics/src/react";
// /platform — the CubeTwin Spacecraft Lab: CT-REF-3U flown by the verified L1 engine.
// One full-bleed 3D stage, a mission panel, live energy and orbit instruments, the component
// inspector with a callout on the part, and the common timeline. Every number is engine output
// for the chosen scenario (computed in a worker; the stored trajectory is replayed, so the replay
// speed never changes a result). Rendering computes no physics.
import { useMemo, useRef, useState } from "react";
import {
  ATTITUDE_MODES, circularSpeed, componentById, COMPONENTS, J_PER_WH, MATURITY_STATEMENT, REFERENCE_SCENARIOS, sampleIndexAt, scenarioParameters,
  semiMajorAxis, stateAt, type AttitudeMode, type ComponentSpec, type Sample, type SimulationResult,
} from "@cubetwin/core";
import { OrbitStage, SpacecraftStage, type ViewPreset } from "@cubetwin/three";
import { CalloutLayer, CalloutProjector, FullscreenButton, FullscreenFrame, Gauge, Icon, OrbitTracker, Timeline, eclipseBands, useFullscreen, useMedia, usePlayback, useReducedMotion, useSimulation } from "@cubetwin/experience";
import type { Object3D } from "three";
import { EARTH } from "./earth";
import PageShell from "./shell";
import "./platform.css";

const fmt = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "—");
const FACE_INDEX: Record<string, number> = { "solar-px": 0, "solar-mx": 1, "solar-py": 2, "solar-my": 3 };
const ATT_LABEL: Record<AttitudeMode, string> = { "sun-face": "Sun-pointing face", "sun-edge": "Sun-pointing edge", nadir: "Nadir-pointing", inertial: "Inertial", tumbling: "Tumbling" };
const MODE_LABEL: Record<string, string> = { nominal: "Nominal", payload: "Payload on", downlink: "Downlink", safe: "Safe mode" };

/** One line of live engine state for a selected component (what the callout says). */
function liveDetail(c: ComponentSpec, s: Sample, soc: number, r: SimulationResult): string {
  if (c.id in FACE_INDEX) {
    const i = FACE_INDEX[c.id]!;
    return s.shadow ? "In Earth's shadow · 0.00 W" : `${s.attitudeIsStatistical ? "⟨cos θ⟩" : "cos θ"} ${s.faceCos[i]!.toFixed(2)} · ${s.pvPerFaceW[i]!.toFixed(2)} W at the cells`;
  }
  switch (c.id) {
    case "battery": case "bms": return `SOC ${(soc * 100).toFixed(1)} % · ${s.chargeW > 1e-6 ? `charging ${s.chargeW.toFixed(2)} W` : s.dischargeW > 1e-6 ? `discharging ${s.dischargeW.toFixed(2)} W` : "idle"}`;
    case "eps": return `Array → bus ${s.busW.toFixed(2)} W · loads ${s.servedW.toFixed(2)} W`;
    case "radio-uhf": case "antenna-uhf": return s.contact ? `Ground pass · transmitting (${s.rfW.toFixed(2)} W RF)` : "No ground contact · receiving";
    case "payload-hm": return s.payloadActive ? "Payload window · running" : "Payload idle";
    case "obc": return `Mode: ${MODE_LABEL[s.mode] ?? s.mode}`;
    case "thermal-heater-battery": return r.params.thermal.heaterEnabled ? (s.heaterOn ? "Heater on" : "Heater off") : "Heater coupling off in this scenario (L1)";
    case "thermal-sensors": return `Node temperature ${(s.temperatureK - 273.15).toFixed(1)} °C (one-node L1)`;
    case "adcs-reaction-wheels": case "adcs-magnetorquers": case "adcs-sun-sensors": return `Attitude: ${ATT_LABEL[s.attitude]} (kinematic, L1)`;
    default: return c.purpose;
  }
}

export default function App() {
  const [scenario, setScenario] = useState("nominal");
  const [attitude, setAttitude] = useState<AttitudeMode | "scenario">("scenario");
  const [explode, setExplode] = useState(0);
  const [xray, setXray] = useState(false);
  useAnalyticsToggle(explode > 0, "exploded_view_enable", "exploded_view_disable");
  useAnalyticsToggle(xray, "view_mode_change", "view_mode_change");
  const [flow, setFlow] = useState(true);
  const [stageView, setStageView] = useState<"close" | "orbit">("close");
  const [normals, setNormals] = useState(false);
  const [thermal, setThermal] = useState(false);
  const [viewPreset, setViewPreset] = useState<ViewPreset>("hero");
  const [step, setStep] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [anchors, setAnchors] = useState<Map<string, Object3D> | null>(null);
  const reducedMotion = useReducedMotion();
  const wide = useMedia("(min-width: 1101px)");
  const card = useRef<HTMLDivElement>(null);
  const leader = useRef<SVGLineElement>(null);

  const params = useMemo(() => scenarioParameters(scenario, attitude === "scenario" ? {} : { operations: { attitude } }), [scenario, attitude]);
  const result = useSimulation(params);
  const end = result?.samples.at(-1)!.t ?? 86400;
  const pb = usePlayback(end, { initial: 600, speed: 120 });
  const t = Math.min(pb.t, end);
  const st = result ? stateAt(result, t) : null;
  const s = result ? result.samples[sampleIndexAt(result.samples, t)]! : null;
  const comp = selected ? componentById(selected) : null;
  const sc = REFERENCE_SCENARIOS.find((x) => x.id === scenario)!;
  const sel = (id: string | null) => { if (id) trackEvent("component_select", { component_name: id }); setSelected(id); if (id) setStageView("close"); };
  // Full screen is offered in the playback dock (after the speed), not in the stage's corner, which
  // belongs to the floating WhatsApp button; the corner button appears only in full screen, to exit.
  const fs = useFullscreen();

  return (
    <PageShell path="/platform" variant="overlay" className="pf-page">
      <main id="main" className="pf">
        <section data-analytics-section="app-section-1" className="pf-stage ct-stage viewport" aria-label="Spacecraft stage">
          <FullscreenFrame label="spacecraft stage" className="stage-frame" control={fs} button="fullscreen">
            {result && s && st ? (stageView === "close" ? (
              <SpacecraftStage
                result={result} t={t} earth={EARTH} explode={explode} xray={xray} showPowerFlow={flow} assemblyStep={step}
                selected={selected} hovered={hovered} onSelect={sel} onHover={setHovered} reducedMotion={reducedMotion} onAnchors={setAnchors}
                showSunVector showFaceNormals={normals} thermalView={thermal} viewPreset={viewPreset} subjectOffset={0.02}
                label={`CT-REF-3U in ${ATT_LABEL[s.attitude]} attitude, ${s.shadow ? "in eclipse" : "in sunlight"}, battery ${fmt(st.soc * 100, 1)} percent.`}
              >
                <CalloutProjector anchor={selected ? anchors?.get(selected) ?? null : null} card={card} leader={leader} insetLeft={wide ? 380 : 12} insetRight={wide ? 400 : 12} />
              </SpacecraftStage>
            ) : (
              <OrbitStage result={result} t={t} earth={EARTH} reducedMotion={reducedMotion}
                label={`Orbit ${s.orbit}: CT-REF-3U ${s.shadow ? "in Earth's shadow" : "in sunlight"}, ${ATT_LABEL[s.attitude]} attitude.`} />
            )) : <div className="pf-loading" role="status">Running the engine for “{sc.name}”…</div>}
            {comp && s && st && result && stageView === "close" && (
              <CalloutLayer card={card} leader={leader} icon={comp.id.startsWith("solar") ? <Icon.Sun /> : comp.id === "battery" || comp.id === "bms" ? <Icon.Battery /> : comp.subsystem === "comms" ? <Icon.Signal /> : <Icon.Cube />}
                title={comp.name} detail={liveDetail(comp, s, st.soc, result)} onClose={() => setSelected(null)} />
            )}
          </FullscreenFrame>
        </section>

        {/* ---------------- title and mission */}
        <div className="pf-left">
          <header className="pf-title">
            <p className="ct-eyebrow">Platform · <b>CT-REF-3U</b> · L1 engine</p>
            <h1 className="ct-h1">Spacecraft Lab</h1>
            <p className="pf-sub">One verified engine flies the reference CubeSat. Every value here is computed for the plan you choose.</p>
          </header>
          <section data-analytics-section="app-section-2" className="pf-mission ct-glass" aria-label="Mission">
            <label className="ct-field"><span className="ct-field-head">Scenario</span>
              <select data-analytics-id="app-select-1" data-analytics-event="fault_scenario_select" className="ct-select" value={scenario} onChange={(e) => setScenario(e.target.value)} aria-label="Scenario">
                {REFERENCE_SCENARIOS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </select>
            </label>
            <p className="pf-question">{sc.question}</p>
            <label className="ct-field"><span className="ct-field-head">Attitude</span>
              <select data-analytics-id="app-select-2" data-analytics-event="parameter_change" className="ct-select" value={attitude} onChange={(e) => setAttitude(e.target.value as AttitudeMode | "scenario")} aria-label="Attitude">
                <option value="scenario">As in scenario ({ATT_LABEL[(result?.params.operations.attitude ?? "sun-face") as AttitudeMode]})</option>
                {ATTITUDE_MODES.map((m) => <option key={m} value={m}>{ATT_LABEL[m]}</option>)}
              </select>
            </label>
          </section>
          <nav className="pf-rail ct-rail" aria-label="View">
            <div role="radiogroup" aria-label="Stage" className="pf-rail-group">
              <button data-analytics-id="app-button-1" data-analytics-event="view_mode_change" type="button" role="radio" aria-checked={stageView === "close"} aria-label="Close-up" title="Close-up" className="ct-icon-btn" aria-pressed={stageView === "close"} onClick={() => setStageView("close")}><Icon.Spacecraft /></button>
              <button data-analytics-id="app-button-2" data-analytics-event="view_mode_change" type="button" role="radio" aria-checked={stageView === "orbit"} aria-label="Orbit" title="Orbit" className="ct-icon-btn" aria-pressed={stageView === "orbit"} onClick={() => setStageView("orbit")}><Icon.Orbit /></button>
            </div>
            <span className="pf-rail-sep" aria-hidden="true" />
            <button data-analytics-id="app-button-3" data-analytics-event="view_mode_change" type="button" className="ct-icon-btn" aria-pressed={explode > 0.5} title="Explode the stack" aria-label="Toggle exploded view" onClick={() => { setStageView("close"); setExplode(explode > 0.5 ? 0 : 1); }}><Icon.Explode /></button>
            <button data-analytics-id="app-button-4" data-analytics-event="view_mode_change" type="button" className="ct-icon-btn" aria-pressed={xray} title="X-ray" aria-label="Toggle x-ray" onClick={() => { setStageView("close"); setXray(!xray); }}><Icon.Xray /></button>
            <button data-analytics-id="app-button-5" data-analytics-event="feature_use" type="button" className="ct-icon-btn" aria-pressed={flow} title="Power flow" aria-label="Toggle power flow" onClick={() => setFlow(!flow)}><Icon.Bolt /></button>
            <button data-analytics-id="app-button-6" data-analytics-event="view_mode_change" type="button" className="ct-icon-btn" aria-pressed={normals} title="Face normals and cos θ" aria-label="Toggle face normals" onClick={() => { setStageView("close"); setNormals(!normals); }}><Icon.Normals /></button>
            <button data-analytics-id="app-button-7" data-analytics-event="view_mode_change" type="button" className="ct-icon-btn" aria-pressed={thermal} title="Thermal view (L1 one-node)" aria-label="Toggle thermal view" onClick={() => { setStageView("close"); setThermal(!thermal); }}><Icon.Thermal /></button>
          </nav>
        </div>

        {/* ---------------- instruments / inspector */}
        <aside className="pf-right" aria-label={comp ? "Inspector" : "Instruments"}>
          {comp ? (
            <section data-analytics-section="app-section-3" className="pf-inspector ct-glass strong">
              <div className="ct-panel-head">
                <p className="ct-eyebrow">{comp.subsystem} · <span className="ct-mono">{comp.id}</span></p>
                <button data-analytics-id="app-button-8" data-analytics-event="feature_use" type="button" className="ct-icon-btn pf-x" onClick={() => setSelected(null)} aria-label="Close the inspector"><Icon.Close /></button>
              </div>
              <h2 className="ct-h3">{comp.name}</h2>
              <p className="pf-purpose">{comp.purpose}</p>
              {s && st && result && <p className="pf-live"><span className="ct-chip data" title="From the engine's simulation run at the current time. No physical spacecraft is connected."><i />Simulated</span> {liveDetail(comp, s, st.soc, result)}</p>}
              <h3 className="pf-h">Physics</h3><ul>{comp.principles.map((x) => <li key={x}>{x}</li>)}</ul>
              <h3 className="pf-h">Models</h3><ul>{comp.models.length ? comp.models.map((x) => <li key={x} className="ct-mono">{x}</li>) : <li>Not modelled in L1</li>}</ul>
              <h3 className="pf-h">Interfaces</h3><ul>{comp.interfaces.map((x) => <li key={x.to + x.label}><span className="pf-kind">{x.kind}</span> {x.label} → <button data-analytics-id="app-button-9" data-analytics-event="feature_use" type="button" className="pf-link" onClick={() => sel(x.to)}>{componentById(x.to)?.name ?? x.to}</button></li>)}</ul>
              <h3 className="pf-h">Failure modes</h3><ul>{comp.failureModes.map((x) => <li key={x}>{x}</li>)}</ul>
              <p className="ct-small">{comp.representation}</p>
              <a className="ct-btn small" href={`/hardware#${comp.id}`}>Open in the Hardware Explorer <Icon.ArrowUpRight /></a>
            </section>
          ) : (
            <>
              <section data-analytics-section="app-section-4" className="pf-panel ct-glass" aria-label="Energy">
                <div className="ct-panel-head"><p className="ct-panel-title"><Icon.Battery /> Energy</p>{s && <span className={`ct-chip ${s.mode === "safe" ? "warning" : "nominal"}`}><i />{MODE_LABEL[s.mode] ?? s.mode}</span>}</div>
                {s && st && result ? (
                  <>
                    <Gauge value={st.soc} label="Battery state of charge" tone={s.chargeW > 1e-6 ? "charge" : s.dischargeW > 1e-6 ? "discharge" : "idle"} state={s.chargeW > 1e-6 ? "Charging" : s.dischargeW > 1e-6 ? "Discharging" : "Idle"}
                      markers={[{ at: result.params.operations.reserveSoc, label: "Reserve" }, { at: result.params.operations.safeEntrySoc, label: "Safe-mode entry" }]} />
                    <div className="pf-stats">
                      <div className="ct-stat sm"><span className="ct-stat-label"><i style={{ background: "var(--ct-solar)" }} />Array → bus</span><span className="ct-stat-value" data-metric="busW" data-value={String(s.busW)}>{fmt(s.busW)}<small>W</small></span></div>
                      <div className="ct-stat sm"><span className="ct-stat-label"><i style={{ background: "var(--ct-power)" }} />Load served</span><span className="ct-stat-value">{fmt(s.servedW)}<small>W</small></span></div>
                      <div className="ct-stat sm"><span className="ct-stat-label">Balance / orbit</span><span className="ct-stat-value">{fmt(result.metrics.meanOrbitBalanceWh, 3)}<small>Wh</small></span></div>
                      <div className="ct-stat sm"><span className="ct-stat-label">Node temp. (L1)</span><span className="ct-stat-value">{fmt(st.temperatureK - 273.15, 1)}<small>°C</small></span></div>
                    </div>
                  </>
                ) : <p className="ct-small">Computing…</p>}
              </section>
              <section data-analytics-section="app-section-5" className="pf-panel ct-glass" aria-label="Orbit">
                <div className="ct-panel-head"><p className="ct-panel-title"><Icon.Orbit /> Orbit tracker</p>{s && <span className={`ct-chip ${s.shadow ? "eclipse" : "solar"}`}><i />{s.shadow ? "Eclipse" : "Sunlight"}</span>}</div>
                {s && result ? (
                  <div className="pf-orbit">
                    <OrbitTracker result={result} t={t} size={150} />
                    <dl>
                      <dt>Velocity</dt><dd>{fmt(circularSpeed(semiMajorAxis(result.params.orbit.altitude)) / 1000, 2)} km/s</dd>
                      <dt>Altitude</dt><dd>{fmt(result.params.orbit.altitude / 1000, 0)} km</dd>
                      <dt>Period</dt><dd>{fmt(result.metrics.periodS / 60, 1)} min</dd>
                      <dt>β</dt><dd>{fmt(s.betaDeg, 1)}°</dd>
                      <dt>Orbit</dt><dd>{s.orbit}</dd>
                    </dl>
                  </div>
                ) : null}
              </section>
              <details className="pf-panel ct-glass pf-summary">
                <summary data-analytics-id="app-summary-1" data-analytics-event="feature_open" className="ct-panel-title"><Icon.Gauge /> Run summary <span className="ct-micro">{result ? `${fmt(result.metrics.orbits, 1)} orbits` : ""}</span></summary>
                {result && (
                  <dl className="pf-dl">
                    <dt>Orbit-average bus power</dt><dd>{fmt(result.metrics.meanBusW)} W</dd>
                    <dt>Mean load served</dt><dd>{fmt(result.metrics.meanServedW)} W</dd>
                    <dt>Min / final SOC</dt><dd>{fmt(result.metrics.minSoc * 100, 1)} / {fmt(result.metrics.finalSoc * 100, 1)} %</dd>
                    <dt>Safe-mode entries</dt><dd>{result.metrics.safeEntries}</dd>
                    <dt>Curtailed / unmet</dt><dd>{fmt(result.metrics.curtailedWh)} / {fmt(result.metrics.unmetWh)} Wh</dd>
                    <dt>Energy closure residual</dt><dd>{(result.ledger.electricalResidualJ / J_PER_WH).toExponential(1)} Wh</dd>
                  </dl>
                )}
                <p className="ct-small">origin: SIMULATED · engine {result?.provenance.engine} {result?.provenance.coreVersion}</p>
              </details>
              <details className="pf-panel ct-glass pf-components" open>
                <summary data-analytics-id="app-summary-2" data-analytics-event="feature_open" className="ct-panel-title"><Icon.Cube /> Components <span className="ct-micro">{COMPONENTS.length}</span></summary>
                <ul>{COMPONENTS.map((c) => <li key={c.id}><button data-analytics-id="app-button-10" data-analytics-event="feature_use" type="button" onClick={() => sel(c.id)} onMouseEnter={() => setHovered(c.id)} onMouseLeave={() => setHovered(null)}><span>{c.name}</span><em>{c.subsystem}</em></button></li>)}</ul>
              </details>
            </>
          )}
        </aside>

        {/* ---------------- bottom dock: time and model controls */}
        <div className="pf-dock">
          <Timeline t={t} end={end} setT={pb.setT} playing={pb.playing} setPlaying={pb.setPlaying} speed={pb.speed} setSpeed={pb.setSpeed} bands={eclipseBands(result)} label="Mission time" step={60} reducedMotion={reducedMotion}
            after={<FullscreenButton control={fs} label="spacecraft stage" className="ct-icon-btn" />} />
          <details className="pf-model ct-glass strong">
            <summary data-analytics-id="app-summary-3" data-analytics-event="feature_open"><Icon.Layers /> Model</summary>
            <div className="pf-model-body">
              <div className="ct-seg" role="radiogroup" aria-label="Camera">
                {(["hero", "top", "side", "front"] as ViewPreset[]).map((v) => (
                  <button data-analytics-id="app-button-11" data-analytics-event="view_mode_change" key={v} type="button" role="radio" aria-checked={viewPreset === v} onClick={() => { setStageView("close"); setViewPreset(v); }}
                    title={v === "top" ? "Down the long axis (+Z)" : v === "side" ? "Along the +X face normal" : v === "front" ? "Along the +Y face normal" : "Sunlit three-quarter view"}>{v === "hero" ? "Hero" : v[0]!.toUpperCase() + v.slice(1)}</button>
                ))}
              </div>
              <label className="ct-field"><span className="ct-field-head">Exploded<output>{Math.round(explode * 100)} %</output></span>
                <input data-analytics-id="app-input-1" data-analytics-event="parameter_change" className="ct-range" type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => { setStageView("close"); setExplode(+e.target.value); }} style={{ ["--ct-fill" as string]: `${explode * 100}%` }} /></label>
              <label className="ct-field"><span className="ct-field-head">Assembly<output>{step === null ? "complete" : `step ${step} of 16`}</output></span>
                <input data-analytics-id="app-input-2" data-analytics-event="parameter_change" className="ct-range" type="range" min={0} max={16} step={1} value={step ?? 16} onChange={(e) => { setStageView("close"); setStep(+e.target.value >= 16 ? null : +e.target.value); }} style={{ ["--ct-fill" as string]: `${((step ?? 16) / 16) * 100}%` }} /></label>
              <div className="pf-toggles">
                <label className="ct-check"><input data-analytics-id="app-input-3" data-analytics-event="parameter_change" type="checkbox" checked={normals} onChange={(e) => setNormals(e.target.checked)} /> Face normals and cos θ</label>
                <label className="ct-check"><input data-analytics-id="app-input-4" data-analytics-event="parameter_change" type="checkbox" checked={thermal} onChange={(e) => setThermal(e.target.checked)} /> Thermal view (L1 one-node)</label>
                <label className="ct-check"><input data-analytics-id="app-input-5" data-analytics-event="parameter_change" type="checkbox" checked={xray} onChange={(e) => setXray(e.target.checked)} /> X-ray</label>
                <label className="ct-check"><input data-analytics-id="app-input-6" data-analytics-event="parameter_change" type="checkbox" checked={flow} onChange={(e) => setFlow(e.target.checked)} /> Power flow</label>
              </div>
            </div>
          </details>
        </div>
        <p className="pf-honest">Simulated data · educational and research software · not flight software · <span title={MATURITY_STATEMENT}>maturity M2</span></p>
      </main>
    </PageShell>
  );
}
