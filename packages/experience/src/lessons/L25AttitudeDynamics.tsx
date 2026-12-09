"use client";
// Study 25 · Attitude, Avionics and Communications · "Attitude dynamics, quaternions, sensors and actuators"
//
// How does a spacecraft know which way it faces, and turn itself? For twenty-four studies the engine
// put CT-REF-3U where a mode said, instantly (attitude.kinematic.l1). Here the body turns only as
// torques make it: Euler's equations with the registry's inertia tensor, a unit quaternion, Earth's
// field as IGRF's dipole, gravity gradient, magnetorquers, reaction wheels; and it has to find out
// where it points from coarse sun sensors, a magnetometer and a gyro (attitude-dynamics.ts). Every
// number on the page is computed here, in Web Workers.
import { useEffect, useMemo, useRef, useState } from "react";
import { massProperties } from "@cubetwin/core";
import { AttitudeStage } from "@cubetwin/three";
import { ADCS_ASSUMPTIONS, ADCS_DEFAULTS, DIPOLE_B0_T } from "../../../core/src/attitude-dynamics";
import excerpts from "../generated/excerpts.json";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider } from "../learn/kit";
import { useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import {
  BASE, BDOT_GAIN, DETUMBLED_DEG, GYRO_GRADES, INERTIA, MEAN_MOTION, PERIOD_S, POINT_WN, POINT_ZETA, TIPOFF_DEG, axisInertia, bangBangSlew, jobKey, submit,
  type Axis, type ChecksResult, type DetumbleSummary, type FreeSetup, type FreeSummary, type GyroGrade, type Job, type KnowSummary, type SlewSetup, type SlewSummary, type Spin, type TradePoint,
} from "./l25/attitude";
import MomentumSphere from "./l25/MomentumSphere";
import DetumbleTrace, { type GainRun } from "./l25/DetumbleTrace";
import KnowledgeTrace, { type GradeRun } from "./l25/KnowledgeTrace";
import SlewTrace from "./l25/SlewTrace";

const DEG = Math.PI / 180;
const TIPOFF = Math.hypot(...TIPOFF_DEG);
/** "76°", or "70–82°" when the range is wider than the rounding. */
const degRange = (lo: number, hi: number) => (lo.toFixed(0) === hi.toFixed(0) ? `${lo.toFixed(0)}°` : `${lo.toFixed(0)}–${hi.toFixed(0)}°`);
const SPINS: { id: Spin; label: string; short: string }[] = [
  { id: "z", label: "About Z, the long axis (least inertia)", short: "Long axis Z" },
  { id: "y", label: "About Y, the middle axis", short: "Middle Y" },
  { id: "x", label: "About X, the greatest axis", short: "Greatest X" },
  { id: "tipoff", label: "The deployer's tip-off", short: "Tip-off" },
];
const AXES: { id: Axis; short: string }[] = [{ id: "x", short: "About X" }, { id: "y", short: "About Y" }, { id: "z", short: "About Z (long)" }];
const GRADE_IDS: GyroGrade[] = ["mems", "tactical", "mems-raw"];
/** A number with a true minus sign (also in an exponent). */
const m = (v: number, d = 2) => v.toFixed(d).replace(/-/g, "−");
const sci = (v: number) => { if (v === 0) return "0"; const e = Math.floor(Math.log10(Math.abs(v))), k = v / 10 ** e; return `${k.toFixed(1)} × 10${String(e).replace("-", "⁻").replace(/\d/g, (x) => "⁰¹²³⁴⁵⁶⁷⁸⁹"[+x]!)}`; };
const deg = (v: number, d = 1) => `${v.toFixed(d)}°`;
const mins = (s: number) => `${(s / 60).toFixed(0)} min`;
const fmtI = (v: number) => v.toFixed(4);

/** A job's result; the last one stays on screen while the next is computed. */
function useJob<T>(job: Job | null): { data: T | null; pending: boolean } {
  const key = job ? jobKey(job) : "";
  const [st, setSt] = useState<{ key: string; data: T | null }>({ key: "", data: null });
  useEffect(() => {
    if (!job) return;
    let live = true;
    submit<T>(job).then((r) => { if (live) setSt({ key, data: r }); }, () => {});
    return () => { live = false; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return { data: st.data, pending: st.key !== key };
}

/** CT-REF-3U turning as a free-motion run says, H fixed in space, ω moving, the long axis's trail. */
function SpinStage({ s, webgl, reduced, label, hud = true, hero = false, speed = 1, onTime }: { s: FreeSummary; webgl: boolean; reduced: boolean; label: string; hud?: boolean; hero?: boolean; speed?: number; onTime?: (t: number) => void }) {
  const [t, setT] = useState(0);
  const i = useMemo(() => { let lo = 0, hi = s.t.length - 1; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (s.t[k]! <= t) lo = k; else hi = k; } return lo; }, [s, t]);
  const vectors = useMemo(() => [
    { id: "h", label: "H · fixed in space", color: "#ffc53d", length: 0.4, dir: s.hEci0 },
    { id: "w", label: "ω · the rate", color: "#f2f4f7", length: 0.3, dirs: s.wEci },
  ], [s]);
  return <div className="l23-stage">
    {webgl ? <AttitudeStage label={label} className="ct-stage-fill" t={s.t} q={s.q} vectors={vectors} bodyAxes trailS={90} playing={!reduced} speed={speed} at={reduced ? 0 : undefined} reducedMotion={reduced} onTime={(x) => { setT(x); onTime?.(x); }} view={{ dir: [0.75, -0.55, 0.42], distance: hero ? 2.2 : 1.25 }} subjectOffset={hero ? 0.12 : 0} subjectOffsetY={hero ? -0.1 : 0} labels={!hero} />
      : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the diagrams carry the study.</p></div>}
    {hud && <div className="l05-hud l23-hud" aria-live="off" data-label-avoid="">
      <b>{`${Math.floor(t / 60)} min ${String(Math.floor(t % 60)).padStart(2, "0")} s · ${Math.hypot(...s.wDeg[i]!).toFixed(1)} °/s`}</b>
      <span>{`long axis ${s.coneDeg[i]!.toFixed(0)}° from H · ω ${(s.wDeg[i]!.map((x) => m(x, 1))).join(", ")} °/s`}</span>
    </div>}
  </div>;
}

export default function L25AttitudeDynamics({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  // observe: a free spin
  const [spin, setSpin] = useState<Spin>("y");
  const [rate, setRate] = useState(10);
  const [wobble, setWobble] = useState(2);
  const free: FreeSetup = useMemo(() => ({ spin, rateDeg: spin === "tipoff" ? Number(TIPOFF.toFixed(2)) : rate, wobbleDeg: spin === "tipoff" ? 0 : wobble }), [spin, rate, wobble]);
  // experiment: a slew
  const [angle, setAngle] = useState(90);
  const [axis, setAxis] = useState<Axis>("x");
  const [lgH, setLgH] = useState(0); // log2 of the wheel limit, mN·m·s
  const [tau, setTau] = useState(0.2);
  const [know, setKnow] = useState(false);
  const [grade, setGrade] = useState<GyroGrade>("mems");
  const slew: SlewSetup = useMemo(() => ({ angleDeg: angle, axis, hMaxMnms: Number((2 ** lgH).toPrecision(3)), tauMaxMnm: tau, knowledge: know, grade }), [angle, axis, lgH, tau, know, grade]);

  const hero = useJob<FreeSummary>({ kind: "free", setup: { spin: "tipoff", rateDeg: Number(TIPOFF.toFixed(2)), wobbleDeg: 0 } });
  const obs = useJob<FreeSummary>({ kind: "free", setup: free });
  const det = [useJob<DetumbleSummary>({ kind: "detumble", setup: { gainMul: 1 } }), useJob<DetumbleSummary>({ kind: "detumble", setup: { gainMul: 3 } }), useJob<DetumbleSummary>({ kind: "detumble", setup: { gainMul: 0.3 } })];
  const kn = GRADE_IDS.map((g) => useJob<KnowSummary>({ kind: "know", setup: { grade: g } })); // eslint-disable-line react-hooks/rules-of-hooks
  const sl = useJob<SlewSummary>({ kind: "slew", setup: slew });
  const tr = useJob<{ key: string; points: TradePoint[] }>({ kind: "trade", setup: slew });

  if (!hero.data || !obs.data || !det[0]!.data || !kn[0]!.data || !sl.data) {
    return (
      <LessonShell info={info} duration="50–60 min" summary="Turning, and knowing which way it faces." objectives={[]}
        hero={<div className="l01-hero"><div className="ct-stage-fill l14-poster" /></div>}
        heroPanel={<div className="l01-hero-panel ct-glass"><p className="ct-panel-title"><Icon.Orbit /> Turning, and knowing it</p><p className="l01-def" role="status">Stepping Euler&apos;s equations for CT-REF-3U…</p></div>}
        visual={() => <div className="l01-visual"><div className="l13-wrap l24-wait" role="status">Stepping Euler&apos;s equations…</div></div>}
        models={[]} references={[]} questions={[]}>
        <Stage id="wonder" title="Which way is it facing?" lead="Stepping the spacecraft's rotation…"><p className="ct-body">The page computes CT-REF-3U&apos;s rotation, its detumbling and its attitude knowledge before it shows a number.</p></Stage>
      </LessonShell>
    );
  }
  return <Body {...{ info, links, webgl, reduced, spin, setSpin, rate, setRate, wobble, setWobble, free, angle, setAngle, axis, setAxis, lgH, setLgH, tau, setTau, know, setKnow, grade, setGrade, slew }}
    h={hero.data} o={obs.data} oPending={obs.pending} det={det.map((d) => d.data)} kn={kn.map((k) => k.data)} s={sl.data} sPending={sl.pending} trade={tr.data?.points ?? null} />;
}

type BodyProps = {
  info: LessonModuleProps["info"]; links: LessonModuleProps["links"]; webgl: boolean; reduced: boolean;
  spin: Spin; setSpin: (s: Spin) => void; rate: number; setRate: (v: number) => void; wobble: number; setWobble: (v: number) => void; free: FreeSetup;
  angle: number; setAngle: (v: number) => void; axis: Axis; setAxis: (a: Axis) => void; lgH: number; setLgH: (v: number) => void; tau: number; setTau: (v: number) => void;
  know: boolean; setKnow: (v: boolean) => void; grade: GyroGrade; setGrade: (g: GyroGrade) => void; slew: SlewSetup;
  h: FreeSummary; o: FreeSummary; oPending: boolean; det: (DetumbleSummary | null)[]; kn: (KnowSummary | null)[]; s: SlewSummary; sPending: boolean; trade: TradePoint[] | null;
};

function Body(p: BodyProps) {
  const { info, webgl, reduced, spin, setSpin, rate, setRate, wobble, setWobble, free, angle, setAngle, axis, setAxis, lgH, setLgH, tau, setTau, know, setKnow, grade, setGrade, slew, h, o, oPending, det, kn, s, sPending, trade } = p;
  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const valRef = useRef<HTMLDivElement>(null);
  const [valSeen, setValSeen] = useState(false);
  useEffect(() => {
    const el = valRef.current;
    if (!el || valSeen || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) setValSeen(true); }, { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [valSeen]);
  const [checksRes, setChecksRes] = useState<ChecksResult | null>(null);
  useEffect(() => { if (!valSeen) return; let live = true; submit<ChecksResult>({ kind: "checks" }).then((r) => { if (live) setChecksRes(r); }, () => {}); return () => { live = false; }; }, [valSeen]);

  // the momentum sphere's dot walks the run in about 30 s (all of it at once with reduced motion)
  const [k, setK] = useState(0);
  useEffect(() => { setK(0); }, [o.key]);
  useEffect(() => {
    if (reduced) return;
    const n = o.t.length, stepN = Math.max(1, Math.round(n / 120));
    const id = setInterval(() => setK((x) => (x + stepN >= n ? 0 : x + stepN)), 250);
    return () => clearInterval(id);
  }, [o, reduced]);
  const sphereAt = reduced ? o.t.length - 1 : Math.min(k, o.t.length - 1);

  const [Il, Ii, Ig] = INERTIA.principal;
  const mp = massProperties();
  const env = mp.cds.envelopeMm.map((x) => x / 1000) as [number, number, number];
  const boxI = (mp.massKg * (env[1] ** 2 + env[2] ** 2)) / 12, boxIz = (mp.massKg * (env[0] ** 2 + env[1] ** 2)) / 12;
  const sepDeg = Math.atan(Math.sqrt((1 / Ii - 1 / Ig) / (1 / Il - 1 / Ii))) / DEG;
  const d1 = det[0]!, d3 = det[1] ?? null, d03 = det[2] ?? null;
  const k1 = kn[0]!, kTac = kn[1] ?? null, kRaw = kn[2] ?? null;
  const spinInfo = SPINS.find((x) => x.id === spin)!;
  const spinLabel = spin === "tipoff" ? `tip-off ${TIPOFF.toFixed(1)} °/s` : `${spinInfo.short} · ${rate} °/s · wobble ${wobble}°`;
  const W = free.rateDeg * DEG;
  const flipGap = o.flips.length >= 2 ? (o.flips.at(-1)! - o.flips[0]!) / (o.flips.length - 1) : null;
  const maxMid = Math.max(...o.hP.map((v) => Math.abs(v[1])));
  const coneMin = Math.min(...o.coneDeg), coneMax = Math.max(...o.coneDeg);
  const verdict = spin === "y"
    ? (o.flips.length ? { word: `It turns over: every ${flipGap ? flipGap.toFixed(0) : "…"} s`, color: "#ffc53d", sub: `the first flip at ${o.flips[0]!.toFixed(0)} s; linear theory: a wobble grows ×e every ${(1 / o.theory.growth!).toFixed(0)} s` } : { word: "Not yet turned over", color: "#ffc53d", sub: `a wobble grows ×e every ${(1 / o.theory.growth!).toFixed(0)} s; the run is ${o.durationS} s` })
    : spin === "z" ? { word: `Stable: the long axis cones ${coneMax.toFixed(1)}° around H`, color: "#45e0a8", sub: `ω circles the long axis at ${(o.theory.nutation! / DEG).toFixed(2)} °/s in the body` }
    : spin === "x" ? (maxMid < 0.5 ? { word: "Stable, but only just", color: "#45e0a8", sub: `H stays within ${(Math.asin(maxMid) / DEG).toFixed(1)}° of X; past about ${sepDeg.toFixed(1)}° (in H) it crosses the separatrix` } : { word: "It tumbles: across the separatrix", color: "#ff6b6b", sub: `H wanders round the long axis: the band about X is only ${sepDeg.toFixed(1)}° wide in H` })
    : { word: `Tumbling end over end`, color: "#ffc53d", sub: `the long axis sweeps round at ${degRange(coneMin, coneMax)} from H` };

  const gainRuns: GainRun[] = [
    { id: "a", label: "the textbook gain (×1)", short: "×1", data: d1 },
    { id: "b", label: "three times it (×3)", short: "×3", data: d3 },
    { id: "eng", label: "a third of it (×0.3)", short: "×0.3", data: d03 },
  ];
  const gradeRuns: GradeRun[] = [
    { id: "a", label: GYRO_GRADES.mems.short, short: "MEMS", data: k1 },
    { id: "b", label: GYRO_GRADES.tactical.short, short: "tactical", data: kTac },
    { id: "eng", label: GYRO_GRADES["mems-raw"].short, short: "raw", data: kRaw },
  ];
  const axisIdx = (axis === "x" ? 0 : axis === "y" ? 1 : 2) as 0 | 1 | 2;
  const Iax = axisInertia(axis);
  const l07 = bangBangSlew(INERTIA.I[0][0], Math.PI / 2, 60);
  const slewLabel = `${angle}° about ${axis.toUpperCase()} · wheels ${slew.hMaxMnms} mN·m·s, ${tau} mN·m · ${know ? `own estimate, ${GYRO_GRADES[grade].short}` : "perfect knowledge"}`;
  const eclMin = k1.eclipseS / 60;

  const spinChips = (
    <div className="l21-chips" role="radiogroup" aria-label="Spin">
      {SPINS.map((x) => <button data-analytics-id="l25attitude-dynamics-button-1" data-analytics-event="feature_use" key={x.id} type="button" role="radio" aria-checked={spin === x.id} className="l21-chip" onClick={() => setSpin(x.id)}>{x.short}</button>)}
    </div>
  );

  // the live checks
  const liveChecks = [
    { name: "Torque-free, the run keeps its energy and its angular momentum", pass: o.maxEnergyRel < 1e-9 && o.maxHRel < 1e-9 && o.hTurnDeg < 1e-4, detail: `this run (${spinLabel}, ${o.durationS} s): energy within ${sci(o.maxEnergyRel)}, |H| within ${sci(o.maxHRel)}; H turned ${sci(o.hTurnDeg)}° in space` },
    { name: "The quaternion stays a rotation", pass: o.normDrift < 1e-12, detail: `largest |‖q‖ − 1| before each step's renormalisation: ${sci(o.normDrift)}` },
    { name: "The inertia is the registry's, bottom-up", pass: Math.abs(INERTIA.I[0][0] / boxI - 1) < 0.1 && Il > boxIz, detail: `${mp.parts} parts and the board laminates: Ixx ${fmtI(INERTIA.I[0][0])}, Iyy ${fmtI(INERTIA.I[1][1])}, Izz ${fmtI(INERTIA.I[2][2])} kg·m²; a uniform ${mp.massKg.toFixed(3)} kg box: ${fmtI(boxI)} across, ${fmtI(boxIz)} along (the real Izz is larger: mass at the walls)` },
  ];
  const heavy = checksRes ? [
    { name: "The middle axis's wobble grows as linear theory says", pass: Math.abs(checksRes.growth.measured / checksRes.growth.theory - 1) < 0.01, detail: `10 °/s about Y, a 10⁻⁶ rad/s wobble: grows at ${checksRes.growth.measured.toFixed(5)} /s; Ω√((I₂−I₁)(I₃−I₂)/(I₁I₃)) = ${checksRes.growth.theory.toFixed(5)} /s` },
    { name: "About the long axis, ω circles at the nutation rate", pass: Math.abs(checksRes.nutation.measured / checksRes.nutation.theory - 1) < 0.005, detail: `${(checksRes.nutation.measured / DEG).toFixed(4)} °/s measured; Ω√((I₂−I₁)(I₃−I₁)/(I₂I₃)) = ${(checksRes.nutation.theory / DEG).toFixed(4)} °/s` },
    { name: "Gravity gradient: the pitch libration period", pass: Math.abs(checksRes.libration.measuredS / checksRes.libration.theoryS - 1) < 0.01, detail: `long axis to Earth, 2° off: ${(checksRes.libration.measuredS / 60).toFixed(2)} min against 2π / (n√(3(Ix − Iz)/Iy)) = ${(checksRes.libration.theoryS / 60).toFixed(2)} min, over three orbits` },
    { name: "RK4 is fourth order", pass: checksRes.halving.ratio > 12 && checksRes.halving.ratio < 20, detail: `attitude after 240 s at 0.4 / 0.2 / 0.1 s steps: differences ${sci(checksRes.halving.coarseDeg)}° and ${sci(checksRes.halving.fineDeg)}°, ratio ${checksRes.halving.ratio.toFixed(1)} (16 for fourth order)` },
    { name: "Wheels move momentum; the total does not change", pass: checksRes.wheels.hRel < 1e-9, detail: `a 70° slew from a tumble, no outside torque: total H in space within ${sci(checksRes.wheels.hRel)}; on target to ${sci(checksRes.wheels.finalErrDeg)}°` },
    { name: "TRIAD is exact without noise", pass: checksRes.triadDeg < 1e-9, detail: `an attitude rebuilt from two directions: ${sci(checksRes.triadDeg)}° off` },
    { name: "Earth's dipole: B₀ at its equator, 2B₀ at its pole, no divergence", pass: Math.abs(checksRes.dipole.pole - 1) < 1e-9 && Math.abs(checksRes.dipole.equator - 1) < 1e-9 && checksRes.dipole.divergenceRel < 1e-6, detail: `B₀ = ${(DIPOLE_B0_T * 1e6).toFixed(2)} µT; pole ×${checksRes.dipole.pole.toFixed(9)} of 2B₀, equator ×${checksRes.dipole.equator.toFixed(9)} of B₀; ∇·B relative ${sci(checksRes.dipole.divergenceRel)}` },
    { name: "Conservation over 20 minutes of the tip-off tumble", pass: checksRes.free.energyRel < 1e-9 && checksRes.free.hRel < 1e-8, detail: `energy within ${sci(checksRes.free.energyRel)}, H vector within ${sci(checksRes.free.hRel)}, quaternion norm within ${sci(checksRes.free.normDrift)}` },
  ] : null;

  const questions: Question[] = [
    { id: "middle", prompt: "CT-REF-3U is spun at 10 °/s about its middle axis (Y), as carefully as you like. What happens?", options: ["It spins steadily about Y", "It turns over, again and again", "It slows down and stops", "It drifts to the long axis and stays there"], answer: 1,
      explain: <>About the middle axis a wobble grows as e^(λt), λ = Ω√((I₂−I₁)(I₃−I₂)/(I₁I₃)) = {((10 * DEG) * Math.sqrt(((Ii - Il) * (Ig - Ii)) / (Il * Ig))).toFixed(3)} /s at 10 °/s: ×e every {(1 / ((10 * DEG) * Math.sqrt(((Ii - Il) * (Ig - Ii)) / (Il * Ig)))).toFixed(0)} s. However small the start, it grows into a flip; with no torque the body flips back, and so on. Energy and momentum stay exactly as they were.</> },
    { id: "bdot", prompt: "B-dot commands a dipole against the change of Earth's field seen from the body. What does it do to the spin's energy?", options: ["Only takes it away, or leaves it", "Adds energy in sunlight", "Swaps it between axes without loss", "Nothing: magnetic torques do no work"], answer: 0,
      explain: <>With ḃ̂ ≈ −ω × b̂, the dipole is (k/|B|) ω × b̂ and its torque k (b̂(ω·b̂) − ω): its power ω·τ = −k|ω⊥|², never positive. It cannot touch the spin about the field line (ω∥): that part waits until the field&apos;s direction changes along the orbit. Here the textbook gain takes {d1.detumbledS ? mins(d1.detumbledS) : "more than three orbits"} from {TIPOFF.toFixed(1)} °/s.</> },
    { id: "two", prompt: "The sun sensors give the Sun's direction perfectly. What is still unknown?", options: ["Nothing", "The rotation about the Sun's direction", "The distance to the Sun", "Which face is lit"], answer: 1,
      explain: <>One direction fixes two angles; any rotation about it leaves it unchanged. A second direction that is not parallel (the field, from the magnetometer) fixes the third: TRIAD. Here the two are {Math.min(...k1.sunFieldDeg).toFixed(0)}° to {Math.max(...k1.sunFieldDeg).toFixed(0)}° apart through the orbit; near 0° or 180° the second adds little and the error grows.</> },
    { id: "gyro", prompt: `A gyro with a bias of 0.01 °/s carries the attitude through a ${eclMin.toFixed(0)}-minute eclipse. Roughly how far off is it when the Sun returns?`, options: ["0.01°", "0.4°", "About 20°", "180°"], answer: 2,
      explain: <>0.01 °/s × {k1.eclipseS.toFixed(0)} s = {(0.01 * k1.eclipseS).toFixed(0)}°, added to the last fix&apos;s error. The engine&apos;s run gives {deg(k1.eclipseEndDeg)}: a little less, because the body turns at the orbital rate and part of a fixed bias averages out. A tactical gyro (1 °/h): {kTac ? deg(kTac.eclipseEndDeg) : "…"}. Estimating the bias in flight is Study 29.</> },
  ];

  const stageHero = (lbl: string, hud = true, hero = false) => <SpinStage s={h} webgl={webgl} reduced={reduced} label={lbl} hud={hud} hero={hero} />;

  return (
    <LessonShell
      info={info}
      duration="50–60 min"
      summary={`For twenty-four studies the engine has put CT-REF-3U where a mode says, instantly. Released from its deployer it tumbles, and nothing aboard knows which way it faces. Here it turns only as torques make it, and it has to find out where it points.`}
      objectives={[
        "Step a rigid body's rotation: Euler's equations with the registry's inertia tensor, and a unit quaternion for its attitude.",
        "Explain why spins about the least and greatest axes are stable and the middle axis flips; read the momentum sphere.",
        "Detumble with magnetorquers (B-dot) and explain why it only removes energy, and only across the field.",
        "Determine attitude from two directions (TRIAD) and carry it through eclipse on a gyro; size the error a bias makes.",
        "Slew on reaction wheels within their torque and momentum limits; check against the fastest possible slew.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="CT-REF-3U tumbling after release, its angular momentum fixed in space" className="l01-hero-fs">
            {heroVisible ? stageHero(`CT-REF-3U tumbling at ${TIPOFF.toFixed(1)} °/s after release: its angular momentum H stays fixed in space while the rate ω and the body move round it.`, false, true) : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Orbit /> Turning, and knowing it</p>
          <div className="l10-hero-readouts">
            <div><span>Released at</span><b data-metric="l25-hero-rate" data-value={TIPOFF}>{`${TIPOFF.toFixed(1)} °/s`}</b></div>
            <div><span>Detumbled in</span><b data-metric="l25-hero-detumble" data-value={d1.detumbledS ?? -1}>{d1.detumbledS ? mins(d1.detumbledS) : "> 3 orbits"}</b></div>
            <div><span>Knows its attitude to</span><b data-metric="l25-hero-know" data-value={k1.rmsSunlitDeg}>{`${k1.rmsSunlitDeg.toFixed(1)}° RMS`}</b></div>
          </div>
          <p className="l01-def">The tumble on screen is the engine&apos;s, in real time: H (amber) stays put, the body and its rate ω move round it. Magnetorquers stop it in {d1.detumbledS ? mins(d1.detumbledS) : "more than three orbits"}; sun sensors and a magnetometer then tell it which way it faces, to {k1.rmsSunlitDeg.toFixed(1)}° in sunlight.</p>
        </div>
      }
      visual={(active) => {
        if (active === "wonder" || active === "research") return (
          <div className="l01-visual"><FullscreenFrame label="CT-REF-3U tumbling after release" className="l01-fs">
            {stageHero(`CT-REF-3U tumbling after release at ${TIPOFF.toFixed(1)} °/s; the amber arrow is its angular momentum, fixed in space; the white arrow its rate; the blue trail the tip of its long axis.`)}
          </FullscreenFrame></div>
        );
        if (active === "understand") return (
          <div className="l01-visual"><FullscreenFrame label="the spin you set, in 3D" className="l01-fs">
            <SpinStage s={o} webgl={webgl} reduced={reduced} label={`CT-REF-3U spinning: ${spinLabel}. The amber arrow is H, fixed in space; the white arrow ω; the blue trail the long axis's tip.`} />
          </FullscreenFrame></div>
        );
        if (active === "derive") return (
          <div className="l01-visual"><FullscreenFrame label="detumbling with three gains" className="l01-fs">
            <div className="l13-wrap"><DetumbleTrace runs={gainRuns} threshold={DETUMBLED_DEG} label={`tip-off ${TIPOFF.toFixed(1)} °/s · torquers ${ADCS_DEFAULTS.mMaxAm2.join(" / ")} A·m²`} /></div>
          </FullscreenFrame></div>
        );
        if (active === "implement") return (
          <div className="l01-visual"><FullscreenFrame label="attitude knowledge through one orbit" className="l01-fs">
            <div className="l13-wrap"><KnowledgeTrace runs={gradeRuns} label="nadir held · sun sensors ±1 % · magnetometer 0.3 µT" /></div>
          </FullscreenFrame></div>
        );
        if (active === "experiment") return (
          <div className="l01-visual"><FullscreenFrame label="a slew on the reaction wheels" className="l01-fs">
            <div className="l13-wrap"><SlewTrace s={s} trade={trade} axis={axisIdx} hMax={slew.hMaxMnms} label={slewLabel} /></div>
          </FullscreenFrame></div>
        );
        return (
          <div className="l01-visual"><FullscreenFrame label="the momentum sphere" className="l01-fs">
            <div className="l13-wrap"><MomentumSphere path={o.hP} at={sphereAt} principal={INERTIA.principal} label={`principal moments ${Il.toFixed(4)}, ${Ii.toFixed(4)}, ${Ig.toFixed(4)} kg·m²`} spinLabel={spinLabel} /></div>
          </FullscreenFrame></div>
        );
      }}
      models={["attitude.kinematic.l1", "orbit.circular.l1", "environment.sun.l1", "environment.eclipse.cylindrical.l1"]}
      references={["SST-SoA", "CDS 14.1"]}
      extraReferences={[
        { key: "markley", citation: "F. L. Markley and J. L. Crassidis, Fundamentals of Spacecraft Attitude Determination and Control, Springer, 2014, ch. 2–3 (quaternions, kinematics, Euler's equations, gravity gradient) and ch. 5 (TRIAD).", supports: "The quaternion convention and kinematics, the rigid-body and wheel equations, the gravity-gradient torque and TRIAD.", status: "Not yet verified" },
        { key: "avanzini", citation: "G. Avanzini and F. Giulietti, Magnetic detumbling of a rigid spacecraft, Journal of Guidance, Control, and Dynamics 35(4), 1326–1334 (2012).", supports: "The B-dot law on the field's direction and its gain k = 2n(1 + sin ξ) I_min.", status: "Not yet verified" },
        { key: "igrf13", citation: "P. Alken et al., International Geomagnetic Reference Field: the thirteenth generation, Earth, Planets and Space 73, 49 (2021).", supports: "The first-degree Gauss coefficients g₁⁰, g₁¹, h₁¹ (epoch 2020) and the reference radius 6371.2 km of the tilted dipole.", status: "Not yet verified" },
        { key: "shuster", citation: "M. D. Shuster and S. D. Oh, Three-axis attitude determination from vector observations, Journal of Guidance and Control 4(1), 70–77 (1981).", supports: "TRIAD and its error behaviour with the angle between the two directions.", status: "Not yet verified" },
        { key: "wie", citation: "B. Wie, Space Vehicle Dynamics and Control, 2nd ed., AIAA, 2008, ch. 7 (quaternion feedback, eigenaxis rotations with rate and torque limits; momentum management).", supports: "The quaternion-feedback slew with a rate limit, the gyroscopic term, the bang-bang and accelerate–coast–brake bounds, momentum dumping by magnetorquers.", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="Which way is it facing?" lead="For twenty-four studies the engine has put CT-REF-3U where a mode says: nadir, Sun-facing, edge-on. Released from its deployer, it is put nowhere.">
        <p className="ct-body">It leaves the rails turning at about {TIPOFF.toFixed(1)} °/s (a tip-off of {TIPOFF_DEG.map((x) => m(x, 0)).join(", ")} °/s about its axes) and nothing aboard knows which way it faces. On screen, the engine&apos;s own rotation: the long axis sweeps round and round, {degRange(Math.min(...h.coneDeg), Math.max(...h.coneDeg))} from a direction that never moves: its angular momentum. Before any attitude of the last twenty-four studies means anything, the spacecraft has to stop tumbling (its magnetorquers, pushing on Earth&apos;s field: {d1.detumbledS ? mins(d1.detumbledS) : "more than three orbits"}), find out where it points (sun sensors and a magnetometer: {k1.rmsSunlitDeg.toFixed(1)}° in sunlight; in eclipse the gyro alone, {deg(k1.eclipseEndDeg)} off when the Sun returns) and turn ({angle}° on its wheels in {s.settle1S ? `${s.settle1S.toFixed(0)} s` : "…"}). How does a body turn when nothing touches it, and how does it know?</p>
      </Stage>

      <Stage id="observe" title="Spin it about each axis." lead="With no torque at all, the spin you set evolves on its own. The sphere shows where its angular momentum goes, seen from the body.">
        {spinChips}
        {spin !== "tipoff" ? <div className="l01-controls">
          <Slider label="Spin rate" value={rate} min={2} max={20} step={1} onChange={setRate} format={(x) => `${x} °/s`} />
          <Slider label="Wobble off the axis" value={wobble} min={0.5} max={25} step={0.5} onChange={setWobble} format={(x) => `${x}°`} hint={spin === "z" ? "the rate tipped toward X" : spin === "y" ? "the rate tipped toward X" : "the rate tipped toward Z, the long axis"} />
        </div> : <p className="ct-small">The deployer&apos;s tip-off: {TIPOFF_DEG.map((x) => m(x, 0)).join(", ")} °/s about X, Y and Z ({TIPOFF.toFixed(1)} °/s), the same start as the hero and the detumbling runs.</p>}
        <p className="l21-verdict-line" style={{ ["--v" as string]: verdict.color }} data-metric="l25-verdict" data-value={verdict.word}><i aria-hidden="true" />{verdict.word}{oPending ? " · updating…" : ""}<span>{verdict.sub}</span></p>
        <div className="l14-readouts">
          <Readout label="Energy, largest change" value={o.maxEnergyRel * 1e9} unit="× 10⁻⁹" d={3} tone="data" m="l25-energy" />
          <Readout label="|H|, largest change" value={o.maxHRel * 1e9} unit="× 10⁻⁹" d={3} tone="data" m="l25-h" />
          <Readout label="Long axis from H" value={coneMax} unit="° max" d={1} tone="solar" m="l25-cone" />
          <Readout label="Flips over the run" value={spin === "y" ? o.flips.length : 0} unit="" d={0} tone="warning" m="l25-flips" />
        </div>
        <div className="ct-table-wrap">
          <table className="ct-table l25-inertia">
            <caption className="ct-sr">CT-REF-3U&apos;s principal moments of inertia, from the hardware registry</caption>
            <thead><tr><th scope="col">Axis</th><th scope="col">Moment, kg·m²</th><th scope="col">A uniform box</th><th scope="col">Spin about it</th></tr></thead>
            <tbody>
              <tr><th scope="row">Z, the long axis</th><td className="num">{fmtI(Il)}</td><td className="num">{fmtI(boxIz)}</td><td>stable (least)</td></tr>
              <tr><th scope="row">Y</th><td className="num">{fmtI(Ii)}</td><td className="num">{fmtI(boxI)}</td><td>flips (middle)</td></tr>
              <tr><th scope="row">X</th><td className="num">{fmtI(Ig)}</td><td className="num">{fmtI(boxI)}</td><td>{`stable within ${sepDeg.toFixed(1)}° (greatest)`}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="ct-small">Bottom-up from the hardware registry: {mp.parts} parts and the board laminates, {mp.massKg.toFixed(3)} kg, about the centre of mass ({mp.comMm.map((x) => m(x, 1)).join(", ")} mm from the geometric centre). Principal axes within {(Math.acos(Math.abs(INERTIA.axes[1][1])) / DEG).toFixed(1)}° of the body axes. X and Y differ by {((Ig / Ii - 1) * 100).toFixed(1)} %: a 3U is nearly symmetric about its long axis, which makes the band of stable spins about X thin.</p>
        <Note kind="assumption" title="What is assumed">A rigid body: no flexing panels or antennas, no sloshing, nothing that dissipates energy. No outside torque in this stage (gravity gradient, the field and the wheels come in later stages). The inertia is the registry&apos;s, with every part as a box at its envelope centre (Study 7).</Note>
      </Stage>

      <Stage id="understand" title="A body that keeps its angular momentum." lead="Six ideas, with this run's numbers. The 3D shows the spin you set.">
        <Ideas items={[
          { key: "h", title: "H stays put", body: <p>With no outside torque the angular momentum H = Iω is fixed in space, in size and direction: in this run, to {sci(o.maxHRel)} and {sci(o.hTurnDeg)}°. The body is not fixed: it moves round H, and its rate ω (white) moves too, because I is not the same about every axis.</p> },
          { key: "inertia", title: "Three axes, three moments", body: <p>Every rigid body has three principal axes. CT-REF-3U&apos;s: {fmtI(Il)} about its long axis, {fmtI(Ii)} and {fmtI(Ig)} kg·m² across it, from its {mp.parts} parts. Spin it about an axis with a small wobble and the wobble stays small about the least and the greatest; about the middle one it grows.</p> },
          { key: "flip", title: "The middle axis turns over", body: <p>A wobble about Y grows as e^(λt), λ = Ω√((I₂−I₁)(I₃−I₂)/(I₁I₃)) = {(W * Math.sqrt(((Ii - Il) * (Ig - Ii)) / (Il * Ig))).toFixed(3)} /s at {free.rateDeg} °/s. Then it turns over, and back: the &quot;tennis-racket&quot; flip. Energy and H do not change: both are kept exactly, and the flip is how the body moves while keeping both.</p> },
          { key: "quat", title: "Quaternions, not angles", body: <p>Three angles can describe any attitude, but every three-angle set has a place where two of them mean the same turn (gimbal lock) and the equations divide by zero. Four numbers with one constraint, |q| = 1, never do; turns compose by multiplying them. The engine has always stored attitude this way ([x, y, z, w], body to inertial); now it steps them: q̇ = ½ q ⊗ ω.</p> },
          { key: "torque", title: "Only outside torques change H", body: <p>Reaction wheels spin up one way so the body turns the other: the total stays (Validate). Magnetorquers make a dipole m and Earth&apos;s field pushes on it, τ = m × B: a real outside torque, but only across the field ({(DIPOLE_B0_T * 1e6).toFixed(1)} µT at the magnetic equator on Earth&apos;s surface, about {((DIPOLE_B0_T * 1e6) * (6371.2 / (6371.2 + BASE.orbit.altitude / 1000)) ** 3).toFixed(0)} µT here). Gravity pulls the near end a little harder than the far one: gravity gradient.</p> },
          { key: "two", title: "Two directions fix an attitude", body: <p>Knowing where the Sun is in the body leaves the turn about that line open; the field&apos;s direction closes it (TRIAD). In eclipse there is no Sun: the gyro&apos;s rates carry the last fix forward, and its bias becomes an error that grows with time.</p> },
        ]} />
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">A spinning object in space keeps its spin: the amount and the direction. Its body can wobble round that direction, and if it spins about the wrong axis it flips over and back again. To change the spin it needs something to push against: wheels inside it (which spin the other way) or Earth&apos;s magnetic field (which the magnetorquers push on). To know which way it faces it looks at the Sun and at Earth&apos;s field.</p></OnlyAt>
      </Stage>

      <Stage id="derive" title="Euler's equations, quaternions and B-dot." lead="Five steps, with this study's numbers. Beside them: the tip-off stopped by the torquers at three gains.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "\\begin{gathered} I\\,\\dot{\\omega} + \\omega \\times (I\\omega + h) = \\tau_{ext} + \\tau_w, \\quad \\dot h = -\\tau_w \\end{gathered}", say: <>Euler&apos;s equations in the body, with wheels storing h. Without outside torque, d(R(Iω + h))/dt = 0: the total angular momentum in space stays. I from the registry: diag ≈ ({fmtI(INERTIA.I[0][0])}, {fmtI(INERTIA.I[1][1])}, {fmtI(INERTIA.I[2][2])}) kg·m².</> },
            { tex: "\\begin{gathered} \\dot q = \\tfrac{1}{2}\\, q \\otimes \\begin{bmatrix} \\omega \\\\ 0 \\end{bmatrix}, \\quad \\lVert q \\rVert = 1 \\end{gathered}", say: <>The kinematics: the quaternion (body to inertial) turns with the body rate. RK4 keeps |q| to {sci(o.normDrift)} per step here; the engine renormalises after each step anyway.</> },
            { tex: "\\begin{gathered} \\ddot{\\delta} = \\Omega^2 \\frac{(I_2 - I_1)(I_3 - I_2)}{I_1 I_3}\\, \\delta \\end{gathered}", say: <>Linearise about a spin Ω about axis 2. If 2 is the middle axis the factor is positive: the wobble grows at λ = {(W * Math.sqrt(((Ii - Il) * (Ig - Ii)) / (Il * Ig))).toFixed(4)} /s at {free.rateDeg} °/s. About the least or the greatest it is negative: an oscillation.</> },
            { tex: "\\begin{aligned} m &= -\\frac{k}{\\lVert B \\rVert}\\,\\dot{\\hat b} \\approx \\frac{k}{\\lVert B \\rVert}\\, \\omega \\times \\hat b \\\\ \\dot E &= \\omega \\cdot (m \\times B) = -k\\,\\lVert \\omega_{\\perp} \\rVert^2 \\le 0 \\end{aligned}", say: <>B-dot: the field&apos;s direction seen from a fast-turning body changes as −ω × b̂; a dipole against that change takes energy out of every spin across the field and none along it. Avanzini and Giulietti&apos;s gain k = 2n(1 + sin ξ) I_min = {sci(BDOT_GAIN)} kg·m²/s (n = {(MEAN_MOTION * 1000).toFixed(3)} × 10⁻³ rad/s, ξ ≈ the inclination {BASE.orbit.inclination}°). From {TIPOFF.toFixed(1)} °/s: ×1 in {d1.detumbledS ? mins(d1.detumbledS) : "—"}, ×3 in {d3?.detumbledS ? mins(d3.detumbledS) : "…"}, ×0.3 in {d03?.detumbledS ? mins(d03.detumbledS) : "more than three orbits"}.</> },
            { tex: "\\begin{gathered} \\tau_{gg} = \\frac{3\\mu}{r^5}\\, r \\times I r, \\quad \\omega_{lib} = n\\sqrt{\\frac{3\\,(I_x - I_z)}{I_y}} \\end{gathered}", say: <>Gravity gradient: zero when a principal axis points at Earth, and a restoring torque about the least axis pointed down. With the long axis to Earth the pitch swings with a period of {((2 * Math.PI) / (MEAN_MOTION * Math.sqrt((3 * (INERTIA.I[0][0] - INERTIA.I[2][2])) / INERTIA.I[1][1])) / 60).toFixed(1)} min against the orbit&apos;s {(PERIOD_S / 60).toFixed(1)} min: about 10⁻⁸ N·m here, small against the torquers&apos; 10⁻⁶.</> },
          ]} />
          <AtLevel min="research">
            <Derivation label="The fastest slew the wheels allow" steps={[
              { tex: "\\begin{gathered} t_{min} = \\frac{\\theta}{\\omega_{max}} + \\frac{\\omega_{max}}{\\alpha}, \\quad \\alpha = \\frac{\\tau_{max}}{I}, \\ \\omega_{max} = \\frac{h_{max}}{I} \\\\ \\text{(bang-bang if } \\theta < \\omega_{max}^2/\\alpha:\\ t = 2\\sqrt{\\theta/\\alpha}) \\end{gathered}", say: <>Accelerate at the torque limit, coast at the momentum limit, brake. Study 7 asked what a 90° slew about X in 60 s needs: τ = 4Iθ/T² = {(l07.torqueNm * 1e6).toFixed(1)} µN·m and a peak h = 2Iθ/T = {(l07.peakMomentumNms * 1e3).toFixed(2)} mN·m·s, within the assumed wheels ({(ADCS_DEFAULTS.wheelTauMaxNm * 1e3).toFixed(1)} mN·m, {(ADCS_DEFAULTS.wheelHMaxNms * 1e3).toFixed(1)} mN·m·s).</> },
            ]} />
          </AtLevel>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">The magnetorquers are coils. Driven with current, each becomes a small magnet that Earth&apos;s field pushes on. B-dot watches the field turn in the spacecraft&apos;s frame and always pushes against that turning, so it can only slow the tumble, never speed it up.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="Rotation, sensors and control, in code." lead="A new engine module steps the rotation; the chart shows its estimator through one orbit.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts["attitude-euler"].ts} extra={[
            { label: "Quaternions", lang: "TypeScript", excerpt: excerpts.quaternion.ts },
            { label: "RK4 step", lang: "TypeScript", excerpt: excerpts["attitude-rk4"].ts },
            { label: "B-dot", lang: "TypeScript", excerpt: excerpts.bdot.ts },
            { label: "TRIAD", lang: "TypeScript", excerpt: excerpts.triad.ts },
            { label: "Wheel control", lang: "TypeScript", excerpt: excerpts.pointing.ts },
            { label: "Momentum dumping", lang: "TypeScript", excerpt: excerpts.desaturate.ts },
            { label: "Earth's dipole", lang: "TypeScript", excerpt: excerpts.dipole.ts },
            { label: "Gravity gradient", lang: "TypeScript", excerpt: excerpts["gravity-gradient"].ts },
          ]} />
          <p className="ct-body">Through one orbit with nadir held (the chart): TRIAD in sunlight, {k1.rmsSunlitDeg.toFixed(1)}° RMS and {deg(k1.maxSunlitDeg)} at worst, where the Sun and the field come closest ({Math.min(...k1.sunFieldDeg).toFixed(0)}°). Then {eclMin.toFixed(0)} min of eclipse on the gyro alone: the calibrated MEMS gyro ends {deg(k1.eclipseEndDeg)} off, the tactical one {kTac ? deg(kTac.eclipseEndDeg) : "…"}, the uncalibrated one {kRaw ? deg(kRaw.eclipseEndDeg, 0) : "…"}.</p>
          <Note kind="honest" title="What is new and how it is checked"><span className="ct-mono">attitude-dynamics.ts</span>: quaternion algebra, the inertia tensor from the registry with its principal axes (Jacobi), the IGRF-13 dipole turned with the Earth rotation angle, gravity gradient, the stated ADCS hardware, six coarse sun sensors, a magnetometer and a gyro (seeded noise), TRIAD, gyro propagation, B-dot, quaternion feedback on the wheels with rate, torque and momentum limits, and magnetic momentum dumping, all stepped by RK4 with sensing and control held over a fixed period. <span className="ct-mono">attitude-dynamics.test.ts</span> (12) checks the inertia, the quaternion convention against the engine&apos;s nadir attitude, conservation, the middle-axis growth rate, nutation, fourth-order convergence, the dipole, the libration period, the wheels&apos; momentum exchange, B-dot&apos;s energy, TRIAD and the gyro&apos;s drift. The registry&apos;s <span className="ct-mono">massProperties()</span> now includes the board laminates in the inertia (they were in its mass and centre of mass already; the inertia rises about 12 % across, 9 % along).</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">The code moves the spacecraft&apos;s rotation forward in small time steps: from its spin and the pushes on it, it works out the next spin and the next attitude. Alongside, it makes up noisy sensor readings, as real sensors would give, and works out from them where the spacecraft thinks it points.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="Turn it: wheels, limits and knowledge." lead="A rest-to-rest slew on the reaction wheels. Change the wheels and see the time; let it steer by its own estimate and see the error it cannot remove.">
        <div className="l21-chips" role="radiogroup" aria-label="Slew axis">
          {AXES.map((x) => <button data-analytics-id="l25attitude-dynamics-button-2" data-analytics-event="feature_use" key={x.id} type="button" role="radio" aria-checked={axis === x.id} className="l21-chip" onClick={() => setAxis(x.id)}>{x.short}</button>)}
        </div>
        <div className="l01-controls">
          <Slider label="Slew angle" value={angle} min={15} max={180} step={15} onChange={setAngle} format={(x) => `${x}°`} />
          <Slider label="Wheel momentum limit" value={lgH} min={-2} max={2} step={0.5} onChange={setLgH} format={(x) => `${Number((2 ** x).toPrecision(3))} mN·m·s`} hint={ADCS_ASSUMPTIONS.wheelHMaxNms} />
          <Slider label="Wheel torque limit" value={tau} min={0.05} max={1} step={0.05} onChange={setTau} format={(x) => `${x.toFixed(2)} mN·m`} />
        </div>
        <div className="l21-chips" role="radiogroup" aria-label="What the controller steers by">
          <button data-analytics-id="l25attitude-dynamics-button-3" data-analytics-event="feature_use" type="button" role="radio" aria-checked={!know} className="l21-chip" onClick={() => setKnow(false)}>Perfect knowledge</button>
          <button data-analytics-id="l25attitude-dynamics-button-4" data-analytics-event="feature_use" type="button" role="radio" aria-checked={know} className="l21-chip" onClick={() => setKnow(true)}>Its own estimate</button>
        </div>
        {know && <div className="l21-chips" role="radiogroup" aria-label="Gyro">
          {GRADE_IDS.map((g) => <button data-analytics-id="l25attitude-dynamics-button-5" data-analytics-event="feature_use" key={g} type="button" role="radio" aria-checked={grade === g} className="l21-chip" onClick={() => setGrade(g)}>{GYRO_GRADES[g].short}</button>)}
        </div>}
        <div className="l14-readouts">
          <Readout label="Within 1°" value={s.settle1S ?? -1} unit={s.settle1S === null ? "not settled" : "s"} d={1} tone="data" m="l25-settle" />
          <Readout label="Fastest possible" value={s.fastestS} unit="s" d={1} tone="solar" m="l25-fastest" />
          <Readout label="Peak wheel momentum" value={s.peakHMnms} unit="mN·m·s" d={2} tone="warning" m="l25-peakh" />
          <Readout label="Error at the end" value={s.finalErrDeg} unit="°" d={3} tone="fault" m="l25-final" />
        </div>
        <p className="ct-body">{angle}° about {axis.toUpperCase()} (I = {fmtI(Iax)} kg·m²){sPending ? " · updating…" : ""}: within 1° after {s.settle1S ? `${s.settle1S.toFixed(1)} s` : "more than the run"}, against {s.fastestS.toFixed(1)} s for the fastest these limits allow (accelerate at {tau} mN·m, coast at 80 % of {slew.hMaxMnms} mN·m·s, brake); the controller&apos;s exponential approach costs the difference. {s.peakHMnms > 0.78 * slew.hMaxMnms ? `The wheel reaches ${(s.peakHMnms / slew.hMaxMnms * 100).toFixed(0)} % of its limit: the momentum limit sets the speed. ` : `The wheel uses ${(s.peakHMnms / slew.hMaxMnms * 100).toFixed(0)} % of its limit: the torque, not the momentum, sets the speed. `}{know ? `Steering by its own estimate, it ends ${s.finalErrDeg.toFixed(2)}° from the target: the controller makes its belief right, and the belief is ${s.knowErrDeg ? s.knowErrDeg.at(-1)!.toFixed(2) : "…"}° wrong.` : `With perfect knowledge it ends ${s.finalErrDeg.toFixed(3)}° off.`}</p>
        <details className="ctk-chart-table">
          <summary data-analytics-id="l25attitude-dynamics-summary-1" data-analytics-event="feature_open">Wheel size against time, as a table</summary>
          <div className="ct-table-wrap">
            <table className="ct-table l24-trade">
              <caption className="ct-sr">Time to within 1° and the fastest possible slew for each wheel size</caption>
              <thead><tr><th scope="col">Wheel limit</th><th scope="col">Within 1°</th><th scope="col">Fastest possible</th><th scope="col">Peak momentum</th></tr></thead>
              <tbody>{(trade ?? []).map((t) => <tr key={t.hMaxMnms}><td className="num">{t.hMaxMnms} mN·m·s</td><td className="num">{t.settle1S === null ? "not settled" : `${t.settle1S.toFixed(1)} s`}</td><td className="num">{t.fastestS.toFixed(1)} s</td><td className="num">{t.peakHMnms.toFixed(2)} mN·m·s</td></tr>)}</tbody>
            </table>
          </div>
        </details>
        <p className="ct-small">Try: 180° about Z (the long axis turns fastest: least inertia); 0.25 mN·m·s wheels (slow, momentum-bound); its own estimate with the uncalibrated gyro (the slew lands where it believes the target is). Gains: ωₙ = {POINT_WN} rad/s, ζ = {POINT_ZETA}; control every 0.5 s.</p>
        <div className="ct-grid-2">
          <Launch href="/research/structure-hardware-bom" title="Study 7: mass, centre of mass, inertia" kind="lesson">The bottom-up inertia this study turns, and the slew it asked about.</Launch>
          <Launch href="/research/frames-and-propagation" title="Study 11: reference frames" kind="lesson">The inertial and Earth-fixed frames the field and the attitude live in.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the rotation." lead="Three checks on the run you set; eight more run when this stage is on screen.">
        <div ref={valRef} className="l14-checks">
          {liveChecks.map((x) => <div key={x.name} className={`ctk-check l14-check ${x.pass ? "pass" : "fail"}`}><span className={`ct-chip ${x.pass ? "nominal" : "fault"}`}><i />{x.pass ? "Pass" : "Fail"}</span><span><b>{x.name}</b><small>{x.detail}</small></span><span /></div>)}
          {heavy ? heavy.map((x) => <div key={x.name} className={`ctk-check l14-check ${x.pass ? "pass" : "fail"}`}><span className={`ct-chip ${x.pass ? "nominal" : "fault"}`}><i />{x.pass ? "Pass" : "Fail"}</span><span><b>{x.name}</b><small>{x.detail}</small></span><span /></div>)
            : <div className="ctk-check l14-check"><span className="ct-chip data"><i />Running</span><span><b>Closed forms, convergence and the field</b><small>the middle-axis growth, nutation, libration, step halving, the wheels, TRIAD and the dipole</small></span><span /></div>}
        </div>
        <Note kind="limitation">A rigid body: no flexible panels, antennas or sloshing, so no energy loss (a real spacecraft spinning about its long axis slowly goes flat: Research). Earth&apos;s field is IGRF&apos;s dipole only (the full model differs by tens of per cent in places) and the truth and the estimator use the same model, so field-model error is absent from the knowledge error. No Earth albedo on the sun sensors (it can bias them by several degrees), no aerodynamic or solar-pressure torque, no magnetometer pollution by the torquers (they are assumed off while it samples). The wheels are ideal momentum stores with a torque and a momentum limit: no friction, no speed-dependent torque, no jitter. Sensor noise and biases are assumed values ({ADCS_ASSUMPTIONS.gyroBiasRadS}). The gyro&apos;s bias is not estimated (Study 29).</Note>
      </Stage>

      <Stage id="research" title="Beyond a rigid body with perfect models." lead="Open questions.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Estimate the gyro&apos;s bias</h3><p>A Kalman filter that carries the bias as a state learns it in sunlight and subtracts it in eclipse. How much of the {deg(k1.eclipseEndDeg)} at the end of eclipse would it remove?</p><span className="ct-chip data">Study 29 (state estimation)</span></li>
          <li><h3 className="ct-h3">Explorer 1&apos;s study</h3><p>Explorer 1 was spun about its long axis, the least; its flexible antennas lost energy, and within hours it was tumbling about its greatest. Add a damper to the rigid body: how long would CT-REF-3U&apos;s long-axis spin last?</p><span className="ct-chip warning">Model change (energy dissipation)</span></li>
          <li><h3 className="ct-h3">Earth&apos;s albedo on the sun sensors</h3><p>Sunlight reflected by Earth reaches the coarse sun sensors too. Model it from the albedo of Studies 22 and 23 and find how far it pulls the TRIAD fix, and where in the orbit.</p><span className="ct-chip warning">Model change (albedo on sensors)</span></li>
          <li><h3 className="ct-h3">The real field and the real magnetometer</h3><p>IGRF to degree 13 differs from the dipole; a magnetometer in a spacecraft sees its harness too. Calibrate both from flight data: which matters more for B-dot, and which for TRIAD?</p><span className="ct-chip warning">Data needed (magnetometer telemetry)</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
