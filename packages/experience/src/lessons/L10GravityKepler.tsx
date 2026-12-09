"use client";
// Study 10 · Orbital Mechanics · "Gravity, Keplerian motion and orbital elements"
//
// Why 500 km means about 95 minutes: gravity's inverse square, the circular speed, Kepler's three
// laws and the six classical elements, explored in a 3D orbit laboratory (the elements drawn on
// the orbit, the spacecraft moving by Kepler's equation) and in the orbit's own plane (equal areas
// in equal times, speed by vis-viva). Experiments: a perigee burn and the RK4 step-size study
// against the analytic solution. Model: packages/core/src/kepler.ts (two-body, WGS 84 μ).
import { useMemo, useRef, useState } from "react";
import { julianDate, R_EARTH, scenarioParameters, specificEnergy, sunPosition, propagateTwoBody, type Vec3 } from "@cubetwin/core";
import type { EarthTextures } from "@cubetwin/three";
import { OrbitLab, type LabArc, type LabArrow, type LabPath, type LabPoint } from "@cubetwin/three";
import { advance, apoapsisAfterBurn, apsides, circularVelocity, elementsToState, gravityAcceleration, keplerPeriod, orbitPath, solveKepler, stateToElements, wrap2pi, type Elements } from "../../../core/src/kepler";
import excerpts from "../generated/excerpts.json";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { ClockTimeline, useClockTime, useInView, usePlaybackClock, type Clock } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import OrbitPlane from "./l10/OrbitPlane";

const D = Math.PI / 180;
const NOMINAL = scenarioParameters("nominal");
const SUN = sunPosition(julianDate(NOMINAL.epochUtc)).direction;
const PRESETS = [
  { k: "ISS", h: 420 }, { k: "CT-REF-3U", h: NOMINAL.orbit.altitude / 1000 }, { k: "Starlink", h: 550 }, { k: "GPS", h: 20200 }, { k: "GEO", h: 35786 },
] as const;
const fmtMin = (s: number) => (s >= 7200 ? `${(s / 3600).toFixed(2)} h` : `${(s / 60).toFixed(1)} min`);

function elementsFrom(hpKm: number, haKm: number, iDeg: number, raanDeg: number, argpDeg: number): Elements {
  const rp = R_EARTH + Math.min(hpKm, haKm) * 1000, ra = R_EARTH + Math.max(hpKm, haKm) * 1000;
  return { a: (rp + ra) / 2, e: (ra - rp) / (ra + rp), i: iDeg * D, raan: raanDeg * D, argp: argpDeg * D, nu: 0 };
}

/** The 3D laboratory, re-rendered by the clock only. */
function Lab3D({ el, clock, burn, reduced, label, earth, showElements = true }: { el: Elements; clock: Clock; burn?: Elements | null; reduced: boolean; label: string; earth: EarthTextures | null; showElements?: boolean }) {
  const t = useClockTime(clock);
  const now = advance(el, t);
  const s = elementsToState(now);
  const path = useMemo(() => orbitPath(el, 256), [el]);
  const burnPath = useMemo(() => (burn ? orbitPath(burn, 256) : null), [burn]);
  const ap = apsides(el);
  const peri = elementsToState({ ...el, nu: 0 }).r, apo = elementsToState({ ...el, nu: Math.PI }).r;
  const node = elementsToState({ ...el, nu: wrap2pi(-el.argp) }).r;
  const nHat: Vec3 = [Math.cos(el.raan), Math.sin(el.raan), 0];
  const hHat: Vec3 = [Math.sin(el.raan) * Math.sin(el.i), -Math.cos(el.raan) * Math.sin(el.i), Math.cos(el.i)];
  const eqPerp: Vec3 = [-Math.sin(el.raan), Math.cos(el.raan), 0]; // ẑ × n̂, in the equator
  const orbPerp: Vec3 = [hHat[1] * nHat[2] - hHat[2] * nHat[1], hHat[2] * nHat[0] - hHat[0] * nHat[2], hHat[0] * nHat[1] - hHat[1] * nHat[0]]; // ĥ × n̂, in the orbit plane
  const rN = Math.hypot(...node);
  const paths: LabPath[] = [{ id: "orbit", points: path, color: "#7cc8ff", width: 3 }];
  if (burnPath) paths.push({ id: "burn", points: burnPath, color: "#ff8a3d", width: 2.4, dashed: true });
  if (showElements) paths.push({ id: "nodes", points: [node, [-node[0], -node[1], 0]], color: "#8a919c", width: 1.4, dashed: true });
  const points: LabPoint[] = showElements && el.e > 0.005 ? [
    { id: "peri", position: peri, color: "#ffd166", size: 0.14, label: `perigee ${((ap.rpM - R_EARTH) / 1000).toFixed(0)} km` },
    { id: "apo", position: apo, color: "#c9cdd4", size: 0.14, label: `apogee ${((ap.raM - R_EARTH) / 1000).toFixed(0)} km` },
  ] : [];
  if (showElements) points.push({ id: "node", position: node, color: "#45e0a8", size: 0.12, label: "ascending node" });
  points.push({ id: "sc", position: s.r, color: "#ffffff", size: 0.16 });
  const arrows: LabArrow[] = [
    { id: "r", origin: [0, 0, 0], dir: s.r, length: Math.hypot(...s.r), color: "#f5f6f8", label: "r", width: 1.6 },
    { id: "v", origin: s.r, dir: s.v, length: Math.hypot(...s.v) * 260, color: "#ff8a3d", label: `v ${(Math.hypot(...s.v) / 1000).toFixed(2)} km/s` },
  ];
  const arcs: LabArc[] = showElements ? [
    { id: "raan", center: [0, 0, 0], from: [1, 0, 0], to: nHat, normal: [0, 0, 1], radius: R_EARTH * 1.32, color: "#45e0a8", label: `Ω ${(el.raan / D).toFixed(0)}°` },
    { id: "inc", center: node, from: eqPerp, to: orbPerp, normal: nHat, radius: rN * 0.22, color: "#d28eff", label: `i ${(el.i / D).toFixed(1)}°` },
    ...(el.e > 0.005 ? [{ id: "argp", center: [0, 0, 0], from: nHat, to: peri, normal: hHat, radius: el.a * 0.55, color: "#ffd166", label: `ω ${(el.argp / D).toFixed(0)}°` } as LabArc] : []),
  ] : [];
  const far = burn ? Math.max(ap.raM, apsides(burn).raM) : ap.raM;
  return (
    <OrbitLab label={label} className="ct-stage-fill" earth={earth} sunDir={SUN} paths={paths} points={points} arrows={arrows} arcs={arcs}
      planes={showElements ? [{ id: "eq", normal: [0, 0, 1], radius: far * 1.25, color: "#7cc8ff", opacity: 0.05 }] : []}
      spacecraft={{ position: s.r }} view={{ dir: [0.9, -1.25, 0.75], fit: Math.max(far, R_EARTH * 1.35) }} reducedMotion={reduced} quality="high" />
  );
}

function Hud({ el, clock }: { el: Elements; clock: Clock }) {
  const t = useClockTime(clock);
  const now = advance(el, t), s = elementsToState(now), r = Math.hypot(...s.r), v = Math.hypot(...s.v);
  return (
    <div className="l10-hud" aria-live="off">
      <span className="ct-chip data">ν {(now.nu / D).toFixed(0)}°</span>
      <span className="ct-chip">altitude {((r - R_EARTH) / 1000).toFixed(0)} km</span>
      <span className="ct-chip solar">v {(v / 1000).toFixed(3)} km/s</span>
    </div>
  );
}

export default function L10GravityKepler({ info, earth, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  /* hero: circular orbits at chosen altitudes */
  const [heroH, setHeroH] = useState(NOMINAL.orbit.altitude / 1000);
  const heroEl = useMemo(() => elementsFrom(heroH, heroH, NOMINAL.orbit.inclination, NOMINAL.orbit.raan, 0), [heroH]);
  const heroT = keplerPeriod(heroEl.a);
  const heroPb = usePlaybackClock(heroT, { speed: 300, autoplay: !reduced });
  /* the journey's orbit */
  const [hp, setHp] = useState(500), [ha, setHa] = useState(8000);
  const [incl, setIncl] = useState(NOMINAL.orbit.inclination), [raan, setRaan] = useState(NOMINAL.orbit.raan), [argp, setArgp] = useState(40);
  const el = useMemo(() => elementsFrom(hp, ha, incl, raan, argp), [hp, ha, incl, raan, argp]);
  const T = keplerPeriod(el.a);
  const ap = apsides(el);
  const pb = usePlaybackClock(T, { speed: 300, autoplay: !reduced });
  /* experiment: perigee burn and step-size study */
  const [dv, setDv] = useState(150);
  const burn = useMemo(() => { const b = apoapsisAfterBurn(el, dv); return b.a > 0 && b.e < 0.97 && Number.isFinite(b.a) ? { ...el, a: b.a, e: b.e, nu: 0 } : null; }, [el, dv]);
  const study = useMemo(() => {
    const s0 = elementsToState({ ...el, nu: 0 }), truth = elementsToState(advance({ ...el, nu: 0 }, T)).r;
    return [5, 10, 20, 40, 80, 160, 320].map((h) => { const r = propagateTwoBody(s0, T, h).r; return { h, err: Math.hypot(r[0] - truth[0], r[1] - truth[1], r[2] - truth[2]) }; });
  }, [el, T]);
  const order = (Math.log10(study[5]!.err) - Math.log10(study[2]!.err)) / (Math.log10(study[5]!.h) - Math.log10(study[2]!.h));
  /* validation, computed live */
  const checks = useMemo(() => {
    let kep = 0;
    for (let k = 0; k < 64; k++) { const M = (k / 64) * 2 * Math.PI; const E = solveKepler(M, el.e).E; kep = Math.max(kep, Math.abs(wrap2pi(E - el.e * Math.sin(E)) - M) % (2 * Math.PI)); }
    const probe = { ...el, nu: 2.1 }, s = elementsToState(probe), back = elementsToState(stateToElements(s));
    const rt = Math.hypot(back.r[0] - s.r[0], back.r[1] - s.r[1], back.r[2] - s.r[2]);
    const energy = Math.abs(specificEnergy(s) - ap.energyJkg) / Math.abs(ap.energyJkg);
    return [
      { name: "Kepler's equation solved to machine precision", pass: kep < 1e-12, detail: `max |E − e sin E − M| = ${kep.toExponential(1)} over 64 points, e = ${el.e.toFixed(3)}` },
      { name: "Elements → state → elements → state round trip", pass: rt < 1e-4, detail: `|Δr| = ${rt.toExponential(1)} m` },
      { name: "Energy from the state equals −μ/2a (vis-viva)", pass: energy < 1e-12, detail: `relative difference ${energy.toExponential(1)}` },
      { name: "RK4 with 10 s steps matches Kepler after one orbit", pass: study[1]!.err < 1, detail: `|Δr| = ${study[1]!.err.toExponential(2)} m after ${fmtMin(T)}` },
      { name: "500 km circular period is 94.6 min", pass: Math.abs(keplerPeriod(R_EARTH + 500e3) / 60 - 94.62) < 0.05, detail: `T = 2π√(a³/μ) = ${(keplerPeriod(R_EARTH + 500e3) / 60).toFixed(2)} min` },
    ];
  }, [el, study, T, ap.energyJkg]);

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const [guess, setGuess] = useState<number | null>(null);
  const guesses = [30, 95, 300, 1440];

  const questions: Question[] = useMemo(() => [
    { id: "period", prompt: "Two orbits have the same semi-major axis; one is circular, the other very elongated. Which takes longer to go round?", options: ["The elongated one", "The circular one", "Neither: the period depends only on a", "It depends on the inclination"], answer: 2,
      explain: <>Kepler's third law: T = 2π√(a³/μ). With a = {(el.a / 1000).toFixed(0)} km the period is {fmtMin(T)} whatever the eccentricity.</> },
    { id: "speed", prompt: "Where on an elliptical orbit is the spacecraft fastest?", options: ["At apogee", "At perigee", "At the nodes", "Everywhere the same"], answer: 1,
      explain: <>Equal areas in equal times (Kepler's second law); vis-viva gives {(ap.vpMs / 1000).toFixed(2)} km/s at perigee and {(ap.vaMs / 1000).toFixed(2)} km/s at apogee for the current orbit.</> },
    { id: "incl", prompt: "What does the inclination i measure?", options: ["The orbit's elongation", "The angle between the orbit plane and Earth's equator", "The direction of perigee", "The spacecraft's attitude"], answer: 1,
      explain: <>i is the angle between the angular-momentum vector h and Earth's spin axis, equal to the tilt of the orbit plane against the equator; CT-REF-3U flies at {NOMINAL.orbit.inclination}°.</> },
    { id: "burn", prompt: "To raise the apogee, where should a short prograde burn happen?", options: ["At apogee", "At perigee", "At the ascending node", "Anywhere: only Δv matters"], answer: 1,
      explain: <>A tangential burn at perigee raises the opposite side of the orbit. In the experiment, {dv} m/s at perigee lifts apogee by {burn ? ((apsides(burn).raM - ap.raM) / 1000).toFixed(0) : "—"} km.</> },
  ], [el, T, ap, dv, burn]);

  return (
    <LessonShell
      info={info}
      duration="45–55 min"
      summary="A spacecraft in orbit is falling all the time; it just moves sideways fast enough to keep missing Earth. Gravity's inverse square law then fixes everything else: the speed, the shape of the path and how long one lap takes."
      objectives={[
        "Explain an orbit as free fall and compute the circular speed and period at any altitude.",
        "State Kepler's three laws and see them in a to-scale orbit.",
        "Read and set the six classical orbital elements a, e, i, Ω, ω, ν, and convert them to position and velocity.",
        "Solve Kepler's equation to place a spacecraft on its orbit at any time.",
        "Use vis-viva to plan a perigee burn, and verify a numerical propagator against the analytic solution.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="orbit at the chosen altitude" className="l01-hero-fs">
            {webgl && heroVisible ? <Lab3D el={heroEl} clock={heroPb.clock} earth={earth} reduced={reduced} label={`A circular orbit at ${heroH} km, to scale.`} showElements={false} /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Orbit /> One lap of Earth</p>
          <div className="ct-seg l10-presets" role="radiogroup" aria-label="Altitude preset">
            {PRESETS.map((p) => <button data-analytics-id="l10gravity-kepler-button-1" data-analytics-event="feature_use" key={p.k} type="button" role="radio" aria-checked={heroH === p.h} onClick={() => setHeroH(p.h)}>{p.k}</button>)}
          </div>
          <Slider label="Altitude" value={heroH} min={200} max={2000} step={10} onChange={setHeroH} format={(v) => `${v.toLocaleString("en-GB")} km`} />
          <div className="l10-hero-readouts">
            <div><span>Period</span><b data-metric="l10-hero-period" data-value={heroT}>{fmtMin(heroT)}</b></div>
            <div><span>Speed</span><b>{(circularVelocity(heroEl.a) / 1000).toFixed(2)} km/s</b></div>
            <div><span>Laps per day</span><b>{(86400 / heroT).toFixed(1)}</b></div>
          </div>
          <p className="l01-def">Earth and the orbit to scale; the spacecraft is enlarged. Played {heroPb.speed}× faster than real time.</p>
        </div>
      }
      visual={(active) => {
        if (active === "understand" || active === "derive" || active === "implement") {
          return <div className="l01-visual"><FullscreenFrame label="orbit plane" className="l01-fs"><div className="l10-plane-wrap"><PlaneClock el={el} clock={pb.clock} /></div><div className="l10-dock"><ClockTimeline pb={pb} reducedMotion={reduced} step={60} /></div></FullscreenFrame></div>;
        }
        return (
          <div className="l01-visual">
            <FullscreenFrame label="orbit laboratory" className="l01-fs">
              {webgl ? <Lab3D el={el} clock={pb.clock} earth={earth} burn={active === "experiment" ? burn : null} reduced={reduced} label={`Orbit with perigee ${hp} km, apogee ${ha} km, inclination ${incl}°.`} />
                : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the orbit-plane view in Understand shows the same orbit to scale.</p></div>}
              <Hud el={el} clock={pb.clock} />
              <div className="l10-dock"><ClockTimeline pb={pb} reducedMotion={reduced} step={60} /></div>
            </FullscreenFrame>
          </div>
        );
      }}
      models={["orbit.circular.l1"]}
      references={["WGS 84"]}
      extraReferences={[
        { key: "vallado", citation: "D. A. Vallado, Fundamentals of Astrodynamics and Applications, 4th ed., Microcosm Press, 2013.", supports: "Classical elements, Kepler's equation, the element/state conversions and their special cases.", status: "Not yet verified" },
        { key: "curtis", citation: "H. D. Curtis, Orbital Mechanics for Engineering Students, 4th ed., Butterworth-Heinemann, 2020.", supports: "Two-body motion, vis-viva, perifocal frame and orbital manoeuvres.", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="How long is one lap?" lead="Earth's circumference is about 40 000 km. A spacecraft 500 km up goes round. Guess the time.">
        <div className="l14-predict" role="radiogroup" aria-label="Your guess">
          {guesses.map((g, i) => <button data-analytics-id="l10gravity-kepler-button-2" data-analytics-event="feature_use" key={g} type="button" role="radio" aria-checked={guess === i} className={guess === i ? "on" : undefined} onClick={() => setGuess(i)}>{g >= 1440 ? "a day" : `${g} min`}</button>)}
        </div>
        {guess !== null && <p className="ct-body l09-reveal" role="status">{guess === 1 ? "Right." : "Not quite."} About {fmtMin(keplerPeriod(R_EARTH + 500e3))}: {((2 * Math.PI * (R_EARTH + 500e3)) / 1000).toFixed(0)} km at {(circularVelocity(R_EARTH + 500e3) / 1000).toFixed(2)} km/s, more than 20 times faster than a rifle bullet. Nothing pushes it: it is falling, and the ground curves away as fast as it falls.</p>}
        <p className="ct-body">Use the presets above: the higher the orbit, the slower the spacecraft and the longer the lap. At 35 786 km one lap takes a sidereal day, so the spacecraft hangs over one longitude.</p>
      </Stage>

      <Stage id="observe" title="Shape the orbit." lead="Six numbers fix an orbit. Change them and watch the 3D laboratory: the orbit, its tilt, its nodes and its perigee.">
        <div className="l01-controls">
          <Slider label="Perigee altitude" value={hp} min={200} max={ha} step={10} onChange={setHp} format={(v) => `${v} km`} />
          <Slider label="Apogee altitude" value={ha} min={Math.max(hp, 200)} max={40000} step={50} onChange={setHa} format={(v) => `${v.toLocaleString("en-GB")} km`} />
          <Slider label="Inclination i" value={incl} min={0} max={180} step={0.5} onChange={setIncl} format={(v) => `${v.toFixed(1)}°`} />
          <Slider label="Right ascension of the ascending node Ω" value={raan} min={0} max={359} step={1} onChange={setRaan} format={(v) => `${v}°`} />
          <Slider label="Argument of perigee ω" value={argp} min={0} max={359} step={1} onChange={setArgp} format={(v) => `${v}°`} />
        </div>
        <div className="l14-readouts">
          <Readout label="Semi-major axis a" value={el.a / 1000} unit="km" d={0} tone="data" />
          <Readout label="Eccentricity e" value={el.e} d={4} tone="data" m="l10-e" />
          <Readout label="Period" value={T / 60} unit="min" d={1} tone="data" m="l10-period" />
          <Readout label="Perigee speed" value={ap.vpMs / 1000} unit="km/s" d={3} tone="solar" />
        </div>
        <p className="ct-small">Retrograde orbits have i &gt; 90°. Sun-synchronous orbits sit just beyond 90° for a reason you will meet in Study 12.</p>
      </Stage>

      <Stage id="understand" title="Falling around Earth." lead="Five ideas, one after another. The view on the left is the orbit in its own plane, to scale.">
        <Ideas items={[
          { key: "gravity", title: "Inverse-square gravity", body: <p>Earth pulls with an acceleration μ/r², μ = GM = 3.986 004 418 × 10¹⁴ m³/s² (WGS 84). At 500 km that is still {gravityAcceleration(R_EARTH + 500e3).toFixed(2)} m/s², 86 % of the surface value. Astronauts float because they and their spacecraft fall together, not because gravity is gone.</p> },
          { key: "cannon", title: "Newton's cannonball", body: <p>Fire a ball faster and faster horizontally: it lands further away, until the ground curves away as fast as it falls. That speed is the circular speed v = √(μ/r): {(circularVelocity(R_EARTH + 500e3) / 1000).toFixed(2)} km/s at 500 km.</p> },
          { key: "k1", title: "Kepler I: ellipses", body: <p>Bound orbits are ellipses with Earth's centre at one focus, not the centre. The left view puts Earth at the focus; perigee is the closest point, apogee the farthest.</p> },
          { key: "k2", title: "Kepler II: equal areas", body: <p>The line from Earth to the spacecraft sweeps equal areas in equal times. The shaded sectors on the left each take {fmtMin(T / 12)}: narrow and long near apogee, short and wide near perigee, so the spacecraft speeds up near Earth.</p> },
          { key: "k3", title: "Kepler III: a sets the period", body: <p>T² = (4π²/μ) a³. Only the semi-major axis matters: a circle and a long ellipse with the same a take exactly the same time.</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="From F = ma to Kepler's equation." lead="Five steps. Each one is used by the engine.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "\\ddot{\\mathbf r} = -\\frac{\\mu}{r^3}\\,\\mathbf r", say: <>Newton's law of gravitation for a spacecraft much lighter than Earth, which is treated as a point mass (two-body problem). Both energy and angular momentum are conserved.</> },
            { tex: "r = \\frac{p}{1 + e\\cos\\nu},\\qquad p = a(1-e^2)", say: <>The solution is a conic in its own plane (the perifocal frame); ν, the true anomaly, is the angle from perigee.</> },
            { tex: "v^2 = \\mu\\left(\\frac{2}{r} - \\frac{1}{a}\\right),\\qquad \\varepsilon = -\\frac{\\mu}{2a}", say: <>Vis-viva: speed depends only on where you are and on a. The specific energy ε is fixed by a.</> },
            { tex: "T = 2\\pi\\sqrt{\\frac{a^3}{\\mu}}", say: <>Kepler's third law; at 500 km, T = {(keplerPeriod(R_EARTH + 500e3) / 60).toFixed(2)} min.</> },
            { tex: "M = n t = E - e\\sin E,\\qquad \\tan\\frac{\\nu}{2} = \\sqrt{\\frac{1+e}{1-e}}\\tan\\frac{E}{2}", say: <>Kepler's equation turns time into position: mean anomaly M grows uniformly at n = 2π/T; the eccentric anomaly E has no closed form and is solved by Newton's method; ν follows.</> },
          ]} />
          <VarTable caption="Constants and the current orbit" rows={[
            { sym: "\\mu", meaning: "Earth's gravitational parameter", unit: "m³/s²", value: "3.986004418 × 10¹⁴", source: "WGS 84 (constants.ts)" },
            { sym: "R_\\oplus", meaning: "equatorial radius", unit: "km", value: (R_EARTH / 1000).toFixed(3), source: "WGS 84" },
            { sym: "a", meaning: "semi-major axis", unit: "km", value: (el.a / 1000).toFixed(1), source: "your sliders" },
            { sym: "e", meaning: "eccentricity", unit: "–", value: el.e.toFixed(4), source: "your sliders" },
            { sym: "T", meaning: "period", unit: "min", value: (T / 60).toFixed(2), source: "kepler.ts" },
          ]} />
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">Gravity weakens with the square of distance. Put that into Newton's laws and the path is always an ellipse with Earth at one end of it; the bigger the ellipse, the longer one lap takes.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="Elements in, position out." lead="The engine's code for Kepler's equation and the element-to-state conversion.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.kepler.ts} extra={[{ label: "Elements → state", lang: "TypeScript", excerpt: excerpts.elements.ts }]} />
          <Note kind="insight" title="Why Newton's method">Kepler's equation is transcendental. Newton's iteration converges quadratically from E₀ = M + e sin M (or π for e &gt; 0.8): typically 3–5 iterations reach 10⁻¹⁵ rad. <span className="ct-mono">kepler.test.ts</span> checks the residual for e up to 0.99, the inverse conversions and the round trip, including circular and equatorial orbits where Ω or ω is undefined.</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">Given the time since perigee, the code finds the angle around the orbit by repeated guessing that halves its error many times over, then turns the angle into a position in space.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="Burn at perigee; then test the integrator." lead="First, a manoeuvre: add speed at perigee and watch the far side of the orbit rise (orange, dashed). Then compare a numerical integrator with Kepler's exact solution.">
        <Slider label="Prograde Δv at perigee" value={dv} min={0} max={1500} step={10} onChange={setDv} format={(v) => `${v} m/s`} />
        <div className="l14-readouts">
          <Readout label="Apogee before" value={(ap.raM - R_EARTH) / 1000} unit="km" d={0} tone="data" />
          <Readout label="Apogee after" value={burn ? (apsides(burn).raM - R_EARTH) / 1000 : NaN} unit="km" d={0} tone="solar" m="l10-burn-apogee" />
          <Readout label="Period after" value={burn ? keplerPeriod(burn.a) / 60 : NaN} unit="min" d={1} tone="data" />
          <Readout label="Raise per m/s" value={burn && dv > 0 ? (apsides(burn).raM - ap.raM) / 1000 / dv : NaN} unit="km/(m/s)" d={2} tone="data" />
        </div>
        {!burn && <p className="ct-small" role="status">This Δv reaches escape or near-escape speed; the model is restricted to closed orbits.</p>}
        <h3 className="ct-h3">How good is a numerical propagator?</h3>
        <p className="ct-body">The engine's RK4 integrator (<span className="ct-mono">propagateTwoBody</span>) flies this orbit for one period with seven step sizes; Kepler's equation gives the exact answer.</p>
        <LineChart title="Position error after one orbit versus step size (log₁₀ scales)" xLabel="log₁₀ step (s)" yLabel="log₁₀ error (m)" xUnit="" yUnit="" fluid table xMin={0.5} xMax={2.6}
          series={[{ id: "err", label: "RK4 error", color: "#7cc8ff", markers: true, points: study.map((s) => ({ x: Math.log10(s.h), y: Math.log10(Math.max(s.err, 1e-9)) })) }]} />
        <div className="l14-readouts">
          <Readout label="Observed order of accuracy" value={order} d={2} tone="nominal" m="l10-order" note="slope; RK4 is 4th order" />
          <Readout label="Error at 10 s steps" value={study[1]!.err} unit="m" d={4} tone="data" />
        </div>
        <AtLevel min="research"><Note kind="limitation">Very small steps eventually stop improving because rounding errors accumulate (about 10⁻¹⁶ relative per step); very large steps lose the fourth-order behaviour. The engine's L1 run uses the circular closed form, not this integrator, so no integration error enters the mission results (Study 11 compares the two).</Note></AtLevel>
        <div className="ct-grid-2">
          <Launch href="/research/what-is-a-satellite" title="Study 04: orbit regimes" kind="lesson">LEO, MEO, GEO and their periods on one atlas.</Launch>
          <Launch href={links.platform} title="Fly CT-REF-3U on the platform" kind="platform">The engine's 500 km orbit with power and thermal.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the mechanics." lead="Run live for the orbit you set.">
        <div className="l14-checks">{checks.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>
        <Note kind="limitation">Two-body motion only: Earth as a point mass, no oblateness (J2, Study 12), no drag, no Sun or Moon. These matter: J2 alone turns the orbit plane by several degrees a day at 500 km. Verification here means the code solves the stated equations; it says nothing about how closely a real spacecraft follows them.</Note>
      </Stage>

      <Stage id="research" title="Beyond two bodies." lead="Questions that need more than this study's model.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Near-parabolic orbits</h3><p>Newton's method for Kepler's equation slows down as e → 1. Implement a universal-variable formulation that works for ellipses, parabolas and hyperbolas alike.</p><span className="ct-chip data">kepler.ts</span></li>
          <li><h3 className="ct-h3">Energy drift</h3><p>Fly 1000 orbits with RK4 and with a symplectic (Störmer–Verlet) integrator. Which conserves energy over long times, and why?</p><span className="ct-chip data">orbit.ts</span></li>
          <li><h3 className="ct-h3">The cheapest transfer</h3><p>Two burns, Hohmann-style, from 500 km to GEO: compute the total Δv with vis-viva and compare with what a CubeSat's propulsion could deliver.</p><span className="ct-chip warning">No propulsion on CT-REF-3U</span></li>
        </ol>
        <div className="ct-grid-2">
          <Launch href="/research/frames-and-propagation" title="Next: frames and propagation" kind="lesson">Where is the spacecraft, and in whose coordinates?</Launch>
          <Launch href={links.keynote} title="The Keynote's orbit chapter" kind="keynote">The same orbit in the presentation.</Launch>
        </div>
      </Stage>
    </LessonShell>
  );
}

function PlaneClock({ el, clock }: { el: Elements; clock: Clock }) {
  const t = useClockTime(clock);
  return <OrbitPlane el={el} t={t} />;
}
