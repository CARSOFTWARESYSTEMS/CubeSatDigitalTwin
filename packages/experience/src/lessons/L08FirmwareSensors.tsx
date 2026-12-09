"use client";
// Study 08 · Building a Physical CubeSat · "Embedded firmware, sensors, drivers and interfaces"
//
// How a temperature becomes a number in the flight computer: thermistor (the registry's beta
// model) → divider → ADC → I²C → driver → telemetry, computed by packages/core/src/sensors.ts with
// stated component values; then sampling, with the engine's own orbital temperature cycle, sampled
// fast enough and too slowly (aliasing). The parts are CT-REF-3U's: battery:RT1, eps:U701 (ADC),
// eps:U801 (EPS microcontroller), IF-DATA-001 (I²C housekeeping) to obc:U1. CubeTwin contains no
// flight firmware; the driver code shown is the engine's model of the conversion, not firmware.
import { useEffect, useMemo, useRef, useState } from "react";
import { scenarioParameters, stateAt, type SimulationResult } from "@cubetwin/core";
import { HardwareStage } from "@cubetwin/three";
import { aliasFrequency, i2cTransactionTime, measureTemperature, ntcResistance, type ChainParams } from "../../../core/src/sensors";
import excerpts from "../generated/excerpts.json";
import { runSimulation } from "../useSimulation";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider, VarTable } from "../learn/kit";
import { useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import SignalChain from "./l08/SignalChain";

const BASE: ChainParams = { r25Ohm: 10000, betaK: 3435, rFixedOhm: 10000, vRefV: 3.3, adcBits: 12 };
const CHAIN = [
  { id: "battery:RT1", name: "Thermistor", what: "NTC on the battery cells: resistance falls as it warms" },
  { id: "eps:U701", name: "ADC", what: "Turns the divider voltage into a 12-bit code" },
  { id: "eps:U801", name: "EPS microcontroller", what: "Reads the ADC; the driver converts code to °C" },
  { id: "obc:U1", name: "Flight computer", what: "Polls housekeeping over I²C (IF-DATA-001) into telemetry" },
] as const;
const K = 273.15;

export default function L08FirmwareSensors({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [tC, setTC] = useState(18);
  const [bits, setBits] = useState(12);
  const [rFix, setRFix] = useState(10000);
  const [link, setLink] = useState(0);
  const [ts, setTs] = useState(10);
  const [fscl, setFscl] = useState(100);
  const p: ChainParams = { ...BASE, adcBits: bits, rFixedOhm: rFix };
  const m = measureTemperature(tC + K, p);
  const [day, setDay] = useState<SimulationResult | null>(null);
  useEffect(() => { let a = true; runSimulation(scenarioParameters("nominal")).then((r) => { if (a) setDay(r); }); return () => { a = false; }; }, []);
  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");

  const errCurve = useMemo(() => Array.from({ length: 126 }, (_, i) => { const t = -40 + i; const r = measureTemperature(t + K, p); return { t, e: r.errorK, lsb: r.lsbK }; }), [bits, rFix]); // eslint-disable-line react-hooks/exhaustive-deps
  const sampled = useMemo(() => {
    if (!day) return null;
    const end = day.samples.at(-1)!.t;
    const truth = day.samples.filter((_, i) => i % 3 === 0).map((s) => ({ x: s.t / 3600, y: s.temperatureK - K }));
    const pts: { x: number; y: number }[] = [];
    for (let t = 0; t <= end; t += ts * 60) pts.push({ x: t / 3600, y: measureTemperature(stateAt(day, t).temperatureK, p).tqK - K });
    const f = 1 / day.metrics.periodS, fs = 1 / (ts * 60);
    return { truth, pts, aliasMin: aliasFrequency(f, fs) > 0 ? 1 / aliasFrequency(f, fs) / 60 : Infinity, nyquist: fs > 2 * f, periodMin: day.metrics.periodS / 60 };
  }, [day, ts, bits, rFix]); // eslint-disable-line react-hooks/exhaustive-deps
  const i2c = i2cTransactionTime(5, fscl * 1000);

  const questions: Question[] = useMemo(() => [
    { id: "ntc", prompt: "The battery warms from 0 °C to 40 °C. What does its NTC thermistor's resistance do?", options: ["Rises", "Falls, exponentially in 1/T (beta model)", "Stays the same", "Falls linearly"], answer: 1,
      explain: <>Negative temperature coefficient: R(T) = R₂₅·exp(B(1/T − 1/T₂₅)). With the stated R₂₅ = 10 kΩ and B = 3435 K it falls from {(ntcResistance(K, BASE) / 1000).toFixed(1)} kΩ to {(ntcResistance(40 + K, BASE) / 1000).toFixed(2)} kΩ.</> },
    { id: "lsb", prompt: "Going from a 12-bit to an 8-bit ADC, what happens to the temperature resolution near 25 °C?", options: ["Nothing", "It becomes about 16 times coarser (2⁴ fewer codes)", "It improves", "It doubles"], answer: 1,
      explain: <>Each bit halves the voltage step; four fewer bits make each step 16 times larger, and the temperature step follows (study experiment).</> },
    { id: "alias", prompt: `The engine's spacecraft temperature cycles once per orbit (about ${day ? day.metrics.periodS / 60 : 94.6} min). Telemetry samples it every 60 min. What do you see?`, options: ["The true orbital cycle", "A false, slower oscillation (aliasing), because 60 min is longer than half the cycle", "A constant", "Noise only"], answer: 1,
      explain: <>The sampling theorem needs f_s &gt; 2f. Sampling every 60 min is slower than every {day ? (day.metrics.periodS / 120).toFixed(1) : "47"} min, so the cycle aliases to a period of about {day ? (1 / aliasFrequency(1 / day.metrics.periodS, 1 / 3600) / 60).toFixed(0) : "164"} min. Try it in the experiment.</> },
    { id: "i2c", prompt: "Why do housekeeping sensors usually share one I²C bus rather than each having its own wires?", options: ["I²C is faster than everything", "Two wires and addressing serve many devices; the readings are slow, so bus time is cheap", "Because the CDS requires it", "I²C needs no ground"], answer: 1,
      explain: <>A 5-byte register read takes {(i2cTransactionTime(5, 100000) * 1000).toFixed(2)} ms at 100 kHz; polling dozens of sensors a second uses a few percent of the bus. High-rate data (payload, wheels) uses SPI instead.</> },
  ], [day]);

  const focusId = CHAIN[link]!.id;

  return (
    <LessonShell
      info={info}
      duration="40–50 min"
      summary="Between a warm battery and a number in telemetry sit a resistor that changes with temperature, a divider, an analog-to-digital converter, a bus and a few lines of driver code. Every one of them sets how accurate that number is."
      objectives={[
        "Trace a measurement from a physical temperature to a telemetry value through the parts of CT-REF-3U.",
        "Compute the thermistor resistance, divider voltage, ADC code and the reconstructed temperature, and its error.",
        "Explain quantisation and choose ADC resolution and divider resistor for a temperature range.",
        "Apply the sampling theorem to the engine's orbital temperature cycle and recognise aliasing.",
        "Describe firmware layers, drivers and bus interfaces (I²C, SPI, UART) and their timing.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="EPS board" className="l01-hero-fs">
            {webgl && heroVisible ? (
              <HardwareStage label="The EPS board of CT-REF-3U, where the battery temperature is digitised." className="ct-stage-fill" look="cinematic" focus="eps:U701" selectedPart="eps:U701" explode={0.5} xray reducedMotion={reduced} autoRotate={!reduced} insets={{ top: 0, bottom: 0 }} />
            ) : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Thermal /> Battery temperature, measured</p>
          <Slider label="True temperature" value={tC} min={-40} max={85} step={1} onChange={setTC} format={(v) => `${v} °C`} />
          <ol className="l08-mini">
            <li><span>Resistance</span><b>{(m.rOhm / 1000).toFixed(3)} kΩ</b></li>
            <li><span>Divider voltage</span><b>{m.v.toFixed(4)} V</b></li>
            <li><span>ADC code (12-bit)</span><b>{m.code}</b></li>
            <li><span>Telemetry value</span><b>{(m.tqK - K).toFixed(2)} °C</b></li>
          </ol>
          <p className="l01-def">Error {(m.errorK * 1000).toFixed(0)} mK; one code is {(m.lsbK * 1000).toFixed(0)} mK here. Component values are stated assumptions.</p>
        </div>
      }
      visual={(active) => active !== "wonder" && active !== "observe" && active !== "research" ? (
        <div className="l01-visual">
          <FullscreenFrame label="signal chain" className="l01-fs">
            <div className="l08-chainviz-wrap"><SignalChain p={p} tC={tC} i2cS={i2c} fsclKHz={fscl} reduced={reduced} panel={active === "understand" ? "chain" : active === "derive" || active === "experiment" ? "curves" : "wire"} /></div>
          </FullscreenFrame>
        </div>
      ) : (
        <div className="l01-visual">
          <FullscreenFrame label="measurement chain" className="l01-fs">
            {webgl ? (
              <HardwareStage label={`CT-REF-3U, ${CHAIN[link]!.name} (${focusId}) selected.`} className="ct-stage-fill" focus={focusId} selectedPart={focusId} explode={0.45} xray reducedMotion={reduced} insets={{ top: 0, bottom: 90 }} />
            ) : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the chain below carries the same information.</p></div>}
            <div className="l05-hud"><b>{CHAIN[link]!.name}</b><span>{focusId} · {CHAIN[link]!.what}</span></div>
            <div className="l01-scrub ct-glass strong l02-tools" role="radiogroup" aria-label="Chain element">
              {CHAIN.map((c, i) => <button data-analytics-id="l08firmware-sensors-button-1" data-analytics-event="feature_use" key={c.id} type="button" role="radio" aria-checked={link === i} onClick={() => setLink(i)}>{c.name.split(" ")[0]}</button>)}
            </div>
          </FullscreenFrame>
        </div>
      )}
      models={["thermal.one-node.l1"]}
      references={["NASA SE Handbook"]}
      extraReferences={[{ key: "ntc-values", citation: "Thermistor R₂₅ = 10 kΩ, B = 3435 K; divider 10 kΩ; Vref 3.3 V; 12-bit ADC.", supports: "Stated example component values for this study, typical of NTC sensing; not CT-REF-3U specifications.", status: "Not yet verified" }]}
      questions={questions}
    >
      <Stage id="wonder" title="How does a temperature become a number?" lead="The battery is at 18 °C. Telemetry says 18.0 °C. How many things had to go right in between?">
        <p className="ct-body">Count them in the panel above: a resistance, a voltage, a code, a conversion. Now drag the temperature to −40 °C: the error grows. Why does the same chain measure some temperatures better than others?</p>
      </Stage>

      <Stage id="observe" title="Follow one reading through the chain." lead="Each stage transforms the reading and adds its own error. Select a stage to see the part in 3D.">
        <div className="l08-chain">
          {[
            { k: "Temperature", v: `${tC.toFixed(1)} °C`, s: "physical quantity" },
            { k: "Thermistor", v: `${(m.rOhm / 1000).toFixed(3)} kΩ`, s: "battery:RT1 · beta model" },
            { k: "Divider", v: `${m.v.toFixed(4)} V`, s: `R_fix ${(rFix / 1000).toFixed(1)} kΩ · Vref ${BASE.vRefV} V` },
            { k: "ADC", v: `code ${m.code}`, s: `eps:U701 · ${bits} bits` },
            { k: "Driver", v: `${(m.tqK - K).toFixed(3)} °C`, s: "eps:U801 · inverse model" },
            { k: "I²C → OBC", v: `${(i2c * 1000).toFixed(2)} ms`, s: `IF-DATA-001 · ${fscl} kHz` },
          ].map((x, i) => (
            <button data-analytics-id="l08firmware-sensors-button-2" data-analytics-event="feature_use" key={x.k} type="button" className={`l08-node${link === Math.min(3, Math.max(0, i - 1)) ? " on" : ""}`} onClick={() => setLink(Math.min(3, Math.max(0, i - 1)))}>
              <span>{x.k}</span><b>{x.v}</b><small>{x.s}</small>
            </button>
          ))}
        </div>
        <div className="l01-controls">
          <Slider label="True temperature" value={tC} min={-40} max={85} step={1} onChange={setTC} format={(v) => `${v} °C`} />
          <Slider label="ADC resolution" value={bits} min={8} max={16} step={1} onChange={setBits} format={(v) => `${v} bits`} />
          <Slider label="Divider resistor" value={rFix} min={2000} max={47000} step={1000} onChange={setRFix} format={(v) => `${(v / 1000).toFixed(0)} kΩ`} />
          <Slider label="I²C clock" value={fscl} min={100} max={400} step={300} onChange={setFscl} format={(v) => `${v} kHz`} />
        </div>
        <div className="l14-readouts">
          <Readout label="Measurement error" value={m.errorK * 1000} unit="mK" d={0} tone={Math.abs(m.errorK) < 0.05 ? "nominal" : "fault"} m="l08-error" />
          <Readout label="One ADC code here" value={m.lsbK * 1000} unit="mK" d={0} tone="data" />
        </div>
      </Stage>

      <Stage id="understand" title="Sensor, conditioning, converter, bus, firmware." lead="Five layers between physics and telemetry.">
        <Ideas items={[
          { key: "sensor", title: "Sensor", body: <p>A transducer turns a physical quantity into an electrical one. CT-REF-3U uses NTC thermistors (battery and panels), photodiodes (sun sensors), shunt resistors with sense amplifiers (currents).</p> },
          { key: "cond", title: "Signal conditioning", body: <p>The thermistor and a fixed resistor form a divider that turns resistance into voltage within the ADC's range. The resistor choice sets where the chain is most sensitive: near its value, the curve is steepest.</p> },
          { key: "adc", title: "Analog-to-digital converter", body: <p>An N-bit ADC splits its reference voltage into 2ᴺ − 1 steps. Quantisation error is at most half a step in voltage; in temperature it depends on how steep the chain is at that point.</p> },
          { key: "bus", title: "Buses and interfaces", body: <p>I²C (two wires, addressed, ≤ 400 kHz here) for slow housekeeping; SPI (four wires, MHz) for wheels and payload; UART for the radio. Each has a protocol, timing and failure modes (stuck bus, lost acknowledge).</p> },
          { key: "fw", title: "Firmware and drivers", body: <p>Layers: hardware abstraction (registers), drivers (one per device: read the ADC, convert the code), services (housekeeping, storage), applications (modes, Study 26). A scheduler runs each task at its rate; a watchdog resets the processor if a task hangs.</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="Four equations from kelvin to counts and back." lead="Each stage is invertible except one: quantisation throws information away.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "R(T) = R_{25}\\,\\exp\\!\\Big(B\\big(\\tfrac{1}{T} - \\tfrac{1}{T_{25}}\\big)\\Big)", say: <>Beta model of an NTC thermistor (the registry's thermistor class); T in kelvin, T₂₅ = 298.15 K.</> },
            { tex: "V = V_{\\mathrm{ref}}\\,\\frac{R}{R + R_{\\mathrm{fix}}}", say: <>Divider with the thermistor on the low side. Equal resistors put 25 °C at mid-scale.</> },
            { tex: "n = \\mathrm{round}\\!\\Big(\\frac{V}{V_{\\mathrm{ref}}}\\,(2^N - 1)\\Big),\\qquad |V_q - V| \\le \\frac{V_{\\mathrm{ref}}}{2(2^N-1)}", say: <>Quantisation: the only irreversible step. The driver inverts the rest exactly.</> },
            { tex: "\\Delta T_{\\mathrm{LSB}} \\approx \\Big|\\frac{dT}{dV}\\Big|\\,\\frac{V_{\\mathrm{ref}}}{2^N - 1}", say: <>Temperature resolution: the voltage step times the inverse slope of the chain. Where the divider curve is flat (far from R_fix), each code covers more kelvin.</> },
            { tex: "t_{I^2C} = \\frac{9\\,n_{\\mathrm{bytes}} + 3}{f_{SCL}},\\qquad f_s > 2 f_{\\max}", say: <>Bus time per transaction (8 bits plus acknowledge per byte, plus start, repeated start and stop) and the sampling theorem.</> },
          ]} />
          <VarTable caption="Chain values (stated assumptions)" rows={[
            { sym: "R_{25}", meaning: "thermistor resistance at 25 °C", unit: "Ω", value: BASE.r25Ohm, source: "assumption (typical NTC)" },
            { sym: "B", meaning: "beta constant", unit: "K", value: BASE.betaK, source: "assumption (typical NTC)" },
            { sym: "V_{\\mathrm{ref}}", meaning: "ADC reference", unit: "V", value: BASE.vRefV, source: "assumption (3.3 V rail, Study 05)" },
            { sym: "N", meaning: "ADC resolution", unit: "bit", value: bits, source: "slider" },
          ]} />
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body l14-concept-only">Warmer battery → lower resistance → lower voltage → smaller number. The computer turns the number back into a temperature, but only to the nearest <b>step</b>, and steps are bigger where the curve is flat.</p>
        </OnlyAt>
      </Stage>

      <Stage id="implement" title="The conversion, in code." lead="The engine's model of the chain is what a driver must do in reverse, plus the error it cannot undo.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.sensor.ts} />
          <Note kind="honest" title="This is not flight firmware">CubeTwin contains no flight firmware (the registry marks firmware behaviour as planned, H3). The code above is the engine's model of the measurement, tested in <span className="ct-mono">sensors.test.ts</span>; a real driver would also handle bus errors, timeouts, calibration constants and range checks.</Note>
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body">A few lines of code undo each step: code to voltage, voltage to resistance, resistance to temperature. They cannot undo the rounding to whole codes.</p>
        </OnlyAt>
      </Stage>

      <Stage id="experiment" title="Design the chain, then sample the orbit." lead="First choose resolution and divider for −40 to +85 °C. Then sample the engine's orbital temperature cycle.">
        <LineChart title="Measurement error and one-code step across the temperature range" xLabel="true temperature (°C)" yLabel="kelvin" yUnit="K" xUnit="°C" fluid table cursor={tC}
          series={[{ id: "err", label: "Error after reconstruction", color: "#338ced", points: errCurve.map((x) => ({ x: x.t, y: x.e })) }, { id: "lsb", label: "One ADC code (resolution)", color: "#d28e05", dash: "6 4", points: errCurve.map((x) => ({ x: x.t, y: x.lsb })) }]} />
        <p className="ct-small">The error stays within one code everywhere; the code itself grows toward the cold and hot ends, where the divider curve flattens. Move the divider resistor to shift the sweet spot.</p>
        <Slider label="Telemetry sample period" value={ts} min={1} max={90} step={1} onChange={setTs} format={(v) => `${v} min`} />
        {sampled ? (
          <>
            <LineChart title="Engine node temperature over 24 hours and the telemetry samples" xLabel="hours" yLabel="°C" yUnit="°C" xUnit="h" fluid table
              series={[{ id: "true", label: "Engine one-node temperature", color: "#f5f6f8", points: sampled.truth }, { id: "tlm", label: `Telemetry every ${ts} min`, color: "#ff8a3d", dash: "4 3", points: sampled.pts }]} />
            <div className="l14-readouts">
              <Readout label="Orbital temperature cycle" value={sampled.periodMin} unit="min" d={1} tone="data" />
              <Readout label={sampled.nyquist ? "Sampling meets f_s > 2f" : "Apparent (aliased) period"} value={sampled.nyquist ? sampled.periodMin : sampled.aliasMin} unit="min" d={0} tone={sampled.nyquist ? "nominal" : "fault"} m="l08-alias" />
            </div>
          </>
        ) : <p className="ct-small" role="status">The engine is flying 24 hours…</p>}
        <div className="ct-grid-2">
          <Launch href="/research/cubesat-anatomy-interfaces" title="Study 05: interfaces" kind="lesson">IF-DATA-001 and the rest of the bus.</Launch>
          <Launch href={links.hardware} title="Find battery:RT1 in the Hardware Explorer" kind="hardware">The thermistor, the ADC and the MCU in 3D.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the chain." lead="Round trips, bounds and a hand calculation.">
        {(() => {
          const worst = errCurve.reduce((w, x) => (Math.abs(x.e) > Math.abs(w.e) ? x : w), errCurve[0]!);
          const rows = [
            { name: "Reconstruction error never exceeds one ADC code (−40…85 °C)", pass: errCurve.every((x) => Math.abs(x.e) <= x.lsb + 1e-12), detail: `worst ${(worst.e * 1000).toFixed(0)} mK at ${worst.t} °C` },
            { name: "25 °C with equal resistors reads mid-scale", pass: Math.abs(measureTemperature(298.15, { ...BASE, adcBits: 12 }).v - 1.65) < 1e-12, detail: "V = 1.65 V" },
            { name: "I²C 5-byte read at 100 kHz", pass: Math.abs(i2cTransactionTime(5, 1e5) - 4.8e-4) < 1e-12, detail: "(9·5 + 3)/100 kHz = 0.48 ms" },
          ];
          return <div className="l14-checks">{rows.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>;
        })()}
        <Note kind="limitation">The model is ideal: no thermistor tolerance or self-heating, no resistor tolerance or reference drift, no ADC offset, gain or noise, no thermal gradient between the cell and its sensor. Each of these is usually larger than the quantisation error, which is why flight sensors are calibrated (Study 30). The engine's one-node temperature is one value for the whole spacecraft (Study 23).</Note>
      </Stage>

      <Stage id="research" title="Better measurements." lead="Where this goes next.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Error budget</h3><p>Add resistor tolerance (±1 %), B tolerance (±1 %) and reference drift (±0.5 %). Which term dominates at −20 °C, and is a 12-bit ADC then worth it?</p><span className="ct-chip data">Sensor module</span></li>
          <li><h3 className="ct-h3">Steinhart–Hart</h3><p>Replace the beta model with the three-term Steinhart–Hart equation. How much better is it over −40…85 °C?</p><span className="ct-chip warning">Needs manufacturer curves</span></li>
          <li><h3 className="ct-h3">Sampling plans</h3><p>Choose sample rates for every CT-REF-3U telemetry channel so none aliases, and compute the resulting data volume (Study 06).</p><span className="ct-chip data">Studies 06 and 28</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
