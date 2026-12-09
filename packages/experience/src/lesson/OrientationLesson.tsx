"use client";
// Flagship lesson: "Why does spacecraft orientation determine energy autonomy?"
// Wonder → Observe → Understand → Derive → Implement → Experiment → Validate → Research.
import { useEffect, useMemo, useState } from "react";
import { useWebGL } from "../ui/capabilities";
import {
  applyOverrides, ATTITUDE_MODES, boxFaces, eclipseFraction, FACE_IDS, orbitalPeriod, referenceMission, sampleIndexAt,
  scenarioParameters, semiMajorAxis, solarArray, R_EARTH, type AttitudeMode, type SimulationResult,
} from "@cubetwin/core";
import { SpacecraftStage, type EarthTextures } from "@cubetwin/three";
import solarFx from "../../../../spec/fixtures/solar.json";
import excerpts from "../generated/excerpts.json";
import Flagship from "../flagship/Flagship";
import { runSimulation } from "../useSimulation";
import { Code, FullscreenFrame, LineChart, Tex, V } from "../ui/primitives";

type Level = "concept" | "engineering" | "research";
const STAGES = ["Wonder", "Observe", "Understand", "Derive", "Implement", "Experiment", "Validate", "Research"] as const;
const LABEL: Record<AttitudeMode, string> = { "sun-face": "Sun-pointing face", "sun-edge": "Sun-pointing edge", nadir: "Nadir-pointing", tumbling: "Tumbling (orientation average)", inertial: "Inertial" };

function oneOrbit(attitude: AttitudeMode, beta: number, extra: Record<string, Record<string, unknown>> = {}) {
  const base = scenarioParameters("nominal");
  const T = orbitalPeriod(semiMajorAxis(base.orbit.altitude));
  return applyOverrides(base, { ...extra, operations: { attitude, ...(extra.operations ?? {}) }, environment: { sunModel: "beta", betaAngle: beta, ...(extra.environment ?? {}) }, simulation: { duration: T } });
}
const avgBus = (r: SimulationResult) => r.ledger.busJ / r.params.simulation.duration;

export interface LessonProps { earth: EarthTextures | null; packageHref?: string; repositoryHref?: string; tutorialHref?: string; experimentHref?: string; keynoteHref?: string }

export default function OrientationLesson({ earth, packageHref, repositoryHref, tutorialHref, experimentHref, keynoteHref }: LessonProps) {
  const [level, setLevel] = useState<Level>("engineering");
  const [attitude, setAttitude] = useState<AttitudeMode>("nadir");
  const [beta, setBeta] = useState(0);
  const [t, setT] = useState(900);
  const [run, setRun] = useState<SimulationResult | null>(null);
  const [both, setBoth] = useState<{ sun: number; nadir: number } | null>(null);
  const [guess, setGuess] = useState<string | null>(null);
  const [thermal, setThermal] = useState(false);
  const [sweep, setSweep] = useState<Record<string, { x: number; y: number }[]> | null>(null);
  const webgl = useWebGL();
  const ref = useMemo(() => referenceMission(), []);

  useEffect(() => { let a = true; runSimulation(oneOrbit(attitude, beta)).then((r) => a && setRun(r)); return () => { a = false; }; }, [attitude, beta]);
  useEffect(() => {
    let a = true;
    Promise.all([runSimulation(oneOrbit("sun-face", 0)), runSimulation(oneOrbit("nadir", 0))]).then(([s, n]) => a && setBoth({ sun: avgBus(s), nadir: avgBus(n) }));
    return () => { a = false; };
  }, []);
  useEffect(() => {
    if (level !== "research" || sweep) return;
    let a = true;
    const betas = Array.from({ length: 17 }, (_, i) => -80 + i * 10);
    const atts: AttitudeMode[] = ["sun-face", "sun-edge", "nadir", "tumbling"];
    (async () => {
      const out: Record<string, { x: number; y: number }[]> = {};
      for (const at of atts) { out[at] = []; for (const b of betas) out[at]!.push({ x: b, y: avgBus(await runSimulation(oneOrbit(at, b))) }); }
      if (a) setSweep(out);
    })();
    return () => { a = false; };
  }, [level, sweep]);

  const T = orbitalPeriod(semiMajorAxis(ref.orbit.altitude));
  const s = run ? run.samples[sampleIndexAt(run.samples, Math.min(t, run.samples.at(-1)!.t))]! : null;
  const show = (l: Level) => (l === "concept" ? true : l === "engineering" ? level !== "concept" : level === "research");
  const faces = boxFaces(ref.structure.dimensions, ref.solar.cellAreaPerLongFace);
  const pFace = solarArray(faces, [1, 0, 0, 0, 0, 0], false, { irradianceWm2: ref.environment.solarIrradiance, cellEfficiency: ref.solar.cellEfficiency, conversionEfficiency: ref.solar.conversionEfficiency }).busW;
  const f0 = eclipseFraction(semiMajorAxis(ref.orbit.altitude), beta, R_EARTH);

  return (
    <div className="ctk-lesson">
      <header className="ctk-lesson-head">
        <div className="ctk-eyebrow">Research Module 05 · Solar Energy Engineering · Research Study 14{tutorialHref && <> · <a href={tutorialHref}>All Research Studies</a></>}</div>
        <h1>Why does spacecraft orientation determine energy autonomy?</h1>
        <p className="ctk-lede">A short answer first: a body-mounted solar panel only collects the part of sunlight that hits it head-on. Turn the spacecraft and the same Sun delivers less power. Over many orbits, that small loss decides whether the battery keeps up.</p>
        <div className="ctk-seg" role="radiogroup" aria-label="Depth">
          {(["concept", "engineering", "research"] as Level[]).map((l) => <button data-analytics-id="orientation-lesson-button-1" data-analytics-event="feature_use" key={l} role="radio" aria-checked={level === l} className={level === l ? "on" : ""} onClick={() => setLevel(l)}>{l[0]!.toUpperCase() + l.slice(1)} level</button>)}
        </div>
        <nav className="ctk-stages" aria-label="Study stages">{STAGES.map((st, i) => <a key={st} href={`#stage-${i + 1}`}><span>{i + 1}</span>{st}</a>)}</nav>
      </header>

      <div className="ctk-lesson-body">
        <div className="ctk-lesson-stage" aria-label="3D view">
          <FullscreenFrame label="3D spacecraft view">
            {webgl && run ? (
              <SpacecraftStage result={run} t={Math.min(t, run.samples.at(-1)!.t)} earth={earth} showSunVector showPowerFlow showFaceNormals thermalView={thermal} quality="high"
                label={`CT-REF-3U in ${LABEL[attitude]} attitude at beta ${beta} degrees, with each long face's normal and cos theta.`} cameraPosition={[0.55, 0.28, 0.66]} />
            ) : <div className="ctk-fallback"><p>{webgl ? "Computing…" : "3D is unavailable; the tables and charts below show the same engine values."}</p></div>}
          </FullscreenFrame>
          <div className="ctk-stage-controls">
            <label>Attitude<select data-analytics-id="orientation-lesson-select-1" data-analytics-event="parameter_change" value={attitude} onChange={(e) => setAttitude(e.target.value as AttitudeMode)}>{ATTITUDE_MODES.map((a) => <option key={a} value={a}>{LABEL[a]}</option>)}</select></label>
            <label>β angle <b>{beta}°</b><input data-analytics-id="orientation-lesson-input-1" data-analytics-event="parameter_change" type="range" min={-80} max={80} step={5} value={beta} onChange={(e) => setBeta(+e.target.value)} /></label>
            <label>Orbit time <b>{(t / 60).toFixed(0)} min</b><input data-analytics-id="orientation-lesson-input-2" data-analytics-event="parameter_change" type="range" min={0} max={T} step={10} value={t} onChange={(e) => setT(+e.target.value)} /></label>
            <label className="ctk-toggle ctk-stage-toggle"><input data-analytics-id="orientation-lesson-input-3" data-analytics-event="parameter_change" type="checkbox" checked={thermal} onChange={(e) => setThermal(e.target.checked)} /> Thermal view (L1 one-node)</label>
          </div>
          {s && (
            <table className="ctk-faces" aria-label="Per-face incidence and power at this instant (engine)">
              <thead><tr><th>Face</th><th>θ</th><th>cos θ</th><th>P (cells)</th></tr></thead>
              <tbody>
                {FACE_IDS.slice(0, 4).map((id, i) => (
                  <tr key={id}><td className="ctk-mono">{id}</td><td>{s.attitudeIsStatistical ? "avg" : `${s.faceIncidenceDeg[i]!.toFixed(0)}°`}</td><td>{s.faceCos[i]!.toFixed(3)}</td><td>{s.pvPerFaceW[i]!.toFixed(2)} W</td></tr>
                ))}
                <tr><td colSpan={3}>Bus (after {ref.solar.conversionEfficiency * 100} % conversion){s.shadow ? " · in eclipse" : ""}</td><td><b>{s.busW.toFixed(2)} W</b></td></tr>
              </tbody>
            </table>
          )}
        </div>

        <article className="ctk-lesson-text">
          <section data-analytics-section="orientation-lesson-section-1" id="stage-1"><h2><span>1</span>Wonder</h2>
            <p>Two identical CubeSats fly the same orbit. One keeps a solar face towards the Sun; the other points that face at Earth for its camera. Which collects more energy over an orbit, and by how much?</p>
            <div className="ctk-predict" role="group" aria-label="Predict before you test">
              {["About the same", "Pointing at Earth loses about a quarter", "Pointing at Earth loses about half"].map((o) => (
                <button data-analytics-id="orientation-lesson-button-2" data-analytics-event="feature_use" key={o} className={guess === o ? "on" : ""} onClick={() => setGuess(o)}>{o}</button>
              ))}
            </div>
            {guess && both && (
              <p className="ctk-answer">Engine result, one orbit at β = 0°: Sun-pointing <V v={both.sun} unit="W" src="ENGINE" />, nadir-pointing <V v={both.nadir} unit="W" src="ENGINE" />: the nadir attitude collects {(100 * (1 - both.nadir / both.sun)).toFixed(0)} % less.</p>
            )}
          </section>

          <section data-analytics-section="orientation-lesson-section-2" id="stage-2"><h2><span>2</span>Observe</h2>
            <p>Change the attitude and drag the orbit time. The table shows each long face’s angle to the Sun and the power it produces, straight from the engine. In nadir attitude the lit face changes around the orbit; in Sun-pointing attitude one face stays square to the Sun until eclipse.</p>
            {run && <LineChart title="Bus power over one orbit" xLabel="minutes" yLabel="W" yMin={0} cursor={t / 60}
              bands={bandsMin(run)} series={[{ id: "bus", label: `${LABEL[attitude]}, β = ${beta}°`, color: "#22d3ee", points: run.samples.map((x) => ({ x: x.t / 60, y: x.busW })) }]} />}
            {run && <p>Orbit-average: <V v={avgBus(run)} unit="W" src="ENGINE" /> · eclipse <V v={(run.orbits[0]?.eclipseS ?? 0) / 60} unit="min" d={1} src="ENGINE" /></p>}
          </section>

          <section data-analytics-section="orientation-lesson-section-3" id="stage-3"><h2><span>3</span>Understand</h2>
            <p>Sunlight is a stream of energy: about {ref.environment.solarIrradiance} W on every square metre facing it near Earth. A panel tilted away from the Sun intercepts less of that stream. Its <em>projected area</em> shrinks with the cosine of the angle between the Sun and the panel’s normal. At 60° it intercepts half; at 90° nothing. A panel facing away from the Sun, or a spacecraft in Earth’s shadow, produces nothing.</p>
            <p>A CubeSat with cells on its four long faces can never have more than two of them partly lit at once. How it is turned, its <em>attitude</em>, sets how much light the cells see.</p>
          </section>

          {show("engineering") && <section data-analytics-section="orientation-lesson-section-4" id="stage-4"><h2><span>4</span>Derive</h2>
            <p>Let <Tex>{"\\hat{s}"}</Tex> be the unit vector towards the Sun and <Tex>{"\\hat{n}_k"}</Tex> the outward normal of face k. The cosine of the incidence angle is a dot product:</p>
            <Tex block>{"\\cos\\theta_k = \\hat{n}_k \\cdot \\hat{s}, \\qquad P_{pv,k} = S\\, A_{cell,k}\\, \\eta_{cell} \\max(0, \\hat{n}_k\\cdot\\hat{s})\\,(1-\\text{shadow})"}</Tex>
            <Tex block>{"P_{bus} = \\eta_{conv} \\sum_{k=1}^{4} P_{pv,k}, \\qquad \\bar{P} = \\frac{1}{T}\\int_0^T P_{bus}(t)\\,dt"}</Tex>
            <table className="ctk-vars">
              <tbody>
                <tr><td><Tex>{"S"}</Tex></td><td>solar irradiance</td><td>W/m²</td><td>{ref.environment.solarIrradiance} (Kopp & Lean 2011)</td></tr>
                <tr><td><Tex>{"A_{cell,k}"}</Tex></td><td>active cell area of face k</td><td>m²</td><td>{ref.solar.cellAreaPerLongFace} (assumption)</td></tr>
                <tr><td><Tex>{"\\eta_{cell},\\ \\eta_{conv}"}</Tex></td><td>cell and conversion efficiency</td><td>–</td><td>{ref.solar.cellEfficiency}, {ref.solar.conversionEfficiency} (assumptions)</td></tr>
                <tr><td><Tex>{"T"}</Tex></td><td>orbital period</td><td>s</td><td><V v={T} d={1} unit="s" src="ENGINE" /></td></tr>
              </tbody>
            </table>
            <p>Sun-pointing face: <Tex>{"\\cos\\theta = 1"}</Tex> in sunlight, so <Tex>{"\\bar{P} = (1-f)\\,P_{face}"}</Tex> with eclipse fraction <Tex>{"f = \\tfrac{1}{\\pi}\\arccos\\frac{\\sqrt{h^2+2R_Eh}}{a\\cos\\beta}"}</Tex>. Here <Tex>{"P_{face}"}</Tex> = <V v={pFace} src="ENGINE" unit="W" /> and f = <V v={f0} d={4} src="ENGINE" /> at β = {beta}°.</p>
            <p>Tumbling: for a convex body in uniformly random orientation, the mean projected area is a quarter of the surface area (Cauchy), so each face averages <Tex>{"\\overline{\\cos\\theta} = 1/4"}</Tex>. Four faces then give the same average as one face square to the Sun.</p>
            <p className="ctk-muted ctk-small">Assumptions: direct sunlight only, uniform illumination of each face, constant efficiencies, no self-shadowing, cylindrical shadow, circular orbit. Valid for LEO teaching studies; not array sizing for flight.</p>
          </section>}

          {show("engineering") && <section data-analytics-section="orientation-lesson-section-5" id="stage-5"><h2><span>5</span>Implement</h2>
            <p>The same equation in both implementations. Each line maps to a term above: <span className="ctk-mono">max(0, ·)</span> is the clamp, the sum is over faces, and the shadow sets every face to zero.</p>
            <div className="ctk-two">
              <Code code={excerpts.solar.ts.code} path={excerpts.solar.ts.path} firstLine={excerpts.solar.ts.firstLine} lang="TypeScript" />
              <Code code={excerpts.solar.py.code} path={excerpts.solar.py.path} firstLine={excerpts.solar.py.firstLine} lang="Python" />
            </div>
            <Code code={excerpts.attitude.ts.code} path={excerpts.attitude.ts.path} firstLine={excerpts.attitude.ts.firstLine} lang="TypeScript" />
          </section>}

          <section data-analytics-section="orientation-lesson-section-6" id="stage-6"><h2><span>6</span>Experiment</h2>
            <p>Now couple the power to the battery. Choose an attitude and a duration: one orbit shows eclipse survival; fifty orbits show whether the mission is sustainable.</p>
            <Flagship preset={{ scenario: "nadir-science", orbits: 15, compare: true }} earth={earth} />
          </section>

          <section data-analytics-section="orientation-lesson-section-7" id="stage-7"><h2><span>7</span>Validate</h2>
            <Checks attitude={attitude} beta={beta} run={run} pFace={pFace} />
            <p className="ctk-muted ctk-small">These checks are numerical verification against independently derived values. Physical validation needs measured data from an identified asset; none exists yet.</p>
          </section>

          <section data-analytics-section="orientation-lesson-section-8" id="stage-8"><h2><span>8</span>Research</h2>
            <p>Three open questions that start where this study stops.</p>
            <ol className="ctk-research">
              <li><h3>Rolling about the pointing axis</h3><p>Which attitude maximises energy for a nadir-pointing imager that may roll about its pointing axis?</p></li>
              <li><h3>β over a year</h3><p>How does β vary over a year at 51.6° inclination, and what does that do to the energy margin?</p><small>Needs J2 nodal regression · L3</small></li>
              <li><h3>Hot cells lose power</h3><p>Add a cell temperature coefficient and couple it to the thermal node: how much does a hot sunlit face lose?</p><small>Needs a cell temperature coefficient · L2</small></li>
            </ol>
            {show("research") && (
              sweep ? <LineChart title="Orbit-average bus power against beta angle, for four attitudes" xLabel="β (deg)" yLabel="W" yMin={0} xMin={-80} xMax={80}
                series={Object.entries(sweep).map(([a, pts]) => ({ id: a, label: LABEL[a as AttitudeMode], color: ({ "sun-face": "#22d3ee", "sun-edge": "#a78bfa", nadir: "#fbbf24", tumbling: "#f472b6" } as Record<string, string>)[a]!, points: pts }))} />
                : <p className="ctk-muted">Computing a β sweep (68 one-orbit runs)…</p>
            )}
            {show("research") && sweep && <p className="ctk-muted ctk-small">Each point is a one-orbit engine run. Tumbling and Sun-pointing face coincide, as Cauchy’s result predicts.</p>}
            {(experimentHref || packageHref || keynoteHref || tutorialHref || repositoryHref) && (
              <nav className="ctk-next" aria-label="Continue">
                {experimentHref && <a className="primary" href={experimentHref}>Open the full experiment <i aria-hidden="true">→</i></a>}
                {packageHref && <a href={packageHref}>Download the lab package</a>}
                {keynoteHref && <a href={keynoteHref}>Keynote</a>}
                {tutorialHref && <a href={tutorialHref}>All Research Studies</a>}
                {repositoryHref && <a href={repositoryHref} target="_blank" rel="noopener noreferrer">View repository</a>}
              </nav>
            )}
            <div className="ctk-refs">
              <h3>References</h3>
              <ol>
                <li>Kopp &amp; Lean (2011), doi:10.1029/2010GL045777</li>
                <li>USNO approximate solar coordinates</li>
                <li>NASA TFAWS 2023, On-Orbit Thermal Environments (β angle, eclipse)</li>
                <li>NASA, State-of-the-Art Small Spacecraft Technology, Power chapter</li>
              </ol>
              <p>Verification status of each reference: documentation/11-REFERENCES.md.</p>
            </div>
          </section>
        </article>
      </div>
    </div>
  );
}

function bandsMin(r: SimulationResult) {
  const out: { from: number; to: number }[] = [];
  let s0: number | null = null;
  for (const s of r.samples) { if (s.shadow && s0 === null) s0 = s.t; if (!s.shadow && s0 !== null) { out.push({ from: s0 / 60, to: s.t / 60 }); s0 = null; } }
  if (s0 !== null) out.push({ from: s0 / 60, to: r.samples.at(-1)!.t / 60 });
  return out;
}

function Checks({ attitude, beta, run, pFace }: { attitude: AttitudeMode; beta: number; run: SimulationResult | null; pFace: number }) {
  const ref = referenceMission();
  const fx = (solarFx.cases as unknown as { name: string; inputs: Record<string, unknown>; expected: Record<string, number> }[]);
  const normal = fx.find((c) => c.name === "normal incidence, one face")!;
  const cos60 = fx.find((c) => c.name === "cosine law theta=60")!;
  const behind = fx.find((c) => c.name === "cosine law theta=120")!;
  const orbitCase = fx.find((c) => c.inputs.attitude === attitude && c.inputs.betaDeg === beta);
  const faces = boxFaces(ref.structure.dimensions, ref.solar.cellAreaPerLongFace);
  const sp = { irradianceWm2: ref.environment.solarIrradiance, cellEfficiency: ref.solar.cellEfficiency, conversionEfficiency: ref.solar.conversionEfficiency };
  const at = (deg: number) => solarArray(faces, [Math.max(0, Math.cos((deg * Math.PI) / 180)), 0, 0, 0, 0, 0], false, sp).rawW;
  const rows = [
    { name: "Normal incidence", expected: normal.expected.pvW!, computed: at(0), tol: 1e-12 * normal.expected.pvW! },
    { name: "Cosine law at 60°", expected: cos60.expected.pvW!, computed: at(60), tol: 1e-12 },
    { name: "Sun behind the face (120°)", expected: behind.expected.pvW!, computed: at(120), tol: 1e-12 },
    ...(orbitCase && run ? [{ name: `Orbit average, ${attitude}, β = ${beta}°`, expected: orbitCase.expected.orbitAverageBusW!, computed: run.ledger.busJ / run.params.simulation.duration, tol: 1e-5 * orbitCase.expected.orbitAverageBusW! }] : []),
  ];
  void pFace;
  return (
    <div className="ctk-checks">
      {rows.map((c) => {
        const pass = Math.abs(c.computed - c.expected) <= c.tol;
        return (
          <div key={c.name} className={`ctk-check ${pass ? "pass" : "fail"}`}>
            <span className="ctk-check-mark">{pass ? "PASS" : "FAIL"}</span>
            <span><b>{c.name}</b><small>expected {c.expected.toPrecision(8)} (independent fixture)</small></span>
            <span className="ctk-mono">|Δ| = {Math.abs(c.computed - c.expected).toExponential(1)}</span>
          </div>
        );
      })}
      {!orbitCase && <p className="ctk-muted ctk-small">An independent orbit-average fixture exists for β = 0°, 30° and 60° with the four main attitudes; choose one of those to see that check.</p>}
    </div>
  );
}
