"use client";
// Study 22 · Thermal Engineering · "Radiation, conduction, absorptivity and emissivity"
//
// Why can a spacecraft in full sunlight still freeze? Because what it absorbs is set by its solar
// absorptance α and the area the Sun sees, and what it loses by its infrared emittance ε and its whole
// area, and the two spectra (sunlight near 0.5 µm, its own emission near 10 µm) barely overlap: α and
// ε are one spectral property, ε(λ) = α(λ) (Kirchhoff), averaged over two different spectra. The
// study computes, with thermal-optics.ts, the radiative equilibrium of CT-REF-3U for representative
// surface finishes and attitudes; with thermal-network.ts (the new lumped network, verified against
// analytic solutions), a panel sunlit on one face, conducting through its thickness and radiating from
// both, at steady state and through orbits with eclipse. The engine's own one-node L1 model is the
// cross-check: its α and ε are the solar-cell finish.
import { useMemo, useRef, useState } from "react";
import { STEFAN_BOLTZMANN as SIGMA, eclipseFraction, equilibriumTemperatureK, orbitalPeriod, scenarioParameters, semiMajorAxis } from "@cubetwin/core";
import { HardwareStage, THERMAL_GRADIENT_CSS, THERMAL_RANGE_C, temperatureColor, temperatureInk } from "@cubetwin/three";
import {
  BAND_CUT_M, FINISHES, MLI_EFFECTIVE_EMITTANCE, WIEN_B, balance, blackbodyFraction, bodyAreas, earthViewFactor, finishById, isothermAlpha,
  peakWavelength, planckExitance, twoBandAlpha, twoBandEpsilon, twoBandOf, type Finish, type SunAttitude,
} from "../../../core/src/thermal-optics";
import { MATERIALS, materialById, plateNetwork, radiativeConductance, runNetwork, steadyState } from "../../../core/src/thermal-network";
import { spectralIrradiance, T_SUN } from "../../../core/src/solar-spectrum";
import excerpts from "../generated/excerpts.json";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider } from "../learn/kit";
import { useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import AlphaEpsChart, { BAND_C } from "./l22/AlphaEpsChart";
import SpectraView from "./l22/SpectraView";
import PlateView, { type PlateTrace } from "./l22/PlateView";

const BASE = scenarioParameters("nominal");
const DIMS = BASE.structure.dimensions as unknown as [number, number, number];
const A_ORBIT = semiMajorAxis(BASE.orbit.altitude);
const F_EARTH = earthViewFactor(A_ORBIT);
const Q_IR = BASE.environment.earthInfrared;
const S = BASE.environment.solarIrradiance;
const PERIOD = orbitalPeriod(A_ORBIT);
const SUNLIT = (1 - eclipseFraction(A_ORBIT, BASE.environment.betaAngle ?? 0)) * PERIOD;
const K = 273.15;
const PLATE_AREA = 0.01; // 10 cm × 10 cm

const ATTITUDES: { id: SunAttitude; label: string; short: string }[] = [
  { id: "long-face", label: "Long face to the Sun", short: "Long face" },
  { id: "end-face", label: "End face to the Sun", short: "End face" },
  { id: "tumbling", label: "Tumbling (average)", short: "Tumbling" },
  { id: "most-area", label: "Three faces lit", short: "Three faces" },
];
const HERO_FINISHES = ["solar-cell", "white-paint", "black-paint", "polished-al", "gold", "osr"];
const SHORT: Record<string, string> = {
  "solar-cell": "Solar cells", "black-paint": "Black paint", "white-paint": "White paint", "black-anodise": "Black anodise", "clear-anodise": "Clear anodise",
  "polished-al": "Polished aluminium", gold: "Gold", osr: "Mirror (OSR)", kapton: "Aluminised Kapton",
};
const MLI: Finish = { id: "mli", label: `MLI blanket (effective ε ${MLI_EFFECTIVE_EMITTANCE})`, family: "film", alpha: 0, epsilon: MLI_EFFECTIVE_EMITTANCE, alphaRange: [0, 0], epsilonRange: [0.01, 0.05], use: "insulation behind a panel" };
const BACKS: Finish[] = [...FINISHES, MLI];
/** °C with a true minus sign (and no "−0"). */
const c = (k: number, d = 0) => { const v = (k - K).toFixed(d); return `${Number(v) === 0 ? (0).toFixed(d) : v.replace(/^-/, "\u2212")}\u00a0°C`; };

function verdictOf(tC: number): { word: string; color: string } {
  if (tC < -40) return { word: "Freezes", color: "#7cc8ff" };
  if (tC < BAND_C[0]) return { word: "Too cold", color: "#9fd3ff" };
  if (tC <= BAND_C[1]) return { word: "In range", color: "#45e0a8" };
  if (tC <= 100) return { word: "Too hot", color: "#ffc53d" };
  return { word: "Cooks", color: "#ff5468" };
}

/** ∫ f dλ in ln λ (composite Simpson), for the live checks. */
function integrate(f: (l: number) => number, a: number, b: number, n = 6000): number {
  const la = Math.log(a), lb = Math.log(b), h = (lb - la) / n;
  let s = 0;
  for (let k = 0; k <= n; k++) { const l = Math.exp(la + k * h); s += (k === 0 || k === n ? 1 : k % 2 ? 4 : 2) * f(l) * l; }
  return (s * h) / 3;
}

export default function L22RadiationOptics({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [finishId, setFinishId] = useState("white-paint");
  const [attitude, setAttitude] = useState<SunAttitude>("long-face");
  const [stored, setStored] = useState(0);
  const [earth, setEarth] = useState(false);
  // the panel
  const [frontId, setFrontId] = useState("solar-cell");
  const [backId, setBackId] = useState("white-paint");
  const [materialId, setMaterialId] = useState("al6061");
  const [thicknessMm, setThicknessMm] = useState(1.6);
  const [incidence, setIncidence] = useState(0);

  const finish = finishById(finishId);
  const att = ATTITUDES.find((a) => a.id === attitude)!;
  const areas = bodyAreas(DIMS, attitude);
  const geom = useMemo(() => ({ sunAreaM2: areas.sunAreaM2, radiatingAreaM2: areas.totalAreaM2, internalW: stored, earthIrWm2: earth ? Q_IR : 0, earthViewFactor: earth ? F_EARTH : 0, solarWm2: S }), [areas.sunAreaM2, areas.totalAreaM2, stored, earth]);
  const terms = balance({ ...geom, alpha: finish.alpha, epsilon: finish.epsilon });
  const emittedW = finish.epsilon * SIGMA * areas.totalAreaM2 * terms.tK ** 4;
  const band = useMemo(() => twoBandOf(finish), [finish]);
  const v = verdictOf(terms.tK - K);
  // the same box, every finish and attitude, Sun only (the matrix)
  const matrix = useMemo(() => FINISHES.map((f) => ({ f, T: ATTITUDES.map((a) => { const ar = bodyAreas(DIMS, a.id); return balance({ ...geom, sunAreaM2: ar.sunAreaM2, radiatingAreaM2: ar.totalAreaM2, alpha: f.alpha, epsilon: f.epsilon }).tK; }) })), [geom]);
  const sunOnly = (f: Finish, a: SunAttitude = "long-face") => { const ar = bodyAreas(DIMS, a); return balance({ alpha: f.alpha, epsilon: f.epsilon, sunAreaM2: ar.sunAreaM2, radiatingAreaM2: ar.totalAreaM2, solarWm2: S }).tK; };
  const white = finishById("white-paint"), cells = finishById("solar-cell"), gold = finishById("gold"), osr = finishById("osr");

  // the panel: steady state and two orbits
  const front = finishById(frontId), back = BACKS.find((b) => b.id === backId)!, material = materialById(materialId);
  const plate = useMemo(() => {
    const spec = { areaM2: PLATE_AREA, thicknessM: thicknessMm / 1000, material, front, back, sunCos: Math.cos((incidence * Math.PI) / 180), solarWm2: S };
    const pn = plateNetwork(spec);
    const ss = steadyState(pn.net, pn.heat());
    const heatAt = (t: number) => ((t % PERIOD) < SUNLIT ? pn.heat() : pn.heat(0));
    const run = runNetwork(pn.net, { T0K: [293.15, 293.15, 0], durationS: 2 * PERIOD, dtS: 2, heat: heatAt, recordEveryS: 30, method: "trbdf2" }); // stiff: metal equalises in ms
    const half = runNetwork(pn.net, { T0K: [293.15, 293.15, 0], durationS: 2 * PERIOD, dtS: 1, heat: heatAt, recordEveryS: 30, method: "trbdf2" });
    const stepDiff = Math.max(...run.samples.map((s, i) => Math.max(Math.abs(s.T[0]! - half.samples[i]!.T[0]!), Math.abs(s.T[1]! - half.samples[i]!.T[1]!))));
    const trace: PlateTrace[] = run.samples.map((s) => ({ t: s.t, front: s.T[0]!, back: s.T[1]! }));
    const absorbed = pn.heat()[0]!;
    const gRad = radiativeConductance(front.epsilon * PLATE_AREA, ss.T[0]!) + radiativeConductance(back.epsilon * PLATE_AREA, ss.T[1]!);
    const fr = trace.map((p) => p.front);
    return {
      pn, ss, run, stepDiff, trace, absorbed, gRad, tau: pn.C / gRad,
      flows: { absorbedW: absorbed, frontW: ss.flows[1]!, conductedW: ss.flows[0]!, backW: ss.flows[2]!, frontK: ss.T[0]!, backK: ss.T[1]! },
      swing: { min: Math.min(...fr.slice(fr.length / 2)), max: Math.max(...fr.slice(fr.length / 2)) },
    };
  }, [front, back, material, thicknessMm, incidence]);

  // live checks
  const checks = useMemo(() => {
    const T = terms.tK;
    const sb = integrate((l) => planckExitance(l, T), 1e-8, 1e-1) / (SIGMA * T ** 4) - 1;
    let lo = 0.2 * WIEN_B / T, hi = 5 * WIEN_B / T;
    for (let i = 0; i < 120; i++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (planckExitance(m1, T) < planckExitance(m2, T)) lo = m1; else hi = m2; }
    const wien = ((lo + hi) / 2) / peakWavelength(T) - 1;
    const aFit = twoBandAlpha(band) - finish.alpha, eFit = twoBandEpsilon(band, 300) - finish.epsilon;
    const aNum = (band.short * integrate(spectralIrradiance, 1e-8, band.cutM) + band.long * integrate(spectralIrradiance, band.cutM, 1e-1)) / S - finish.alpha;
    const resid = terms.inW - emittedW;
    const onIso = isothermAlpha(finish.epsilon, T, geom) - finish.alpha;
    const engineT = equilibriumTemperatureK({ solarAbsorbedW: terms.solarW, albedoAbsorbedW: 0, infraredAbsorbedW: terms.earthIrW, batteryStoredW: -terms.internalW, rfRadiatedW: 0 },
      { absorptivity: finish.alpha, emissivity: finish.epsilon, heatCapacityJPerK: BASE.thermal.heatCapacity, totalAreaM2: areas.totalAreaM2 });
    const { ss, flows, run, stepDiff, pn } = plate;
    const backBal = pn.G * (flows.frontK - flows.backK) - back.epsilon * SIGMA * PLATE_AREA * flows.backK ** 4;
    return [
      { name: "Planck integrates to σT⁴", pass: Math.abs(sb) < 1e-6, detail: `at ${c(T)}: ∫E_λ dλ / σT⁴ − 1 = ${sb.toExponential(1)}` },
      { name: "Wien's peak", pass: Math.abs(wien) < 1e-6, detail: `numerical peak ${((lo + hi) / 2 * 1e6).toFixed(3)} µm against b/T = ${(peakWavelength(T) * 1e6).toFixed(3)} µm; the Sun's ${(peakWavelength(T_SUN) * 1e6).toFixed(3)} µm` },
      { name: "Kirchhoff: one ε(λ) gives both α and ε", pass: Math.abs(aFit) < 1e-12 && Math.abs(eFit) < 1e-12 && Math.abs(aNum) < 1e-8, detail: `${finish.label}: ε(λ) ${band.short.toFixed(3)} below ${band.cutM * 1e6} µm, ${band.long.toFixed(3)} above; α from the solar spectrum, integrated: residual ${aNum.toExponential(1)}` },
      { name: "The balance closes at the equilibrium", pass: Math.abs(resid) < 1e-9 && Math.abs(onIso) < 1e-12, detail: `absorbed ${terms.inW.toFixed(4)} W = emitted ${emittedW.toFixed(4)} W (residual ${resid.toExponential(1)} W); the finish lies on its own isotherm` },
      { name: "The engine's one-node model agrees", pass: Math.abs(engineT - T) < 1e-9, detail: `thermal.ts equilibriumTemperatureK ${engineT.toFixed(6)} K against ${T.toFixed(6)} K` },
      { name: "The panel's steady state", pass: ss.residualW < 1e-9 && Math.abs(backBal) < 1e-9 && Math.abs(flows.frontW + flows.backW - flows.absorbedW) < 1e-9, detail: `Newton ${ss.iterations} iterations, residual ${ss.residualW.toExponential(1)} W; what crosses = what the back radiates (${backBal.toExponential(1)} W); out = in` },
      { name: "The panel's transient: ledger and step", pass: Math.abs(run.ledger.closureJ) < 1e-9 * Math.max(1, run.ledger.inJ) && stepDiff < 0.05, detail: `TR-BDF2 (stiff: through-thickness τ ${(plate.pn.C / 2 / plate.pn.G * 1000).toPrecision(2)} ms): stored − (in − out) = ${run.ledger.closureJ.toExponential(1)} J of ${run.ledger.inJ.toFixed(0)} J in; halving the 2 s step moves no temperature by more than ${stepDiff.toFixed(4)} K` },
    ];
  }, [terms, emittedW, band, finish, geom, areas.totalAreaM2, plate, back]);

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const finishChips = (ids: readonly string[], label: string) => (
    <div className="l21-chips" role="radiogroup" aria-label={label}>
      {ids.map((id) => <button data-analytics-id="l22radiation-optics-button-1" data-analytics-event="feature_use" key={id} type="button" role="radio" aria-checked={finishId === id} className="l21-chip" onClick={() => setFinishId(id)}>{SHORT[id]}</button>)}
    </div>
  );
  const attSeg = (
    <div className="ct-seg wrap" role="radiogroup" aria-label="Attitude to the Sun">
      {ATTITUDES.map((a) => <button data-analytics-id="l22radiation-optics-button-2" data-analytics-event="feature_use" key={a.id} type="button" role="radio" aria-checked={attitude === a.id} onClick={() => setAttitude(a.id)}>{a.short}</button>)}
    </div>
  );
  const tWhite = sunOnly(white), tCells = sunOnly(cells), tGold = sunOnly(gold), tOsr = sunOnly(osr);
  const plateWhite = balance({ alpha: white.alpha, epsilon: white.epsilon, sunAreaM2: 1, radiatingAreaM2: 1, solarWm2: S }).tK;
  const fSun = blackbodyFraction(BAND_CUT_M, T_SUN), f300 = blackbodyFraction(BAND_CUT_M, 300);
  const engineIsCells = BASE.thermal.absorptivity === cells.alpha && BASE.thermal.emissivity === cells.epsilon;

  const questions: Question[] = useMemo(() => [
    { id: "white", prompt: "A white-painted plate (α 0.18, ε 0.90) faces the Sun squarely; its back is perfectly insulated. About what temperature does it settle at?", options: ["About −10 °C", "About +60 °C", "About +125 °C", "About −150 °C"], answer: 0,
      explain: <>T = (α S / ε σ)^¼ = (0.18 × {S} / (0.90 × 5.67×10⁻⁸))^¼ = {plateWhite.toFixed(0)} K, {c(plateWhite)}. Only α/ε matters, and 0.2 is small.</> },
    { id: "kirchhoff", prompt: "For the same surface, how can α be 0.18 and ε 0.90?", options: ["Kirchhoff's law does not hold in space", "Both average the same spectral ε(λ), but over different spectra: sunlight near 0.5 µm, its own emission near 10 µm", "Paint absorbs more at night", "ε depends on the Sun's temperature"], answer: 1,
      explain: <>ε(λ) = α(λ) at every wavelength. White paint is reflective in the visible and black in the thermal infrared, and the two spectra barely overlap: {(fSun * 100).toFixed(1)} % of sunlight lies below {BAND_CUT_M * 1e6} µm, {(f300 * 100).toFixed(2)} % of a 300 K surface&apos;s emission.</> },
    { id: "eps", prompt: "Keep α, double ε. What happens to the equilibrium temperature (in kelvin)?", options: ["It halves", "It falls by about 16 %", "It falls by about 50 %", "Nothing"], answer: 1,
      explain: <>T ∝ (α/ε)^¼, so doubling ε multiplies T by 2^−¼ = 0.84: 300 K becomes 252 K.</> },
    { id: "plate", prompt: "Two 1.6 mm panels in the same sunlight: aluminium and glass-epoxy (FR-4). Which has the larger front-to-back temperature difference?", options: ["Aluminium", "FR-4, by a factor of hundreds", "The same", "Neither: radiation sets both faces equal"], answer: 1,
      explain: <>The heat crossing is about the same, and ΔT = Q L / (k A): aluminium conducts about {(materialById("al6061").conductivity / materialById("fr4").conductivity).toFixed(0)} times better than FR-4. Try both in Experiment.</> },
  ], [plateWhite, fSun, f300]);

  return (
    <LessonShell
      info={info}
      duration="45–55 min"
      summary={`Sunlight brings 1361 W on every square metre, yet a white-painted CT-REF-3U would settle near ${c(tWhite)} in full sunlight and a gold-plated one near ${c(tGold)}. What decides is not the Sun but the surface: what fraction of sunlight it absorbs, how well it radiates in the infrared, and how much of it the Sun can see.`}
      objectives={[
        "Explain solar absorptance and infrared emittance as one spectral property averaged over two spectra (Kirchhoff), and why they can differ.",
        "Compute the radiative equilibrium temperature of a plate and of the 3U body for a finish and an attitude.",
        "Read an α–ε design map: isotherms are straight lines, and α/ε alone sets the temperature when nothing else heats the body.",
        "Compare conduction through a panel with radiation from its faces, and estimate a panel's thermal time constant.",
        "Check every number against Planck's law, the engine's own thermal model and an independent network solver.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="the spacecraft at its equilibrium temperature" className="l01-hero-fs">
            {webgl && heroVisible ? <HardwareStage label={`CT-REF-3U as one thermal node: ${finish.label}, ${c(terms.tK)}.`} className="ct-stage-fill" look="cinematic" uniformColor={temperatureColor(terms.tK - K)} explode={0} reducedMotion={reduced} autoRotate={!reduced} insets={{ top: 0, bottom: 0 }} /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Sun /> Same sunlight, another surface</p>
          {finishChips(HERO_FINISHES, "Surface finish")}
          <div className="l10-hero-readouts">
            <div><span>Equilibrium</span><b data-metric="l22-hero-t" data-value={terms.tK - K} style={{ color: temperatureInk(terms.tK - K) }}>{c(terms.tK)}</b></div>
            <div><span>Verdict</span><b style={{ color: v.color }}>{v.word}</b></div>
            <div><span><span className="ct-nc">α/ε</span> ratio</span><b data-metric="l22-hero-ratio" data-value={finish.alpha / finish.epsilon}>{(finish.alpha / finish.epsilon).toFixed(2)}</b></div>
          </div>
          <div className="l22-scale" aria-hidden="true"><i style={{ background: THERMAL_GRADIENT_CSS }} /><span>{THERMAL_RANGE_C[0]} °C</span><span>{THERMAL_RANGE_C[1]} °C</span></div>
          <p className="l01-def">{finish.label}: α {finish.alpha.toFixed(2)}, ε {finish.epsilon.toFixed(2)}. {att.label}, Sun only, no internal heat. One thermal node: the whole spacecraft is shown at one temperature, its colour clamped to the scale.</p>
        </div>
      }
      visual={(active) => {
        if (active === "wonder" || active === "research") return (
          <div className="l01-visual"><FullscreenFrame label="the spacecraft at its equilibrium temperature" className="l01-fs">
            {webgl ? <HardwareStage label={`CT-REF-3U as one thermal node at ${c(terms.tK)}.`} className="ct-stage-fill" look="cinematic" uniformColor={temperatureColor(terms.tK - K)} explode={0} reducedMotion={reduced} insets={{ top: 0, bottom: 40 }} /> : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the α–ε map carries the study.</p></div>}
            <div className="l05-hud"><b style={{ color: temperatureInk(terms.tK - K) }}>{c(terms.tK)} · {v.word}</b><span>{finish.label} · {att.short.toLowerCase()}</span></div>
          </FullscreenFrame></div>
        );
        if (active === "understand" || active === "derive") return (
          <div className="l01-visual"><FullscreenFrame label="two spectra" className="l01-fs">
            <div className="l13-wrap"><SpectraView finish={finish} band={band} terms={terms} emittedW={emittedW} attitudeLabel={att.label} /></div>
          </FullscreenFrame></div>
        );
        if (active === "experiment" || active === "validate") return (
          <div className="l01-visual"><FullscreenFrame label="a panel in sunlight" className="l01-fs">
            <div className="l13-wrap"><PlateView flows={plate.flows} trace={plate.trace} periodS={PERIOD} sunlitS={SUNLIT} incidenceDeg={incidence} label={`10 × 10 cm panel · ${SHORT[front.id]} front, ${back.id === "mli" ? "MLI" : SHORT[back.id]} back · ${material.label}`} thicknessLabel={`${thicknessMm.toFixed(1)} mm`} /></div>
          </FullscreenFrame></div>
        );
        return (
          <div className="l01-visual"><FullscreenFrame label="the α–ε map" className="l01-fs">
            <div className="l13-wrap"><AlphaEpsChart finishes={FINISHES} selected={finishId} geom={geom} attitudeLabel={att.short.toLowerCase()} /></div>
          </FullscreenFrame></div>
        );
      }}
      models={["thermal.one-node.l1", "environment.eclipse.cylindrical.l1"]}
      references={["Rickman2023", "KoppLean2011", "CDS 14.1"]}
      extraReferences={[
        { key: "gilmore", citation: "D. G. Gilmore (ed.), Spacecraft Thermal Control Handbook, Vol. I: Fundamental Technologies, 2nd ed., The Aerospace Press / AIAA, 2002.", supports: "Solar absorptance and infrared emittance of spacecraft finishes (Appendix A); radiative balance, MLI effective emittance.", status: "Not yet verified" },
        { key: "henninger", citation: "J. H. Henninger, Solar Absorptance and Thermal Emittance of Some Common Spacecraft Thermal-Control Coatings, NASA Reference Publication 1121, 1984.", supports: "Measured α and ε of paints, anodised aluminium, metals, mirrors and films; their variation with process.", status: "Not yet verified" },
        { key: "incropera", citation: "F. P. Incropera, D. P. DeWitt, T. L. Bergman and A. S. Lavine, Fundamentals of Heat and Mass Transfer, 7th ed., Wiley, 2011, ch. 12.", supports: "Planck's law, Wien's law, blackbody band fractions, Kirchhoff's law, grey and diffuse surfaces; conduction G = kA/L.", status: "Not yet verified" },
        { key: "iau", citation: "IAU 2015 Resolution B3 on recommended nominal conversion constants for selected solar and planetary properties.", supports: "The Sun's nominal effective temperature 5772 K and radius 6.957 × 10⁸ m.", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="Full sunlight, freezing cold." lead={`In low Earth orbit the Sun delivers ${S} W on every square metre facing it, more than at noon on any beach. Yet the same 3U box, in the same sunlight, can settle anywhere from ${c(tOsr)} to ${c(tGold)}.`}>
        <p className="ct-body">Choose a finish in the panel beside the satellite. With its solar cells (the engine&apos;s own α {BASE.thermal.absorptivity}, ε {BASE.thermal.emissivity}) and one long face to the Sun, the body settles near {c(tCells)}; painted white, near {c(tWhite)}; gold-plated, near {c(tGold)}. The Sun did not change. This study finds out what did.</p>
      </Stage>

      <Stage id="observe" title="Read the α–ε map." lead="Each dot is a finish; each line an isotherm of this body in this attitude: every finish on a line settles at its temperature.">
        {finishChips(FINISHES.map((f) => f.id), "Surface finish")}
        {attSeg}
        <div className="l01-controls">
          <Slider label="Heat from stored energy (battery)" value={stored} min={0} max={5} step={0.1} onChange={setStored} format={(x) => `${x.toFixed(1)} W`} />
          <label className="ct-check"><input data-analytics-id="l22radiation-optics-input-1" data-analytics-event="parameter_change" type="checkbox" checked={earth} onChange={(e) => setEarth(e.target.checked)} /> Earth below: its infrared, {Q_IR} W/m², view factor {F_EARTH.toFixed(3)} at {(BASE.orbit.altitude / 1000).toFixed(0)} km</label>
        </div>
        <p className="l21-verdict-line" style={{ ["--v" as string]: v.color }} data-metric="l22-verdict" data-value={v.word}><i aria-hidden="true" />{finish.label}: {c(terms.tK, 1)} · {v.word}<span>{att.label}; the Sun sees {(areas.sunAreaM2 * 1e4).toFixed(0)} cm² of the {(areas.totalAreaM2 * 1e4).toFixed(0)} cm² that radiate ({areas.note})</span></p>
        <div className="l14-readouts">
          <Readout label="Solar absorptance α" value={finish.alpha} d={2} tone="solar" src="SPEC" note="representative" />
          <Readout label="Infrared emittance ε" value={finish.epsilon} d={2} tone="data" src="SPEC" note="representative" />
          <Readout label="Absorbed" value={terms.inW} unit="W" d={2} tone="power" m="l22-in" />
          <Readout label="Equilibrium" value={terms.tK - K} unit="°C" d={1} tone={terms.tK - K < BAND_C[0] ? "data" : terms.tK - K > BAND_C[1] ? "fault" : "nominal"} m="l22-t" />
        </div>
        <Note kind="assumption" title="Where heat comes from">Electronics powered by the solar cells add nothing: that power was absorbed sunlight already, and it ends up as heat inside the same node (the engine&apos;s heat ledger, spec/models/thermal.md). Only energy brought from elsewhere, here the battery, adds heat. Albedo is left out: it depends on where the Sun is under the spacecraft (Study 23).</Note>
        <h3 className="ct-h3 l21-h3">Every finish, every attitude</h3>
        <div className="ct-table-wrap">
          <table className="ct-table l22-matrix">
            <caption className="ct-sr">Equilibrium temperature of the 3U body for every finish and attitude, with the heat and Earth settings above</caption>
            <thead><tr><th scope="col">Finish</th>{ATTITUDES.map((a) => <th key={a.id} scope="col">{a.short}</th>)}</tr></thead>
            <tbody>
              {matrix.map((r) => <tr key={r.f.id} className={r.f.id === finishId ? "on" : ""}>
                <th scope="row"><button data-analytics-id="l22radiation-optics-button-3" data-analytics-event="feature_use" type="button" className="l22-rowbtn" onClick={() => setFinishId(r.f.id)} aria-pressed={r.f.id === finishId}>{SHORT[r.f.id]}</button></th>
                {r.T.map((t, i) => <td key={i} className={`num${ATTITUDES[i]!.id === attitude && r.f.id === finishId ? " sel" : ""}`} style={{ ["--tc" as string]: temperatureInk(t - K, 0.12) }}><i aria-hidden="true" />{c(t).replace(/\s°C$/, "")}</td>)}
              </tr>)}
            </tbody>
          </table>
        </div>
        <p className="ct-small">°C, one thermal node, the engine&apos;s geometry ({DIMS.map((d) => (d * 1000).toFixed(1)).join(" × ")} mm). The finish values are representative of their class (range boxes on the map), not of one product.</p>
      </Stage>

      <Stage id="understand" title="Two spectra, one surface." lead="Six ideas.">
        <Ideas items={[
          { key: "two", title: "Two kinds of light", body: <p>Everything radiates, with a spectrum set by its temperature (Planck). The Sun, at 5772 K, peaks at {(peakWavelength(T_SUN) * 1e6).toFixed(2)} µm, in the visible; a spacecraft near room temperature peaks near {(peakWavelength(300) * 1e6).toFixed(1)} µm, in the thermal infrared. {(fSun * 100).toFixed(1)} % of sunlight lies below {BAND_CUT_M * 1e6} µm; {(f300 * 100).toFixed(2)} % of a 300 K surface&apos;s emission does.</p> },
          { key: "kirchhoff", title: "One property, two numbers", body: <p>A surface absorbs at each wavelength exactly as well as it emits there: α(λ) = ε(λ) (Kirchhoff). Its solar absorptance α is that curve averaged over sunlight; its infrared emittance ε, over its own emission. White paint is reflective in the visible and black in the infrared: α {white.alpha}, ε {white.epsilon}. Polished metal is the opposite kind: it emits poorly.</p> },
          { key: "balance", title: "The balance", body: <p>In equilibrium the body loses what it gains: α S A_sun (+ Earth&apos;s infrared + stored energy) = ε σ A T⁴. With nothing else, T = (α/ε · S A_sun / σA)^¼. Doubling ε lowers T by 16 %; doubling α raises it by 19 %. For {finish.label.toLowerCase()} here: {terms.inW.toFixed(2)} W in, {c(terms.tK)}.</p> },
          { key: "area", title: "What the Sun sees", body: <p>Absorption scales with the area the Sun sees; emission with the whole surface. A long face is {(bodyAreas(DIMS, "long-face").sunAreaM2 / areas.totalAreaM2 * 100).toFixed(0)} % of the 3U&apos;s area; an end face {(bodyAreas(DIMS, "end-face").sunAreaM2 / areas.totalAreaM2 * 100).toFixed(1)} %; tumbling averages exactly a quarter (Cauchy). Turn the end to the Sun and solar cells fall to {c(sunOnly(cells, "end-face"))}.</p> },
          { key: "conduction", title: "Conduction", body: <p>Inside a solid, heat flows down the temperature gradient: Q = k A ΔT / L (Fourier), a conductance G = kA/L. Aluminium conducts {materialById("al6061").conductivity} W/(m K); glass-epoxy board {materialById("fr4").conductivity}. A 1.6 mm aluminium panel of 10 × 10 cm has G = {((materialById("al6061").conductivity * PLATE_AREA) / 0.0016).toFixed(0)} W/K; the same in FR-4, {((materialById("fr4").conductivity * PLATE_AREA) / 0.0016).toFixed(2)} W/K.</p> },
          { key: "linear", title: "Radiation as a conductance", body: <p>Near a temperature T, radiation behaves like a conductance 4εσT³ per square metre: {radiativeConductance(1, 300).toFixed(1)} W/(m² K) for a black surface at 300 K. It sets how fast things change: the 3U body (C = {BASE.thermal.heatCapacity} J/K) has a radiative time constant of {(BASE.thermal.heatCapacity / radiativeConductance(finish.epsilon * areas.totalAreaM2, terms.tK) / 3600).toFixed(1)} h at {c(terms.tK)}; a thin panel, minutes.</p> },
        ]} />
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">The Sun&apos;s light and a spacecraft&apos;s own glow are different colours of light. A surface can soak up one and give off the other at very different rates; that ratio, more than the sunshine, decides how warm it gets.</p></OnlyAt>
      </Stage>

      <Stage id="derive" title="From Planck to the plate." lead="Five steps, with this finish's numbers.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "\\begin{gathered} E_{b,\\lambda} = \\frac{2\\pi h c^2}{\\lambda^5\\,(e^{hc/\\lambda k T} - 1)} \\\\ \\int_0^\\infty E_{b,\\lambda}\\,d\\lambda = \\sigma T^4, \\quad \\lambda_{max} T = b \\end{gathered}", say: <>Planck, Stefan–Boltzmann and Wien (b = {(WIEN_B * 1e6).toFixed(1)} µm K). The Sun&apos;s peak: {(peakWavelength(T_SUN) * 1e6).toFixed(3)} µm; this surface at {c(terms.tK)}: {(peakWavelength(terms.tK) * 1e6).toFixed(2)} µm.</> },
            { tex: "\\begin{gathered} \\alpha = \\frac{\\int \\varepsilon(\\lambda)\\, E_{\\odot,\\lambda}\\,d\\lambda}{\\int E_{\\odot,\\lambda}\\,d\\lambda} \\\\ \\varepsilon(T) = \\frac{\\int \\varepsilon(\\lambda)\\, E_{b,\\lambda}(T)\\,d\\lambda}{\\sigma T^4} \\end{gathered}", say: <>One ε(λ), two averages. With two bands cut at {BAND_CUT_M * 1e6} µm, ε(λ) = {band.short.toFixed(3)} below and {band.long.toFixed(3)} above reproduces α {finish.alpha} and ε {finish.epsilon} exactly.</> },
            { tex: "\\begin{gathered} \\alpha S A_{sun} + \\varepsilon q_{IR} F A + Q = \\varepsilon \\sigma A T^4 \\\\ T = \\left( \\frac{\\alpha S A_{sun} + \\varepsilon q_{IR} F A + Q}{\\varepsilon \\sigma A} \\right)^{1/4} \\end{gathered}", say: <>Here {terms.solarW.toFixed(2)} W of sunlight{earth ? `, ${terms.earthIrW.toFixed(2)} W of Earth infrared` : ""}{stored ? `, ${stored.toFixed(1)} W stored energy` : ""} over {(areas.totalAreaM2 * 1e4).toFixed(0)} cm²: {terms.tK.toFixed(1)} K, {c(terms.tK, 1)}.</> },
            { tex: "\\begin{aligned} \\alpha = {} & \\varepsilon \\, \\frac{(\\sigma T^4 - q_{IR} F)\\, A}{S A_{sun}} \\\\ & - \\frac{Q}{S A_{sun}} \\end{aligned}", say: <>An isotherm in the α–ε plane is a straight line; without Earth and stored energy it passes through the origin, and only α/ε matters.</> },
            { tex: "\\begin{gathered} G = \\frac{k A}{L} \\\\ \\alpha_f S \\cos\\theta\\, A = \\varepsilon_f \\sigma A T_f^4 + G (T_f - T_b) \\\\ G (T_f - T_b) = \\varepsilon_b \\sigma A T_b^4 \\end{gathered}", say: <>The panel of Experiment: {material.label}, {thicknessMm.toFixed(1)} mm, G = {plate.pn.G.toFixed(plate.pn.G < 10 ? 2 : 0)} W/K. Front {c(plate.flows.frontK, 1)}, back {c(plate.flows.backK, 1)}.</> },
          ]} />
          <AtLevel min="research">
            <Derivation label="Linearised radiation and the time constant" steps={[
              { tex: "\\begin{gathered} \\varepsilon\\sigma A (T^4 - T_0^4) \\approx 4\\varepsilon\\sigma A T_0^3\\,(T - T_0) \\\\ \\tau = \\frac{C}{4 \\varepsilon \\sigma A T_0^3} \\end{gathered}", say: <>The panel: C = {plate.pn.C.toFixed(1)} J/K against {plate.gRad.toFixed(3)} W/K of radiative conductance, τ ≈ {(plate.tau / 60).toFixed(1)} min. Its conduction across, {plate.pn.G.toFixed(2)} W/K, is {(plate.pn.G / plate.gRad).toFixed(0)} times larger: {plate.pn.G / plate.gRad > 10 ? "the panel is nearly isothermal through its thickness" : "the faces differ"}.</> },
              { tex: "\\begin{gathered} \\frac{d\\varepsilon}{dT} = (\\varepsilon_s - \\varepsilon_l)\\, \\frac{dF(0 \\to \\lambda_c T)}{dT} \\end{gathered}", say: <>ε changes with the surface&apos;s own temperature as its emission shifts to shorter wavelengths: for {finish.label.toLowerCase()}, ε is {twoBandEpsilon(band, 200).toFixed(4)} at −73 °C and {twoBandEpsilon(band, 400).toFixed(4)} at +127 °C in the two-band model.</> },
            ]} />
          </AtLevel>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">The surface absorbs a share of the sunlight and glows away heat in proportion to the fourth power of its temperature. It warms until the two are equal. Change either share and the balance point moves: that is the whole calculation.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="Optics and networks, in code." lead="Two new engine modules, each checked against closed forms.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts["planck-exitance"].ts} extra={[
            { label: "Two bands", lang: "TypeScript", excerpt: excerpts["two-band"].ts },
            { label: "Balance", lang: "TypeScript", excerpt: excerpts["radiative-balance"].ts },
            { label: "Finishes", lang: "TypeScript", excerpt: excerpts.finishes.ts },
            { label: "Network", lang: "TypeScript", excerpt: excerpts["network-rates"].ts },
            { label: "RK4 + ledger", lang: "TypeScript", excerpt: excerpts["network-run"].ts },
            { label: "Steady state", lang: "TypeScript", excerpt: excerpts["steady-state"].ts },
            { label: "Panel", lang: "TypeScript", excerpt: excerpts.plate.ts },
            { label: "Engine L1", lang: "TypeScript", excerpt: excerpts.thermal.ts },
          ]} />
          <Note kind="honest" title="What is new and how it is checked"><span className="ct-mono">thermal-optics.ts</span>: Planck, the blackbody band fraction (two exact series), the finishes and their two-band ε(λ), the balance and its isotherms; <span className="ct-mono">thermal-optics.test.ts</span> (6) checks σT⁴, tabulated band fractions, Wien, every finish&apos;s α against the solar spectrum and Cauchy&apos;s A/4. <span className="ct-mono">thermal-network.ts</span>: lumped nodes, conduction and radiation links, RK4 and (for stiff networks such as a metal panel, which equalises through its thickness in milliseconds) TR-BDF2, both with an energy ledger, and a Newton steady state; <span className="ct-mono">thermal-network.test.ts</span> (7) checks the exponential and radiative-cooling exact solutions, fourth- and second-order convergence, the ledger, a two-node closed form, the panel&apos;s limits and TR-BDF2 against a fine RK4 run. The mission run keeps its one-node L1 model{engineIsCells ? " (its α and ε are the solar-cell finish)" : ""}.</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">The code computes how much sunlight a surface takes in and how strongly it glows, then finds the temperature where they balance. A second part links several pieces of a spacecraft and steps their temperatures through time.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="A panel in the Sun." lead="A 10 × 10 cm panel, sunlit on its front, radiating from both faces, conducting through its thickness. Steady state and two orbits.">
        <div className="l01-controls">
          <label className="ct-field"><span className="ct-field-head">Front (sunlit)</span>
            <select data-analytics-id="l22radiation-optics-select-1" data-analytics-event="parameter_change" className="ct-select" value={frontId} onChange={(e) => setFrontId(e.target.value)}>{FINISHES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
          </label>
          <label className="ct-field"><span className="ct-field-head">Back (to space)</span>
            <select data-analytics-id="l22radiation-optics-select-2" data-analytics-event="parameter_change" className="ct-select" value={backId} onChange={(e) => setBackId(e.target.value)}>{BACKS.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select>
          </label>
          <label className="ct-field"><span className="ct-field-head">Material</span>
            <select data-analytics-id="l22radiation-optics-select-3" data-analytics-event="parameter_change" className="ct-select" value={materialId} onChange={(e) => setMaterialId(e.target.value)}>{MATERIALS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
          </label>
          <Slider label="Thickness" value={thicknessMm} min={0.5} max={10} step={0.1} onChange={setThicknessMm} format={(x) => `${x.toFixed(1)} mm`} />
          <Slider label="Sun incidence" value={incidence} min={0} max={85} step={1} onChange={setIncidence} format={(x) => `${x}°`} />
        </div>
        <div className="l14-readouts">
          <Readout label="Front, steady sunlight" value={plate.flows.frontK - K} unit="°C" d={1} tone="solar" m="l22-front" />
          <Readout label="Back" value={plate.flows.backK - K} unit="°C" d={1} tone="data" m="l22-back" />
          <Readout label="Across the plate" value={plate.flows.frontK - plate.flows.backK} unit="K" d={plate.flows.frontK - plate.flows.backK < 0.1 ? 3 : 1} tone="power" m="l22-dt" />
          <Readout label="Time constant" value={plate.tau / 60} unit="min" d={1} tone="eclipse" />
        </div>
        <p className="ct-small">Conduction across: G = {plate.pn.G.toFixed(plate.pn.G < 10 ? 2 : 0)} W/K; radiation from both faces, linearised: {plate.gRad.toFixed(3)} W/K. Through the orbit the front swings from {c(plate.swing.min)} at the end of eclipse to {c(plate.swing.max)} in sunlight.</p>
        <LineChart title="Face temperatures through two orbits (from sunrise, 20 °C)" xLabel="time" xUnit="min" yLabel="temperature" yUnit="°C" fluid table
          series={[
            { id: "f", label: "front", color: "#ffc53d", points: plate.trace.filter((_, i) => i % 2 === 0).map((p) => ({ x: p.t / 60, y: p.front - K })) },
            { id: "b", label: "back", color: "#7cc8ff", points: plate.trace.filter((_, i) => i % 2 === 0).map((p) => ({ x: p.t / 60, y: p.back - K })) },
          ]} />
        <p className="ct-small">Try: FR-4 at 1.6 mm (the faces part); an MLI back (the front heats up, nothing leaves behind); white paint in front (cold in full sunlight); 60° incidence (cos 60° = 0.5: half the sunlight).</p>
        <div className="ct-grid-2">
          <Launch href="/research/sunlight-eclipse-perturbations" title="Study 12: sunlight and eclipse" kind="lesson">Where the eclipse in these orbits comes from.</Launch>
          <Launch href={links.hardware} title="Hardware explorer" kind="hardware">The panels, the structure and their materials.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the radiation physics." lead="Run live on the finish, attitude and panel you chose.">
        <div className="l14-checks">{checks.map((x) => <div key={x.name} className={`ctk-check l14-check ${x.pass ? "pass" : "fail"}`}><span className={`ct-chip ${x.pass ? "nominal" : "fault"}`}><i />{x.pass ? "Pass" : "Fail"}</span><span><b>{x.name}</b><small>{x.detail}</small></span><span /></div>)}</div>
        <Note kind="limitation">Diffuse, two-band surfaces (real ε(λ) is a curve, and specular finishes such as OSR reflect directionally); representative α and ε at beginning of life (they degrade in orbit); the body as one isothermal node (its sunlit face is in fact hotter: Study 23); no albedo; room-temperature conductivities; no contact resistance between parts; the panel exchanges heat only with deep space, not with the spacecraft behind it.</Note>
      </Stage>

      <Stage id="research" title="Beyond the beginning of life." lead="Open questions.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Ageing radiators</h3><p>Ultraviolet light and atomic oxygen raise white paint&apos;s α over the years. At α 0.35 the white-painted body would sit at {c(balance({ alpha: 0.35, epsilon: white.epsilon, sunAreaM2: bodyAreas(DIMS, "long-face").sunAreaM2, radiatingAreaM2: areas.totalAreaM2, solarWm2: S }).tK)} instead of {c(tWhite)}. Which end-of-life α should a radiator be sized for?</p><span className="ct-chip data">thermal-optics.ts</span></li>
          <li><h3 className="ct-h3">Real spectra</h3><p>Replace the two bands with measured ε(λ) curves and the solar blackbody with the ASTM E-490 spectrum. How much do α and ε(T) move?</p><span className="ct-chip warning">Data needed (spectral reflectance)</span></li>
          <li><h3 className="ct-h3">Directional surfaces</h3><p>Metals emit more at grazing angles; mirrors reflect specularly. When does the diffuse assumption fail for a CubeSat radiator?</p><span className="ct-chip warning">Model change (directional ε)</span></li>
          <li><h3 className="ct-h3">How good is MLI?</h3><p>Repeat the panel with an MLI back of effective ε 0.01 and 0.05. How sensitive is the front temperature to seams and pins?</p><span className="ct-chip data">thermal-network.ts</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
