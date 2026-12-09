"use client";
// Study 14 (reference implementation of the learning engine):
// "Why does spacecraft orientation determine energy autonomy?"
//
// Every number on screen comes from the engine (@cubetwin/core) or the versioned parameter file:
// one-orbit runs through the worker pool (runSimulation), the solar-array and face-illumination
// functions for instantaneous geometry, and the fixtures in spec/fixtures for verification.
// Nothing here implements a physics formula of its own.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  applyOverrides, ATTITUDE_MODES, AU, boxFaces, criticalBetaDeg, eclipseFraction, faceIllumination, FACE_IDS, fromColumns, julianDate,
  orbitalPeriod, referenceMission, sampleIndexAt, scenarioParameters, semiMajorAxis, solarArray, sunPosition, J_PER_WH, R_EARTH,
  type AttitudeMode, type Face, type SimulationResult,
} from "@cubetwin/core";
import { OrbitStage, SpacecraftStage, type EarthTextures } from "@cubetwin/three";
import solarFx from "../../../../spec/fixtures/solar.json";
import excerpts from "../generated/excerpts.json";
import Flagship from "../flagship/Flagship";
import { runSimulation } from "../useSimulation";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart, Tex, V } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, useLesson, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { ClockTimeline, eclipseBands, useClockTime, useInView, usePlaybackClock, type Clock } from "../learn/lab";
import type { LessonInfo } from "../learn/curriculum";
import type { StageId } from "../learn/progress";
import { ATTITUDE_LABEL, oneOrbit, orbitAverageBus } from "./shared";

/* ----------------------------------------------------------------- engine helpers (no physics here) */
const REF = referenceMission();
const SP = { irradianceWm2: REF.environment.solarIrradiance, cellEfficiency: REF.solar.cellEfficiency, conversionEfficiency: REF.solar.conversionEfficiency };
const FACES = boxFaces(REF.structure.dimensions, REF.solar.cellAreaPerLongFace);
const A_ORBIT = semiMajorAxis(REF.orbit.altitude);
const PERIOD = orbitalPeriod(A_ORBIT);
const P_FACE = solarArray(FACES, [1, 0, 0, 0, 0, 0], false, SP);
const BETA_CRIT = criticalBetaDeg(A_ORBIT, R_EARTH);

export { ATTITUDE_LABEL };
/** Categorical series colours for attitudes (validated: dark surface, CVD ΔE ≥ 11) plus a dash for each. */
const SERIES: Record<AttitudeMode, { color: string; dash?: string }> = {
  "sun-face": { color: "#338ced" }, "sun-edge": { color: "#00a888", dash: "7 4" }, nadir: { color: "#d28e05", dash: "2 4" },
  inertial: { color: "#9887ef", dash: "12 4 2 4" }, tumbling: { color: "#e24d8b", dash: "1 3" },
};

export { oneOrbit, orbitAverageBus };

/**
 * Array output with the spacecraft rolled by `rollDeg` about its long axis and the Sun broadside,
 * evaluated by the engine's own face-illumination and solar-array functions.
 */
function rolled(rollDeg: number, faces: readonly Face[] = FACES, sp = SP) {
  const r = (rollDeg * Math.PI) / 180;
  const bodyToEci = fromColumns([Math.cos(r), Math.sin(r), 0], [-Math.sin(r), Math.cos(r), 0], [0, 0, 1]);
  const illum = faceIllumination("inertial", faces, bodyToEci, [1, 0, 0]);
  return { illum, out: solarArray(faces, illum, false, sp) };
}

/** Annual range of the irradiance factor (AU/r)² from the engine's Sun model. */
const IRR_RANGE = (() => {
  const jd0 = julianDate("2027-01-01T00:00:00Z");
  let lo = Infinity, hi = -Infinity;
  for (let d = 0; d < 366; d++) { const k = (AU / sunPosition(jd0 + d).distanceM) ** 2; lo = Math.min(lo, k); hi = Math.max(hi, k); }
  return { lo, hi };
})();

function useRun(attitude: AttitudeMode, beta: number) {
  const [run, setRun] = useState<SimulationResult | null>(null);
  useEffect(() => { let alive = true; runSimulation(oneOrbit(attitude, beta)).then((r) => { if (alive) setRun(r); }); return () => { alive = false; }; }, [attitude, beta]);
  return run;
}

function useAllAttitudes(beta: number) {
  const [runs, setRuns] = useState<Partial<Record<AttitudeMode, SimulationResult>>>({});
  useEffect(() => {
    let alive = true;
    Promise.all(ATTITUDE_MODES.map((a) => runSimulation(oneOrbit(a, beta)).then((r) => [a, r] as const))).then((pairs) => { if (alive) setRuns(Object.fromEntries(pairs)); });
    return () => { alive = false; };
  }, [beta]);
  return runs;
}

/* ----------------------------------------------------------------- small visuals */

/** Top-down section of the 3U body: four long faces, the Sun from the left, each face lit by its cos θ. */
function RollDial({ roll, illum, size = 220 }: { roll: number; illum: number[]; size?: number }) {
  const c = size / 2, h = size * 0.2;
  const faces = [{ i: 0, a: 0 }, { i: 2, a: 90 }, { i: 1, a: 180 }, { i: 3, a: 270 }];
  return (
    <svg className="l14-dial" viewBox={`0 0 ${size} ${size}`} width={size} height={size} role="img"
      aria-label={`Spacecraft cross-section rolled ${roll.toFixed(0)} degrees; lit faces: ${faces.filter((f) => (illum[f.i] ?? 0) > 0).map((f) => `${FACE_IDS[f.i]} cos theta ${(illum[f.i] ?? 0).toFixed(2)}`).join(", ")}`}>
      {Array.from({ length: 7 }, (_, k) => {
        const y = size * 0.14 + k * size * 0.12;
        return <line key={k} x1={6} x2={c - h - 14} y1={y} y2={y} stroke="var(--ct-solar)" strokeOpacity={0.55} strokeWidth={1.2} markerEnd="url(#l14-arrow)" />;
      })}
      <defs><marker id="l14-arrow" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 8 4 0 8z" fill="var(--ct-solar)" /></marker></defs>
      <g transform={`rotate(${-roll} ${c} ${c})`}>
        <rect x={c - h} y={c - h} width={2 * h} height={2 * h} rx={3} fill="#15181e" stroke="#3a404b" />
        {faces.map(({ i, a }) => {
          const k = illum[i] ?? 0;
          const rad = (a * Math.PI) / 180;
          const ex = c + Math.cos(rad) * h, ey = c - Math.sin(rad) * h;
          const nx = c + Math.cos(rad) * (h + size * 0.16), ny = c - Math.sin(rad) * (h + size * 0.16);
          const px = -Math.sin(rad) * h, py = -Math.cos(rad) * h;
          return (
            <g key={i}>
              <line x1={ex - px * 0.92} y1={ey - py * 0.92} x2={ex + px * 0.92} y2={ey + py * 0.92} stroke={k > 0 ? "var(--ct-solar)" : "#4a515d"} strokeOpacity={k > 0 ? 0.35 + 0.65 * k : 1} strokeWidth={5} strokeLinecap="round" />
              <line x1={ex} y1={ey} x2={nx} y2={ny} stroke={k > 0 ? "#fff" : "#5d636d"} strokeWidth={1.4} />
              <circle cx={nx} cy={ny} r={2.4} fill={k > 0 ? "#fff" : "#5d636d"} />
            </g>
          );
        })}
      </g>
      {faces.map(({ i, a }) => {
        const rad = ((a + roll) * Math.PI) / 180;
        const lx = c + Math.cos(rad) * (h + size * 0.27), ly = c - Math.sin(rad) * (h + size * 0.27);
        return <text key={i} x={lx} y={ly + 4} textAnchor="middle" className="l14-dial-label" fill={(illum[i] ?? 0) > 0 ? "#f5f6f8" : "#8a919c"}>{FACE_IDS[i]}</text>;
      })}
    </svg>
  );
}

/** Projected area: a tilted face intercepts a beam as wide as its projection, A cos θ. */
function ProjectedArea({ theta }: { theta: number }) {
  const w = 320, hgt = 170, cx = 210, cy = 88, L = 62;
  const r = (theta * Math.PI) / 180;
  const dx = Math.sin(r) * L, dy = Math.cos(r) * L;
  const proj = Math.max(0, Math.cos(r)) * L;
  return (
    <svg viewBox={`0 0 ${w} ${hgt}`} className="l14-proj" role="img" aria-label={`Face tilted ${theta} degrees intercepts a beam ${Math.max(0, Math.cos(r)).toFixed(2)} times as wide as at normal incidence.`}>
      <defs><marker id="l14-normal" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 8 4 0 8z" fill="#f5f6f8" /></marker></defs>
      <rect x={0} y={cy - proj} width={cx - 8} height={2 * proj} fill="var(--ct-solar)" opacity={0.16} />
      {Array.from({ length: 9 }, (_, k) => { const y = cy - L + (k * 2 * L) / 8; const lit = Math.abs(y - cy) <= proj + 0.5; return <line key={k} x1={8} x2={lit ? cx - 6 : w - 8} y1={y} y2={y} stroke="var(--ct-solar)" strokeOpacity={lit ? 0.85 : 0.22} strokeWidth={1.2} />; })}
      <line x1={cx - dx} y1={cy - dy} x2={cx + dx} y2={cy + dy} stroke="#f5f6f8" strokeWidth={5} strokeLinecap="round" />
      <line x1={cx} y1={cy} x2={cx - Math.cos(r) * 46} y2={cy + Math.sin(r) * 46} stroke="#f5f6f8" strokeWidth={1.4} markerEnd="url(#l14-normal)" />
      <text x={cx + 14} y={hgt - 10} className="l14-dial-label" fill="#b9bfc9">θ = {theta}°</text>
      <text x={14} y={hgt - 10} className="l14-dial-label" fill="var(--ct-solar)">beam intercepted ∝ cos θ</text>
    </svg>
  );
}

/* ----------------------------------------------------------------- the study */

export interface L14Props { info: LessonInfo; earth: EarthTextures | null; links: { experiment: string; platform: string; keynote: string; packageHref?: string } }

export default function L14OrientationEnergy({ info, earth, links }: L14Props) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();

  // Opening: two attitude conditions, played around one orbit; roll it yourself.
  const [heroAttitude, setHeroAttitude] = useState<"sun-face" | "nadir">("nadir");
  const heroRun = useRun(heroAttitude, 0);
  const heroPb = usePlaybackClock(heroRun?.params.simulation.duration ?? PERIOD, { autoplay: !reduced, speed: 240, initial: 900 });
  const [roll, setRoll] = useState(20);
  const rollOut = useMemo(() => rolled(roll), [roll]);
  const sunRun = useRun("sun-face", 0);
  const nadirRun = useRun("nadir", 0);
  const both = sunRun && nadirRun ? { sun: orbitAverageBus(sunRun), nadir: orbitAverageBus(nadirRun) } : null;

  // The journey: one attitude, one β, one replay clock shared by the 3D view, charts and tables.
  const [attitude, setAttitude] = useState<AttitudeMode>("nadir");
  const [beta, setBeta] = useState(0);
  const run = useRun(attitude, beta);
  const end = run?.params.simulation.duration ?? PERIOD;
  // Replay clocks: their time lives in a small store, so a playing timeline re-renders only the 3D
  // views, the HUD and the live readouts that subscribe to it (not the whole study).
  const pb = usePlaybackClock(end, { initial: 900, speed: 120 });
  const runs = useAllAttitudes(beta);
  const [guess, setGuess] = useState<number | null>(null);
  const [theta, setTheta] = useState(40);

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");

  const questions: Question[] = useMemo(() => [
    {
      id: "cos60", prompt: <>In the L1 model, a cell-covered face whose normal is 60° away from the Sun produces what fraction of its normal-incidence power?</>,
      options: ["About 0.87", "0.5", "0.25", "None: only a face square to the Sun produces power"], answer: 1,
      explain: <>The face intercepts a beam as wide as its projected area, A cos θ, and cos 60° = 0.5. The engine's fixture “cosine law θ = 60” checks exactly this.</>,
    },
    {
      id: "tumble", prompt: <>A 3U CubeSat with cells on its four long faces tumbles randomly. Why does the engine give it the same orbit-average power as one face held square to the Sun?</>,
      options: ["Because tumbling spacecraft always point a face at the Sun on average", "Each flat face, averaged over all orientations, sees max(0, cos θ) = 1/4; four equal faces add up to one face at normal incidence", "Because the eclipse fraction is zero for a tumbling spacecraft", "It is a coincidence of the chosen cell area"], answer: 1,
      explain: <>The mean of max(0, n̂·ŝ) over directions uniformly distributed on a sphere is 1/4 for any flat face (Cauchy's projected-area result). With four equal cell-covered faces the sum is exactly one face-equivalent; eclipse then removes the same fraction in both cases.</>,
    },
    {
      id: "bus", prompt: <>Which quantity is the power available on the spacecraft bus?</>,
      options: [<><Tex>{"S\\,A_{cell}\\,\\cos\\theta"}</Tex></>, <><Tex>{"S\\,A_{cell}\\,\\eta_{cell}\\max(0,\\cos\\theta)"}</Tex> for one face</>, <><Tex>{"\\eta_{conv}\\sum_k P_{pv,k}"}</Tex></>, <><Tex>{"S \\cdot (1-f)"}</Tex></>], answer: 2,
      explain: <>The first is intercepted sunlight, the second is electrical power at one face's cells, the third is what reaches the bus after the converter: the sum over faces times the conversion efficiency η_conv.</>,
    },
    {
      id: "beta", prompt: <>At β above about {BETA_CRIT.toFixed(0)}° the reference orbit has no eclipse. What does that do to a Sun-pointing spacecraft's orbit-average power?</>,
      options: ["Nothing: eclipse does not affect averages", "It equals the face power P_face, because the eclipse fraction f is zero", "It halves, because the Sun is low", "It becomes the tumbling value"], answer: 1,
      explain: <>For a Sun-pointing face, P̄ = (1 − f)·P_face. With |β| ≥ asin(R/a) the cylindrical shadow never touches the orbit, f = 0 and P̄ = P_face.</>,
    },
    {
      id: "vv", prompt: <>The engine reproduces an independent fixture to 1 part in 10¹². What does that establish?</>,
      options: ["The spacecraft will produce exactly this power in orbit", "That the code solves the stated model correctly (verification), not that the model matches a real spacecraft (validation)", "That the model has been validated against flight telemetry", "That the cell efficiency is correct"], answer: 1,
      explain: <>Verification asks “are we solving the equations right?”. Validation asks “are these the right equations for the real spacecraft?” and needs measured data from an identified asset. CubeTwin has none yet, so it claims verification only (maturity M2).</>,
    },
  ], []);

  return (
    <LessonShell
      info={info}
      duration="45–60 min"
      summary="A body-mounted solar panel collects only the part of sunlight that meets it head-on. Turn the spacecraft and the same Sun delivers less power; over many orbits, that small loss decides whether the battery keeps up."
      objectives={[
        "Explain why a panel's power scales with cos θ, and why a face turned away produces nothing.",
        "Derive orbit-average bus power for Sun-pointing, nadir-pointing and tumbling attitudes, and say when each simplification holds.",
        "Read the engine's TypeScript and Python implementation and run it in the browser.",
        "Compare attitudes and β angles in the engine and connect the result to battery survival.",
        "Distinguish numerical verification from physical validation, and name the model's limits.",
      ]}
      hero={
        <div ref={heroRef} className="l14-hero-stage">
          <FullscreenFrame label="orbit view" className="l14-hero-fs">
          {webgl && heroRun && heroVisible ? (
            <HeroOrbit run={heroRun} clock={heroPb.clock} earth={earth} reduced={reduced} attitude={heroAttitude} />
          ) : <div className="ct-stage-fill l14-poster" role="img" aria-label="CT-REF-3U orbiting Earth (3D view unavailable)" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l14-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Sun /> Two ways to fly the same orbit</p>
          <div className="ct-seg" role="radiogroup" aria-label="Attitude">
            <button data-analytics-id="l14orientation-energy-button-1" data-analytics-event="feature_use" type="button" role="radio" aria-checked={heroAttitude === "sun-face"} onClick={() => setHeroAttitude("sun-face")}>Face the Sun</button>
            <button data-analytics-id="l14orientation-energy-button-2" data-analytics-event="feature_use" type="button" role="radio" aria-checked={heroAttitude === "nadir"} onClick={() => setHeroAttitude("nadir")}>Face the Earth</button>
          </div>
          <div className="l14-hero-readouts">
            <HeroNow run={heroRun} clock={heroPb.clock} />
            <Readout label="Average over the orbit" value={heroRun ? orbitAverageBus(heroRun) : NaN} unit="W" tone="power" m="hero-average" />
          </div>
          {both && (
            <div className="l14-bars" role="img" aria-label={`Orbit-average bus power: Sun-pointing ${both.sun.toFixed(2)} watts, Earth-pointing ${both.nadir.toFixed(2)} watts.`}>
              {([["Sun-pointing", both.sun, "sun-face"], ["Earth-pointing", both.nadir, "nadir"]] as const).map(([label, v, k]) => (
                <div key={k} className={heroAttitude === k ? "on" : ""}><span>{label}</span><i style={{ width: `${(v / both.sun) * 100}%` }} /><b>{v.toFixed(2)} W</b></div>
              ))}
            </div>
          )}
          <div className="l14-roll">
            <RollDial roll={roll} illum={rollOut.illum} size={132} />
            <div>
              <Slider label="Roll it yourself" value={roll} min={0} max={360} step={1} onChange={setRoll} format={(v) => `${v}°`} />
              <p className="ct-small">Sun broadside. Array → bus now: <b className="ct-mono">{rollOut.out.busW.toFixed(2)} W</b></p>
            </div>
          </div>
        </div>
      }
      visual={(active: StageId) => (
        <JourneyVisual active={active} run={run} clock={pb.clock} earth={earth} webgl={webgl} reduced={reduced} attitude={attitude} beta={beta}
          timeline={<ClockTimeline pb={pb} bands={eclipseBands(run)} reducedMotion={reduced} />} />
      )}
      models={["solar.body-mounted.l1", "attitude.kinematic.l1", "environment.eclipse.cylindrical.l1", "orbit.circular.l1", "environment.sun.l1", "runtime.hybrid.l1"]}
      references={["KoppLean2011", "SST-SoA", "Rickman2023", "USNO-Sun", "NASA-STD-7009B"]}
      questions={questions}
    >
      {/* ------------------------------------------------------------ 1 Wonder */}
      <Stage id="wonder" title="Two identical spacecraft. One orbit. Two different answers." lead="Same hardware, same orbit, same Sun. One keeps a solar face towards the Sun; the other points that face at Earth for its camera.">
        <p className="ct-body">Before you look at any number: over one orbit, how much less energy does the Earth-pointing spacecraft collect?</p>
        <div className="l14-predict" role="radiogroup" aria-label="Your prediction">
          {["About the same", "About a quarter less", "About half", "Almost nothing"].map((o, i) => (
            <button data-analytics-id="l14orientation-energy-button-3" data-analytics-event="feature_use" key={o} type="button" role="radio" aria-checked={guess === i} className={guess === i ? "on" : ""} onClick={() => setGuess(i)}>{o}</button>
          ))}
        </div>
        {guess !== null && both && (
          <div className="l14-reveal ct-fade-in" role="status">
            <div className="ct-grid-2">
              <Readout label="Sun-pointing face · β = 0°" value={both.sun} unit="W" tone="solar" m="wonder-sun" note="orbit average, bus" />
              <Readout label="Nadir-pointing · β = 0°" value={both.nadir} unit="W" tone="data" m="wonder-nadir" note="orbit average, bus" />
            </div>
            <p className="ct-body">The Earth-pointing spacecraft collects <b>{(100 * (1 - both.nadir / both.sun)).toFixed(0)} % less</b> energy every orbit, with nothing broken. {guess === 2 ? "Your prediction was close." : "Keep your guess in mind: the next stages show where the difference comes from."}</p>
          </div>
        )}
        <Note kind="insight" title="The surprise to keep in mind">A spacecraft that <em>tumbles</em> randomly averages exactly as much power as one that holds a face square to the Sun. By the end of Derive you will be able to prove it.</Note>
      </Stage>

      {/* ------------------------------------------------------------ 2 Observe */}
      <Stage id="observe" title="Watch the light move across the faces." lead="Choose an attitude, play the orbit and watch each face's angle to the Sun, its power, and the power that reaches the bus.">
        <div className="l14-controls">
          <div className="ct-seg wrap" role="radiogroup" aria-label="Attitude">
            {ATTITUDE_MODES.map((a) => <button data-analytics-id="l14orientation-energy-button-4" data-analytics-event="feature_use" key={a} type="button" role="radio" aria-checked={attitude === a} onClick={() => setAttitude(a)}>{ATTITUDE_LABEL[a]}</button>)}
          </div>
          <Slider label="β angle (Sun above the orbit plane)" value={beta} min={-80} max={80} step={5} onChange={setBeta} format={(v) => `${v}°`} />
        </div>
        {run && <ObserveLive run={run} clock={pb.clock} attitude={attitude} beta={beta} />}
        <AtLevel min="engineering">
          <Note kind="assumption">Tumbling is modelled as an <em>orientation average</em>: every face gets ⟨max(0, cos θ)⟩ = 1/4, so its power is constant in sunlight. The 3D view spins slowly for illustration only.</Note>
        </AtLevel>
      </Stage>

      {/* ------------------------------------------------------------ 3 Understand */}
      <Stage id="understand" title="Where the power comes from, one idea at a time." lead="Six physical quantities decide how much electrical power a face delivers. Step through them.">
        <Ideas items={[
          { key: "irr", title: "Solar irradiance", body: <><p>Sunlight carries energy. Near Earth, every square metre facing the Sun receives about <b>{REF.environment.solarIrradiance} W</b>: the total solar irradiance <Tex>{"S"}</Tex>.</p><AtLevel min="engineering"><p>The value is the 2008 solar-minimum measurement (Kopp &amp; Lean 2011). Earth's elliptical orbit changes it over a year by the factor (AU/r)², which the engine's Sun model puts between {IRR_RANGE.lo.toFixed(4)} and {IRR_RANGE.hi.toFixed(4)}; the reference mission keeps S constant (the engine option <span className="ct-mono">scaleIrradianceWithDistance</span> turns the factor on).</p></AtLevel></> },
          { key: "area", title: "Cell area", body: <><p>Only the solar cells convert light, not the whole face. Each long face of CT-REF-3U carries <b>{(REF.solar.cellAreaPerLongFace * 1e4).toFixed(0)} cm²</b> of cells: <Tex>{"A_{cell}"}</Tex> = {REF.solar.cellAreaPerLongFace} m² of a {(FACES[0]!.areaM2 * 1e4).toFixed(0)} cm² face.</p><p className="ct-small">The two end faces carry no cells (antenna, deployer interfaces).</p></> },
          { key: "normal", title: "Face normal", body: <><p>Every face has an outward <b>normal</b> <Tex>{"\\hat n_k"}</Tex>, a unit vector perpendicular to it. The attitude of the spacecraft decides where the four normals point; the Sun direction <Tex>{"\\hat s"}</Tex> is the same for all of them.</p><p>Turn on the 3D view's face normals: they are coloured when their face is lit.</p></> },
          { key: "theta", title: "Incidence angle", visual: <><ProjectedArea theta={theta} /><Slider label="Tilt of the face" value={theta} min={0} max={180} step={5} onChange={setTheta} format={(v) => `${v}°`} /></>, body: <><p>A tilted face intercepts a narrower beam: its <b>projected area</b> is <Tex>{"A\\cos\\theta"}</Tex>. At 60° it intercepts half; at 90° nothing; beyond 90° the Sun is behind it and it produces nothing at all.</p><p>Engine, one face at θ = {theta}°: <b className="ct-mono">{rolled(theta).out.perFaceW[0]!.toFixed(3)} W</b> at the cells (normal incidence: {P_FACE.perFaceW[0]!.toFixed(3)} W).</p></> },
          { key: "eta", title: "Conversion efficiency", body: <><p>A cell turns only part of the light into electricity: <Tex>{"\\eta_{cell}"}</Tex> = {REF.solar.cellEfficiency}. The power electronics that regulate the bus lose a little more: <Tex>{"\\eta_{conv}"}</Tex> = {REF.solar.conversionEfficiency}.</p><AtLevel min="engineering"><p className="ct-small">{REF.solar.cellEfficiency} is a conservative assumption below the 30 % nominal efficiency NASA reports for multi-junction space cells (SST-SoA, Power chapter). Neither efficiency changes with temperature in this L1 model.</p></AtLevel></> },
          { key: "ecl", title: "Eclipse", body: <><p>For part of each orbit Earth blocks the Sun. In the shadow every face produces zero. How long the night lasts depends on β, the angle of the Sun above the orbit plane: at β = {beta}° the reference orbit spends <b>{(100 * eclipseFraction(A_ORBIT, beta, R_EARTH)).toFixed(1)} %</b> of each orbit in shadow, and above |β| = {BETA_CRIT.toFixed(1)}° none at all.</p></> },
        ]} />
      </Stage>

      {/* ------------------------------------------------------------ 4 Derive */}
      <Stage id="derive" title="From photons to watts on the bus." lead="Build the model one step at a time. Each step says what it adds, and the table says where every number comes from.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "\\Phi = S\\,A\\cos\\theta", say: <>Power intercepted by a flat surface of area A whose normal makes an angle θ with the Sun: the beam it blocks is A cos θ wide.</> },
            { tex: "\\cos\\theta_k = \\hat n_k\\cdot\\hat s,\\qquad \\Phi_k = S\\,A_k\\max(0,\\ \\hat n_k\\cdot\\hat s)", say: <>With unit vectors, the cosine is a dot product. The clamp max(0, ·) says a face lit from behind collects nothing.</> },
            { tex: "P_{pv,k} = S\\,A_{cell,k}\\,\\eta_{cell}\\,\\max(0,\\ \\hat n_k\\cdot\\hat s)\\,(1-\\nu)", say: <>Electrical power <em>at the cells</em> of face k. Only the cell area counts, the cells convert η_cell of it, and ν = 1 in Earth's shadow, 0 in sunlight.</> },
            { tex: "P_{bus} = \\eta_{conv}\\sum_{k=1}^{4} P_{pv,k}", say: <>Power <em>on the bus</em>: the four long faces add up, and the converter keeps η_conv of it. This is the number the battery and loads see.</> },
            { tex: "\\bar P = \\frac{1}{T}\\int_0^T P_{bus}(t)\\,dt", say: <>The orbit average decides energy autonomy: generation over a whole orbit against consumption over the same orbit.</> },
            { tex: "\\bar P_{sun\\text{-}face} = (1-f)\\,P_{face},\\qquad f = \\frac{1}{\\pi}\\arccos\\frac{\\sqrt{h^2+2R_E h}}{a\\cos\\beta}", say: <>Sun-pointing face: cos θ = 1 in sunlight, so only the eclipse fraction f (cylindrical shadow, circular orbit) reduces it. f = 0 when |β| ≥ asin(R_E/a).</> },
            { tex: "\\langle\\max(0,\\hat n\\cdot\\hat s)\\rangle_{\\text{all directions}} = \\tfrac14 \\;\\Rightarrow\\; \\bar P_{tumble} = 4\\cdot\\tfrac14\\,(1-f)\\,P_{face}", say: <>Tumbling: averaged over every orientation, each flat face sees a quarter of normal incidence. Four equal faces give one face-equivalent, which is why tumbling and Sun-pointing face agree in Wonder.</> },
          ]} />
          <VarTable caption="Symbols, units, values and sources" rows={[
            { sym: "S", meaning: "total solar irradiance at 1 AU", unit: "W/m²", value: REF.environment.solarIrradiance, source: "Kopp & Lean 2011 (verified)" },
            { sym: "A_{cell,k}", meaning: "active cell area of one long face", unit: "m²", value: REF.solar.cellAreaPerLongFace, source: "spec/parameters/reference-3u.json (assumption)" },
            { sym: "\\eta_{cell}", meaning: "cell efficiency, constant", unit: "–", value: REF.solar.cellEfficiency, source: "assumption, below SST-SoA nominal 0.30" },
            { sym: "\\eta_{conv}", meaning: "array-to-bus conversion efficiency", unit: "–", value: REF.solar.conversionEfficiency, source: "assumption" },
            { sym: "P_{face}", meaning: "bus power, one face at normal incidence", unit: "W", value: <V v={P_FACE.busW} unit="W" d={3} src="ENGINE" />, source: "solarArray() with the values above" },
            { sym: "T", meaning: "orbital period at 500 km", unit: "s", value: <V v={PERIOD} unit="s" d={1} src="ENGINE" />, source: "orbit.circular.l1" },
            { sym: "f", meaning: `eclipse fraction at β = ${beta}°`, unit: "–", value: <V v={eclipseFraction(A_ORBIT, beta, R_EARTH)} d={4} src="ENGINE" />, source: "environment.eclipse.cylindrical.l1" },
          ]} />
          <Note kind="insight" title="Face-level power is not bus power">A face's power is a property of its cells. Bus power is what the spacecraft can use: the sum over faces after the converter. Battery sizing, load budgets and the energy ledger all use bus power.</Note>
        </AtLevel>
        <AtLevel min="research">
          <Note kind="limitation">
            <ul>
              <li><b>Temperature.</b> Real cells lose efficiency as they warm; η_cell here is constant. A hot sunlit face delivers less than this model says (Research question 3).</li>
              <li><b>I–V curve and MPPT.</b> The model converts light to power with one efficiency; it does not solve the cell's current-voltage curve or the tracker's operating point (Study 15).</li>
              <li><b>Angular losses.</b> Cover glass reflects more light at grazing incidence than cos θ alone predicts, so faces near 90° deliver less.</li>
              <li><b>Albedo and shading.</b> Sunlight reflected by Earth and self-shadowing by antennas or deployables are not included.</li>
              <li><b>Shadow geometry.</b> The cylindrical shadow has no penumbra; entry and exit are instantaneous.</li>
              <li><b>Degradation.</b> No radiation or ageing loss over the mission.</li>
            </ul>
            <p>Each omission is acceptable for comparing attitudes in low Earth orbit; none is acceptable for sizing flight hardware.</p>
          </Note>
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body l14-concept-only">In one sentence: <b>power = sunlight × cell area × efficiency × how squarely the face meets the Sun</b>, added over the faces, and zero in Earth's shadow. Switch to the Engineering level to see every step with its units.</p>
        </OnlyAt>
      </Stage>

      {/* ------------------------------------------------------------ 5 Implement */}
      <Stage id="implement" title="The same equation, in the engine." lead="The TypeScript and Python implementations come from one specification and pass the same independent fixtures. The code below is the real source, with file and line numbers.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.solar.ts} py={excerpts.solar.py} extra={[{ label: "Face illumination", lang: "TypeScript", excerpt: excerpts.attitude.ts }]} />
          <p className="ct-body">Line by line: <span className="ct-mono">illumination[i]</span> is max(0, n̂·ŝ) from the attitude model, the shadow flag zeroes every face, <span className="ct-mono">rawW</span> is the sum at the cells and <span className="ct-mono">busW</span> applies η_conv.</p>
        </AtLevel>
        <RunPanel />
        <AtLevel min="engineering">
          <Note kind="assumption" title="Numerical method">The runtime samples power at the start, middle and end of each sub-step and integrates it with Simpson's rule; eclipse entry and exit are located by bisection to 1 ms and split the step, so the sunlit/shadow discontinuity is never smeared across a step. Battery energy is integrated exactly for constant power within a sub-step.</Note>
          <p className="ct-small">Tests: <span className="ct-mono">packages/core/src/verification.test.ts</span> (“solar.body-mounted.l1”) and <span className="ct-mono">python/tests/test_fixtures.py::test_solar</span> run every case of <span className="ct-mono">spec/fixtures/solar.json</span>, generated independently by <span className="ct-mono">scripts/generate_fixtures.py</span>.</p>
        </AtLevel>
      </Stage>

      {/* ------------------------------------------------------------ 6 Experiment */}
      <Stage id="experiment" title="Five attitudes, one orbit, your β." lead="The engine flies one orbit in each attitude at the β you choose. Then couple the power to the battery and see which plans survive.">
        <Slider label="β angle for the comparison" value={beta} min={-80} max={80} step={5} onChange={setBeta} format={(v) => `${v}°`} />
        {Object.keys(runs).length === ATTITUDE_MODES.length ? (
          <>
            <LineChart title={`Bus power over one orbit for five attitudes at beta ${beta} degrees`} xLabel="minutes after epoch" yLabel="bus power (W)" yUnit="W" xUnit="min" yMin={0} fluid table
              bands={eclipseBands(runs["sun-face"] ?? null).map((b) => ({ from: b.from / 60, to: b.to / 60 }))}
              series={ATTITUDE_MODES.map((a) => ({ id: a, label: ATTITUDE_LABEL[a], color: SERIES[a].color, dash: SERIES[a].dash, points: runs[a]!.samples.map((x) => ({ x: x.t / 60, y: x.busW })) }))} />
            <div className="ct-table-wrap">
              <table className="ct-table" aria-label="Orbit-average bus power by attitude (engine)">
                <thead><tr><th scope="col">Attitude</th><th scope="col">Orbit-average bus power</th><th scope="col">Relative to Sun-pointing face</th><th scope="col">Energy per orbit</th></tr></thead>
                <tbody>
                  {ATTITUDE_MODES.map((a) => {
                    const v = orbitAverageBus(runs[a]!), ref = orbitAverageBus(runs["sun-face"]!);
                    return (
                      <tr key={a} className={a === attitude ? "on" : undefined}>
                        <td><svg width="18" height="6" aria-hidden="true"><line x1="1" x2="17" y1="3" y2="3" stroke={SERIES[a].color} strokeWidth="2.4" strokeDasharray={SERIES[a].dash} /></svg> {ATTITUDE_LABEL[a]}</td>
                        <td className="num" data-metric={`avg-${a}`} data-value={String(v)}>{v.toFixed(3)} W</td>
                        <td className="num">{(v / ref).toFixed(3)}</td>
                        <td className="num">{(runs[a]!.ledger.busJ / J_PER_WH).toFixed(3)} Wh</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="ct-small">Inertial: the body axes stay fixed in the inertial frame, so the lit face and its angle depend on where the Sun is relative to the orbit; at other epochs and β the inertial result changes.</p>
          </>
        ) : <p className="ct-small" role="status">Running five one-orbit simulations…</p>}
        <h3 className="ct-h3 l14-sub">Will it survive the eclipse, and the next fifty?</h3>
        <p className="ct-body">Now the power meets the battery and the loads. The nadir-pointing science plan below runs its payload more often; change the attitude, the duration and the battery's health and watch the state of charge.</p>
        <Flagship preset={{ scenario: "nadir-science", orbits: 15, compare: true }} earth={earth} />
        <div className="ct-grid-2">
          <Launch href={links.experiment} title="Open the full experiment">One orbit to 14 days, four scenarios, CSV and JSON export.</Launch>
          <Launch href={links.platform} title="Fly it on the platform" kind="platform">The same engine with exploded, x-ray, power-flow and orbit views.</Launch>
        </div>
      </Stage>

      {/* ------------------------------------------------------------ 7 Validate */}
      <Stage id="validate" title="Is the engine computing what the equations say?" lead="Independent checks, an energy ledger that must close, and an honest line between verification and validation.">
        <Checks attitude={attitude} beta={beta} run={run} />
        {run && <Ledger run={run} />}
        <AtLevel min="engineering">
          <div className="ct-table-wrap">
            <table className="ct-table" aria-label="Verification tolerances">
              <thead><tr><th scope="col">Check</th><th scope="col">Reference</th><th scope="col">Tolerance</th><th scope="col">Why that tolerance</th></tr></thead>
              <tbody>
                <tr><td>Cosine law, 11 angles</td><td>closed form</td><td className="num">rel 1e-12</td><td>Only floating-point rounding separates them.</td></tr>
                <tr><td>Orbit average, 4 attitudes × 3 β</td><td>2·10⁵-point quadrature</td><td className="num">rel 1e-5</td><td>Quadrature error is ~1/n at the eclipse edges; the engine integrates with Simpson sub-steps and located events.</td></tr>
                <tr><td>Electrical energy ledger</td><td>conservation</td><td className="num">≤ 1e-6 Wh</td><td>Every joule generated is served, stored, curtailed or lost; measured residuals are about 1e-11 Wh.</td></tr>
                <tr><td>TypeScript vs Python</td><td>cross-runtime</td><td className="num">rel 1e-9</td><td>Two independent implementations of one specification.</td></tr>
              </tbody>
            </table>
          </div>
        </AtLevel>
        <Note kind="honest">These checks are <b>numerical verification</b>: they show the code solves the stated model correctly. <b>Physical validation</b> would compare the model with measured power from an identified spacecraft; no such data exists for the fictional CT-REF-3U, so nothing here is validated.</Note>
      </Stage>

      {/* ------------------------------------------------------------ 8 Research */}
      <Stage id="research" title="Where this study stops, research starts." lead="Three open questions, each with the model it would need.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Roll about the pointing axis</h3><p>A nadir-pointing imager may roll about its camera axis. Which roll angle maximises energy at each β, and how much does it gain over the fixed nadir attitude?</p><span className="ct-chip data">Uses L1 · attitude extension</span></li>
          <li><h3 className="ct-h3">β over a year</h3><p>At 51.6° inclination the orbit plane precesses under Earth's oblateness (J2), so β drifts through the year. What does that do to the energy margin, month by month?</p><span className="ct-chip warning">Needs J2 nodal regression · not implemented</span></li>
          <li><h3 className="ct-h3">Hot cells lose power</h3><p>Add a cell temperature coefficient and couple it to a thermal node per panel. How much does a hot Sun-facing panel lose compared with this study's constant efficiency?</p><span className="ct-chip warning">Needs a temperature coefficient (L2, in development)</span></li>
        </ol>
        <BetaSweep />
        <div className="ct-grid-2">
          <Launch href={links.experiment} title="Eclipse-survival experiment">Carry these attitudes into a 14-day battery study.</Launch>
          <Launch href={links.keynote + "#3"} title="Keynote · Physics. Mathematics. Data." kind="keynote">The cosine law in the keynote, with live engine values.</Launch>
          {links.packageHref && <Launch href={links.packageHref} title="Download the lab package" kind="lesson">Notebook, Python engine and fixtures; runs offline.</Launch>}
        </div>
      </Stage>
    </LessonShell>
  );
}

/* ----------------------------------------------------------------- live parts (subscribe to a replay clock) */
function HeroOrbit({ run, clock, earth, reduced, attitude }: { run: SimulationResult; clock: Clock; earth: EarthTextures | null; reduced: boolean; attitude: AttitudeMode }) {
  const t = Math.min(useClockTime(clock), run.params.simulation.duration);
  const s = run.samples[sampleIndexAt(run.samples, t)]!;
  return (
    <OrbitStage result={run} t={t} earth={earth} framing="terminator" subjectOffset={0.06} reducedMotion={reduced} showShadowCylinder hideNote
      label={`CT-REF-3U on its 500 km orbit in ${ATTITUDE_LABEL[attitude]} attitude, ${s.shadow ? "in Earth's shadow" : "in sunlight"}.`} />
  );
}

function HeroNow({ run, clock }: { run: SimulationResult | null; clock: Clock }) {
  const t = useClockTime(clock);
  const s = run ? run.samples[sampleIndexAt(run.samples, Math.min(t, run.params.simulation.duration))]! : null;
  return <Readout label={s?.shadow ? "Array power now · eclipse" : "Array power now"} value={s?.busW ?? NaN} unit="W" tone="solar" />;
}

function ObserveLive({ run, clock, attitude, beta }: { run: SimulationResult; clock: Clock; attitude: AttitudeMode; beta: number }) {
  const t = Math.min(useClockTime(clock), run.params.simulation.duration);
  const s = run.samples[sampleIndexAt(run.samples, t)]!;
  const series = useMemo(() => [{ id: "bus", label: `${ATTITUDE_LABEL[attitude]}, β = ${beta}°`, color: SERIES[attitude].color, dash: SERIES[attitude].dash, points: run.samples.map((x) => ({ x: x.t / 60, y: x.busW })) }], [run, attitude, beta]);
  const bands = useMemo(() => eclipseBands(run).map((b) => ({ from: b.from / 60, to: b.to / 60 })), [run]);
  return (
    <>
      <div className="l14-readouts">
        <Readout label={s.shadow ? "Bus power now · in eclipse" : "Bus power now"} value={s.busW} unit="W" tone="solar" />
        <Readout label="Orbit average" value={orbitAverageBus(run)} unit="W" tone="power" m="observe-average" />
        <Readout label="Energy per orbit" value={run.ledger.busJ / J_PER_WH} unit="Wh" tone="power" />
        <Readout label="Eclipse" value={(run.orbits[0]?.eclipseS ?? 0) / 60} unit="min" d={1} tone="eclipse" />
      </div>
      <div className="ct-table-wrap">
        <table className="ct-table" aria-label="Per-face incidence and power at this instant (engine)">
          <thead><tr><th scope="col">Face</th><th scope="col">θ to the Sun</th><th scope="col">cos θ used</th><th scope="col">Power at the cells</th></tr></thead>
          <tbody>
            {FACE_IDS.slice(0, 4).map((id, i) => (
              <tr key={id}>
                <td className="ct-mono">{id}</td>
                <td className="num">{s.attitudeIsStatistical ? "average" : `${s.faceIncidenceDeg[i]!.toFixed(0)}°`}</td>
                <td className="num">{s.faceCos[i]!.toFixed(3)}</td>
                <td className="num">{s.pvPerFaceW[i]!.toFixed(2)} W</td>
              </tr>
            ))}
            <tr><td colSpan={3}>Bus, after {(REF.solar.conversionEfficiency * 100).toFixed(0)} % conversion{s.shadow ? " · in eclipse: zero" : ""}</td><td className="num"><b>{s.busW.toFixed(2)} W</b></td></tr>
          </tbody>
        </table>
      </div>
      <LineChart title={`Bus power over one orbit, ${ATTITUDE_LABEL[attitude]}, beta ${beta} degrees`} xLabel="minutes after epoch" yLabel="bus power (W)" yUnit="W" xUnit="min" yMin={0} cursor={t / 60} fluid table bands={bands} series={series} />
      <p className="ct-small">Shaded bands: Earth's shadow (cylindrical model). The line is the engine's sampled bus power; the 3D view and this table show the same instant.</p>
    </>
  );
}

/* ----------------------------------------------------------------- journey visual */
function JourneyVisual({ active, run, clock, earth, webgl, reduced, attitude, beta, timeline }: {
  active: StageId; run: SimulationResult | null; clock: Clock; earth: EarthTextures | null; webgl: boolean; reduced: boolean; attitude: AttitudeMode; beta: number; timeline: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const visible = useInView(ref, "0px");
  const now = useClockTime(clock);
  const t = run ? Math.min(now, run.params.simulation.duration) : 0;
  const s = run ? run.samples[sampleIndexAt(run.samples, t)]! : null;
  const thermal = active === "research";
  return (
    <div ref={ref} className="l14-visual">
      <FullscreenFrame label="3D spacecraft view" className="l14-fs">
      {webgl && run ? (
        <SpacecraftStage result={run} t={t} earth={earth} showSunVector showPowerFlow showFaceNormals thermalView={thermal} quality="high" reducedMotion={reduced}
          frameloop={visible ? "always" : "never"} cameraPosition={[0.55, 0.28, 0.66]}
          label={`CT-REF-3U in ${ATTITUDE_LABEL[attitude]} attitude at beta ${beta} degrees, ${s?.shadow ? "in eclipse" : "in sunlight"}; each long face shows its normal and cos theta.`} />
      ) : <div className="ct-stage-fill l14-fallback"><p>{webgl ? "Computing the orbit…" : "3D is unavailable on this device. The tables and charts show the same engine values."}</p></div>}
      {s && (
        <div className="l14-hud" aria-hidden="true">
          <span className={`ct-chip ${s.shadow ? "eclipse" : "solar"}`}><i />{s.shadow ? "Eclipse" : "Sunlight"}</span>
          <span className="ct-chip">{ATTITUDE_LABEL[attitude]} · β {beta}°</span>
          <span className="ct-chip solar">Bus {s.busW.toFixed(2)} W</span>
        </div>
      )}
      <div className="l14-dock">{timeline}</div>
      </FullscreenFrame>
    </div>
  );
}

/* ----------------------------------------------------------------- run the engine function in the browser */
function RunPanel() {
  const [S, setS] = useState(REF.environment.solarIrradiance);
  const [A, setA] = useState(REF.solar.cellAreaPerLongFace);
  const [ec, setEc] = useState(REF.solar.cellEfficiency);
  const [ev, setEv] = useState(REF.solar.conversionEfficiency);
  const [th, setTh] = useState(0);
  const result = useMemo(() => {
    const face: Face[] = [{ id: "+X", normalBody: [1, 0, 0], areaM2: Math.max(A, 1e-6), cellAreaM2: A }];
    const t0 = performance.now();
    const { illum, out } = rolled(th, face, { irradianceWm2: S, cellEfficiency: ec, conversionEfficiency: ev });
    return { illum: illum[0]!, out, ms: performance.now() - t0 };
  }, [S, A, ec, ev, th]);
  const fx = (solarFx.cases as unknown as { name: string; inputs: Record<string, number>; expected: Record<string, number> }[]).find((c) => c.name === "normal incidence, one face")!;
  const atReference = S === REF.environment.solarIrradiance && A === REF.solar.cellAreaPerLongFace && ec === REF.solar.cellEfficiency && ev === REF.solar.conversionEfficiency && th === 0;
  const reset = () => { setS(REF.environment.solarIrradiance); setA(REF.solar.cellAreaPerLongFace); setEc(REF.solar.cellEfficiency); setEv(REF.solar.conversionEfficiency); setTh(0); };
  return (
    <div className="l14-run ct-glass">
      <div className="ct-panel-head"><p className="ct-panel-title"><Icon.Code /> Run <span className="ct-mono">solarArray()</span> in your browser</p><button data-analytics-id="l14orientation-energy-button-5" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={reset}>Reference inputs</button></div>
      <div className="l14-run-grid">
        <Slider label="S · irradiance" value={S} min={1300} max={1420} step={1} onChange={setS} format={(v) => `${v} W/m²`} />
        <Slider label="A · cell area" value={A} min={0.005} max={0.03} step={0.0005} onChange={setA} format={(v) => `${v.toFixed(4)} m²`} />
        <Slider label="η_cell" value={ec} min={0.15} max={0.34} step={0.01} onChange={setEc} format={(v) => v.toFixed(2)} />
        <Slider label="η_conv" value={ev} min={0.7} max={0.98} step={0.01} onChange={setEv} format={(v) => v.toFixed(2)} />
        <Slider label="θ · incidence" value={th} min={0} max={180} step={1} onChange={setTh} format={(v) => `${v}°`} />
      </div>
      <div className="l14-run-out">
        <Readout label="max(0, cos θ)" value={result.illum} d={4} />
        <Readout label="P at the cells" value={result.out.rawW} unit="W" d={4} tone="solar" />
        <Readout label="P on the bus" value={result.out.busW} unit="W" d={4} tone="power" />
      </div>
      <p className="ct-small">Executed in this page by the engine's <span className="ct-mono">faceIllumination()</span> and <span className="ct-mono">solarArray()</span> ({result.ms < 0.01 ? "< 0.01" : result.ms.toFixed(2)} ms). The Python implementation is not executed here: run <span className="ct-mono">pytest python/tests/test_fixtures.py -k solar</span> locally.</p>
      {atReference && (
        <p className={`l14-fixture ${Math.abs(result.out.rawW - fx.expected.pvW!) <= 1e-12 * fx.expected.pvW! ? "pass" : "fail"}`}>
          <Icon.Check /> Fixture “{fx.name}”: expected {fx.expected.pvW} W at the cells, {fx.expected.busW} W on the bus; |Δ| = {Math.abs(result.out.rawW - fx.expected.pvW!).toExponential(1)} W (tolerance rel 1e-12).
        </p>
      )}
    </div>
  );
}

/* ----------------------------------------------------------------- verification */
function Checks({ attitude, beta, run }: { attitude: AttitudeMode; beta: number; run: SimulationResult | null }) {
  const fx = solarFx.cases as unknown as { name: string; inputs: Record<string, unknown>; expected: Record<string, number> }[];
  const at = (deg: number) => solarArray(FACES, [Math.max(0, Math.cos((deg * Math.PI) / 180)), 0, 0, 0, 0, 0], false, SP).rawW;
  const normal = fx.find((c) => c.name === "normal incidence, one face")!;
  const cos60 = fx.find((c) => c.name === "cosine law theta=60")!;
  const behind = fx.find((c) => c.name === "cosine law theta=120")!;
  const orbitCase = fx.find((c) => c.inputs.attitude === attitude && c.inputs.betaDeg === beta);
  const rows = [
    { name: "Normal incidence: maximum power", expected: normal.expected.pvW!, computed: at(0), tol: 1e-12 * normal.expected.pvW! },
    { name: "Cosine law at 60°: half power", expected: cos60.expected.pvW!, computed: at(60), tol: 1e-12 },
    { name: "Sun behind the face (120°): zero", expected: behind.expected.pvW!, computed: at(120), tol: 1e-12 },
    ...(orbitCase && run ? [{ name: `Orbit average, ${ATTITUDE_LABEL[attitude]}, β = ${beta}°`, expected: orbitCase.expected.orbitAverageBusW!, computed: orbitAverageBus(run), tol: 1e-5 * orbitCase.expected.orbitAverageBusW! }] : []),
  ];
  return (
    <div className="l14-checks">
      {rows.map((c) => {
        const pass = Math.abs(c.computed - c.expected) <= c.tol;
        return (
          <div key={c.name} className={`ctk-check l14-check ${pass ? "pass" : "fail"}`}>
            <span className={`ct-chip ${pass ? "nominal" : "fault"}`}><i />{pass ? "Pass" : "Fail"}</span>
            <span><b>{c.name}</b><small>expected {c.expected.toPrecision(8)} (independent fixture) · computed {c.computed.toPrecision(8)}</small></span>
            <span className="ct-mono">|Δ| = {Math.abs(c.computed - c.expected).toExponential(1)}</span>
          </div>
        );
      })}
      {!orbitCase && <p className="ct-small">Independent orbit-average fixtures exist for β = 0°, 30° and 60° with Sun-pointing face, Sun-pointing edge, nadir and tumbling. Choose one of those in Observe to add that check.</p>}
    </div>
  );
}

function Ledger({ run }: { run: SimulationResult }) {
  const L = run.ledger, wh = (j: number) => j / J_PER_WH;
  const rows: [string, number, string][] = [
    ["Stored energy at the start", wh(L.storedStartJ), "battery"],
    ["+ Bus energy from the array", wh(L.busJ), "solar"],
    ["− Energy served to loads", -wh(L.servedJ), "load"],
    ["− Curtailed (battery full)", -wh(L.curtailedJ), "curtailed"],
    ["− Battery conversion loss", -wh(L.batteryHeatJ), "loss"],
    ["− Stored energy at the end", -wh(L.storedEndJ), "battery"],
  ];
  return (
    <div className="l14-ledger">
      <h3 className="ct-h3">Energy accounting for this orbit</h3>
      <div className="ct-table-wrap">
        <table className="ct-table" aria-label="Electrical energy ledger for one orbit (engine)">
          <tbody>
            {rows.map(([k, v]) => <tr key={k}><td>{k}</td><td className="num">{v.toFixed(6)} Wh</td></tr>)}
            <tr><td><b>Residual (should be zero)</b></td><td className="num" data-metric="ledger-residual" data-value={String(wh(L.electricalResidualJ))}><b>{wh(L.electricalResidualJ).toExponential(2)} Wh</b></td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BetaSweep() {
  const { level } = useLesson();
  const [go, setGo] = useState(false);
  const [sweep, setSweep] = useState<Record<string, { x: number; y: number }[]> | null>(null);
  const want = go || level === "research";
  useEffect(() => {
    if (!want || sweep) return;
    let alive = true;
    const betas = Array.from({ length: 17 }, (_, i) => -80 + i * 10);
    const atts: AttitudeMode[] = ["sun-face", "sun-edge", "nadir", "tumbling"];
    (async () => {
      const out: Record<string, { x: number; y: number }[]> = {};
      for (const a of atts) out[a] = await Promise.all(betas.map(async (b) => ({ x: b, y: orbitAverageBus(await runSimulation(oneOrbit(a, b))) })));
      if (alive) setSweep(out);
    })();
    return () => { alive = false; };
  }, [want, sweep]);
  if (!want) return <button data-analytics-id="l14orientation-energy-button-6" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => setGo(true)}>Run the β sweep (68 one-orbit simulations)</button>;
  if (!sweep) return <p className="ct-small" role="status">Running 68 one-orbit simulations…</p>;
  return (
    <>
      <LineChart title="Orbit-average bus power against beta angle, four attitudes" xLabel="β (degrees)" yLabel="orbit-average bus power (W)" yUnit="W" xUnit="°" yMin={0} xMin={-80} xMax={80} fluid table
        series={Object.entries(sweep).map(([a, pts]) => ({ id: a, label: ATTITUDE_LABEL[a as AttitudeMode], color: SERIES[a as AttitudeMode].color, dash: SERIES[a as AttitudeMode].dash, points: pts }))} />
      <p className="ct-small">Each point is a one-orbit engine run. Tumbling and Sun-pointing face coincide at every β, as Cauchy's result predicts; above |β| ≈ {BETA_CRIT.toFixed(0)}° the eclipse disappears.</p>
    </>
  );
}
