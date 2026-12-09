"use client";
// Study 15 · Solar Energy Engineering · "MPPT, conversion efficiency and solar array modelling"
//
// Why an array delivers less than its cells could, and how the EPS gets it back: one face's six-cell
// string with bypass diodes (eps/pv.ts) under user-set shading, a direct battery connection versus
// maximum power point tracking, perturb and observe stepping along the live P–V curve (eps/buck.ts),
// and the buck converter's loss budget at the tracked point. All models are the H2 EPS L2 models,
// called unchanged; the study adds only the loss chain from sunlight to battery.
import { useEffect, useMemo, useRef, useState } from "react";
import { averagedAtInputVoltage, batteryLoad, cellAt, cellMpp, EPS_L2_PARAMETERS, perturbAndObserve, pvString, referenceCell, REFERENCE_BUCK, scenarioParameters, stringCurrent, stringCurve, stringMaxima } from "@cubetwin/core";
import { HardwareStage } from "@cubetwin/three";
import excerpts from "../generated/excerpts.json";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import StringPV from "./l15/StringPV";
import BuckView from "./l15/BuckView";

const NOMINAL = scenarioParameters("nominal");
const G = 1361, T = 28;
const AREA = EPS_L2_PARAMETERS.pvCell.cellArea.value;
const LEVELS = [1, 0.5, 0.2, 0] as const;
const PRESETS: { k: string; m: number[] }[] = [{ k: "Full Sun", m: [1, 1, 1, 1, 1, 1] }, { k: "Antenna shadow", m: [1, 1, 1, 1, 0.5, 0.5] }, { k: "One dark cell", m: [1, 1, 1, 1, 1, 0] }, { k: "Half lit", m: [1, 1, 1, 0.2, 0.2, 0.2] }];

export default function L15MpptArray({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const cell = useMemo(() => referenceCell(), []);
  const [masks, setMasks] = useState<number[]>([1, 1, 1, 1, 0.5, 0.5]);
  const [vBat, setVBat] = useState(7.4);
  const [vStart, setVStart] = useState(15.8);
  const [stepV, setStepV] = useState(0.1);
  const cycle = (k: number) => setMasks((m) => m.map((x, i) => (i === k ? LEVELS[(LEVELS.indexOf(x as (typeof LEVELS)[number]) + 1) % LEVELS.length]! : x)));

  const s = useMemo(() => pvString(cell, masks.map((m) => ({ gWm2: G * m, tC: T }))), [cell, masks]);
  const curve = useMemo(() => stringCurve(s, 161), [s]);
  const maxima = useMemo(() => stringMaxima(s, curve), [s, curve]);
  const pMpp = maxima[0]?.pW ?? 0;
  const pBat = Math.max(0, vBat * stringCurrent(s, vBat));
  const trace = useMemo(() => (pMpp > 0 ? perturbAndObserve(() => s, () => pMpp, { durationS: 2, vStartV: Math.min(vStart, curve.vV.at(-1)! * 0.99), stepV }) : null), [s, pMpp, vStart, stepV, curve]);
  const vTracked = trace ? trace.vRefV.at(-1)! : 0;
  const pTracked = trace ? trace.pPvW.at(-1)! : 0;
  const op = useMemo(() => (pTracked > 0 ? averagedAtInputVoltage(REFERENCE_BUCK, stringCurrent(s, vTracked), vTracked, batteryLoad(vBat)) : null), [s, vTracked, pTracked, vBat]);
  const full = useMemo(() => {
    const u = pvString(cell, Array.from({ length: 6 }, () => ({ gWm2: G, tC: T })));
    const m = stringMaxima(u)[0]!;
    return { pmp: m.pW, direct: 7.4 * stringCurrent(u, 7.4), mppt: averagedAtInputVoltage(REFERENCE_BUCK, stringCurrent(u, m.vV), m.vV, batteryLoad(7.4)).pOutW };
  }, [cell]);
  const cellsPotential = masks.reduce((a, m) => a + (m > 0 ? cellMpp(cellAt(cell, G * m, T)).pW : 0), 0);
  const sunlight = masks.reduce((a, m) => a + G * m * AREA, 0);
  const tracking = trace?.trackingEfficiency ?? 0;

  /* stepping the tracker (never autoplays) */
  const [k, setK] = useState(0);
  const [playing, setPlaying] = useState(false);
  useEffect(() => { setK(0); setPlaying(false); }, [trace]);
  useEffect(() => {
    if (!playing || !trace) return;
    const id = window.setInterval(() => setK((x) => { if (x >= trace.tS.length - 1) { setPlaying(false); return x; } return x + 1; }), 90);
    return () => window.clearInterval(id);
  }, [playing, trace]);
  const kk = Math.min(k, (trace?.tS.length ?? 1) - 1);
  const trail = trace ? trace.vRefV.slice(0, kk + 1).map((v, i) => ({ v, p: trace.pPvW[i]! })) : [];

  /* experiment: battery voltage sweep, direct vs tracked */
  const batSweep = useMemo(() => Array.from({ length: 25 }, (_, i) => 6 + i * 0.1).map((vb) => ({ vb, direct: Math.max(0, vb * stringCurrent(s, vb)) })), [s]);

  /* validation */
  const checks = useMemo(() => {
    const uniform = pvString(cell, Array.from({ length: 6 }, () => ({ gWm2: G, tC: T })));
    const one = cellMpp(cellAt(cell, G, T)).pW;
    const um = stringMaxima(uniform)[0]!;
    const trU = perturbAndObserve(() => uniform, () => um.pW, { durationS: 3, vStartV: 15.8 });
    const shaded = pvString(cell, [1, 1, 1, 1, 0.5, 0.5].map((m) => ({ gWm2: G * m, tC: T })));
    const [gl, lo] = stringMaxima(shaded);
    const trS = perturbAndObserve(() => shaded, () => gl!.pW, { durationS: 2, vStartV: 15.8 });
    const opU = averagedAtInputVoltage(REFERENCE_BUCK, stringCurrent(uniform, um.vV), um.vV, batteryLoad(7.4));
    const lossSum = Object.values(opU.losses).reduce((a, x) => a + x, 0) - opU.losses.gateDriveJ;
    return [
      { name: "Uniform string: Pmp = 6 × cell Pmp", pass: Math.abs(um.pW - 6 * one) / (6 * one) < 1e-6, detail: `${um.pW.toFixed(4)} W vs 6 × ${one.toFixed(4)} W` },
      { name: "Perturb and observe tracks a uniform string to ≥ 99 %", pass: trU.trackingEfficiency >= 0.99, detail: `tracking efficiency ${(trU.trackingEfficiency * 100).toFixed(2)} % over 3 s` },
      { name: "Under the antenna shadow, P&O from the high side stops at the local peak", pass: !!lo && Math.abs(trS.vRefV.at(-1)! - lo.vV) < 0.3, detail: lo ? `ends at ${trS.vRefV.at(-1)!.toFixed(2)} V (local peak ${lo.vV.toFixed(2)} V, ${lo.pW.toFixed(2)} W; global ${gl!.pW.toFixed(2)} W at ${gl!.vV.toFixed(2)} V)` : "no second peak" },
      { name: "Converter power balance closes: P_in = P_out + losses", pass: Math.abs(opU.pInW - opU.pOutW - lossSum) / opU.pInW < 1e-9, detail: `${opU.pInW.toFixed(4)} = ${opU.pOutW.toFixed(4)} + ${lossSum.toFixed(4)} W; efficiency ${(opU.efficiency * 100).toFixed(2)} %` },
      { name: "Direct connection at 7.4 V wastes about half the string's power", pass: (7.4 * stringCurrent(uniform, 7.4)) / um.pW < 0.6, detail: `${(7.4 * stringCurrent(uniform, 7.4)).toFixed(2)} W of ${um.pW.toFixed(2)} W (${((7.4 * stringCurrent(uniform, 7.4)) / um.pW * 100).toFixed(0)} %)` },
    ];
  }, [cell]);

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const [guess, setGuess] = useState<number | null>(null);

  const questions: Question[] = useMemo(() => [
    { id: "direct", prompt: "A six-cell string (Vmp ≈ 14.5 V) is wired straight to a 7.4 V battery. Roughly how much of its available power arrives?", options: ["All of it", "About half: the battery forces the string to 7.4 V, far below its maximum power point", "None", "More than all of it"], answer: 1,
      explain: <>At the battery voltage the string still delivers about its short-circuit current, but at half the voltage. In Validate: {checks[4]!.detail}.</> },
    { id: "bypass", prompt: "One cell of the string is fully shaded. What do the bypass diodes do?", options: ["Nothing", "They carry the string current around the dark cell, so the others still deliver (at a lower voltage)", "They charge the battery", "They switch the string off"], answer: 1,
      explain: <>Without the diode the dark cell would block the whole series string; with it the string loses about one cell's voltage plus the diode drop, and the P–V curve gains a step and a second peak.</> },
    { id: "local", prompt: "Why can perturb and observe end up below the best power under partial shading?", options: ["It is too slow", "It climbs the nearest hill: from the high-voltage side it stops at a local maximum", "The converter is too lossy", "It only works at night"], answer: 1,
      explain: <>P&O compares neighbouring powers; on a curve with two peaks it settles on whichever it reaches first. Global methods sweep the curve periodically.</> },
    { id: "loss", prompt: "Which losses dominate in this buck converter at a few watts?", options: ["Capacitor ESR", "Conduction (I²R) and switching edges", "The battery", "Gate drive only"], answer: 1,
      explain: <>At the tracked point the model reports {op ? `${(((op.losses.highSideConductionJ + op.losses.lowSideConductionJ + op.losses.inductorJ) / Math.max(1e-9, Object.values(op.losses).reduce((a, x) => a + x, 0))) * 100).toFixed(0)} % conduction (switches and inductor) and ${((op.losses.switchingEdgeJ / Math.max(1e-9, Object.values(op.losses).reduce((a, x) => a + x, 0))) * 100).toFixed(0)} % switching edges` : "conduction and edges"}.</> },
  ], [checks, op]);

  const pv = <StringPV curve={curve} maxima={maxima} masks={masks} vBat={vBat} pBat={pBat} vOp={trace ? trace.vRefV[kk]! : null} pOp={trace ? trace.pPvW[kk]! : null} trail={trail} />;

  return (
    <LessonShell
      info={info}
      duration="45–55 min"
      summary="Six cells in series could deliver a little over seven watts in full Sun. Wire them straight to the battery and you get barely half; shade two cells and the curve grows a second peak that fools the tracker. Maximum power point tracking and a good converter win most of it back."
      objectives={[
        "Explain the operating point: the load, not the cell, decides where on the I–V curve a string works.",
        "Show why a direct battery connection wastes power and how an MPPT converter decouples string and battery voltages.",
        "Predict the effect of partial shading and bypass diodes on the P–V curve (steps and multiple maxima).",
        "Follow perturb and observe step by step, and say when it finds the global peak and when it does not.",
        "Build the loss chain from sunlight to battery: cell, mismatch, tracking, converter (conduction, switching, gate drive).",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="solar panel" className="l01-hero-fs">
            {webgl && heroVisible ? <HardwareStage label="CT-REF-3U's +X panel: one six-cell string." className="ct-stage-fill" look="cinematic" focus="solar-px" selectedPart="solar-px" explode={0} reducedMotion={reduced} autoRotate={!reduced} insets={{ top: 0, bottom: 0 }} /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Bolt /> One face, full Sun</p>
          <div className="l10-hero-readouts">
            <div><span>Could deliver</span><b>{full.pmp.toFixed(2)} W</b></div>
            <div><span>Straight to 7.4 V</span><b data-metric="l15-hero-direct" data-value={full.direct}>{full.direct.toFixed(2)} W</b></div>
            <div><span>With MPPT</span><b>{full.mppt.toFixed(2)} W</b></div>
          </div>
          <p className="l01-def">Azur 3G30 string at 1361 W/m², 28 °C; with MPPT: the buck converter's output at the string's maximum power point.</p>
        </div>
      }
      visual={(active) => {
        if (active === "derive" || active === "implement") return <div className="l01-visual"><FullscreenFrame label="buck converter" className="l01-fs"><div className="l13-wrap">{op ? <BuckView op={op} vInV={vTracked} fswHz={REFERENCE_BUCK.fswHz} /> : <p className="ct-small">No power: the string is dark.</p>}</div></FullscreenFrame></div>;
        if (active === "wonder" || active === "research") return (
          <div className="l01-visual"><FullscreenFrame label="solar panel" className="l01-fs">
            {webgl ? <HardwareStage label="The +X panel; the EPS board carries its MPPT converter." className="ct-stage-fill" focus="solar-px" selectedPart="solar-px" explode={0.3} reducedMotion={reduced} insets={{ top: 0, bottom: 40 }} /> : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the P–V view carries the study.</p></div>}
            <div className="l05-hud"><b>+X panel → EPS MPPT</b><span>solar-px · 6S1P · IF-PWR to the EPS buck</span></div>
          </FullscreenFrame></div>
        );
        return <div className="l01-visual"><FullscreenFrame label="string P–V curve" className="l01-fs"><div className="l13-wrap">{pv}</div></FullscreenFrame></div>;
      }}
      models={["solar.body-mounted.l1", "eps.balance-modes.l1"]}
      references={["SST-SoA"]}
      extraReferences={[
        { key: "azur", citation: "AZUR SPACE Solar Power GmbH, 30% Triple Junction GaAs Solar Cell 3G30C-Advanced, datasheet.", supports: "Cell parameters of the string (eps-l2.json).", status: "Partly verified" },
        { key: "esram", citation: "T. Esram and P. L. Chapman, Comparison of photovoltaic array maximum power point tracking techniques, IEEE Trans. Energy Convers. 22(2), 2007.", supports: "Perturb and observe, its oscillation around the MPP and its local-maximum behaviour under partial shading.", status: "Not yet verified" },
        { key: "erickson", citation: "R. W. Erickson and D. Maksimović, Fundamentals of Power Electronics, 3rd ed., Springer, 2020.", supports: "Buck converter steady state, ripple and loss mechanisms used by eps/buck.ts.", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="Plug it straight in?" lead="A face's six cells could give 7.2 W. Wire them directly to the 7.4 V battery. What do you get?">
        <div className="l14-predict" role="radiogroup" aria-label="Your guess">{["About 7 W", "About 6 W", "About 4 W", "Nothing"].map((x, i) => <button data-analytics-id="l15mppt-array-button-1" data-analytics-event="feature_use" key={x} type="button" role="radio" aria-checked={guess === i} className={guess === i ? "on" : undefined} onClick={() => setGuess(i)}>{x}</button>)}</div>
        {guess !== null && <p className="ct-body l09-reveal" role="status">{guess === 2 ? "Right." : "Not quite."} {checks[4]!.detail.replace("W of", "W out of")}: the battery holds the string at its own voltage, where the cells still push their full current but at half the voltage they could reach.</p>}
      </Stage>

      <Stage id="observe" title="Shade the cells, move the battery." lead="Tap a cell to dim it (100 → 50 → 20 → 0 %). The P–V curve on the left is the engine's string model with bypass diodes.">
        <div className="l15-cells" role="group" aria-label="Light on each cell">
          {masks.map((m, i) => <button data-analytics-id="l15mppt-array-button-2" data-analytics-event="feature_use" key={i} type="button" className="l15-cellbtn" onClick={() => cycle(i)} aria-label={`Cell ${i + 1}: ${Math.round(m * 100)} % light`} style={{ ["--lit" as string]: String(m) }}><span>{i + 1}</span><b>{Math.round(m * 100)} %</b></button>)}
        </div>
        <div className="ct-seg l15-presets" role="radiogroup" aria-label="Shading preset">{PRESETS.map((p) => <button data-analytics-id="l15mppt-array-button-3" data-analytics-event="feature_use" key={p.k} type="button" role="radio" aria-checked={p.m.every((x, i) => x === masks[i])} onClick={() => setMasks(p.m)}>{p.k}</button>)}</div>
        <Slider label="Battery voltage (2S Li-ion)" value={vBat} min={6} max={8.4} step={0.1} onChange={setVBat} format={(v) => `${v.toFixed(1)} V`} />
        <div className="l14-readouts">
          <Readout label="Best available (global peak)" value={pMpp} unit="W" d={2} tone="solar" m="l15-pmpp" />
          <Readout label="Direct to the battery" value={pBat} unit="W" d={2} tone="fault" m="l15-pbat" />
          <Readout label="Power peaks on the curve" value={maxima.length} d={0} tone="data" />
          <Readout label="Mismatch loss" value={Math.max(0, cellsPotential - pMpp)} unit="W" d={2} tone="data" note="cells' own peaks − string peak" />
        </div>
      </Stage>

      <Stage id="understand" title="Operating points, bypass diodes, trackers." lead="Six ideas.">
        <Ideas items={[
          { key: "op", title: "The load picks the point", body: <p>A cell is not a power source with a fixed output: it can sit anywhere on its I–V curve. The circuit it is connected to decides where. A battery holds the voltage, so a directly connected string works at the battery voltage, wherever that falls on its curve.</p> },
          { key: "mppt", title: "Maximum power point tracking", body: <p>A DC–DC converter between string and battery lets the string run at its best voltage while the battery stays at its own. The converter's duty cycle sets the ratio; a tracking algorithm adjusts it to keep the string at the peak.</p> },
          { key: "series", title: "Series strings and mismatch", body: <p>Cells in series carry the same current. A dimmer cell cannot pass the others' current, so it would throttle the string, or be driven into reverse bias and heat up.</p> },
          { key: "bypass", title: "Bypass diodes", body: <p>Each CT-REF-3U cell has its own diode. When a cell cannot carry the current, its diode does, at a cost of about one cell voltage plus the diode drop. The P–V curve gains steps, and with them several peaks.</p> },
          { key: "pando", title: "Perturb and observe", body: <p>Nudge the voltage, see whether power rose; keep going if it did, turn back if it did not. Simple and robust, it oscillates around the peak in steps of ΔV, and on a multi-peak curve it stops on the first hill it climbs.</p> },
          { key: "conv", title: "The converter's own losses", body: <p>Switches have resistance, switching transitions cost energy every cycle, the inductor's copper heats, and the gate drivers draw power from an auxiliary rail. A few percent of what is tracked never reaches the battery.</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="The buck converter." lead="The view on the left is the converter at the tracked point: schematic, numbers and every loss.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "V_{out} \\approx D\\,V_{in},\\qquad I_{in} \\approx D\\,I_{out}", say: <>An ideal buck steps the voltage down by the duty D and the current up by 1/D; power in equals power out. Here D = {op ? (op.duty * 100).toFixed(1) : "—"} %.</> },
            { tex: "\\Delta I_L = \\frac{V_{in} D (1-D)}{L f_{sw}}", say: <>Inductor ripple; f_sw = {(REFERENCE_BUCK.fswHz / 1000).toFixed(0)} kHz, L = {(REFERENCE_BUCK.lH * 1e6).toFixed(1)} µH.</> },
            { tex: "P_{cond} = I_{rms}^2 R,\\qquad I_{rms}^2 = I^2 + \\frac{\\Delta I^2}{12}", say: <>Conduction losses in the switches and inductor, including the ripple's contribution.</> },
            { tex: "P_{sw} \\approx \\tfrac{1}{2} V_{in} I\\,(t_r + t_f)\\,f_{sw},\\qquad P_{gate} = Q_g V_g f_{sw}", say: <>Each transition overlaps voltage and current; the gate charge is supplied every cycle.</> },
            { tex: "\\eta_{chain} = \\frac{P_{bat}}{G A_{cells}} = \\eta_{cell}\\,\\eta_{mismatch}\\,\\eta_{track}\\,\\eta_{conv}", say: <>The loss chain from sunlight to battery (Experiment).</> },
          ]} />
          <VarTable caption="Converter parameters (eps-l2.json)" rows={[
            { sym: "f_{sw}", meaning: "switching frequency", unit: "kHz", value: (REFERENCE_BUCK.fswHz / 1000).toFixed(0), source: "eps-l2.json" },
            { sym: "L", meaning: "inductance", unit: "µH", value: (REFERENCE_BUCK.lH * 1e6).toFixed(1), source: "eps-l2.json" },
            { sym: "R_{HS}, R_{LS}", meaning: "switch on-resistances", unit: "mΩ", value: `${(REFERENCE_BUCK.rHsOhm * 1000).toFixed(0)}, ${(REFERENCE_BUCK.rLsOhm * 1000).toFixed(0)}`, source: "eps-l2.json" },
            { sym: "t_r, t_f", meaning: "rise and fall times", unit: "ns", value: `${(REFERENCE_BUCK.trS * 1e9).toFixed(0)}, ${(REFERENCE_BUCK.tfS * 1e9).toFixed(0)}`, source: "eps-l2.json" },
          ]} />
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">The converter chops the string's voltage very fast and smooths it, so the battery sees its own voltage while the string sees the voltage it likes. Each switch flip and each wire costs a little energy.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="The tracker and the converter, in code." lead="The engine's EPS L2 code, unchanged.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.pando.ts} extra={[{ label: "Converter at input voltage", lang: "TypeScript", excerpt: excerpts["buck-at-input"].ts }, { label: "String at current", lang: "TypeScript", excerpt: excerpts["pv-string"].ts }]} />
          <Note kind="honest" title="Model status">These are the H2 workstream's L2 models, tested in <span className="ct-mono">pv.test.ts</span> and <span className="ct-mono">buck.test.ts</span> (ripple against the analytic formula, energy per period closing to 10⁻⁶, averaged against switching within 0.5 %, P&O ≥ 99 % on a uniform string). The engine's L1 mission run instead uses one array-to-bus efficiency of {(NOMINAL.solar.conversionEfficiency * 100).toFixed(0)} %.</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">The tracker is a loop of a few lines: step, measure, compare, step again. The converter model adds up every place energy is lost.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="Run the tracker." lead="Play perturb and observe on the left: the white dot steps along the live curve. Change where it starts and how big its steps are; shade cells to create a second peak.">
        <div className="ct-row l15-play">
          <button data-analytics-id="l15mppt-array-button-4" data-analytics-event="feature_use" type="button" className="ct-btn primary small" onClick={() => { if (kk >= (trace?.tS.length ?? 1) - 1) setK(0); setPlaying((p) => !p); }} aria-pressed={playing}>{playing ? "Pause" : "Run the tracker"}</button>
          <button data-analytics-id="l15mppt-array-button-5" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => { setPlaying(false); setK(0); }}>Reset</button>
          <span className="ct-micro">step {kk} of {(trace?.tS.length ?? 1) - 1} · {trace ? (trace.tS[kk]! * 1000).toFixed(0) : 0} ms</span>
        </div>
        <div className="l15-cells" role="group" aria-label="Light on each cell">
          {masks.map((m, i) => <button data-analytics-id="l15mppt-array-button-6" data-analytics-event="feature_use" key={i} type="button" className="l15-cellbtn" onClick={() => cycle(i)} aria-label={`Cell ${i + 1}: ${Math.round(m * 100)} % light`} style={{ ["--lit" as string]: String(m) }}><span>{i + 1}</span><b>{Math.round(m * 100)} %</b></button>)}
        </div>
        <div className="l01-controls">
          <Slider label="Tracker start voltage" value={vStart} min={4} max={16} step={0.2} onChange={setVStart} format={(v) => `${v.toFixed(1)} V`} />
          <Slider label="Perturbation step ΔV" value={stepV} min={0.02} max={0.5} step={0.02} onChange={setStepV} format={(v) => `${(v * 1000).toFixed(0)} mV`} />
        </div>
        <div className="l14-readouts">
          <Readout label="Tracking efficiency" value={tracking * 100} unit="%" d={1} tone={tracking > 0.98 ? "nominal" : "fault"} m="l15-track" />
          <Readout label="Settled at" value={vTracked} unit="V" d={2} tone="data" />
          <Readout label="Converter efficiency" value={op ? op.efficiency * 100 : NaN} unit="%" d={1} tone="data" />
          <Readout label="Into the battery" value={op ? op.pOutW : 0} unit="W" d={2} tone="charge" m="l15-pout" />
        </div>
        <h3 className="ct-h3">From sunlight to battery</h3>
        <div className="l09-bars" role="table" aria-label="Loss chain">
          {[
            { k: "Sunlight on the six cells", v: sunlight },
            { k: "Cells at their own peaks", v: cellsPotential },
            { k: "String at its global peak (mismatch)", v: pMpp },
            { k: "Tracked by P&O (mean over 2 s)", v: pMpp * tracking },
            { k: "Out of the converter, into the battery", v: op ? op.efficiency * pMpp * tracking : 0 },
            { k: "Direct connection, no converter", v: pBat },
          ].map((r) => (
            <div key={r.k} role="row" className={`l09-bar ${r.k.startsWith("Direct") ? "space" : "link"}`}>
              <span role="cell">{r.k}</span>
              <span role="cell" className="l09-bar-track"><i style={{ width: `${Math.max(0.5, (100 * r.v) / Math.max(1e-9, sunlight))}%` }} /></span>
              <span role="cell" className="ct-mono">{r.v.toFixed(2)} W · {((100 * r.v) / Math.max(1e-9, sunlight)).toFixed(1)} %</span>
            </div>
          ))}
        </div>
        <LineChart title="Direct connection: power against battery voltage, compared with the global peak" xLabel="battery voltage" yLabel="power" yUnit="W" xUnit="V" fluid table xMin={6} xMax={8.4} yMin={0} cursor={vBat}
          series={[{ id: "direct", label: "Direct to the battery", color: "#ff5468", points: batSweep.map((x) => ({ x: x.vb, y: x.direct })) }, { id: "mpp", label: "Global peak (with MPPT, before converter losses)", color: "#ffd166", dash: "4 3", points: [{ x: 6, y: pMpp }, { x: 8.4, y: pMpp }] }]} />
        <div className="ct-grid-2">
          <Launch href="/research/solar-radiation-photovoltaics" title="Study 13: the cell" kind="lesson">Where the string's curve comes from.</Launch>
          <Launch href={links.hardware} title="The EPS board in 3D" kind="hardware">Where the MPPT converters sit.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the array and the converter." lead="Run live with the EPS L2 models.">
        <div className="l14-checks">{checks.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>
        <Note kind="limitation">One face, one string, one temperature; shading levels are set by hand, not computed from geometry (the L1 engine has no self-shadowing); the tracker sees ideal measurements (no sensor noise or ADC quantisation, Study 08); the converter is the averaged model with the reference parameters. Verification shows the models agree with their equations and the datasheet; no measured CT-REF-3U converter exists.</Note>
      </Stage>

      <Stage id="research" title="Better trackers, better arrays." lead="Open questions.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Global MPPT</h3><p>Add a periodic sweep to perturb and observe. How often must it sweep, and what does each sweep cost in energy, to beat plain P&O under the antenna-shadow case?</p><span className="ct-chip data">eps/buck.ts</span></li>
          <li><h3 className="ct-h3">Strings in parallel</h3><p>Split a face into two three-cell strings in parallel with one converter. Does partial shading hurt less? What does the converter's input voltage range need to be?</p><span className="ct-chip data">eps/pv.ts</span></li>
          <li><h3 className="ct-h3">Tracking while tumbling</h3><p>On a tumbling spacecraft the irradiance on each face changes every few seconds. How does tracking efficiency fall with the tumble rate (see the ramp test in buck.test.ts)?</p><span className="ct-chip warning">Needs attitude coupling</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
