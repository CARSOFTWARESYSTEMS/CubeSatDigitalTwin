"use client";
// Study 12 · Orbital Mechanics · "Sunlight, eclipse geometry and perturbations"
//
// How long the night lasts on a low orbit and what changes it: the β angle between the Sun and the
// orbit plane, the engine's cylindrical shadow and its closed-form eclipse fraction (eclipse.ts),
// a Sun's-eye view that draws that formula, the conical umbra/penumbra for comparison (shadow.ts),
// and J2: the oblate Earth turns the orbit plane, so β and the eclipses change over weeks, unless
// the orbit is sun-synchronous (perturbations.ts). Implemented vs not implemented is stated per term.
import { useEffect, useMemo, useRef, useState } from "react";
import { AU, betaAngleDeg, criticalBetaDeg, eclipseFraction, inCylindricalShadow, julianDate, R_EARTH, scenarioParameters, sunPosition, type SimulationResult, type Vec3 } from "@cubetwin/core";
import { OrbitLab, type EarthTextures, type LabArc, type LabArrow, type LabPath } from "@cubetwin/three";
import { j2SecularRates, perturbationBudget, rk4J2, sunSynchronousInclination } from "../../../core/src/perturbations";
import { sunlitFraction } from "../../../core/src/shadow";
import { elementsToState, keplerPeriod, stateToElements } from "../../../core/src/kepler";
import excerpts from "../generated/excerpts.json";
import { runSimulation } from "../useSimulation";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { ClockTimeline, useClockTime, useInView, usePlaybackClock, type Clock } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import SunView from "./l12/SunView";

const D = Math.PI / 180;
const NOMINAL = scenarioParameters("nominal");
const JD0 = julianDate(NOMINAL.epochUtc);
const DAY = 86400;
const DENSITY = [{ k: "low solar activity", v: 1e-13 }, { k: "moderate", v: 5e-13 }, { k: "high solar activity", v: 2e-12 }] as const;

interface Geometry { a: number; i: number; raan: number; sun: Vec3; normal: Vec3; beta: number; frac: number; T: number }
function geometryAt(altKm: number, iDeg: number, day: number, j2: boolean): Geometry {
  const a = R_EARTH + altKm * 1000, i = iDeg * D, T = keplerPeriod(a);
  const raan = NOMINAL.orbit.raan * D + (j2 ? j2SecularRates(a, 0, i).raanDot * day * DAY : 0);
  const sun = sunPosition(JD0 + day).direction;
  const normal: Vec3 = [Math.sin(raan) * Math.sin(i), -Math.cos(raan) * Math.sin(i), Math.cos(i)];
  const beta = betaAngleDeg(normal, sun);
  return { a, i, raan, sun, normal, beta, frac: eclipseFraction(a, beta), T };
}

/** Side view: perpendicular to the Sun, raised above the orbit plane, so the shadow runs across the frame. */
function sideView(g: Geometry): Vec3 {
  const c: Vec3 = [g.sun[1] * g.normal[2] - g.sun[2] * g.normal[1], g.sun[2] * g.normal[0] - g.sun[0] * g.normal[2], g.sun[0] * g.normal[1] - g.sun[1] * g.normal[0]];
  const n = Math.hypot(...c);
  const side: Vec3 = n > 1e-6 ? [c[0] / n, c[1] / n, c[2] / n] : [0, 0, 1];
  return [side[0] + 0.55 * g.normal[0] + 0.12 * g.sun[0], side[1] + 0.55 * g.normal[1] + 0.12 * g.sun[1], side[2] + 0.55 * g.normal[2] + 0.12 * g.sun[2]];
}

function Lab3D({ g, clock, earth, reduced, label }: { g: Geometry; clock: Clock; earth: EarthTextures | null; reduced: boolean; label: string }) {
  const t = useClockTime(clock);
  const el = { a: g.a, e: 0, i: g.i, raan: g.raan, argp: 0, nu: 0 };
  const ring = useMemo(() => Array.from({ length: 241 }, (_, k) => elementsToState({ ...el, nu: (k / 240) * 2 * Math.PI }).r), [g.a, g.i, g.raan]); // eslint-disable-line react-hooks/exhaustive-deps
  const paths: LabPath[] = [];
  let cur: { pts: Vec3[]; dark: boolean } | null = null;
  for (const p of ring) {
    const dark = inCylindricalShadow(p, g.sun);
    if (!cur || cur.dark !== dark) { if (cur) paths.push({ id: `a${paths.length}`, points: [...cur.pts, p], color: cur.dark ? "#94a3b8" : "#7cc8ff", width: cur.dark ? 2.2 : 3, dashed: cur.dark }); cur = { pts: [p], dark }; }
    else cur.pts.push(p);
  }
  if (cur) paths.push({ id: `a${paths.length}`, points: cur.pts, color: cur.dark ? "#94a3b8" : "#7cc8ff", width: cur.dark ? 2.2 : 3, dashed: cur.dark });
  const sc = elementsToState({ ...el, nu: ((t % g.T) / g.T) * 2 * Math.PI }).r;
  const dot = g.sun[0] * g.normal[0] + g.sun[1] * g.normal[1] + g.sun[2] * g.normal[2];
  const proj: Vec3 = [g.sun[0] - dot * g.normal[0], g.sun[1] - dot * g.normal[1], g.sun[2] - dot * g.normal[2]];
  const pn = Math.hypot(...proj) || 1;
  const pu: Vec3 = [proj[0] / pn, proj[1] / pn, proj[2] / pn];
  const ax: Vec3 = [pu[1] * g.sun[2] - pu[2] * g.sun[1], pu[2] * g.sun[0] - pu[0] * g.sun[2], pu[0] * g.sun[1] - pu[1] * g.sun[0]];
  const arcs: LabArc[] = Math.abs(g.beta) > 0.5 ? [{ id: "beta", center: [0, 0, 0], from: pu, to: g.sun, normal: Math.hypot(...ax) > 1e-9 ? ax : g.normal, radius: g.a * 1.18, color: "#ffd166", label: `β ${g.beta.toFixed(1)}°` }] : [];
  const arrows: LabArrow[] = [{ id: "sun", origin: [0, 0, 0], dir: g.sun, length: g.a * 1.55, color: "#ffd166", label: "to the Sun" }, { id: "h", origin: [0, 0, 0], dir: g.normal, length: g.a * 1.25, color: "#d28eff", label: "orbit normal" }];
  const lit = sunlitFraction(sc, [g.sun[0] * AU, g.sun[1] * AU, g.sun[2] * AU]);
  return (
    <OrbitLab label={label} className="ct-stage-fill" earth={earth} sunDir={g.sun} shadowCylinder paths={paths} arrows={arrows} arcs={arcs}
      planes={[{ id: "op", normal: g.normal, radius: g.a * 1.05, color: "#7cc8ff", opacity: 0.05 }]} spacecraft={{ position: sc }}
      points={[{ id: "sc", position: sc, color: lit > 0.999 ? "#ffd166" : lit > 0.001 ? "#ffb27a" : "#94a3b8", size: 0.16 }]}
      view={{ dir: sideView(g), fit: g.a * 1.32 }} reducedMotion={reduced} />
  );
}

function LitChip({ g, clock }: { g: Geometry; clock: Clock }) {
  const t = useClockTime(clock);
  const sc = elementsToState({ a: g.a, e: 0, i: g.i, raan: g.raan, argp: 0, nu: ((t % g.T) / g.T) * 2 * Math.PI }).r;
  const lit = sunlitFraction(sc, [g.sun[0] * AU, g.sun[1] * AU, g.sun[2] * AU]);
  return <div className="l10-hud"><span className={`ct-chip ${lit > 0.999 ? "solar" : lit > 0.001 ? "warning" : "eclipse"}`}>{lit > 0.999 ? "sunlit" : lit > 0.001 ? `penumbra ${(lit * 100).toFixed(0)} %` : "umbra"}</span><span className="ct-chip data">β {g.beta.toFixed(1)}°</span><span className="ct-chip">night {((g.frac * g.T) / 60).toFixed(1)} min</span></div>;
}

export default function L12SunlightEclipse({ info, earth, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [day, setDay] = useState(14); // β ≈ −45° on CT-REF-3U's orbit: an open ellipse in the Sun's-eye view
  const [alt, setAlt] = useState(NOMINAL.orbit.altitude / 1000);
  const [incl, setIncl] = useState(NOMINAL.orbit.inclination);
  const [j2, setJ2] = useState(true);
  const g = useMemo(() => geometryAt(alt, incl, day, j2), [alt, incl, day, j2]);
  const pb = usePlaybackClock(g.T, { speed: 120, autoplay: !reduced });
  const [heroDay, setHeroDay] = useState(0);
  const hg = useMemo(() => geometryAt(NOMINAL.orbit.altitude / 1000, NOMINAL.orbit.inclination, heroDay, true), [heroDay]);
  const heroPb = usePlaybackClock(hg.T, { speed: 120, autoplay: !reduced });

  /* a year of β and eclipses: fixed plane, J2, and sun-synchronous at this altitude */
  const a = R_EARTH + alt * 1000, T = keplerPeriod(a);
  const iSso = sunSynchronousInclination(a) / D;
  const year = useMemo(() => {
    const days = Array.from({ length: 73 }, (_, k) => k * 5);
    const row = (iDeg: number, withJ2: boolean) => days.map((d) => { const x = geometryAt(alt, iDeg, d, withJ2); return { d, beta: x.beta, night: (x.frac * x.T) / 60 }; });
    return { fixed: row(incl, false), j2: row(incl, true), sso: Number.isFinite(iSso) ? row(iSso, true) : [] };
  }, [alt, incl, iSso]);
  const nodeRate = (j2SecularRates(a, 0, incl * D).raanDot * DAY) / D;
  const [dens, setDens] = useState(1);
  const area = NOMINAL.structure.dimensions[0] * NOMINAL.structure.dimensions[2]; // long face, m²
  const budget = useMemo(() => perturbationBudget({ altitudeM: alt * 1000, densityKgM3: DENSITY[dens]!.v, dragCoefficient: 2.2, areaToMass: area / NOMINAL.structure.mass, reflectivity: 1.3 }), [alt, dens, area]);

  /* validation: the engine's eclipses, numerical J2, the conical shadow */
  const [run, setRun] = useState<SimulationResult | null>(null);
  useEffect(() => { let x = true; runSimulation(NOMINAL).then((r) => { if (x) setRun(r); }); return () => { x = false; }; }, []);
  const checks = useMemo(() => {
    const out: { name: string; pass: boolean; detail: string }[] = [];
    out.push({ name: "Sun-synchronous inclination at 500 km is 97.4°", pass: Math.abs(sunSynchronousInclination(R_EARTH + 500e3) / D - 97.4) < 0.05, detail: `cos i = −Ω̇☉ / (1.5 n J2 (R/p)²) → ${(sunSynchronousInclination(R_EARTH + 500e3) / D).toFixed(2)}°` });
    // numerical J2 over one day: node rate from ascending crossings
    const el = { a: R_EARTH + 500e3, e: 0.001, i: 51.6 * D, raan: 0.5, argp: 0, nu: 0 };
    let s = elementsToState(el); let prevZ = s.r[2]; const nodes: { t: number; o: number }[] = [];
    for (let t = 0; t < DAY; t += 20) { s = rk4J2(s, 20); if (prevZ < 0 && s.r[2] >= 0) nodes.push({ t: t + 20, o: stateToElements(s).raan }); prevZ = s.r[2]; }
    for (let k = 1; k < nodes.length; k++) while (nodes[k]!.o - nodes[k - 1]!.o > Math.PI) nodes[k]!.o -= 2 * Math.PI;
    const num = (nodes.at(-1)!.o - nodes[0]!.o) / (nodes.at(-1)!.t - nodes[0]!.t), sec = j2SecularRates(el.a, el.e, el.i).raanDot;
    out.push({ name: "Numerical J2 node drift matches the secular formula", pass: Math.abs(num - sec) / Math.abs(sec) < 0.02, detail: `RK4 + J2 (20 s, 1 day): ${(num * DAY / D).toFixed(3)}°/day; secular ${(sec * DAY / D).toFixed(3)}°/day` });
    if (run) {
      let dark = 0; for (const x of run.samples) if (x.orbit === 1 && x.shadow) dark += x.dt;
      const s1 = run.samples.find((x) => x.orbit === 1)!;
      const closed = eclipseFraction(R_EARTH + NOMINAL.orbit.altitude, s1.betaDeg) * run.metrics.periodS;
      out.push({ name: "The engine's located eclipse equals the closed form", pass: Math.abs(dark - closed) < 15, detail: `engine ${(dark / 60).toFixed(2)} min, formula ${(closed / 60).toFixed(2)} min at β = ${s1.betaDeg.toFixed(2)}° (sampled at the run's step)` });
    }
    // conical vs cylindrical at β = 0, 500 km
    const aa = R_EARTH + 500e3, TT = keplerPeriod(aa), n = (2 * Math.PI) / TT;
    let pen = 0, half = 0;
    for (let t = 0; t < TT; t += 0.25) { const f = sunlitFraction([aa * Math.cos(n * t), aa * Math.sin(n * t), 0], [AU, 0, 0]); if (f > 1e-6 && f < 1 - 1e-6) pen += 0.25; if (f < 0.5) half += 0.25; }
    out.push({ name: "Conical shadow: penumbra of seconds, same half-light eclipse", pass: pen / 2 > 6 && pen / 2 < 12 && Math.abs(half - eclipseFraction(aa, 0) * TT) < 10, detail: `penumbra ${(pen / 2).toFixed(1)} s per crossing; half-light eclipse ${(half / 60).toFixed(2)} min vs cylinder ${(eclipseFraction(aa, 0) * TT / 60).toFixed(2)} min` });
    out.push({ name: "No eclipse above the critical β", pass: eclipseFraction(aa, criticalBetaDeg(aa) + 0.01) === 0 && eclipseFraction(aa, criticalBetaDeg(aa) - 0.5) > 0, detail: `β* = asin(R/r) = ${criticalBetaDeg(aa).toFixed(2)}° at 500 km` });
    return out;
  }, [run]);

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const questions: Question[] = useMemo(() => [
    { id: "beta", prompt: "What decides how long each eclipse lasts on a circular orbit?", options: ["The spacecraft's attitude", "The β angle between the Sun and the orbit plane (and the altitude)", "The time of day", "The spacecraft's mass"], answer: 1,
      explain: <>The night is longest at β = 0 and vanishes above β* = {criticalBetaDeg(a).toFixed(1)}° at {alt} km; in between, f = (1/π) acos(√(h² + 2Rh)/(r cos β)).</> },
    { id: "drift", prompt: `Why does CT-REF-3U's eclipse length change from week to week?`, options: ["Its orbit decays quickly", "J2 turns the orbit plane while the Sun moves along the ecliptic, so β changes", "The Sun's brightness varies", "Its attitude controller drifts"], answer: 1,
      explain: <>At {incl}° the node moves {nodeRate.toFixed(2)}°/day; together with the Sun's ≈ 1°/day this sweeps β through a cycle of weeks (Experiment).</> },
    { id: "sso", prompt: "What makes a sun-synchronous orbit keep nearly the same β all year?", options: ["Being exactly polar", "An inclination slightly above 90°, where J2 turns the node east at the Sun's rate", "A very high altitude", "No J2 at all"], answer: 1,
      explain: <>At {alt} km that inclination is {Number.isFinite(iSso) ? iSso.toFixed(2) : "—"}°: the node keeps pace with the mean Sun (0.9856°/day).</> },
    { id: "pen", prompt: "What does the engine's cylindrical shadow leave out?", options: ["Eclipses at high β", "The penumbra: a few seconds of partial sunlight at entry and exit", "All eclipses", "Earth's rotation"], answer: 1,
      explain: <>The Sun is a disc 0.53° wide, so light fades over ≈ 8 s at 500 km. The half-light duration matches the cylinder within seconds (Validate).</> },
  ], [a, alt, incl, nodeRate, iSso]);

  return (
    <LessonShell
      info={info}
      duration="45–55 min"
      summary="Every orbit has a night: the minutes the spacecraft spends in Earth's shadow, running on its battery. How long that night lasts depends on one angle between the Sun and the orbit plane, and that angle never stands still, because Earth is not a perfect sphere."
      objectives={[
        "Define the β angle and compute it from the Sun direction and the orbit normal.",
        "Derive the eclipse fraction of a circular orbit in a cylindrical shadow, and the critical β above which there is no eclipse.",
        "Compare the cylindrical shadow with the conical umbra and penumbra, and say when the difference matters.",
        "Explain J2 nodal regression, compute it, and design a sun-synchronous orbit.",
        "Rank the perturbing accelerations at 500 km and say which ones CubeTwin implements.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="orbit, Sun and Earth's shadow" className="l01-hero-fs">
            {webgl && heroVisible ? <Lab3D g={hg} clock={heroPb.clock} earth={earth} reduced={reduced} label={`CT-REF-3U's orbit on day ${heroDay} after the epoch with Earth's shadow.`} /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Sun /> The night on CT-REF-3U's orbit</p>
          <Slider label="Days after 20 March 2027" value={heroDay} min={0} max={120} step={1} onChange={setHeroDay} format={(v) => `${v} d`} />
          <div className="l10-hero-readouts">
            <div><span>β angle</span><b>{hg.beta.toFixed(1)}°</b></div>
            <div><span>Night</span><b data-metric="l12-hero-night" data-value={(hg.frac * hg.T) / 60}>{((hg.frac * hg.T) / 60).toFixed(1)} min</b></div>
            <div><span>Of the orbit</span><b>{(hg.frac * 100).toFixed(0)} %</b></div>
          </div>
          <p className="l01-def">Engine Sun model, cylindrical shadow (dark), J2-turning orbit plane at {NOMINAL.orbit.inclination}°.</p>
        </div>
      }
      visual={(active) => {
        if (active === "derive" || active === "implement") return <div className="l01-visual"><FullscreenFrame label="the orbit seen from the Sun" className="l01-fs"><div className="l12-sun-wrap"><SunView rM={g.a} betaDeg={g.beta} fraction={g.frac} periodS={g.T} /></div></FullscreenFrame></div>;
        return (
          <div className="l01-visual">
            <FullscreenFrame label="Sun, shadow and orbit" className="l01-fs">
              {webgl ? <Lab3D g={g} clock={pb.clock} earth={earth} reduced={reduced} label={`Orbit at ${alt} km and ${incl}° on day ${day}; β ${g.beta.toFixed(1)}°.`} /> : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the Sun's-eye view in Derive shows the same geometry.</p></div>}
              <LitChip g={g} clock={pb.clock} />
              <div className="l10-dock"><ClockTimeline pb={pb} reducedMotion={reduced} step={60} /></div>
            </FullscreenFrame>
          </div>
        );
      }}
      models={["environment.sun.l1", "environment.eclipse.cylindrical.l1", "orbit.circular.l1"]}
      references={["USNO-Sun", "WGS 84"]}
      extraReferences={[
        { key: "vallado", citation: "D. A. Vallado, Fundamentals of Astrodynamics and Applications, 4th ed., Microcosm Press, 2013.", supports: "J2 secular rates, sun-synchronous condition, β angle and eclipse geometry; J2 = 1.08262668 × 10⁻³.", status: "Not yet verified" },
        { key: "montenbruck", citation: "O. Montenbruck and E. Gill, Satellite Orbits: Models, Methods and Applications, Springer, 2000.", supports: "Conical shadow model (§3.4.2) and the magnitude of perturbations at LEO.", status: "Not yet verified" },
        { key: "density", citation: "Atmospheric density at 500 km: order of 10⁻¹³ to 10⁻¹² kg/m³ depending on solar activity (e.g. Vallado table 8-4; NRLMSISE-00).", supports: "The three density values of the perturbation budget (order of magnitude only).", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="How long is the night up there?" lead="On Earth, night lasts hours. On CT-REF-3U's orbit it comes sixteen times a day. Move the days in the panel above: the night shortens, vanishes, returns.">
        <p className="ct-body">On day 0 the Sun lies almost in the orbit plane (β ≈ {geometryAt(NOMINAL.orbit.altitude / 1000, NOMINAL.orbit.inclination, 0, true).beta.toFixed(0)}°) and the night is longest. A few weeks later the plane has turned and the night is shorter. Nothing on the spacecraft changed. The battery has to plan for both (Studies 16–21).</p>
      </Stage>

      <Stage id="observe" title="Turn the year and the orbit." lead="Change the day, the altitude and the inclination; switch J2 off to freeze the orbit plane.">
        <div className="l01-controls">
          <Slider label="Days after the epoch" value={day} min={0} max={365} step={1} onChange={setDay} format={(v) => `${v} d`} />
          <Slider label="Altitude" value={alt} min={300} max={1200} step={10} onChange={setAlt} format={(v) => `${v} km`} />
          <Slider label="Inclination" value={incl} min={0} max={110} step={0.5} onChange={setIncl} format={(v) => `${v.toFixed(1)}°`} />
          <div className="ct-field"><span className="ct-field-head">Earth's oblateness (J2)</span>
            <div className="ct-seg" role="radiogroup" aria-label="J2"><button data-analytics-id="l12sunlight-eclipse-button-1" data-analytics-event="feature_use" type="button" role="radio" aria-checked={j2} onClick={() => setJ2(true)}>On: the plane turns</button><button data-analytics-id="l12sunlight-eclipse-button-2" data-analytics-event="feature_use" type="button" role="radio" aria-checked={!j2} onClick={() => setJ2(false)}>Off: fixed plane</button></div>
          </div>
        </div>
        <div className="l14-readouts">
          <Readout label="β angle" value={g.beta} unit="°" d={1} tone="solar" m="l12-beta" />
          <Readout label="Eclipse per orbit" value={(g.frac * g.T) / 60} unit="min" d={1} tone="eclipse" m="l12-night" />
          <Readout label="Node drift (J2)" value={nodeRate} unit="°/day" d={2} tone="data" />
          <Readout label="Critical β" value={criticalBetaDeg(g.a)} unit="°" d={1} tone="data" />
        </div>
        <div className="ct-row"><button data-analytics-id="l12sunlight-eclipse-button-3" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => { if (Number.isFinite(iSso)) setIncl(Math.round(iSso * 2) / 2); }}>Make it sun-synchronous ({Number.isFinite(iSso) ? iSso.toFixed(1) : "—"}°)</button></div>
      </Stage>

      <Stage id="understand" title="Sun, shadow, plane." lead="Six ideas, one at a time.">
        <Ideas items={[
          { key: "beta", title: "The β angle", body: <p>β is the angle between the Sun direction and the orbit plane: 0 when the Sun lies in the plane, 90° when the plane faces the Sun. It is the single number that sets how much shadow an orbit crosses (and much of the power and thermal story, Study 14).</p> },
          { key: "cyl", title: "The cylindrical shadow", body: <p>The Sun is so far that its rays are nearly parallel; Earth's shadow is then a cylinder of Earth's radius pointing away from the Sun. The engine's L1 eclipse model is this cylinder.</p> },
          { key: "crit", title: "No night above β*", body: <p>If the orbit, seen from the Sun, never passes behind Earth's disc, there is no eclipse: β* = asin(R/r), {criticalBetaDeg(a).toFixed(1)}° at {alt} km.</p> },
          { key: "cone", title: "Umbra and penumbra", body: <p>The Sun is a disc 0.53° across, so the shadow is really a cone (umbra) with a fringe of partial light (penumbra). At 500 km the fade takes about 8 s; the cylinder's eclipse matches the half-light duration within seconds.</p> },
          { key: "j2", title: "J2: Earth bulges", body: <p>Earth's equator bulges 21 km. The extra mass pulls the orbit plane, making the node regress at Ω̇ = −1.5 n J2 (R/p)² cos i: {nodeRate.toFixed(2)}°/day at {incl}° and {alt} km. Meanwhile the Sun moves east ≈ 0.99°/day, so β sweeps through a cycle of weeks.</p> },
          { key: "sso", title: "Sun-synchronous orbits", body: <p>Choose i slightly beyond 90° and J2 turns the node east at exactly the Sun's rate: β (and the local time of the passes) stays almost constant all year. Earth-observation missions use this; CT-REF-3U's 51.6° orbit does not.</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="From geometry to minutes." lead="The view on the left looks from the Sun. The orbit projects to an ellipse r by r sin β; the night is the arc behind Earth's disc.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "\\sin\\beta = \\hat{\\mathbf h}\\cdot\\hat{\\mathbf s}", say: <>β from the orbit normal ĥ and the Sun direction ŝ (engine Sun model).</> },
            { tex: "r^2\\left(\\sin^2u + \\sin^2\\beta\\cos^2u\\right) = R^2", say: <>Seen from the Sun, the spacecraft at angle u from orbit midnight is on Earth's disc edge: the eclipse boundary.</> },
            { tex: "f = \\frac{1}{\\pi}\\arccos\\frac{\\sqrt{h^2 + 2Rh}}{r\\cos\\beta},\\qquad \\beta^* = \\arcsin\\frac{R}{r}", say: <>Solving for the boundary angle gives the eclipse fraction f (the engine's eclipseFraction); f = 0 above β*. Now: f = {(g.frac * 100).toFixed(1)} %, {(g.frac * g.T / 60).toFixed(1)} min.</> },
            { tex: "\\dot\\Omega = -\\tfrac{3}{2}\\,n\\,J_2\\left(\\frac{R}{p}\\right)^2\\cos i", say: <>First-order secular node rate from Earth's oblateness, J2 = 1.0826 × 10⁻³.</> },
            { tex: "\\cos i_{SSO} = -\\frac{\\dot\\Omega_\\odot}{\\tfrac{3}{2}\\,n\\,J_2 (R/p)^2},\\qquad \\dot\\Omega_\\odot = \\frac{360^\\circ}{365.2422\\,\\mathrm d}", say: <>Sun-synchronous inclination: {Number.isFinite(iSso) ? iSso.toFixed(2) : "—"}° at {alt} km.</> },
          ]} />
          <VarTable caption="Inputs" rows={[
            { sym: "J_2", meaning: "Earth's second zonal harmonic", unit: "–", value: "1.08262668 × 10⁻³", source: "Vallado table D-1" },
            { sym: "R", meaning: "Earth's equatorial radius", unit: "km", value: (R_EARTH / 1000).toFixed(3), source: "WGS 84" },
            { sym: "r", meaning: "orbit radius", unit: "km", value: (g.a / 1000).toFixed(0), source: "your altitude" },
            { sym: "\\beta", meaning: "Sun angle to the plane", unit: "°", value: g.beta.toFixed(2), source: "engine Sun + your orbit" },
          ]} />
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">Look from the Sun: the orbit is a squashed ring around Earth. Where the ring passes behind Earth, the spacecraft is in the dark. Tilt the ring more (bigger β) and it may miss Earth completely.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="Shadow and J2, in code." lead="The engine's eclipse fraction is in eclipse.ts; here are the conical shadow and the J2 rates.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.j2.ts} extra={[{ label: "Conical shadow", lang: "TypeScript", excerpt: excerpts.conical.ts }, { label: "Engine eclipse", lang: "TypeScript", excerpt: excerpts.eclipse.ts }]} />
          <Note kind="honest" title="What runs where">The L1 mission run keeps a fixed orbit plane and the cylindrical shadow; J2 and the cone are analysis tools in this study, verified in <span className="ct-mono">perturbations.test.ts</span> (sun-synchronous inclination, ISS node rate, numerical J2 against the secular rate, penumbra duration).</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">A few lines compare the Sun's and Earth's apparent sizes as seen from the spacecraft; a few more turn the orbit plane a little every day.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="A year of nights." lead="β and eclipse length every five days for a year: fixed plane, J2-turning plane, and a sun-synchronous orbit at the same altitude.">
        <LineChart title="β angle over a year" xLabel="days after the epoch" yLabel="β" yUnit="°" xUnit="d" fluid table xMax={360} cursor={day}
          series={[{ id: "fixed", label: `Fixed plane, ${incl}°`, color: "#8a919c", dash: "4 3", points: year.fixed.map((x) => ({ x: x.d, y: x.beta })) }, { id: "j2", label: `With J2, ${incl}°`, color: "#ffd166", points: year.j2.map((x) => ({ x: x.d, y: x.beta })) }, ...(year.sso.length ? [{ id: "sso", label: `Sun-synchronous, ${iSso.toFixed(1)}°`, color: "#45e0a8", dash: "2 3", points: year.sso.map((x) => ({ x: x.d, y: x.beta })) }] : [])]} />
        <LineChart title="Eclipse per orbit over a year" xLabel="days after the epoch" yLabel="eclipse" yUnit="min" xUnit="d" fluid table xMax={360} cursor={day} yMin={0}
          series={[{ id: "fixed", label: "Fixed plane", color: "#8a919c", dash: "4 3", points: year.fixed.map((x) => ({ x: x.d, y: x.night })) }, { id: "j2", label: "With J2", color: "#94a3b8", points: year.j2.map((x) => ({ x: x.d, y: x.night })) }, ...(year.sso.length ? [{ id: "sso", label: "Sun-synchronous", color: "#45e0a8", dash: "2 3", points: year.sso.map((x) => ({ x: x.d, y: x.night })) }] : [])]} />
        <h3 className="ct-h3">What else pushes on CT-REF-3U?</h3>
        <div className="ct-seg" role="radiogroup" aria-label="Atmospheric density">{DENSITY.map((x, k) => <button data-analytics-id="l12sunlight-eclipse-button-4" data-analytics-event="feature_use" key={x.k} type="button" role="radio" aria-checked={dens === k} onClick={() => setDens(k)}>{x.k}</button>)}</div>
        <div className="l12-budget" role="table" aria-label="Accelerations at this altitude">
          {budget.map((b) => (
            <div key={b.id} role="row" className="l12-brow">
              <span role="cell">{b.label}<small>{b.implemented}</small></span>
              <span role="cell" className="l09-bar-track"><i style={{ width: `${Math.max(2, ((Math.log10(b.accel) + 10) / 11) * 100)}%` }} className={b.implemented.startsWith("not") ? "off" : ""} /></span>
              <span role="cell" className="ct-mono">{b.accel.toExponential(1)} m/s²</span>
            </div>
          ))}
        </div>
        <p className="ct-small">Bar length: log₁₀ of the acceleration from 10⁻¹⁰ to 10 m/s². Area {area.toFixed(3)} m², mass {NOMINAL.structure.mass} kg, C_D 2.2, C_R 1.3 (stated assumptions). Drag is small per second but it never stops: it is what eventually brings a CubeSat down.</p>
        <div className="ct-grid-2">
          <Launch href={links.experiment} title="Eclipse-survival experiment" kind="experiment">What a long night does to the battery.</Launch>
          <Launch href="/research/orientation-energy-autonomy" title="Study 14: β and power" kind="lesson">How the same β sets the solar energy.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the shadow and the bulge." lead="Run live, including the engine's own eclipses.">
        <div className="l14-checks">{checks.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>
        <Note kind="limitation">Secular J2 only (no short-periodic terms, no higher harmonics); no drag, solar radiation pressure or third bodies in any propagation; shadow without atmospheric refraction or Earth's oblateness. The mission run (L1) keeps the orbit plane fixed over its 24 hours, which the J2 rate shows is a {Math.abs(nodeRate).toFixed(1)}° error per day for β-sensitive studies longer than a day.</Note>
      </Stage>

      <Stage id="research" title="Longer and finer." lead="Questions for a better orbit model.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">J2 in the mission run</h3><p>Add the secular node rate to the engine's orbit and run 60 days. How do the minimum battery SOC and the safe-mode entries change across a β cycle?</p><span className="ct-chip warning">Engine change (L2)</span></li>
          <li><h3 className="ct-h3">Orbit lifetime</h3><p>Integrate drag with an exponential atmosphere for CT-REF-3U at 500 km under low and high solar activity. How long until re-entry?</p><span className="ct-chip warning">Needs a density model</span></li>
          <li><h3 className="ct-h3">Penumbra and power</h3><p>Use the conical shadow to taper the solar power at entry and exit. Is the energy difference per orbit measurable?</p><span className="ct-chip data">shadow.ts + Study 14</span></li>
        </ol>
        <div className="ct-grid-2">
          <Launch href="/research/solar-radiation-photovoltaics" title="Next module: solar radiation and PV" kind="lesson">From sunlight to watts.</Launch>
          <Launch href={links.platform} title="Fly the eclipses on the platform" kind="platform">The engine's day with its shadows.</Launch>
        </div>
      </Stage>
    </LessonShell>
  );
}
