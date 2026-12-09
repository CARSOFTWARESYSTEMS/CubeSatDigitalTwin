"use client";
// Study 13 · Solar Energy Engineering · "Solar radiation and photovoltaic physics"
//
// From 1361 W/m² to watts on CT-REF-3U's bus: the solar spectrum (blackbody approximation at
// 1 AU scaled to the engine's irradiance, solar-spectrum.ts), why one bandgap wastes most of it and
// how a triple junction splits it (current matching), and the cell itself: the Azur 3G30 single-diode
// model fitted to its datasheet (eps/pv.ts, H2 workstream) with irradiance and temperature, the I–V
// and P–V curves, fill factor and efficiency, compared with the engine's L1 constant-efficiency model.
import { useMemo, useRef, useState } from "react";
import { AZUR_3G30_BOL, cellAt, cellCurrent, cellMpp, cellVoltage, EPS_L2_PARAMETERS, julianDate, referenceCell, scenarioParameters, sunPosition } from "@cubetwin/core";
import { HardwareStage } from "@cubetwin/three";
import { bandPower, irradianceAt, junctionStack, TSI, ultimateEfficiency } from "../../../core/src/solar-spectrum";
import excerpts from "../generated/excerpts.json";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import IVCurve, { curve } from "./l13/IVCurve";
import SpectrumView from "./l13/SpectrumView";

const NOMINAL = scenarioParameters("nominal");
const JD0 = julianDate(NOMINAL.epochUtc);
const AREA = EPS_L2_PARAMETERS.pvCell.cellArea.value; // m², one cell
const NCELLS = EPS_L2_PARAMETERS.string.cellsInSeries.value;
const DS = AZUR_3G30_BOL;
const efficiency = (pW: number, g: number) => pW / (g * AREA);

export default function L13SolarPhotovoltaics({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const cell = useMemo(() => referenceCell(), []);
  const [g, setG] = useState(TSI);
  const [t, setT] = useState(28);
  const now = useMemo(() => curve(cell, g, t, 80), [cell, g, t]);
  const [heroT, setHeroT] = useState(28);
  const hero = useMemo(() => curve(cell, TSI, heroT, 40), [cell, heroT]);
  const [top, setTop] = useState(1.9);
  const gaps: [number, number, number] = [top, 1.4, 0.67];
  const stack = useMemo(() => junctionStack(gaps), [top]); // eslint-disable-line react-hooks/exhaustive-deps
  const [part, setPart] = useState<"craft" | "panel" | "cell">("cell");
  const partId = { craft: null, panel: "solar-px", cell: "solar-px/cell-3" }[part];

  /* experiment data */
  const tempSweep = useMemo(() => Array.from({ length: 29 }, (_, k) => -40 + k * 5).map((tc) => ({ tc, p1361: cellMpp(cellAt(cell, TSI, tc)).pW * NCELLS, p1000: cellMpp(cellAt(cell, 1000, tc)).pW * NCELLS })), [cell]);
  const l1Face = TSI * NOMINAL.solar.cellAreaPerLongFace * NOMINAL.solar.cellEfficiency; // engine L1 at normal incidence (before conversion)
  const gapSweep = useMemo(() => Array.from({ length: 25 }, (_, k) => 1.55 + k * 0.03).map((eg) => ({ eg, eff: junctionStack([eg, 1.4, 0.67]).idealEfficiency })), []);
  const singleSweep = useMemo(() => Array.from({ length: 29 }, (_, k) => 0.6 + k * 0.05).map((eg) => ({ eg, eff: ultimateEfficiency(eg) })), []);
  const year = useMemo(() => Array.from({ length: 74 }, (_, k) => k * 5).map((d) => { const s = irradianceAt(sunPosition(JD0 + d).distanceM); return { d, s, p: cellMpp(cellAt(cell, s, 28)).pW * NCELLS }; }), [cell]);

  /* validation */
  const checks = useMemo(() => {
    const r = cellAt(cell, DS.gRefWm2, DS.tRefC), m = cellMpp(r);
    const voc = cellVoltage(r, 0), isc = cellCurrent(r, 0);
    const dv = (cellVoltage(cellAt(cell, DS.gRefWm2, DS.tRefC + 10), 0) - cellVoltage(cellAt(cell, DS.gRefWm2, DS.tRefC - 10), 0)) / 20;
    const di = (cellCurrent(cellAt(cell, DS.gRefWm2, DS.tRefC + 10), 0) - cellCurrent(cellAt(cell, DS.gRefWm2, DS.tRefC - 10), 0)) / 20;
    const eff = efficiency(m.pW, DS.gRefWm2);
    const integral = bandPower(100e-9, 100e-6);
    let best = 0; for (let e = 0.6; e <= 2; e += 0.02) best = Math.max(best, ultimateEfficiency(e));
    return [
      { name: "Datasheet points reproduced", pass: Math.abs(voc - DS.vocV) < 1e-6 && Math.abs(isc - DS.iscA) < 1e-6 && Math.abs(m.vV - DS.vmpV) / DS.vmpV < 0.005 && Math.abs(m.iA - DS.impA) / DS.impA < 0.005, detail: `Voc ${voc.toFixed(4)} V (${DS.vocV}), Isc ${isc.toFixed(4)} A (${DS.iscA}), Vmp ${m.vV.toFixed(3)} V (${DS.vmpV}), Imp ${m.iA.toFixed(3)} A (${DS.impA})` },
      { name: "Efficiency at the datasheet condition is 29.5 %", pass: Math.abs(eff - 0.295) < 0.003, detail: `${(m.pW * 1000).toFixed(0)} mW / (${DS.gRefWm2} W/m² × ${(AREA * 1e4).toFixed(2)} cm²) = ${(eff * 100).toFixed(2)} %` },
      { name: "Temperature coefficients within 5 % of the datasheet", pass: Math.abs(dv - DS.kVVperK) / Math.abs(DS.kVVperK) < 0.05 && Math.abs(di - DS.kIAperK) / DS.kIAperK < 0.05, detail: `dVoc/dT ${(dv * 1000).toFixed(2)} mV/K (${DS.kVVperK * 1000}); dIsc/dT ${(di * 1000).toFixed(3)} mA/K (${DS.kIAperK * 1000})` },
      { name: "The scaled spectrum integrates to the engine's 1361 W/m²", pass: Math.abs(integral - TSI) / TSI < 2e-4, detail: `∫E dλ over 0.1–100 µm = ${integral.toFixed(2)} W/m²` },
      { name: "Single-junction ultimate efficiency ≈ 44 %", pass: best > 0.43 && best < 0.45, detail: `max over 0.6–2.0 eV: ${(best * 100).toFixed(1)} % (Shockley–Queisser's ultimate efficiency)` },
    ];
  }, [cell]);

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const [guess, setGuess] = useState<number | null>(null);
  const pTemp = (tc: number) => cellMpp(cellAt(cell, TSI, tc)).pW;

  const questions: Question[] = useMemo(() => [
    { id: "gap", prompt: "Why can no single-junction cell convert all of sunlight?", options: ["Glass reflects it", "Photons below the gap pass through and the energy above the gap becomes heat", "The Sun is too far", "Electrons are too slow"], answer: 1,
      explain: <>Each absorbed photon delivers at most the gap energy. Even ideally that caps a single junction at about 44 % of a blackbody Sun (Validate), and real cells lose more.</> },
    { id: "hot", prompt: "The cell warms from 28 °C to 80 °C in sunlight. What happens to its maximum power?", options: ["It rises because Isc rises", `It falls, by about ${(100 * (1 - pTemp(80) / pTemp(28))).toFixed(0)} % here, because Voc drops faster than Isc rises`, "Nothing", "It doubles"], answer: 1,
      explain: <>Voc falls {(-DS.kVVperK * 1000).toFixed(1)} mV per kelvin while Isc rises only {(DS.kIAperK * 1000).toFixed(2)} mA per kelvin; the model gives {(pTemp(28) * 1000).toFixed(0)} → {(pTemp(80) * 1000).toFixed(0)} mW per cell.</> },
    { id: "match", prompt: "In a series triple-junction cell, which junction sets the current?", options: ["The top one, always", "The one that absorbs the fewest photons (current matching)", "The bottom one, always", "The sum of all three"], answer: 1,
      explain: <>Series junctions carry one current, so the smallest photocurrent limits the stack: here the {["top", "middle", "bottom"][stack.limitedBy]} junction at {(stack.stackCurrentAm2 / 10).toFixed(1)} mA/cm².</> },
    { id: "dim", prompt: "Irradiance halves. What happens to Isc and Voc?", options: ["Both halve", "Isc halves; Voc drops only slightly (logarithmically)", "Voc halves; Isc stays", "Neither changes"], answer: 1,
      explain: <>Isc is proportional to the photocurrent; Voc ≈ a ln(I_ph/I₀) falls by a·ln 2 ≈ {(cellVoltage(cellAt(cell, TSI, 28), 0) - cellVoltage(cellAt(cell, TSI / 2, 28), 0)).toFixed(3)} V.</> },
  ], [cell, stack]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <LessonShell
      info={info}
      duration="45–55 min"
      summary="Sunlight arrives at 1361 W/m², spread over a rainbow of photon energies. A solar cell turns some of those photons into electrons, and only part of each photon's energy survives. The best space cells reach about 30 %. Here is where the other 70 % goes."
      objectives={[
        "Describe the solar spectrum at 1 AU and the 1361 W/m² total, and how it changes over the year (1/d²).",
        "Explain bandgaps: what one junction absorbs, what it wastes, and why triple-junction cells stack three gaps (current matching).",
        "Read a cell's I–V and P–V curves: Isc, Voc, maximum power point, fill factor, efficiency.",
        "Predict how irradiance and temperature move the curve, with the single-diode model fitted to the Azur 3G30 datasheet.",
        "Compare the engine's constant-efficiency model with the temperature-dependent cell model.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="solar cell" className="l01-hero-fs">
            {webgl && heroVisible ? <HardwareStage label="A triple-junction cell on CT-REF-3U's +X panel." className="ct-stage-fill" look="cinematic" focus="solar-px/cell-3" selectedPart="solar-px/cell-3" explode={0.2} reducedMotion={reduced} autoRotate={!reduced} insets={{ top: 0, bottom: 0 }} /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Sun /> 1361 W/m² in, how much out?</p>
          <Slider label="Cell temperature" value={heroT} min={-40} max={100} step={1} onChange={setHeroT} format={(v) => `${v} °C`} />
          <div className="l10-hero-readouts">
            <div><span>Efficiency</span><b data-metric="l13-hero-eff" data-value={efficiency(hero.mpp.pW, TSI)}>{(efficiency(hero.mpp.pW, TSI) * 100).toFixed(1)} %</b></div>
            <div><span>Per cell</span><b>{(hero.mpp.pW * 1000).toFixed(0)} mW</b></div>
            <div><span>Per face (6)</span><b>{(hero.mpp.pW * NCELLS).toFixed(2)} W</b></div>
          </div>
          <p className="l01-def">Azur 3G30 single-diode model at its maximum power point, Sun overhead. Hotter cells deliver less.</p>
        </div>
      }
      visual={(active) => {
        if (active === "understand" || active === "experiment") return <div className="l01-visual"><FullscreenFrame label="solar spectrum" className="l01-fs"><div className="l13-wrap"><SpectrumView gaps={gaps} /></div></FullscreenFrame></div>;
        if (active === "observe" || active === "derive" || active === "implement" || active === "validate") return <div className="l01-visual"><FullscreenFrame label="I–V curve" className="l01-fs"><div className="l13-wrap"><IVCurve cell={cell} gWm2={g} tC={t} refG={DS.gRefWm2} refT={DS.tRefC} /></div></FullscreenFrame></div>;
        return (
          <div className="l01-visual">
            <FullscreenFrame label="cell layers" className="l01-fs">
              {webgl ? <HardwareStage label={{ craft: "CT-REF-3U with its four body-mounted panels.", panel: "The +X panel: six cells in series.", cell: "Cell 3 of the +X panel, with its coverglass and interconnects." }[part]} className="ct-stage-fill" look="cinematic" focus={partId} selectedPart={partId} explode={0} reducedMotion={reduced} insets={{ top: 0, bottom: 90 }} /> : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the spectrum and I–V views carry the physics.</p></div>}
              <div className="l05-hud"><b>{{ craft: "Four body-mounted faces", panel: "+X panel · 6S1P string", cell: "Azur 3G30 · 30.18 cm²" }[part]}</b><span>{{ craft: "solar-px, -mx, -py, -my", panel: "solar-px · six cells, one string", cell: "solar-px/cell-3 · coverglass, 3 junctions, bypass diode" }[part]}</span></div>
              <div className="l01-scrub ct-glass strong l02-tools" role="radiogroup" aria-label="View">
                {(["craft", "panel", "cell"] as const).map((k) => <button data-analytics-id="l13solar-photovoltaics-button-1" data-analytics-event="feature_use" key={k} type="button" role="radio" aria-checked={part === k} onClick={() => setPart(k)}>{{ craft: "Spacecraft", panel: "Panel", cell: "One cell" }[k]}</button>)}
              </div>
            </FullscreenFrame>
          </div>
        );
      }}
      models={["solar.body-mounted.l1"]}
      references={["KoppLean2011", "SST-SoA"]}
      extraReferences={[
        { key: "azur", citation: "AZUR SPACE Solar Power GmbH, 30% Triple Junction GaAs Solar Cell, type TJ Solar Cell 3G30C-Advanced (80 µm), datasheet.", supports: "Voc, Isc, Vmp, Imp at AM0 1367 W/m², 28 °C, temperature coefficients, cell area (eps-l2.json, HD2).", status: "Partly verified" },
        { key: "iau2015", citation: "IAU 2015 Resolution B3 on recommended nominal conversion constants for selected solar and planetary properties.", supports: "Nominal solar radius 6.957 × 10⁸ m and effective temperature 5772 K used for the blackbody spectrum.", status: "Not yet verified" },
        { key: "sq", citation: "W. Shockley and H. J. Queisser, Detailed balance limit of efficiency of p–n junction solar cells, J. Appl. Phys. 32, 510 (1961).", supports: "Ultimate efficiency of a single junction (≈ 44 % for a blackbody Sun).", status: "Not yet verified" },
        { key: "villalva", citation: "M. G. Villalva, J. R. Gazoli and E. R. Filho, Comprehensive approach to modeling and simulation of photovoltaic arrays, IEEE Trans. Power Electron. 24(5), 2009.", supports: "Single-diode fitting and temperature dependence used by eps/pv.ts.", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="Where does 70 % of the sunlight go?" lead="A square metre of sunlight above the atmosphere carries 1361 W. Guess how much a space solar cell delivers.">
        <div className="l14-predict" role="radiogroup" aria-label="Your guess">
          {[5, 15, 30, 60].map((x, i) => <button data-analytics-id="l13solar-photovoltaics-button-2" data-analytics-event="feature_use" key={x} type="button" role="radio" aria-checked={guess === i} className={guess === i ? "on" : undefined} onClick={() => setGuess(i)}>{x} %</button>)}
        </div>
        {guess !== null && <p className="ct-body l09-reveal" role="status">{guess === 2 ? "Right." : "Not quite."} The Azur 3G30 cells on CT-REF-3U reach {(efficiency(cellMpp(cellAt(cell, DS.gRefWm2, DS.tRefC)).pW, DS.gRefWm2) * 100).toFixed(1)} % at 28 °C: three stacked junctions, each harvesting its own slice of the spectrum. The rest is reflected, passes through, or turns into heat.</p>}
        <p className="ct-body">Use the chips on the 3D view. Each 4 × 8 cm cell is a stack of three junctions under a thin coverglass that shields it from radiation; each has its own bypass diode (Study 15), and six cells in series make one face's string.</p>
      </Stage>

      <Stage id="observe" title="Move the cell's operating conditions." lead="The left view is the cell's current and power against its voltage. Dim the light and heat the cell.">
        <div className="l01-controls">
          <Slider label="Irradiance on the cell" value={g} min={100} max={1420} step={10} onChange={setG} format={(v) => `${v} W/m²`} />
          <Slider label="Cell temperature" value={t} min={-60} max={120} step={1} onChange={setT} format={(v) => `${v} °C`} />
        </div>
        <div className="l14-readouts">
          <Readout label="Short-circuit current" value={now.isc * 1000} unit="mA" d={0} tone="power" m="l13-isc" />
          <Readout label="Open-circuit voltage" value={now.voc} unit="V" d={3} tone="power" m="l13-voc" />
          <Readout label="Maximum power" value={now.mpp.pW * 1000} unit="mW" d={0} tone="solar" m="l13-pmp" />
          <Readout label="Efficiency" value={efficiency(now.mpp.pW, g) * 100} unit="%" d={1} tone="solar" />
        </div>
        <p className="ct-small">Fill factor {(now.ff * 100).toFixed(1)} %: how square the curve is. The faded curves are the datasheet condition (1367 W/m², 28 °C).</p>
      </Stage>

      <Stage id="understand" title="Photons, gaps and junctions." lead="The left view shows sunlight by wavelength and which junction absorbs each part.">
        <Ideas items={[
          { key: "sun", title: "Sunlight at 1 AU", body: <p>The Sun radiates almost like a 5772 K blackbody; at Earth's distance that is 1361 W/m² (measured by TIM on SORCE: 1360.8 ± 0.5 W/m²). Earth's orbit is slightly elliptical, so the irradiance varies by ±3.4 % over the year. Above the atmosphere nothing is absorbed: this is the AM0 condition at which space cells are rated.</p> },
          { key: "gap", title: "One bandgap", body: <p>A photon with energy above the gap frees one electron, which keeps only the gap energy; the excess becomes heat. Photons below the gap pass through. A single junction can therefore never use more than about 44 % of a blackbody Sun.</p> },
          { key: "mj", title: "Three junctions", body: <p>Stack three gaps (about 1.9, 1.4 and 0.67 eV): the top absorbs blue light and passes red to the middle, which passes infrared to the bottom. Each photon meets a gap close to its energy, so less becomes heat.</p> },
          { key: "series", title: "Current matching", body: <p>The junctions are in series, so they carry the same current: the stack delivers only the smallest of the three photocurrents. Cell designers tune the gaps and thicknesses so the currents match; try the top gap in the experiment.</p> },
          { key: "diode", title: "A cell is a diode", body: <p>In the dark a cell is a diode. Light adds a photocurrent; the external current is the photocurrent minus the diode's own current, minus a little lost in series and shunt resistance. That single-diode picture fits the whole 3G30 datasheet.</p> },
          { key: "temp", title: "Heat costs voltage", body: <p>Warmer junctions leak more diode current, so the voltage falls by about {(-DS.kVVperK * 1000).toFixed(1)} mV per kelvin per cell. In sunlight panels run tens of degrees above their rating, and lose power accordingly.</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="The single-diode equation." lead="Four relations describe the curve on the left; the fitted parameters come from the datasheet.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "I = I_{ph} - I_0\\left[\\exp\\!\\left(\\frac{V + I R_s}{a}\\right) - 1\\right] - \\frac{V + I R_s}{R_{sh}},\\qquad a = \\frac{n k T}{q}", say: <>Photocurrent minus diode current minus shunt leakage; a is the modified thermal voltage of the three-junction stack (effective ideality n).</> },
            { tex: "I_{sc} \\approx I_{ph} \\propto G,\\qquad V_{oc} \\approx a\\,\\ln\\frac{I_{ph}}{I_0}", say: <>Short-circuit current scales with irradiance; open-circuit voltage only logarithmically.</> },
            { tex: "P = V I,\\quad \\frac{dP}{dV} = 0 \\Rightarrow (V_{mp}, I_{mp}),\\qquad FF = \\frac{V_{mp} I_{mp}}{V_{oc} I_{sc}}", say: <>The maximum power point and the fill factor; at the datasheet condition FF = {(curve(cell, DS.gRefWm2, DS.tRefC, 40).ff * 100).toFixed(1)} %.</> },
            { tex: "\\eta = \\frac{V_{mp} I_{mp}}{G A}", say: <>Efficiency: electrical power over the sunlight on the cell's area A = {(AREA * 1e4).toFixed(2)} cm².</> },
            { tex: "I_{ph}(T) = (I_{ph,ref} + K_I \\Delta T)\\frac{G}{G_{ref}},\\qquad V_{oc}(T) \\approx V_{oc,ref} + K_V \\Delta T", say: <>Temperature dependence from the datasheet coefficients K_I = +{(DS.kIAperK * 1000).toFixed(2)} mA/K and K_V = {(DS.kVVperK * 1000).toFixed(1)} mV/K.</> },
          ]} />
          <VarTable caption="Fitted single-diode parameters (eps/pv.ts)" rows={[
            { sym: "n", meaning: "effective ideality (three junctions)", unit: "–", value: cell.n.toFixed(2), source: "eps-l2.json (derived)" },
            { sym: "R_s", meaning: "series resistance", unit: "Ω", value: cell.rsOhm.toFixed(4), source: "fitted to Vmp, Imp" },
            { sym: "R_{sh}", meaning: "shunt resistance", unit: "Ω", value: cell.rshOhm.toFixed(0), source: "fitted to dP/dV = 0" },
            { sym: "I_{ph,ref}", meaning: "photocurrent at 1367 W/m², 28 °C", unit: "A", value: cell.iphRefA.toFixed(4), source: "fitted" },
            { sym: "I_{0,ref}", meaning: "saturation current", unit: "A", value: cell.i0RefA.toExponential(2), source: "fitted" },
          ]} />
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">Light pushes current out of the cell; the cell's own diode pushes some back as the voltage rises. The best power is where the product of voltage and current is largest: the knee of the curve.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="The cell model and the spectrum, in code." lead="The engine's single-diode cell (H2 EPS L2 model) and this study's spectrum.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.junctions.ts} extra={[{ label: "Planck spectrum", lang: "TypeScript", excerpt: excerpts.planck.ts }, { label: "PV string", lang: "TypeScript", excerpt: excerpts["pv-string"].ts }]} />
          <Note kind="honest" title="Two models of the same cell">The engine's L1 mission run uses a constant cell efficiency of {(NOMINAL.solar.cellEfficiency * 100).toFixed(0)} %; the L2 cell model (eps/pv.ts) adds irradiance, temperature and bypass diodes, verified against the datasheet in <span className="ct-mono">pv.test.ts</span>. The spectrum is a blackbody approximation of AM0, verified in <span className="ct-mono">solar-spectrum.test.ts</span>.</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">One function draws the Sun's rainbow; another splits it between three junctions; the cell model then turns light and temperature into a curve of current against voltage.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="Tune the junctions, heat the panel, follow the year." lead="First move the top junction's gap and watch the currents on the left. Then see what temperature and the season do to a whole face.">
        <Slider label="Top junction bandgap" value={top} min={1.55} max={2.27} step={0.01} onChange={setTop} format={(v) => `${v.toFixed(2)} eV`} />
        <div className="l14-readouts">
          <Readout label="Stack current" value={stack.stackCurrentAm2 / 10} unit="mA/cm²" d={1} tone="power" m="l13-stack" />
          <Readout label="Limited by" value={stack.limitedBy + 1} d={0} tone="data" note={["top", "middle", "bottom"][stack.limitedBy]} />
          <Readout label="Ideal stack efficiency" value={stack.idealEfficiency * 100} unit="%" d={1} tone="solar" note="upper bound" />
        </div>
        <LineChart title="Ideal efficiency against the top gap (middle 1.4 eV, bottom 0.67 eV) and of a single junction" xLabel="bandgap (eV)" yLabel="ideal efficiency" yUnit="%" xUnit="eV" fluid table xMin={0.6} xMax={2.3} cursor={top} yMin={0}
          series={[{ id: "stack", label: "Triple junction (top gap varied)", color: "#45e0a8", points: gapSweep.map((x) => ({ x: x.eg, y: x.eff * 100 })) }, { id: "single", label: "Single junction", color: "#8a919c", dash: "4 3", points: singleSweep.map((x) => ({ x: x.eg, y: x.eff * 100 })) }]} />
        <p className="ct-small">Ideal means every photon above a gap delivers exactly that gap: an upper bound, well above real cells (no voltage deficit, reflection or resistance). With a blackbody Sun the best top gap differs slightly from real AM0 designs.</p>
        <LineChart title="Maximum power of one 6-cell face against cell temperature" xLabel="cell temperature" yLabel="power" yUnit="W" xUnit="°C" fluid table xMin={-40} xMax={100} cursor={t}
          series={[{ id: "p1361", label: "L2 cell model, 1361 W/m²", color: "#ff8a3d", points: tempSweep.map((x) => ({ x: x.tc, y: x.p1361 })) }, { id: "p1000", label: "L2 cell model, 1000 W/m²", color: "#ffd166", dash: "4 3", points: tempSweep.map((x) => ({ x: x.tc, y: x.p1000 })) }, { id: "l1", label: "Engine L1 (constant 28 %)", color: "#8a919c", dash: "2 3", points: [{ x: -40, y: l1Face }, { x: 100, y: l1Face }] }]} />
        <LineChart title="Irradiance and one face's power over the year (28 °C)" xLabel="days after 20 March 2027" yLabel="power" yUnit="W" xUnit="d" fluid table xMax={365}
          series={[{ id: "p", label: "Face power at 1/d² irradiance", color: "#ff8a3d", points: year.map((x) => ({ x: x.d, y: x.p })) }]} />
        <p className="ct-small">Irradiance from the engine's Sun distance: {Math.min(...year.map((x) => x.s)).toFixed(0)}–{Math.max(...year.map((x) => x.s)).toFixed(0)} W/m² (highest in early January, at perihelion).</p>
        <div className="ct-grid-2">
          <Launch href="/research/orientation-energy-autonomy" title="Study 14: orientation and energy" kind="lesson">The same cells, now at an angle to the Sun.</Launch>
          <Launch href={links.hardware} title="The +X panel in 3D" kind="hardware">Cells, coverglass, interconnects and bypass diodes.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the cell against its datasheet." lead="Run live.">
        <div className="l14-checks">{checks.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>
        <Note kind="limitation">Beginning-of-life parameters only (no radiation degradation); one effective diode for three junctions; uniform temperature; no spectral mismatch between AM0 and the blackbody approximation; no angle-dependent coverglass reflection beyond the cosine law of Study 14. The cell fit reproduces the datasheet; nothing here has been compared with measured CT-REF-3U panels.</Note>
      </Stage>

      <Stage id="research" title="Beyond the datasheet." lead="Questions that need more physics or more data.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Radiation damage</h3><p>Space cells degrade with electron and proton fluence. Using the datasheet's end-of-life values, how much power does one face lose after five years at 500 km?</p><span className="ct-chip warning">Needs EOL data</span></li>
          <li><h3 className="ct-h3">Three diodes</h3><p>Replace the single diode with one diode per junction and a current-matching solver. Can it reproduce the measured I–V curve better under red-rich or blue-rich light?</p><span className="ct-chip data">eps/pv.ts</span></li>
          <li><h3 className="ct-h3">The real AM0 spectrum</h3><p>Replace the blackbody with the ASTM E-490 table. How much do the junction currents and the best top gap change?</p><span className="ct-chip warning">Needs ASTM E-490</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
