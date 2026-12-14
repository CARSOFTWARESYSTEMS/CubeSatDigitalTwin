"use client";
// Study 04 · Spacecraft Systems Engineering · "What is a satellite? Types, missions and architectures"
//
// Why satellites with different missions look so different: the mission chooses the orbit, the orbit
// sets the environment (period, speed, eclipse, footprint), and the environment and the payload set
// the architecture. Every orbital number comes from the engine's closed forms (orbit, eclipse) and the
// coverage module; they hold for any circular orbit. The integrated simulation itself is specified for
// LEO (150–2000 km) and is used only there; the study says so.
import { useEffect, useMemo, useRef, useState, useId } from "react";
import { circularSpeed, criticalBetaDeg, eclipseFraction, MU_EARTH, orbitalPeriod, R_EARTH, semiMajorAxis } from "@cubetwin/core";
import { HardwareStage } from "@cubetwin/three";
import { coverage, groundTrackSpeed, SIDEREAL_DAY_S } from "../../../core/src/coverage";
import excerpts from "../generated/excerpts.json";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import type { StageId } from "../learn/progress";

/* ----------------------------------------------------------------- orbit regimes (closed forms only) */
const GEO_ALT = Math.cbrt(MU_EARTH * (SIDEREAL_DAY_S / (2 * Math.PI)) ** 2) - R_EARTH;
type RegimeId = "leo" | "sso" | "meo" | "geo";
const REGIMES: { id: RegimeId; name: string; alt: number; color: string; mission: string; note: string }[] = [
  { id: "leo", name: "Low Earth orbit", alt: 500e3, color: "#338ced", mission: "CubeSats, science, technology demonstration (CT-REF-3U flies here)", note: "Close to Earth: short periods, frequent eclipses, small footprint, drag and atomic oxygen." },
  { id: "sso", name: "Sun-synchronous LEO", alt: 700e3, color: "#00a888", mission: "Earth observation: the same local solar time on every pass", note: "Sun-synchronism needs Earth's oblateness (J2) to turn the orbit plane once a year; Study 12." },
  { id: "meo", name: "Medium Earth orbit", alt: 20200e3, color: "#d28e05", mission: "Navigation constellations (GNSS)", note: "Long periods, large footprints: a few dozen satellites cover the globe; harsher radiation belts." },
  { id: "geo", name: "Geostationary orbit", alt: GEO_ALT, color: "#e24d8b", mission: "Broadcast, communications, weather imaging", note: "Period equals one sidereal day: the satellite hangs over one longitude; eclipses only near the equinoxes." },
];
const regime = (id: RegimeId) => REGIMES.find((r) => r.id === id)!;

export function regimeFacts(alt: number, beta = 0, minEl = 10) {
  const a = semiMajorAxis(alt);
  const T = orbitalPeriod(a);
  const v = circularSpeed(a);
  const f = eclipseFraction(a, beta, R_EARTH);
  const cov = coverage(alt, minEl);
  return { a, T, v, f, eclipseMin: (f * T) / 60, betaCrit: criticalBetaDeg(a, R_EARTH), cov, ground: groundTrackSpeed(v, alt), inLeoEngineRange: alt >= 150e3 && alt <= 2000e3 };
}

/* ----------------------------------------------------------------- the atlas: everything to scale */
function OrbitAtlas({ focus, minEl, animate, compact, labels = true }: { focus: RegimeId; minEl: number; animate: boolean; compact?: boolean; labels?: boolean }) {
  const S = compact ? 230 : 250; // px per GEO radius
  const rGeo = R_EARTH + GEO_ALT;
  const k = S / rGeo;
  const W = 2 * S + 60, H = 2 * S + 60, cx = W / 2, cy = H / 2;
  const [phase, setPhase] = useState(0);
  // The drawing stands twice on the page; each has gradients of its own.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  useEffect(() => {
    if (!animate) return;
    let raf = 0, last = performance.now();
    // 1 s on screen = 40 min of orbit time: angles advance at each regime's true mean motion.
    const tick = (now: number) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; setPhase((p) => p + dt * 2400); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animate]);
  const f = regime(focus);
  const facts = regimeFacts(f.alt, 0, minEl);
  const rF = (R_EARTH + f.alt) * k, rE = R_EARTH * k;
  // Coverage cone of the focused satellite, drawn at the top of its orbit.
  const lam = (facts.cov.centralAngleDeg * Math.PI) / 180;
  const ex = (s: number) => cx + s * rE * Math.sin(lam), ey = cy - rE * Math.cos(lam);
  return (
    <svg className="l04-atlas" viewBox={`0 0 ${W} ${H}`} role="img"
      aria-label={`Orbits to scale around Earth. ${f.name} at ${(f.alt / 1e3).toFixed(0)} km: period ${(facts.T / 60).toFixed(1)} minutes, footprint ${(100 * facts.cov.areaFraction).toFixed(1)} percent of Earth above ${minEl} degrees elevation.`}>
      <defs>
        <radialGradient id={`${uid}-earth`} cx="38%" cy="35%" r="75%"><stop offset="0" stopColor="#3a78b8" /><stop offset="0.65" stopColor="#123456" /><stop offset="1" stopColor="#09182a" /></radialGradient>
        <linearGradient id={`${uid}-shadow`} x1="0" x2="1"><stop offset="0" stopColor="#000" stopOpacity="0.55" /><stop offset="1" stopColor="#000" stopOpacity="0.15" /></linearGradient>
      </defs>
      {/* Earth's shadow (cylinder, Sun from the left, β = 0) */}
      <rect x={cx} y={cy - rE} width={W - cx} height={2 * rE} fill={`url(#${uid}-shadow)`} />
      {labels && <text x={W - 10} y={cy + rE + 18} textAnchor="end" className="l01-s">Earth's shadow (β = 0°) →</text>}
      {labels && <g className="l04-sun"><line x1={8} y1={cy} x2={46} y2={cy} stroke="var(--ct-solar)" strokeWidth={1.4} /><text x={8} y={cy - 10} className="l01-s" fill="var(--ct-solar)">Sun</text></g>}
      {REGIMES.map((r) => {
        const rr = (R_EARTH + r.alt) * k, on = r.id === focus;
        const T = orbitalPeriod(semiMajorAxis(r.alt));
        const ang = (2 * Math.PI * phase) / T - Math.PI / 2;
        return (
          <g key={r.id}>
            <circle cx={cx} cy={cy} r={rr} fill="none" stroke={r.color} strokeOpacity={on ? 0.95 : 0.35} strokeWidth={on ? 2 : 1} strokeDasharray={r.id === "sso" ? "3 3" : undefined} />
            <circle cx={cx + rr * Math.cos(ang)} cy={cy + rr * Math.sin(ang)} r={on ? 5.5 : 3.5} fill={r.color} />
          </g>
        );
      })}
      <circle cx={cx} cy={cy} r={rE} fill={`url(#${uid}-earth)`} stroke="rgba(124,200,255,0.4)" />
      {/* coverage cone of the focused regime */}
      <path d={`M${cx} ${cy - rF} L${ex(-1)} ${ey} A${rE} ${rE} 0 0 1 ${ex(1)} ${ey} Z`} fill={f.color} fillOpacity={0.14} stroke={f.color} strokeOpacity={0.7} />
      <circle cx={cx} cy={cy - rF} r={5} fill="#fff" />
      {labels && <text x={cx + 10} y={cy - rF - 10} className="l02-col" fill="#f5f6f8">{f.name}</text>}
      {labels && <text x={W / 2} y={H - 26} textAnchor="middle" className="l01-s">To scale · satellites at true relative rates (1 s = 40 min)</text>}
      {labels && <text x={W / 2} y={H - 8} textAnchor="middle" className="l01-s">Cone: footprint above {minEl}° elevation</text>}
    </svg>
  );
}

/* ----------------------------------------------------------------- the study */
const ARCH = [
  { id: "payload-hm", name: "Payload", role: "Why the mission exists: here a health-monitoring sensor head." },
  { id: "eps", name: "Power", role: "Generates, stores, regulates and distributes energy (Modules 5–7)." },
  { id: "obc", name: "Command and data", role: "Runs the software, stores data, decides modes (Study 26)." },
  { id: "radio-uhf", name: "Communications", role: "Telemetry down, commands up (Study 27)." },
  { id: "adcs-reaction-wheels", name: "Attitude control", role: "Points the payload, the antenna and the panels (Study 25)." },
  { id: "structure", name: "Structure", role: "Carries launch loads and holds everything in place (Study 07)." },
] as const;

export default function L04WhatIsASatellite({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [focus, setFocus] = useState<RegimeId>("leo");
  const [minEl, setMinEl] = useState(10);
  const [alt, setAlt] = useState(500);
  const [beta, setBeta] = useState(0);
  const [part, setPart] = useState<(typeof ARCH)[number]["id"]>("payload-hm");
  const [mission, setMission] = useState<number | null>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const F = regimeFacts(regime(focus).alt, 0, minEl);
  const custom = regimeFacts(alt * 1e3, beta, minEl);

  const sweep = useMemo(() => {
    const hs = Array.from({ length: 91 }, (_, i) => 200 + i * 20);
    return { hs, T: hs.map((h) => ({ x: h, y: orbitalPeriod(semiMajorAxis(h * 1e3)) / 60 })), E: hs.map((h) => { const a = semiMajorAxis(h * 1e3); return { x: h, y: (eclipseFraction(a, beta, R_EARTH) * orbitalPeriod(a)) / 60 }; }), C: hs.map((h) => ({ x: h, y: 100 * coverage(h * 1e3, minEl).areaFraction })) };
  }, [beta, minEl]);

  const missions = [
    { name: "Image the same field every morning at 10:30 local time", answer: "sso" as RegimeId, why: "Only a sun-synchronous orbit crosses each latitude at the same local solar time; low altitude gives fine ground resolution." },
    { name: "Broadcast television to one continent from a fixed dish", answer: "geo" as RegimeId, why: `At ${(GEO_ALT / 1e3).toFixed(0)} km the period equals one sidereal day, so an equatorial satellite stays over one longitude and the dishes never move.` },
    { name: "Provide navigation signals everywhere on Earth with a few dozen satellites", answer: "meo" as RegimeId, why: `At 20,200 km each satellite sees ${(100 * coverage(20200e3, 10).areaFraction).toFixed(0)} % of Earth above 10°, so a few dozen give global coverage with several in view.` },
    { name: "Fly a low-cost 3U technology demonstration for one year", answer: "leo" as RegimeId, why: "Rideshare launches go to LEO, the radiation dose is lower, and drag eventually removes the spacecraft." },
  ];

  const questions: Question[] = useMemo(() => [
    { id: "kepler", prompt: "Why does a GEO satellite take about a day per orbit while CT-REF-3U takes about 95 minutes?", options: ["GEO satellites are heavier", "The period grows with orbit size as T = 2π√(a³/μ)", "GEO satellites fly slower engines", "Earth's rotation drags GEO satellites"], answer: 1,
      explain: <>Kepler's third law: the period depends only on the semi-major axis. a³ is about {((semiMajorAxis(GEO_ALT) / semiMajorAxis(500e3)) ** 3).toFixed(0)} times larger at GEO, so T is about {Math.sqrt((semiMajorAxis(GEO_ALT) / semiMajorAxis(500e3)) ** 3).toFixed(1)} times longer.</> },
    { id: "foot", prompt: "Which orbit sees the largest fraction of Earth at once?", options: ["LEO", "SSO", "MEO", "GEO"], answer: 3,
      explain: <>The footprint grows with altitude: above 10° elevation, LEO at 500 km sees {(100 * coverage(500e3, 10).areaFraction).toFixed(1)} % of Earth, GEO {(100 * coverage(GEO_ALT, 10).areaFraction).toFixed(0)} %.</> },
    { id: "arch", prompt: "What decides a satellite's architecture first?", options: ["The launcher's colour", "Its mission: the payload and the orbit it needs, which set power, pointing, data and thermal needs", "The number of solar cells", "The ground station"], answer: 1,
      explain: <>Missions drive orbits and payloads; orbits and payloads drive every subsystem budget (Study 06). That is why an imaging satellite and a broadcast satellite look nothing alike.</> },
    { id: "valid", prompt: "Why does this study not run CubeTwin's integrated simulation for GEO?", options: ["It would be too slow", "Its models are specified and verified for LEO (150–2000 km); the closed-form orbit, eclipse and coverage results hold for any circular orbit", "GEO has no eclipses", "GEO satellites have no batteries"], answer: 1,
      explain: <>A model is credible only inside its intended use. The engine's thermal environment (albedo, Earth infrared view factors) and drag-free assumptions are stated for LEO; the closed-form geometry is not limited that way.</> },
  ], []);

  const archVisual = webgl ? (
    <HardwareStage label={`CT-REF-3U architecture, ${ARCH.find((a) => a.id === part)!.name} highlighted.`} className="ct-stage-fill" isolate={part} focus={part === "structure" ? null : part} reducedMotion={reduced} explode={part === "structure" ? 0 : 0.6} xray={part !== "structure"} />
  ) : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the list describes each subsystem.</p></div>;

  return (
    <LessonShell
      info={info}
      duration="35–45 min"
      summary="A satellite is a spacecraft built around one job. The job picks the orbit; the orbit sets the period, the darkness, the footprint and the radiation; and those shape every subsystem."
      objectives={[
        "Classify satellites by mission, orbit and size, with the CubeSat standard as one size class.",
        "Compute period, speed, eclipse duration and footprint for any circular orbit, and compare LEO, SSO, MEO and GEO.",
        "Explain why each mission type chooses its orbit, with numbers.",
        "Name the payload and the bus subsystems, and how the mission and orbit shape each one.",
        "State where CubeTwin's models are valid and why GEO uses closed forms here.",
      ]}
      hero={
        <div ref={heroRef} className="l04-hero">
          <FullscreenFrame label="orbit atlas" className="l01-hero-fs">
            <div className="l04-hero-atlas"><OrbitAtlas focus={focus} minEl={minEl} animate={!reduced && heroVisible} labels={false} /></div>
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Orbit /> Pick an orbit</p>
          <div className="ct-seg wrap" role="radiogroup" aria-label="Orbit regime">
            {REGIMES.map((r) => <button data-analytics-id="l04what-is-asatellite-button-1" data-analytics-event="feature_use" key={r.id} type="button" role="radio" aria-checked={focus === r.id} onClick={() => setFocus(r.id)}>{r.id.toUpperCase()}</button>)}
          </div>
          <div className="l14-hero-readouts">
            <Readout label="Period" value={F.T / 60} unit="min" d={F.T > 7200 ? 0 : 1} tone="data" />
            <Readout label="Speed" value={F.v / 1000} unit="km/s" d={2} tone="data" />
            <Readout label="Longest eclipse (β = 0°)" value={regimeFacts(regime(focus).alt, 0).eclipseMin} unit="min" d={1} tone="eclipse" />
            <Readout label={`Footprint (> ${minEl}°)`} value={100 * F.cov.areaFraction} unit="% of Earth" d={1} tone="data" />
          </div>
          <p className="l01-def"><b>{regime(focus).name}.</b> {regime(focus).mission}.</p>
        </div>
      }
      visual={(active: StageId) => (
        <div className="l01-visual">
          <FullscreenFrame label={active === "understand" ? "spacecraft architecture" : "orbit atlas"} className="l01-fs">
            {active === "understand" ? archVisual : <div className="l01-visual-in"><OrbitAtlas focus={focus} minEl={minEl} animate={!reduced} compact /></div>}
            <div className="l01-scrub ct-glass strong l02-tools" role="radiogroup" aria-label={active === "understand" ? "Subsystem" : "Orbit regime"}>
              {active === "understand"
                ? ARCH.map((a) => <button data-analytics-id="l04what-is-asatellite-button-2" data-analytics-event="feature_use" key={a.id} type="button" role="radio" aria-checked={part === a.id} onClick={() => setPart(a.id)}>{a.name.split(" ")[0]}</button>)
                : REGIMES.map((r) => <button data-analytics-id="l04what-is-asatellite-button-3" data-analytics-event="feature_use" key={r.id} type="button" role="radio" aria-checked={focus === r.id} onClick={() => setFocus(r.id)}>{r.id.toUpperCase()}</button>)}
            </div>
          </FullscreenFrame>
        </div>
      )}
      models={["orbit.circular.l1", "environment.eclipse.cylindrical.l1"]}
      references={["CDS 14.1", "SST-SoA", "WGS 84", "NASA SE Handbook"]}
      extraReferences={[{ key: "sidereal", citation: "Mean sidereal day 86164.0905 s (standard astronomical value).", supports: "Derivation of the geostationary radius in this study.", status: "Not yet verified" }]}
      questions={questions}
    >
      <Stage id="wonder" title="Why do satellites look so different?" lead="A 3U CubeSat fits in a shoebox; a broadcast satellite is the size of a bus. Both are satellites. What makes the difference?">
        <p className="ct-body">Before reading on, look at the atlas above: four real orbit regimes drawn to scale, each satellite moving at its true relative speed. The innermost one laps the outermost about {Math.round(orbitalPeriod(semiMajorAxis(GEO_ALT)) / orbitalPeriod(semiMajorAxis(500e3)))} times a day. Every difference you will see in spacecraft design starts with the orbit and the job.</p>
        <Note kind="insight" title="The chain to remember">Mission → orbit → environment → architecture. Change the first and everything after it changes.</Note>
      </Stage>

      <Stage id="observe" title="Match the mission to its orbit." lead="Four missions, four regimes. Choose, then read why.">
        <ol className="l02-quiz">
          {missions.map((m, i) => (
            <li key={m.name}>
              <p>{m.name}</p>
              <div className="ct-seg wrap" role="radiogroup" aria-label={`Orbit for mission ${i + 1}`}>
                {REGIMES.map((r) => <button data-analytics-id="l04what-is-asatellite-button-4" data-analytics-event="feature_use" key={r.id} type="button" role="radio" aria-checked={mission === i * 10 + REGIMES.indexOf(r)} onClick={() => { setMission(i * 10 + REGIMES.indexOf(r)); setFocus(r.id); }}>{r.id.toUpperCase()}</button>)}
              </div>
              {mission !== null && Math.floor(mission / 10) === i && (() => { const pick = REGIMES[mission % 10]!.id; return <p className={`l02-fb ${pick === m.answer ? "right" : "wrong"}`} role="status"><b>{pick === m.answer ? "Yes." : `Better: ${m.answer.toUpperCase()}.`}</b> {m.why}</p>; })()}
            </li>
          ))}
        </ol>
        <div className="ct-table-wrap">
          <table className="ct-table" aria-label="Orbit regimes compared (closed forms)">
            <thead><tr><th scope="col">Regime</th><th scope="col">Altitude</th><th scope="col">Period</th><th scope="col">Speed</th><th scope="col">Longest eclipse</th><th scope="col">Footprint &gt; {minEl}°</th></tr></thead>
            <tbody>
              {REGIMES.map((r) => { const x = regimeFacts(r.alt, 0, minEl); return (
                <tr key={r.id} className={r.id === focus ? "on" : undefined}><td><i className="l04-dot" style={{ background: r.color }} /> {r.name}</td><td className="num">{(r.alt / 1e3).toFixed(0)} km</td><td className="num">{x.T > 7200 ? `${(x.T / 3600).toFixed(2)} h` : `${(x.T / 60).toFixed(1)} min`}</td><td className="num">{(x.v / 1e3).toFixed(2)} km/s</td><td className="num">{x.eclipseMin.toFixed(1)} min</td><td className="num">{(100 * x.cov.areaFraction).toFixed(1)} %</td></tr>
              ); })}
            </tbody>
          </table>
        </div>
      </Stage>

      <Stage id="understand" title="One spacecraft, two parts: payload and bus." lead="The payload is why the mission exists. The bus keeps the payload alive, powered, pointed and talking. Select a subsystem to see it in CT-REF-3U.">
        <Ideas items={ARCH.map((a) => ({ key: a.id, title: a.name, body: <p>{a.role} {a.id === "payload-hm" ? "Imaging payloads demand fine pointing and high data rates; communication payloads demand power and antennas; navigation payloads demand precise clocks." : a.id === "eps" ? "Orbit sets the sunlight and eclipse; the payload sets the load (Studies 14, 19–21)." : a.id === "structure" ? "CubeSats standardise the structure: a 3U is 100 × 100 × 340.5 mm and at most 6 kg (CDS Rev. 14.1)." : ""}</p> }))} />
        <Note kind="assumption">CT-REF-3U is a fictional educational reference design. Its parts are engineering-informed, not a manufacturer's design and not flight hardware.</Note>
      </Stage>

      <Stage id="derive" title="Four closed forms describe any circular orbit." lead="Period, speed, darkness and footprint, from the gravitational parameter, Earth's radius and the altitude.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "T = 2\\pi\\sqrt{a^3/\\mu},\\qquad v = \\sqrt{\\mu/a},\\qquad a = R_E + h", say: <>Kepler's third law and the circular speed. μ = GM of Earth; the period depends only on the orbit's size.</> },
            { tex: "a_{\\mathrm{GEO}} = \\Big(\\mu\\,\\big(T_\\star/2\\pi\\big)^2\\Big)^{1/3}", say: <>Geostationary: choose the period equal to one sidereal day T⋆ and solve for the radius: {((GEO_ALT + R_EARTH) / 1e3).toFixed(1)} km from Earth's centre, {(GEO_ALT / 1e3).toFixed(0)} km altitude.</> },
            { tex: "f = \\frac{1}{\\pi}\\arccos\\frac{\\sqrt{h^2 + 2R_E h}}{a\\cos\\beta}", say: <>Fraction of the orbit in Earth's cylindrical shadow (Study 12). High orbits spend a smaller fraction in shadow, and none at all for |β| above asin(R_E/a).</> },
            { tex: "\\sin\\eta = \\frac{R_E\\cos\\varepsilon}{R_E + h},\\quad \\lambda = 90^\\circ - \\varepsilon - \\eta,\\quad A/A_\\oplus = \\frac{1 - \\cos\\lambda}{2}", say: <>Footprint: the Earth central angle λ to where the satellite appears at elevation ε, and the spherical-cap fraction of Earth's surface it covers.</> },
          ]} />
          <VarTable caption="Constants and the selected orbit" rows={[
            { sym: "\\mu", meaning: "Earth's gravitational parameter", unit: "m³/s²", value: MU_EARTH.toExponential(9), source: "WGS 84 (partly verified)" },
            { sym: "R_E", meaning: "Earth radius (spherical model)", unit: "km", value: (R_EARTH / 1e3).toFixed(3), source: "WGS 84 equatorial, decision D4" },
            { sym: "T_\\star", meaning: "sidereal day", unit: "s", value: SIDEREAL_DAY_S, source: "standard value (not yet in the register)" },
            { sym: "\\lambda", meaning: `central angle, ${regime(focus).name}, ε = ${minEl}°`, unit: "°", value: F.cov.centralAngleDeg.toFixed(2), source: "coverage()" },
          ]} />
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body l14-concept-only">Higher orbits are <b>slower</b> and take <b>longer</b>, spend a <b>smaller share</b> of each orbit in darkness, and <b>see more</b> of Earth at once. Engineering level shows the four formulas behind those words.</p>
        </OnlyAt>
      </Stage>

      <Stage id="implement" title="The engine's closed forms." lead="The orbit and eclipse functions are the engine's; the footprint is the new coverage module, tested against the geometry it comes from.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.orbit.ts} py={excerpts.orbit.py} extra={[{ label: "Eclipse fraction", lang: "TypeScript", excerpt: excerpts.eclipse.ts }]} />
          <p className="ct-small">Coverage: <span className="ct-mono">packages/core/src/coverage.ts</span>, tested in <span className="ct-mono">coverage.test.ts</span> against Pythagoras at the horizon, the law of cosines at any elevation, and the elevation angle reconstructed at the ground point.</p>
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body">Every number on this page comes from a handful of exact formulas in the engine, tested against independent geometric constructions.</p>
        </OnlyAt>
      </Stage>

      <Stage id="experiment" title="Fly your own orbit." lead="Move the altitude through LEO and watch the period, the darkness and the footprint change together.">
        <div className="l01-controls">
          <Slider label="Altitude" value={alt} min={200} max={2000} step={10} onChange={setAlt} format={(v) => `${v} km`} />
          <Slider label="β angle" value={beta} min={0} max={80} step={5} onChange={setBeta} format={(v) => `${v}°`} />
          <Slider label="Minimum elevation for the footprint" value={minEl} min={0} max={40} step={5} onChange={setMinEl} format={(v) => `${v}°`} />
        </div>
        <div className="l14-readouts">
          <Readout label="Period" value={custom.T / 60} unit="min" d={2} tone="data" m="l04-period" />
          <Readout label="Eclipse per orbit" value={custom.eclipseMin} unit="min" d={1} tone="eclipse" />
          <Readout label="Ground-track speed" value={custom.ground / 1e3} unit="km/s" d={2} tone="data" />
          <Readout label="Footprint radius" value={custom.cov.footprintRadiusM / 1e3} unit="km" d={0} tone="data" />
        </div>
        <LineChart title="Period and eclipse duration against altitude in low Earth orbit" xLabel="altitude (km)" yLabel="minutes" yUnit="min" xUnit="km" yMin={0} fluid table cursor={alt}
          series={[{ id: "T", label: "Orbital period", color: "#338ced", points: sweep.T }, { id: "E", label: `Eclipse per orbit (β = ${beta}°)`, color: "#d28e05", dash: "6 4", points: sweep.E }]} />
        <LineChart title="Footprint as a share of Earth's surface against altitude" xLabel="altitude (km)" yLabel="% of Earth" yUnit="%" xUnit="km" yMin={0} fluid table cursor={alt}
          series={[{ id: "C", label: `Footprint above ${minEl}° elevation`, color: "#00a888", points: sweep.C }]} />
        <p className="ct-small">The eclipse first lengthens with altitude (Earth's shadow is a cylinder, so a bigger orbit stays in it longer) while its share of the orbit falls. Above |β| = {custom.betaCrit.toFixed(1)}° at {alt} km there is no eclipse.</p>
        <div className="ct-grid-2">
          <Launch href="/research/what-is-a-digital-twin" title="Module 1: Digital Twin science" kind="lesson">Where the engine you are using comes from.</Launch>
          <Launch href={links.hardware} title="Open the Hardware Explorer" kind="hardware">Every part of CT-REF-3U, with its interfaces.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the closed forms against independent results." lead="Three checks a reviewer can repeat by hand.">
        {(() => {
          const geoT = orbitalPeriod(semiMajorAxis(GEO_ALT));
          const rows = [
            { name: "Geostationary period equals the sidereal day", pass: Math.abs(geoT - SIDEREAL_DAY_S) < 1e-6, detail: `${geoT.toFixed(4)} s vs ${SIDEREAL_DAY_S} s` },
            { name: "Horizon slant range satisfies Pythagoras (any altitude)", pass: Math.abs(coverage(GEO_ALT, 0).slantRangeM - Math.sqrt((R_EARTH + GEO_ALT) ** 2 - R_EARTH ** 2)) < 1e-6, detail: `GEO: ${(coverage(GEO_ALT, 0).slantRangeM / 1e3).toFixed(1)} km` },
            { name: "Speed times period equals the orbit circumference", pass: Math.abs(F.v * F.T - 2 * Math.PI * F.a) / (2 * Math.PI * F.a) < 1e-12, detail: `${regime(focus).name}: |Δ| relative < 1e-12` },
          ];
          return <div className="l14-checks">{rows.map((c) => (
            <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>
          ))}</div>;
        })()}
        <Note kind="limitation">Circular orbits around a spherical, non-rotating Earth. Real GNSS and imaging orbits are slightly eccentric, Earth's oblateness (J2) turns their planes (Study 12), and the footprint ignores terrain and Earth's rotation. CubeTwin's integrated simulation is specified for LEO between 150 and 2000 km; its environment models (albedo, Earth infrared, no drag) are not claimed for MEO or GEO.</Note>
      </Stage>

      <Stage id="research" title="Choosing an orbit is a trade, not a lookup." lead="Questions that connect this study to the rest of the Research Framework.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Lifetime against drag</h3><p>Below about 400 km a CubeSat re-enters within months. Add a drag model and estimate CT-REF-3U's lifetime at 400, 500 and 600 km.</p><span className="ct-chip warning">Needs an atmospheric drag model · not implemented</span></li>
          <li><h3 className="ct-h3">Coverage of a constellation</h3><p>How many satellites at 550 km, in how many planes, keep at least one above 30° elevation everywhere below 60° latitude?</p><span className="ct-chip data">Coverage module + Study 27</span></li>
          <li><h3 className="ct-h3">Sun-synchronous design</h3><p>Compute the inclination that makes a 700 km orbit sun-synchronous, and how β then varies over a year.</p><span className="ct-chip data">Study 12 (J2)</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}

export const _l04 = { GEO_ALT, REGIMES };
