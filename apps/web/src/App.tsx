// CubeTwin standalone app (R1.2 review view): the CT-REF-3U model driven by the
// verified L1 engine. The Keynote and the lesson mount here as they land.
import { useEffect, useMemo, useState } from "react";
import {
  ATTITUDE_MODES, componentById, COMPONENTS, J_PER_WH, MATURITY_STATEMENT, REFERENCE_SCENARIOS, sampleIndexAt, scenarioParameters, simulate,
  stateAt, type AttitudeMode,
} from "@cubetwin/core";
import { OrbitStage, SpacecraftStage, type ViewPreset } from "@cubetwin/three";
import { FullscreenFrame } from "@cubetwin/experience";

const EARTH = { day: "/earth/earth-day-4k.jpg", night: "/earth/earth-night-2k.jpg", clouds: "/earth/earth-clouds-2k.jpg" };
const fmt = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : "—");

export default function App() {
  const [scenario, setScenario] = useState("nominal");
  const [attitude, setAttitude] = useState<AttitudeMode | "scenario">("scenario");
  const [explode, setExplode] = useState(0);
  const [xray, setXray] = useState(false);
  const [flow, setFlow] = useState(true);
  const [stageView, setStageView] = useState<"close" | "orbit">("close");
  const [normals, setNormals] = useState(false);
  const [thermal, setThermal] = useState(false);
  const [viewPreset, setViewPreset] = useState<ViewPreset>("hero");
  const [step, setStep] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [t, setT] = useState(600);
  const [playing, setPlaying] = useState(false);
  const reducedMotion = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  const result = useMemo(() => {
    const extra: Record<string, Record<string, unknown>> = attitude === "scenario" ? {} : { operations: { attitude } };
    return simulate(scenarioParameters(scenario, extra));
  }, [scenario, attitude]);
  const end = result.samples.at(-1)!.t;

  useEffect(() => {
    if (!playing) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000; last = now;
      setT((x) => (x + dt * 120 > end ? 0 : x + dt * 120)); // 1 s on screen = 2 simulated minutes
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, end]);

  const st = stateAt(result, t);
  const s = result.samples[sampleIndexAt(result.samples, t)]!;
  const comp = selected ? componentById(selected) : null;

  return (
    <div className="app">
      <header className="top">
        <a className="brand" href="/" aria-label="CubeTwin home"><b>CubeTwin</b><span>Digital Twin Research Platform · CT-REF-3U</span></a>
        <nav className="toplinks"><a href="/keynote">Keynote</a><a href="/lesson/orientation-energy-autonomy">Lesson</a><a href="/experiment/eclipse-survival">Experiment</a><a href="/tutorial">Tutorial</a></nav>
        <div className="notice">Educational and research software · Simulated data · Not flight software</div>
      </header>
      <main className="layout">
        <aside className="panel left" aria-label="Controls">
          <h2>Scenario</h2>
          <select value={scenario} onChange={(e) => setScenario(e.target.value)} aria-label="Scenario">
            {REFERENCE_SCENARIOS.map((sc) => <option key={sc.id} value={sc.id}>{sc.name}</option>)}
          </select>
          <p className="question">{REFERENCE_SCENARIOS.find((x) => x.id === scenario)?.question}</p>
          <h2>Attitude</h2>
          <select value={attitude} onChange={(e) => setAttitude(e.target.value as AttitudeMode | "scenario")} aria-label="Attitude">
            <option value="scenario">As in scenario ({result.params.operations.attitude})</option>
            {ATTITUDE_MODES.map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
          <h2>View</h2>
          <div className="row seg" role="radiogroup" aria-label="Stage">
            <button role="radio" aria-checked={stageView === "close"} className={stageView === "close" ? "on" : ""} onClick={() => setStageView("close")}>Close-up</button>
            <button role="radio" aria-checked={stageView === "orbit"} className={stageView === "orbit" ? "on" : ""} onClick={() => setStageView("orbit")}>Orbit</button>
          </div>
          {stageView === "close" && (
            <div className="row seg" role="radiogroup" aria-label="Camera">
              {(["hero", "top", "side", "front"] as ViewPreset[]).map((v) => (
                <button key={v} role="radio" aria-checked={viewPreset === v} className={viewPreset === v ? "on" : ""} onClick={() => setViewPreset(v)}
                  title={v === "top" ? "Down the long axis (+Z)" : v === "side" ? "Along the +X face normal" : v === "front" ? "Along the +Y face normal" : "Sunlit three-quarter view"}>
                  {v === "hero" ? "Hero" : v[0]!.toUpperCase() + v.slice(1)}
                </button>
              ))}
            </div>
          )}
          <label className="row"><input type="checkbox" checked={normals} onChange={(e) => setNormals(e.target.checked)} /> Face normals and cos θ</label>
          <label className="row"><input type="checkbox" checked={thermal} onChange={(e) => setThermal(e.target.checked)} /> Thermal view (L1 one-node)</label>
          <label className="row">Exploded <input type="range" min={0} max={1} step={0.01} value={explode} onChange={(e) => setExplode(+e.target.value)} /></label>
          <label className="row"><input type="checkbox" checked={xray} onChange={(e) => setXray(e.target.checked)} /> X-ray</label>
          <label className="row"><input type="checkbox" checked={flow} onChange={(e) => setFlow(e.target.checked)} /> Power flow</label>
          <label className="row">Assembly
            <input type="range" min={0} max={16} step={1} value={step ?? 16} onChange={(e) => setStep(+e.target.value >= 16 ? null : +e.target.value)} />
          </label>
          <h2>Time</h2>
          <div className="row"><button onClick={() => setPlaying((p) => !p)}>{playing ? "Pause" : "Play"}</button><span className="mono">T+{fmt(t / 60, 1)} min</span></div>
          <input type="range" min={0} max={end} step={10} value={t} onChange={(e) => { setPlaying(false); setT(+e.target.value); }} aria-label="Mission time" />
          <p className="small">1 s on screen = 2 simulated minutes. Scrubbing reads the stored trajectory.</p>
        </aside>
        <section className="viewport">
          <FullscreenFrame label="spacecraft stage" className="stage-frame">
            {stageView === "close" ? (
              <SpacecraftStage
                result={result} t={t} earth={EARTH} explode={explode} xray={xray} showPowerFlow={flow} assemblyStep={step}
                selected={selected} hovered={hovered} onSelect={setSelected} onHover={setHovered} reducedMotion={reducedMotion}
                showSunVector showFaceNormals={normals} thermalView={thermal} viewPreset={viewPreset}
                label={`CT-REF-3U in ${s.attitude} attitude, ${s.shadow ? "in eclipse" : "in sunlight"}, battery ${fmt(st.soc * 100, 1)} percent.`}
              />
            ) : (
              <OrbitStage result={result} t={t} earth={EARTH} reducedMotion={reducedMotion}
                label={`Orbit ${s.orbit}: CT-REF-3U ${s.shadow ? "in Earth's shadow" : "in sunlight"}, ${s.attitude} attitude.`} />
            )}
          </FullscreenFrame>
          <div className="hud mono" aria-live="off">
            <div><span>{s.shadow ? "ECLIPSE" : "SUNLIGHT"}</span><span>orbit {s.orbit}</span></div>
            <div><span>Array → bus</span><b>{fmt(s.busW)} W</b></div>
            <div><span>Load served</span><b>{fmt(s.servedW)} W</b></div>
            <div><span>Battery SOC</span><b>{fmt(st.soc * 100, 1)} %</b></div>
            <div><span>Node temp. (L1)</span><b>{fmt(st.temperatureK - 273.15, 1)} °C</b></div>
            <div><span>Mode</span><b>{s.mode}</b></div>
            <small>origin: SIMULATED · engine {result.provenance.engine} {result.provenance.coreVersion}</small>
          </div>
        </section>
        <aside className="panel right" aria-label="Inspector">
          {comp ? (
            <>
              <h2>{comp.name}</h2>
              <p className="mono small">{comp.id} · {comp.subsystem}</p>
              <p>{comp.purpose}</p>
              <h3>Physics</h3><ul>{comp.principles.map((x) => <li key={x}>{x}</li>)}</ul>
              <h3>Models</h3><ul>{comp.models.length ? comp.models.map((x) => <li key={x} className="mono">{x}</li>) : <li>Not modelled in L1</li>}</ul>
              <h3>Interfaces</h3><ul>{comp.interfaces.map((x) => <li key={x.to + x.label}>{x.kind}: {x.label} → <span className="mono">{x.to}</span></li>)}</ul>
              <h3>Failure modes</h3><ul>{comp.failureModes.map((x) => <li key={x}>{x}</li>)}</ul>
              <p className="small">{comp.representation}</p>
              <button onClick={() => setSelected(null)}>Close</button>
            </>
          ) : (
            <>
              <h2>Run summary</h2>
              <dl className="dl mono">
                <dt>Orbit-average bus power</dt><dd>{fmt(result.metrics.meanBusW)} W</dd>
                <dt>Mean load served</dt><dd>{fmt(result.metrics.meanServedW)} W</dd>
                <dt>Balance per orbit</dt><dd>{fmt(result.metrics.meanOrbitBalanceWh, 3)} Wh</dd>
                <dt>Min / final SOC</dt><dd>{fmt(result.metrics.minSoc * 100, 1)} / {fmt(result.metrics.finalSoc * 100, 1)} %</dd>
                <dt>Safe-mode entries</dt><dd>{result.metrics.safeEntries}</dd>
                <dt>Curtailed / unmet</dt><dd>{fmt(result.metrics.curtailedWh)} / {fmt(result.metrics.unmetWh)} Wh</dd>
                <dt>Energy closure residual</dt><dd>{(result.ledger.electricalResidualJ / J_PER_WH).toExponential(1)} Wh</dd>
              </dl>
              <h3>Components</h3>
              <ul className="comp-list">{COMPONENTS.map((c) => <li key={c.id}><button className="link" onClick={() => setSelected(c.id)}>{c.name}</button></li>)}</ul>
              <p className="small">{MATURITY_STATEMENT}</p>
            </>
          )}
        </aside>
      </main>
    </div>
  );
}
