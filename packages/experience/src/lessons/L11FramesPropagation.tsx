"use client";
// Study 11 · Orbital Mechanics · "Coordinate systems, reference frames and numerical propagation"
//
// One spacecraft, many coordinates: the engine's ECI state, Earth turning under it (Earth Rotation
// Angle, IERS 2010), ECEF and WGS 84 geodetic coordinates, the ground track, the orbital RSW frame and
// the body frame from the engine's attitude; then numerical propagation, where four integrators fly
// the same orbit and show order of accuracy, cost and energy drift. Models: packages/core/src/frames.ts,
// integrators.ts, the engine's circular orbit (orbit.circular.l1) and Sun (environment.sun.l1).
import { useEffect, useMemo, useRef, useState } from "react";
import { applyOverrides, circularOrbit, julianDate, MU_EARTH, quaternionAt, R_EARTH, scenarioParameters, sunPosition, type AttitudeMode, type SimulationResult, type Vec3 } from "@cubetwin/core";
import { OrbitLab, type EarthTextures, type LabPath, type LabPoint, type LabTriad } from "@cubetwin/three";
import { bodyAxes, earthRotationAngle, ecefToEci, eciToEcef, ecefToGeodetic, geodeticToEcef, groundTrack, OMEGA_EARTH, rswAxes, STELLAR_DAY_S } from "../../../core/src/frames";
import { integrate, INTEGRATORS, type Integrator } from "../../../core/src/integrators";
import { advance, elementsToState, keplerPeriod } from "../../../core/src/kepler";
import { SIDEREAL_DAY_S } from "../../../core/src/coverage";
import excerpts from "../generated/excerpts.json";
import { runSimulation } from "../useSimulation";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { ClockTimeline, useClockTime, useInView, usePlaybackClock, type Clock } from "../learn/lab";
import { ATTITUDE_LABEL } from "./shared";
import type { LessonModuleProps } from "../learn/loaders";
import GroundTrackMap, { type TrackPoint } from "./l11/GroundTrackMap";

const D = Math.PI / 180;
const NOMINAL = scenarioParameters("nominal");
const JD0 = julianDate(NOMINAL.epochUtc);
const ORBIT_EL = { altitudeM: NOMINAL.orbit.altitude, inclinationDeg: NOMINAL.orbit.inclination, raanDeg: NOMINAL.orbit.raan, argumentOfLatitudeDeg: NOMINAL.orbit.argumentOfLatitudeAtEpoch };
const A = R_EARTH + NOMINAL.orbit.altitude;
const T = keplerPeriod(A);
const WEST_STEP_DEG = (OMEGA_EARTH * T) / D;
// Camera on the day side: towards the Sun at the epoch, raised above the orbit plane.
const SUN0 = sunPosition(JD0).direction;
const VIEW_DIR: Vec3 = [SUN0[0] * 1.1 + 0.15, SUN0[1] * 1.1 - 0.75, SUN0[2] * 1.1 + 0.55];
type Frame = "eci" | "ecef" | "rsw" | "body";
const FRAME_LABEL: Record<Frame, string> = { eci: "Inertial (ECI)", ecef: "Earth-fixed (ECEF)", rsw: "Orbit (RSW)", body: "Body" };
const utc = (t: number) => new Date(Date.parse(NOMINAL.epochUtc) + t * 1000).toISOString().slice(11, 19);
const fmtKm = (v: Vec3) => v.map((x) => (x / 1000).toFixed(0)).join(", ");

/** Everything at time t, from the engine's state. */
function at(run: SimulationResult | null, t: number) {
  const s = circularOrbit(ORBIT_EL, t);
  const theta = earthRotationAngle(JD0 + t / 86400);
  const ecef = eciToEcef(s.r, s.v, theta);
  const geo = ecefToGeodetic(ecef.r);
  const sun = sunPosition(JD0 + t / 86400).direction;
  const q = run ? quaternionAt(run, t) : [0, 0, 0, 1];
  return { s, theta, ecef, geo, sun, q, rsw: rswAxes(s.r, s.v), body: bodyAxes(q) };
}

function Lab3D({ run, track, clock, frames, earth, reduced, label, integ }: { run: SimulationResult | null; track: TrackPoint[]; clock: Clock; frames: Set<Frame>; earth: EarthTextures | null; reduced: boolean; label: string; integ?: { truth: Vec3[]; num: Vec3[]; color: string } | null }) {
  const t = useClockTime(clock);
  const x = at(run, t);
  const orbit = useMemo(() => Array.from({ length: 181 }, (_, k) => circularOrbit(ORBIT_EL, t - T / 2 + (k / 180) * T).r), [Math.floor(t / 60)]); // eslint-disable-line react-hooks/exhaustive-deps
  // the past orbit's ground track, drawn on the rotating Earth (ECEF → ECI at the current θ)
  const trackEci = track.filter((p) => p.t <= t && p.t >= t - T).map((p) => ecefToEci(geodeticToEcef({ latDeg: p.latDeg, lonDeg: p.lonDeg, altM: 25e3 }), null, x.theta).r);
  const len = R_EARTH * 0.55;
  const triads: LabTriad[] = [];
  if (frames.has("eci")) triads.push({ id: "eci", origin: [0, 0, 0], axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], length: R_EARTH * 1.7, labels: ["X γ (equinox)", "Y", "Z north"], colors: ["#ff8a8a", "#8ae0b8", "#9cc8ff"] });
  if (frames.has("ecef")) { const c = Math.cos(x.theta), sn = Math.sin(x.theta); triads.push({ id: "ecef", origin: [0, 0, 0], axes: [[c, sn, 0], [-sn, c, 0], [0, 0, 1]], length: R_EARTH * 1.35, labels: ["x Greenwich", "y 90° E", ""], colors: ["#ffd166", "#ffb27a", "#ffd166"] }); }
  if (frames.has("rsw")) triads.push({ id: "rsw", origin: x.s.r, axes: x.rsw, length: len, labels: ["R radial", "S along-track", "W cross-track"], colors: ["#ff6b6b", "#45e0a8", "#7cc8ff"] });
  if (frames.has("body")) triads.push({ id: "body", origin: x.s.r, axes: x.body, length: len * 0.8, labels: ["+X", "+Y", "+Z"], colors: ["#ff9f9f", "#9ff0c8", "#a8d4ff"] });
  const paths: LabPath[] = integ ? [{ id: "truth", points: integ.truth, color: "#7cc8ff", width: 2.4 }, { id: "num", points: integ.num, color: integ.color, width: 2.2 }] : [{ id: "orbit", points: orbit, color: "#7cc8ff", width: 2.6, opacity: 0.85 }];
  if (!integ && trackEci.length > 1) paths.push({ id: "track", points: trackEci, color: "#ffd166", width: 2 });
  const points: LabPoint[] = integ ? [] : [{ id: "ssp", position: ecefToEci(geodeticToEcef({ latDeg: x.geo.latDeg, lonDeg: x.geo.lonDeg, altM: 25e3 }), null, x.theta).r, color: "#ffd166", size: 0.1 }];
  const fit = integ ? Math.min(R_EARTH * 6, Math.max(A, ...integ.num.map((p) => Math.hypot(...p)))) : A * 1.15;
  return (
    <OrbitLab label={label} className="ct-stage-fill" earth={earth} earthRotation={x.theta} sunDir={x.sun} paths={paths} points={points} triads={triads}
      spacecraft={integ ? null : { position: x.s.r, quaternion: x.q }} view={{ dir: VIEW_DIR, fit }} reducedMotion={reduced} />
  );
}

function FrameTable({ run, clock }: { run: SimulationResult | null; clock: Clock }) {
  const t = useClockTime(clock);
  const x = at(run, t);
  const sunB: Vec3 = [x.body[0][0] * x.sun[0] + x.body[0][1] * x.sun[1] + x.body[0][2] * x.sun[2], x.body[1][0] * x.sun[0] + x.body[1][1] * x.sun[1] + x.body[1][2] * x.sun[2], x.body[2][0] * x.sun[0] + x.body[2][1] * x.sun[1] + x.body[2][2] * x.sun[2]];
  return (
    <dl className="l11-frames" aria-live="off">
      <div><dt>UTC</dt><dd>{utc(t)} <small>θ {(x.theta / D).toFixed(2)}°</small></dd></div>
      <div><dt>ECI, km</dt><dd>{fmtKm(x.s.r)}</dd></div>
      <div><dt>ECEF, km</dt><dd>{fmtKm(x.ecef.r)}</dd></div>
      <div><dt>Geodetic</dt><dd>{x.geo.latDeg.toFixed(2)}°, {x.geo.lonDeg.toFixed(2)}°, {(x.geo.altM / 1000).toFixed(1)} km</dd></div>
      <div><dt>Sun in body</dt><dd>{sunB.map((v) => v.toFixed(2)).join(", ")}</dd></div>
    </dl>
  );
}

function FrameChips({ frames, toggle }: { frames: Set<Frame>; toggle: (f: Frame) => void }) {
  return (
    <div className="l11-chips" role="group" aria-label="Frames shown">
      {(Object.keys(FRAME_LABEL) as Frame[]).map((f) => <button data-analytics-id="l11frames-propagation-button-1" data-analytics-event="feature_use" key={f} type="button" aria-pressed={frames.has(f)} className={frames.has(f) ? "on" : undefined} onClick={() => toggle(f)}>{FRAME_LABEL[f]}</button>)}
    </div>
  );
}

function MapClock({ track, clock, day }: { track: TrackPoint[]; clock: Clock; day?: string | null }) {
  const t = useClockTime(clock);
  return <GroundTrackMap track={track} nowT={t} dayImage={day} westStepDeg={WEST_STEP_DEG} />;
}

export default function L11FramesPropagation({ info, earth, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [att, setAtt] = useState<AttitudeMode>("nadir");
  const [run, setRun] = useState<SimulationResult | null>(null);
  useEffect(() => { let a = true; runSimulation(applyOverrides(NOMINAL, { operations: { attitude: att } }), 2).then((r) => { if (a) setRun(r); }); return () => { a = false; }; }, [att]);
  const track: TrackPoint[] = useMemo(() => {
    if (!run) return [];
    const ss = run.samples.filter((_, i) => i % 3 === 0);
    const g = groundTrack(JD0, ss.map((s) => ({ t: s.t, r: s.r as Vec3 })));
    return g.map((p, i) => ({ t: ss[i]!.t, latDeg: p.latDeg, lonDeg: p.lonDeg, shadow: ss[i]!.shadow }));
  }, [run]);
  const pb = usePlaybackClock(86400, { speed: 300, autoplay: !reduced });
  const [frames, setFrames] = useState<Set<Frame>>(new Set(["eci", "rsw"]));
  const toggle = (f: Frame) => setFrames((s) => { const n = new Set(s); if (n.has(f)) n.delete(f); else n.add(f); return n; });
  const heroFrames = useMemo(() => new Set<Frame>(["eci", "ecef"]), []);

  /* experiment: four integrators on CT-REF-3U's orbit */
  const [method, setMethod] = useState<Integrator>("euler");
  const [h, setH] = useState(30);
  const [orbits, setOrbits] = useState(10);
  const s0 = useMemo(() => elementsToState({ a: A, e: 0, i: NOMINAL.orbit.inclination * D, raan: NOMINAL.orbit.raan * D, argp: 0, nu: 0 }), []);
  const runs = useMemo(() => INTEGRATORS.map((m) => ({ m, r: integrate(m.id, s0, orbits * T, h, 500) })), [s0, orbits, h]);
  const truthEnd = elementsToState(advance({ a: A, e: 0, i: NOMINAL.orbit.inclination * D, raan: NOMINAL.orbit.raan * D, argp: 0, nu: 0 }, orbits * T)).r;
  const sel = runs.find((x) => x.m.id === method)!;
  const posErr = (r: typeof sel.r) => { const e = r.states.at(-1)!.r; return Math.hypot(e[0] - truthEnd[0], e[1] - truthEnd[1], e[2] - truthEnd[2]); };
  const integPaths = useMemo(() => ({ truth: Array.from({ length: 181 }, (_, k) => circularOrbit(ORBIT_EL, (k / 180) * T).r), num: sel.r.states.map((s) => s.r), color: "#ff8a3d" }), [sel]);

  /* validation, live */
  const checks = useMemo(() => {
    const tt = 12345;
    const x = at(null, tt), back = ecefToEci(x.ecef.r, x.ecef.v, x.theta);
    const rt = Math.hypot(back.r[0] - x.s.r[0], back.r[1] - x.s.r[1], back.r[2] - x.s.r[2]);
    const g2 = ecefToGeodetic(geodeticToEcef(x.geo));
    const geoErr = Math.abs(g2.altM - x.geo.altM) + Math.abs(g2.latDeg - x.geo.latDeg) * 111e3;
    const turn = Math.abs(Math.sin(earthRotationAngle(JD0 + STELLAR_DAY_S / 86400) - earthRotationAngle(JD0)));
    const aGeo = Math.cbrt(MU_EARTH * (SIDEREAL_DAY_S / (2 * Math.PI)) ** 2);
    const geo = elementsToState({ a: aGeo, e: 0, i: 0, raan: 0, argp: 0, nu: 1 });
    const vGeo = Math.hypot(...(eciToEcef(geo.r, geo.v, 0.4).v as Vec3));
    const rk = runs.find((x) => x.m.id === "rk4")!;
    return [
      { name: "ECI → ECEF → ECI round trip (position and velocity)", pass: rt < 1e-6, detail: `|Δr| = ${rt.toExponential(1)} m` },
      { name: "Geodetic ↔ ECEF round trip on WGS 84", pass: geoErr < 1e-3, detail: `error ${geoErr.toExponential(1)} m at ${x.geo.latDeg.toFixed(1)}°` },
      { name: "The Earth Rotation Angle turns once per stellar day", pass: turn < 5e-9, detail: `residual ${turn.toExponential(1)} rad after ${STELLAR_DAY_S.toFixed(4)} s (the sidereal day is ${((STELLAR_DAY_S - SIDEREAL_DAY_S) * 1000).toFixed(1)} ms shorter)` },
      { name: "A geostationary orbit stands still in ECEF", pass: vGeo < 0.5, detail: `|v_ECEF| = ${vGeo.toFixed(3)} m/s (rounded published ω⊕ and day)` },
      { name: "RK4 reproduces the circular orbit", pass: posErr(rk.r) < (h <= 30 ? 50 : 1e4), detail: `|Δr| = ${posErr(rk.r).toExponential(2)} m after ${orbits} orbits at ${h} s` },
    ];
  }, [runs, h, orbits]); // eslint-disable-line react-hooks/exhaustive-deps

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");

  const questions: Question[] = useMemo(() => [
    { id: "west", prompt: "Why does each orbit's ground track cross the equator further west than the previous one?", options: ["The orbit plane turns west", "Earth turns east underneath the orbit during one lap", "Drag slows the spacecraft", "The map projection distorts it"], answer: 1,
      explain: <>In one {(T / 60).toFixed(1)}-minute lap Earth turns ω⊕T = {WEST_STEP_DEG.toFixed(1)}°, so the next crossing is that far west. The orbit plane itself is fixed in this model (J2 turns it slowly, Study 12).</> },
    { id: "geo", prompt: "A geostationary satellite moves at 3.07 km/s in ECI. How fast does it move in ECEF?", options: ["3.07 km/s", "About 0", "0.46 km/s", "11 km/s"], answer: 1,
      explain: <>ECEF turns with Earth; subtracting ω⊕ × r cancels the orbital velocity exactly when the period equals Earth's rotation. The check in Validate gives below 0.5 m/s.</> },
    { id: "nadir", prompt: "Which frame makes nadir pointing a constant attitude?", options: ["ECI", "ECEF", "The orbital frame RSW (LVLH)", "None"], answer: 2,
      explain: <>RSW turns once per orbit with the spacecraft: −R always points at Earth's centre, so a nadir-pointing spacecraft is fixed in it while it rotates continuously in ECI.</> },
    { id: "euler", prompt: "Explicit Euler flies the orbit for many laps with a 30 s step. What happens?", options: ["Nothing: any integrator works", "Energy grows steadily and the orbit spirals outward", "The orbit shrinks to a point", "It becomes exactly periodic"], answer: 1,
      explain: <>Euler is first order and not symplectic: its energy error accumulates every step. In the experiment at {h} s it reaches {(sel.m.id === "euler" ? sel.r.energyError.at(-1)! : runs[0]!.r.energyError.at(-1)!).toExponential(1)} relative after {orbits} orbits; Verlet's stays bounded.</> },
  ], [h, orbits, sel, runs]);

  return (
    <LessonShell
      info={info}
      duration="45–55 min"
      summary="The engine computes the spacecraft's position in an inertial frame that does not turn with Earth. A ground station needs it in Earth-fixed coordinates, a map needs latitude and longitude, the attitude controller needs the orbital frame, and the sun sensor needs the body frame. Same spacecraft, different numbers."
      objectives={[
        "Name the inertial, Earth-fixed, geodetic, orbital (RSW/LVLH) and body frames and say what each is for.",
        "Rotate a state from ECI to ECEF with the Earth Rotation Angle, including the velocity term ω⊕ × r.",
        "Convert ECEF to geodetic latitude, longitude and height on the WGS 84 ellipsoid, and draw a ground track.",
        "Explain why the ground track steps west each orbit, and why a geostationary satellite stands still in ECEF.",
        "Compare numerical integrators by order of accuracy, cost and long-term energy behaviour.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="Earth and orbit with frames" className="l01-hero-fs">
            {webgl && heroVisible ? <Lab3D run={run} track={track} clock={pb.clock} frames={heroFrames} earth={earth} reduced={reduced} label="CT-REF-3U's orbit with Earth turning underneath, the inertial axes and Earth-fixed axes." /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={<div className="l01-hero-panel ct-glass"><p className="ct-panel-title"><Icon.Orbit /> One position, many frames</p><FrameTable run={run} clock={pb.clock} /><p className="l01-def">Live from the engine's state. Earth turns {(OMEGA_EARTH / D * 3600).toFixed(2)}° per hour under the inertial axes.</p></div>}
      visual={(active) => {
        if (active === "derive" || active === "implement") {
          return <div className="l01-visual"><FullscreenFrame label="ground track map" className="l01-fs"><div className="l11-map-wrap"><MapClock track={track} clock={pb.clock} day={earth?.day} /></div><div className="l10-dock"><ClockTimeline pb={pb} reducedMotion={reduced} step={300} /></div></FullscreenFrame></div>;
        }
        const exp = active === "experiment";
        return (
          <div className="l01-visual">
            <FullscreenFrame label={exp ? "integrator comparison" : "frames laboratory"} className="l01-fs">
              {webgl ? <Lab3D run={run} track={track} clock={pb.clock} frames={frames} earth={earth} reduced={reduced} integ={exp ? integPaths : null} label={exp ? `${INTEGRATORS.find((m) => m.id === method)!.label} with ${h} s steps for ${orbits} orbits (orange) against the exact orbit (blue).` : "CT-REF-3U with the chosen reference frames."} />
                : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the frame table and the ground-track map carry the same information.</p></div>}
              {!exp && <FrameChips frames={frames} toggle={toggle} />}
              {exp && <div className="l10-hud"><span className="ct-chip solar">{INTEGRATORS.find((m) => m.id === method)!.label} · {h} s</span><span className="ct-chip data">blue: exact</span></div>}
              {!exp && <div className="l10-dock"><ClockTimeline pb={pb} reducedMotion={reduced} step={300} /></div>}
            </FullscreenFrame>
          </div>
        );
      }}
      models={["orbit.circular.l1", "environment.sun.l1", "attitude.kinematic.l1"]}
      references={["WGS 84"]}
      extraReferences={[
        { key: "iers2010", citation: "G. Petit and B. Luzum (eds.), IERS Conventions (2010), IERS Technical Note No. 36, 2010.", supports: "Earth Rotation Angle, eq. 5.15; the terrestrial–celestial transformation and what this study neglects.", status: "Not yet verified", url: "https://www.iers.org/IERS/EN/Publications/TechnicalNotes/tn36.html" },
        { key: "vallado", citation: "D. A. Vallado, Fundamentals of Astrodynamics and Applications, 4th ed., Microcosm Press, 2013.", supports: "Coordinate frames, RSW, geodetic conversion and numerical propagation.", status: "Not yet verified" },
        { key: "hairer", citation: "E. Hairer, C. Lubich and G. Wanner, Geometric Numerical Integration, 2nd ed., Springer, 2006.", supports: "Symplectic integrators and their bounded long-time energy error.", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="Where is it, exactly?" lead="The spacecraft above is at one point in space. Look at the panel: five different sets of numbers, all correct.">
        <p className="ct-body">Inertial coordinates do not care that Earth turns; Earth-fixed ones do; latitude and longitude follow the ellipsoid; the orbital frame rides with the spacecraft; the body frame turns with it. Every subsystem speaks a different one, and every conversion is a place where a sign or a second of time can go wrong.</p>
        <Note kind="insight" title="A famous lesson">Mixing up frames or units is a classic failure mode in spacecraft software. This study's validation checks each conversion both ways.</Note>
      </Stage>

      <Stage id="observe" title="Turn the frames on and off." lead="Use the chips on the view. Play the timeline: Earth turns under the inertial axes; the orbital frame turns once per orbit; the body frame follows the attitude.">
        <label className="ct-field"><span className="ct-field-head">Attitude (for the body frame)</span>
          <select data-analytics-id="l11frames-propagation-select-1" data-analytics-event="parameter_change" className="ct-select" value={att} onChange={(e) => setAtt(e.target.value as AttitudeMode)}>{(["nadir", "sun-face", "inertial"] as AttitudeMode[]).map((a) => <option key={a} value={a}>{ATTITUDE_LABEL[a]}</option>)}</select>
        </label>
        <FrameTable run={run} clock={pb.clock} />
        <p className="ct-small">Nadir pointing: the body axes stay fixed in RSW and turn in ECI. Inertial: the body axes stay fixed in ECI. The yellow line on Earth is the last orbit's ground track.</p>
      </Stage>

      <Stage id="understand" title="Five frames, five jobs." lead="Each frame answers a different question.">
        <Ideas items={[
          { key: "eci", title: "Inertial (ECI)", body: <p>Origin at Earth's centre, Z along the spin axis, X towards the vernal equinox γ. Newton's laws hold without fictitious forces, so orbits are propagated here. The engine's L1 frame is of this kind; the precise realisation (GCRF, J2000) adds precession and nutation, which this study leaves out.</p> },
          { key: "ecef", title: "Earth-fixed (ECEF)", body: <p>Turns with Earth: X through Greenwich on the equator, Z north. Ground stations, maps and GNSS positions live here. The angle between ECI and ECEF is the Earth Rotation Angle θ, growing 360.9856° per day.</p> },
          { key: "geo", title: "Geodetic (WGS 84)", body: <p>Latitude, longitude and height above an ellipsoid flattened by 1/298.257: the equatorial radius is 21.4 km larger than the polar one. Geodetic latitude is the angle of the ellipsoid's normal, not of the line to Earth's centre.</p> },
          { key: "rsw", title: "Orbital (RSW / LVLH)", body: <p>R radial (up), S along-track, W cross-track (along the angular momentum). It turns once per orbit. Relative motion, nadir pointing and orbit manoeuvres are simplest here.</p> },
          { key: "body", title: "Body", body: <p>Fixed to the structure: +Z along the 3U long axis on CT-REF-3U. Sensors and actuators are mounted in it; the attitude quaternion rotates body vectors into ECI (Study 25).</p> },
          { key: "time", title: "Time is a frame too", body: <p>UTC (civil, with leap seconds), UT1 (Earth's actual rotation, within 0.9 s of UTC), TAI and TT (uniform). One second of time error moves a point on the equator by 465 m in ECEF. Each orbit, Earth turns {WEST_STEP_DEG.toFixed(1)}° under the spacecraft, hence the westward ground-track steps.</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="Rotations, a velocity term and an ellipsoid." lead="The map on the left is the engine's 24-hour ground track, computed with these equations.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "\\theta = 2\\pi\\,(0.7790572732640 + 1.00273781191135448\\,D_U),\\quad D_U = JD_{UT1} - 2451545.0", say: <>Earth Rotation Angle (IERS 2010, eq. 5.15). UT1 is taken equal to UTC (error ≤ 0.9 s, ≤ 0.42 km on the equator).</> },
            { tex: "\\mathbf r_{EF} = R_3(\\theta)\\,\\mathbf r_{I},\\qquad R_3(\\theta) = \\begin{pmatrix}\\cos\\theta & \\sin\\theta & 0\\\\ -\\sin\\theta & \\cos\\theta & 0\\\\ 0&0&1\\end{pmatrix}", say: <>A rotation about the spin axis. Precession, nutation and polar motion are neglected (≈ 0.38° of precession since J2000 by 2026).</> },
            { tex: "\\mathbf v_{EF} = R_3(\\theta)\\,\\mathbf v_{I} - \\boldsymbol\\omega_\\oplus \\times \\mathbf r_{EF}", say: <>Velocity in a rotating frame loses the frame's own motion. For a geostationary orbit the two terms cancel.</> },
            { tex: "\\tan\\varphi = \\frac{z}{p\\,(1 - e^2 N/(N+h))},\\quad N = \\frac{a}{\\sqrt{1-e^2\\sin^2\\varphi}},\\quad h = \\frac{p}{\\cos\\varphi} - N", say: <>Geodetic latitude φ and height h on the ellipsoid, solved by fixed-point iteration (a few steps to 10⁻¹⁴ rad).</> },
            { tex: "\\hat R = \\frac{\\mathbf r}{r},\\quad \\hat W = \\frac{\\mathbf r\\times\\mathbf v}{|\\mathbf r\\times\\mathbf v|},\\quad \\hat S = \\hat W \\times \\hat R", say: <>The orbital frame from the state; for a circular orbit Ŝ is along the velocity.</> },
          ]} />
          <VarTable caption="Constants" rows={[
            { sym: "a", meaning: "WGS 84 semi-major axis", unit: "m", value: "6 378 137", source: "WGS 84" },
            { sym: "1/f", meaning: "inverse flattening", unit: "–", value: "298.257 223 563", source: "WGS 84" },
            { sym: "\\omega_\\oplus", meaning: "Earth rotation rate", unit: "rad/s", value: "7.292 115 × 10⁻⁵", source: "WGS 84" },
            { sym: "T_\\star", meaning: "stellar day (one turn of θ)", unit: "s", value: STELLAR_DAY_S.toFixed(4), source: "86 400 / 1.002 737 811 911 354 48" },
          ]} />
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">To go from "where in space" to "where over Earth", turn the coordinates backwards by the angle Earth has turned since a reference moment. Then measure latitude on a slightly squashed Earth.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="The conversions, in code." lead="The Earth Rotation Angle and ECI→ECEF, the geodetic iteration and the four integrators.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.era.ts} extra={[{ label: "Geodetic", lang: "TypeScript", excerpt: excerpts.geodetic.ts }, { label: "Integrators", lang: "TypeScript", excerpt: excerpts.integrators.ts }]} />
          <Note kind="insight" title="Precision of time">A Julian date in a double resolves about 40 µs near 2026; at Earth's surface that is 2 cm, and in the ERA 3 × 10⁻⁹ rad. <span className="ct-mono">frames.test.ts</span> uses that as its tolerance, and splits the day count so the fraction is not lost.</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">A few lines turn Earth by an angle, a short loop finds the latitude on the ellipsoid, and four tiny functions are four ways of stepping an orbit forward in time.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="Four integrators, one orbit." lead="Fly CT-REF-3U's orbit numerically. The view shows the chosen method (orange) against the exact orbit (blue).">
        <div className="ct-seg l11-methods" role="radiogroup" aria-label="Integrator">
          {INTEGRATORS.map((m) => <button data-analytics-id="l11frames-propagation-button-2" data-analytics-event="feature_use" key={m.id} type="button" role="radio" aria-checked={method === m.id} onClick={() => setMethod(m.id)}>{m.label}</button>)}
        </div>
        <div className="l01-controls">
          <label className="ct-field"><span className="ct-field-head">Step<output>{h} s</output></span>
            <select data-analytics-id="l11frames-propagation-select-2" data-analytics-event="parameter_change" className="ct-select" value={h} onChange={(e) => setH(+e.target.value)}>{[5, 10, 30, 60, 120].map((x) => <option key={x} value={x}>{x} s</option>)}</select>
          </label>
          <Slider label="Orbits" value={orbits} min={1} max={20} step={1} onChange={setOrbits} format={(v) => `${v}`} />
        </div>
        <LineChart title="Relative energy error over the run, all four integrators (log₁₀)" xLabel="orbits" yLabel="log₁₀ |ΔE/E|" xUnit="" yUnit="" fluid table xMax={orbits}
          series={runs.map((x, k) => ({ id: x.m.id, label: x.m.label, color: ["#ff5468", "#ffd166", "#45e0a8", "#7cc8ff"][k]!, dash: ["", "4 3", "2 3", ""][k], points: x.r.t.map((tt, i) => ({ x: tt / T, y: Math.log10(Math.max(1e-16, x.r.energyError[i]!)) })).filter((_, i) => i % 2 === 0) }))} />
        <div className="ct-table-wrap">
          <table className="ct-table">
            <caption className="ct-sr">Integrator comparison</caption>
            <thead><tr><th scope="col">Method</th><th scope="col">Order</th><th scope="col">Symplectic</th><th scope="col">Force evaluations</th><th scope="col">Position error at the end</th><th scope="col">Final |ΔE/E|</th></tr></thead>
            <tbody>{runs.map((x) => <tr key={x.m.id} className={x.m.id === method ? "on" : undefined}><td>{x.m.label}</td><td className="num">{x.m.order}</td><td>{x.m.symplectic ? "yes" : "no"}</td><td className="num">{x.r.evaluations.toLocaleString("en-GB")}</td><td className="num">{posErr(x.r) >= 1000 ? `${(posErr(x.r) / 1000).toFixed(1)} km` : `${posErr(x.r).toFixed(3)} m`}</td><td className="num">{x.r.energyError.at(-1)!.toExponential(1)}</td></tr>)}</tbody>
          </table>
        </div>
        <div className="l14-readouts">
          <Readout label="Chosen method's position error" value={posErr(sel.r) / 1000} unit="km" d={3} tone={posErr(sel.r) < 1000 ? "nominal" : "fault"} m="l11-poserr" />
          <Readout label="Ground-track step per orbit" value={WEST_STEP_DEG} unit="° west" d={2} tone="data" />
        </div>
        <AtLevel min="research"><Note kind="limitation">Fixed steps only; production propagators use adaptive error control (e.g. Dormand–Prince) and higher-fidelity force models (J2 and beyond, drag, third bodies). The engine's L1 run uses the circular closed form, so none of these integration errors reach the mission results.</Note></AtLevel>
        <div className="ct-grid-2">
          <Launch href="/research/gravity-kepler-orbital-elements" title="Study 10: Kepler and elements" kind="lesson">The exact solution the integrators are compared with.</Launch>
          <Launch href={links.platform} title="See the frames on the platform" kind="platform">The engine's attitude modes in 3D.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Every conversion, both ways." lead="Run live.">
        <div className="l14-checks">{checks.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>
        <Note kind="limitation">Simplified Earth rotation: rotation about the spin axis only, UT1 = UTC, no precession–nutation (≈ 0.38° since J2000), no polar motion (≈ 10 m). Good to about a kilometre for teaching and ground-track plots; not good enough for precise orbit determination or pointing a narrow antenna, which need the full IERS transformation.</Note>
      </Stage>

      <Stage id="research" title="Toward precise frames." lead="Where the simplified transformation ends.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">The full IERS chain</h3><p>Implement GCRS → CIRS → TIRS → ITRS with IAU 2006/2000A precession–nutation and polar motion. How large is the difference from this study's rotation for CT-REF-3U today?</p><span className="ct-chip warning">Needs IERS data</span></li>
          <li><h3 className="ct-h3">Adaptive steps</h3><p>Implement an embedded Runge–Kutta (5(4)) with step control. For a 1 m tolerance, how many force evaluations does one orbit take compared with fixed-step RK4?</p><span className="ct-chip data">integrators.ts</span></li>
          <li><h3 className="ct-h3">Repeat ground tracks</h3><p>Find an altitude where the ground track repeats after a whole number of days. Why do Earth-observation missions want one?</p><span className="ct-chip data">frames.ts + kepler.ts</span></li>
        </ol>
        <div className="ct-grid-2">
          <Launch href="/research/sunlight-eclipse-perturbations" title="Next: sunlight and perturbations" kind="lesson">How long is the night on a low Earth orbit?</Launch>
          <Launch href={links.hardware} title="Body axes on the hardware" kind="hardware">+X, +Y, +Z on CT-REF-3U.</Launch>
        </div>
      </Stage>
    </LessonShell>
  );
}
