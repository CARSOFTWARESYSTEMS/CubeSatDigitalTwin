"use client";
// Stage 04 · Build: lessons 19–25, how the software of a battery digital twin is put together.
import type { ReactElement } from "react";
import { TELEMETRY_SCHEMA } from "../telemetry";
import { Callout, Eq, Excerpt, P, Show, SrcRef, Step, useGuide } from "../parts";
import { EvidenceStep, ExperimentStep, TwinLinks } from "./common";

const Pre = ({ children }: { children: string }) => <pre className="bg-pre">{children}</pre>;

function L19() {
  return <>
    <Step kind="hardware" concept={<P>From the battery to the screen, data passes through sensors, firmware, a link, validation, estimation and the models. Only the upper half exists in CubeTwin today.</P>}>
      <P>The reference chain: <b>physical battery → BMS and sensors → embedded firmware → data acquisition → telemetry adapter → data validation → state estimation → physics engine → digital-twin UI</b>, with the optional <b>PyBaMM research service</b> beside the physics engine. In CubeTwin the physical battery, firmware, acquisition and transport do not exist; validation, estimation, the engine, the UI and the research service do.</P>
    </Step>
    <Step kind="principle" concept={<P>Each block has one job, clear inputs and outputs, and a contract with its neighbours, so a block can be replaced (a simulated source by a real one) without changing the others.</P>}>
      <div className="bg-scroll" tabIndex={0}><table className="bg-table">
        <thead><tr><th scope="col">Block</th><th scope="col">Responsibility</th><th scope="col">Inputs → outputs</th><th scope="col">Status · source</th></tr></thead>
        <tbody>
          <tr><th scope="row">BMS and sensors</th><td>measure, protect</td><td>cell voltages, current, temperature → raw signals, FET states</td><td>reference design only · registry</td></tr>
          <tr><th scope="row">Firmware and acquisition</th><td>sample, convert, time-stamp, calibrate</td><td>signals → engineering values with UTC and sequence</td><td>not implemented</td></tr>
          <tr><th scope="row">Telemetry adapter</th><td>read-only transport (e.g. MQTT)</td><td>values → messages ({TELEMETRY_SCHEMA})</td><td>draft contract · battery-guide/telemetry.ts</td></tr>
          <tr><th scope="row">Data validation</th><td>reject invalid, duplicate, stale, out-of-order data</td><td>messages → accepted samples + quality</td><td>implemented (contract checks) · telemetry.ts</td></tr>
          <tr><th scope="row">State estimation</th><td>SOC (and later SOH) with uncertainty</td><td>samples → state + covariance</td><td>implemented on simulated data · ecm-estimation.ts</td></tr>
          <tr><th scope="row">Physics engine</th><td>cell, pack, BMS, network, mission, ageing</td><td>protocol, parameters → run, ledger, events, residuals</td><td>implemented · battery-ecm.ts, network.ts, simulate.ts</td></tr>
          <tr><th scope="row">PyBaMM service (optional)</th><td>electrochemical reference-cell models</td><td>request → curves + run record</td><td>implemented, local only · python/battery_service</td></tr>
          <tr><th scope="row">Digital-twin UI</th><td>workspaces, 3D, charts, export, guide</td><td>runs → views, CSV/JSON</td><td>implemented · BatteryTwin.tsx</td></tr>
        </tbody>
      </table></div>
    </Step>
    <Step kind="model" min="engineering" concept={<P>The contract between blocks is data: a run record with provenance, model, parameters, solver and termination.</P>}>
      <P>Every run is reproducible from its record: <span className="ct-mono">schema</span>, <span className="ct-mono">runId</span> (FNV-1a hash of the configuration), <span className="ct-mono">provenance</span>, <span className="ct-mono">model</span> (id, version, class, limitations), <span className="ct-mono">parameterSet</span>, <span className="ct-mono">protocol</span>, initial and boundary conditions, <span className="ct-mono">solver</span>, <span className="ct-mono">termination</span>, <span className="ct-mono">status</span>. Schemas: <SrcRef path="spec/datasets/battery-run.schema.json" />.</P>
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Green blocks are built; grey ones need hardware. The twin's honesty depends on never drawing a grey block as if it worked.</P>}>
      <P>Selecting a block lists its files. The lower layers are shown as future work or not connected; the data contract between the telemetry adapter and validation is drafted so that a real acquisition chain can later replace the simulated source without changing the engine.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>Model descriptors state each model's quantities and limitations.</P>}>
      <P><SrcRef path="packages/core/src/battery-twin/contract.ts" symbol="CIRCUIT_BMS_MODEL, MISSION_ENERGY_MODEL, pybammModel, availability" /> · <SrcRef path="spec/models/battery-subsystem.md" />.</P>
    </Step>
    <EvidenceStep items={["No acquisition firmware, transport or physical battery exists in this repository.", "The telemetry contract is a draft for discussion."]} />
  </>;
}

function L20() {
  return <>
    <Step kind="hardware" concept={<P>The engine simulates one cell first; a pack is two cells and a BMS; a bench is several packs.</P>}>
      <P>Build order: <b>cell</b> (state and exact step) → <b>pack</b> (cells in series, balancing, BMS) → <b>experiment protocol</b> (steps of current, CC/CV, rest, profiles) → <b>run record and ledger</b> → <b>network</b> of packs. The reference cell parameters are <SrcRef path="packages/core/src/eps/parameters.ts" symbol="EPS_L2_PARAMETERS.batteryCell" /> (published as <span className="ct-mono">spec/parameters/eps-l2.json</span>).</P>
    </Step>
    <Step kind="principle" concept={<P>State: SOC and the RC voltage. Each step holds the current constant, advances the state exactly, and books the charge, energy and heat of the step.</P>}>
      <P><b>Electrical parameters</b>: capacity, R0, R1, C1, OCV table. <b>State initialisation</b>: SOC per cell, v₁ = 0 at rest. <b>Time stepping</b>: a fixed step (5 s in the twin) with events located inside steps. <b>Current integration</b> and <b>voltage calculation</b>: exact at constant current. <b>Energy</b>: the chemical energy is the OCV integral between the SOCs, so the ledger closes. <b>Thermal</b>: heat is booked; temperature is an input (isothermal). <b>Protocols</b>: a list of steps. <b>Results</b>: samples, events, ledger, record.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>The step uses the closed-form solution, so the result does not depend on the step size.</P>}>
      <Eq tex={String.raw`\text{SOC}' = \text{SOC} - \frac{I\,\Delta t}{3600 Q}, \quad v_1' = I R_1 + (v_1 - I R_1) e^{-\Delta t/\tau}, \quad E_\text{chem} = 3600\,Q \big[U(\text{SOC}) - U(\text{SOC}')\big]`}
        symbols={[["U(s)", "∫₀ˢ OCV(σ) dσ, the OCV integral (V)", "V"]]} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Whatever step size you choose, the energy closes to rounding: the step is exact.</P>}>
      <P>The table recomputes each quantity of one step; the closure residual stays at 10⁻¹³–10⁻¹⁵ J for any dt, which is why the twin can take 5 s steps without an integrator error. “Take this step” advances the state, so you can walk a discharge by hand.</P>
    </Step>
    <Step kind="code" concept={<P>A complete experiment is three lines; the functions it calls are the twin's.</P>}>
      <P>A minimal executable example (it is run by the standalone package's tests, <SrcRef path="standalone/battery/src/examples.test.ts" />):</P>
      <Pre>{`import { DEFAULT_CONFIG, runPackTwin } from "@cubetwin/core";

const run = runPackTwin({ ...DEFAULT_CONFIG, steps: [{ kind: "discharge", currentA: 1.4, durationS: 3600 }] });
console.log(run.record.runId, run.record.termination);
console.log("last pack voltage", run.samples.at(-1)!.packV, "V");
console.log("ledger residual", run.ledgerResidualJ, "J");`}</Pre>
      <Excerpt k="ecm-step" caption="The cell step (eps/battery-ecm.ts)." />
      <Show min="research"><Excerpt k="pack-twin" caption="runPackTwin: validation, record, the pack run and the ledger." /></Show>
    </Step>
    <EvidenceStep evidence={["SIMULATED", "NUMERICALLY VERIFIED"]} items={["No duplicate scientific logic: the lesson calls the engine's functions.", "Isothermal; one RC pair."]} />
  </>;
}

function L21() {
  return <>
    <Step kind="hardware" concept={<P>Two cells in series, a BMS with two FETs and two balancing bleeds; on the bench, several such packs in parallel.</P>}>
      <P>Composition: two cells from the seeded reference spread (capacity ±2 %, resistance ±5 %), series topology, balancing bleed resistors, protection FETs and the BMS state machine; for 2–4 packs, the parallel network of lesson 15.</P>
      <TwinLinks part="bms" />
    </Step>
    <Step kind="principle" concept={<P>The BMS is a state machine: it remembers its faults, releases each only past a second threshold, and latches over-current until reset. Balancing bleeds the higher cell near full charge.</P>}>
      <P><b>Protection events</b> set faults; the FETs follow. <b>Isolation</b>: on the bench an open FET removes its pack from the bus. <b>Reconnection</b> happens when the BMS releases all faults; under-voltage releases only under charge current, which an isolated pack cannot receive, so it stays isolated. <b>Balancing</b> bleeds, whenever the pack is not discharging, each cell above the balancing minimum (3.9 V) that is more than the threshold (10 mV) above the lowest cell.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Fault flags with hysteresis; the FETs are the logical NOR of the relevant faults.</P>}>
      <Eq tex={String.raw`\text{CHG FET} = \lnot(\text{OV} \lor \text{OC}_\text{chg} \lor \text{OT} \lor \text{UT}_\text{chg}), \qquad \text{DSG FET} = \lnot(\text{UV} \lor \text{OC}_\text{dsg} \lor \text{OT})`} />
      <Eq tex={String.raw`\text{UV}: \; V_\text{min} \le 2.8\,\text{V} \Rightarrow \text{set}; \quad V_\text{min} \ge 3.0\,\text{V} \land I < 0 \Rightarrow \text{release}`} note="Each threshold pair is a hysteresis loop; over-current has no release threshold (latched until a reset command)." />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Lower a cell below 2.8 V: the discharge FET opens. Raise it above 3.0 V: it stays open until you also make the current negative (charging).</P>}>
      <P>This is the behaviour the pack runner relies on: a deeply discharged pack does not oscillate between trip and release. Over-current needs the reset command; the cold charge block releases at 3 °C.</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The BMS function, the pack runner that calls it each step, and their tests.</P>}>
      <Excerpt k="bms" caption="bmsEvaluate." />
      <Show min="research"><Excerpt k="pack-run" caption="runPack: BMS, charger, balancing, exact cell steps and event location." /></Show>
      <P>Tests: <SrcRef path="packages/core/src/battery-twin/battery-twin.test.ts" />, <SrcRef path="packages/core/src/battery-twin/network.test.ts" />, <SrcRef path="packages/core/src/battery-lab.test.ts" />.</P>
    </Step>
    <EvidenceStep evidence={["SIMULATED", "REPRESENTATIVE PARAMETERS"]} items={["Thresholds are a research configuration, not BMS IC data.", "No comparator filtering or delay (not specified for U1)."]} />
  </>;
}

function L22() {
  return <>
    <Step kind="hardware" concept={<P>The BMS chip measures the cell voltages and the shunt; thermistors measure temperature; the BMS reports to the EPS over a housekeeping bus. No firmware exists for this pack.</P>}>
      <P>Documented sensing (circuit.ts): U1 carries the cell nets <span className="ct-mono">CELL1</span>, <span className="ct-mono">CELL2</span> and the shunt side <span className="ct-mono">PACK_N</span>; the other shunt side <span className="ct-mono">BMS_SNS</span> is inferred. U1 and stack header J902 carry <span className="ct-mono">I2C_HK</span>, a housekeeping bus to the EPS microcontroller; <b>no message set is documented</b>. RT1/RT2 reach only the ground-test connector J1: their flight sensing path is <b>not specified</b>. No CAN or UART interface is part of the battery board design.</P>
      <TwinLinks part="battery:U1" />
    </Step>
    <Step kind="principle" concept={<P>A sensor turns a physical quantity into a small voltage; an amplifier scales it; an ADC turns it into a number; calibration turns the number back into volts, amperes or degrees; a timestamp says when.</P>}>
      <P><b>Voltage sensing</b>: cell taps, often through dividers or a level-shifting front end. <b>Current sensing</b>: shunt voltage, amplified. <b>Temperature</b>: NTC thermistor resistance via a divider and a calibration curve. <b>ADC resolution</b>: full scale ÷ 2ᴺ. <b>Sampling</b>: fast enough for load pulses, synchronous for voltage and current. <b>Timestamping</b> at the sample. <b>Calibration</b>: offset and gain per channel, with a record and validity date. <b>Fault states</b>: open sensor, saturation, out-of-range. <b>Data quality</b> flags travel with the data.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>The smallest current step the chain can resolve is the ADC's step divided by gain and shunt resistance.</P>}>
      <Eq tex={String.raw`\text{LSB} = \frac{V_\text{ref}}{2^N}, \qquad \Delta I = \frac{\text{LSB}}{G\,R_\text{shunt}}, \qquad I_\text{max} = \frac{V_\text{ref}}{G\,R_\text{shunt}}`} symbols={[["N", "ADC bits", "–"], ["G", "amplifier gain", "V/V"], ["R_\\text{shunt}", "5 mΩ (R1, registry value, assumption)", "Ω"], ["V_\\text{ref}", "ADC reference", "V"]]} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>More gain resolves smaller currents but saturates sooner; more bits resolve finer at the same range; noise sets a floor no resolution removes.</P>}>
      <P>With 12 bits, 3.3 V and gain 50 the step is about 3.2 mA and the range 13.2 A; raising the gain to 500 saturates the 2.8 A pulse. The pack voltage (up to 8.4 V) needs a divider to fit the reference.</P>
      <Callout kind="honest">An educational signal chain. U1's real measurement chain, its resolution and its communication protocol are not specified; nothing here claims a firmware capability.</Callout>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The current profile comes from the engine; the conversion is in the lab.</P>}>
      <P>Signal links with their evidence: <SrcRef path="packages/core/src/battery-twin/circuit.ts" symbol="SIGNAL_LINKS" />.</P>
    </Step>
    <EvidenceStep items={["Educational ADC model: no offset, gain error, drift or filtering.", "No firmware exists for the battery board."]} />
  </>;
}

function L23() {
  return <>
    <Step kind="hardware" concept={<P>A real twin would receive telemetry from the battery over a link. CubeTwin defines a draft message for it; no link exists.</P>}>
      <P>In a laboratory, an acquisition computer next to the battery could publish telemetry over a network; on a spacecraft, telemetry reaches the ground through the radio and the mission's ground segment. Either way the twin <b>reads</b>: no command flows back.</P>
    </Step>
    <Step kind="principle" concept={<P>MQTT has publishers, a broker and subscribers; messages go to named topics. The message itself must say what it is, when it was measured, in which units, and how good it is.</P>}>
      <P><b>Publisher</b> (acquisition side) sends messages to a <b>broker</b>; <b>subscribers</b> (the twin) receive the topics they subscribe to. <b>Topics</b> are hierarchical (<span className="ct-mono">cubetwin/battery/&lt;id&gt;/&lt;source&gt;/telemetry</span>). <b>QoS</b>: 0 at most once, 1 at least once (duplicates possible), 2 exactly once. <b>Freshness</b>: the measurement time, not the arrival time, decides whether data is current. <b>Security</b>: TLS for transport, authentication and per-topic authorisation; a read-only subscriber needs no publish rights. <b>Alternatives</b>: files (CSV/JSON replay), HTTP, WebSocket, ground-segment archives (for flight data, CCSDS packets). MQTT is optional: the core twin needs none of it.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Duplicates are dropped, late messages are kept out of the live state, gaps are counted, invalid messages are rejected with a reason.</P>}>
      <P>Draft contract <span className="ct-mono">{TELEMETRY_SCHEMA}</span>: battery ID, UTC timestamp at measurement, sequence number, source (id, kind: SIMULATED / EMULATED / MEASURED / REPLAYED), pack voltage and current (positive in discharge), cell IDs and voltages, temperatures by sensor, BMS FET states and faults, units, calibration record (or null), quality.</P>
      <Eq tex={String.raw`\text{gap}_k = \text{seq}_k - \text{seq}_{\text{last accepted}} - 1, \qquad \text{stale} \iff t_\text{arrival} - t_\text{measured} > 30\,\text{s}`} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Each injected fault is caught by a different rule; the live state only ever takes accepted messages in order.</P>}>
      <P>A duplicate (QoS 1 redelivery) is recognised by its sequence number; reordering by a sequence below the highest accepted; a gap by the jump; staleness by the measurement time; wrong units and an inconsistent pack voltage by the contract checks.</P>
      <Callout kind="honest">Read-only by design. Remote actuation, charge control and protection overrides are out of scope and not implemented.</Callout>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The contract and its checks are one small file with tests.</P>}>
      <P><SrcRef path="packages/experience/src/battery-guide/telemetry.ts" symbol="validateTelemetry, classifyStream, telemetryTopic" /> · tests <SrcRef path="packages/experience/src/battery-guide/battery-guide.test.ts" />.</P>
    </Step>
    <EvidenceStep items={["A draft contract, not an interface of any BMS or firmware.", "Messages in the lab are built from a simulated run (source SIMULATED)."]} />
  </>;
}

function L24() {
  return <>
    <Step kind="hardware" concept={<P>Synchronising a twin means feeding it what the real battery did, and checking how far its predictions are from what was measured.</P>}>
      <P>With a recorded dataset of a battery test (time, current, voltage), the twin can <b>replay</b> the recorded current through its model and compare the predicted voltage with the recorded one. No recorded CT-REF-3U dataset exists; the lab uses a synthetic recording and is labelled so. Replayed data is never a live connection.</P>
    </Step>
    <Step kind="principle" concept={<P>Measured data and simulated data look alike on a chart; their provenance must never be confused. Before comparing, align the clocks.</P>}>
      <P><b>Measured vs simulated</b>: every series carries its provenance. <b>State synchronisation</b>: set the model's state from measurements (initial SOC from rested OCV, then an observer). <b>Parameter calibration</b>: adjust parameters to fit (lesson 37). <b>State estimation</b>: correct the state continuously (lesson 14). <b>Residuals</b>: measured − predicted, the basis of every comparison. <b>Model correction</b>: residuals that persist after calibration point to missing physics. <b>Maturity</b>: replaying records makes a shadow-like comparison possible offline; a twin needs live, validated synchronisation (lesson 1).</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Shift the recording in time until the error is smallest; what remains is bias, noise and model error.</P>}>
      <Eq tex={String.raw`\hat d = \arg\min_d \sqrt{\frac1n \sum_i \big(y(t_i - d) - \hat y(t_i)\big)^2}`} symbols={[["d", "clock offset of the recording", "s"], ["y, \\hat y", "recorded and predicted voltage", "V"]]} />
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>A few seconds of offset make every load step look like a big model error; after alignment the error drops to the bias and noise you added.</P>}>
      <P>Errors concentrate at the load steps when the clocks disagree; alignment removes them. What remains is the bias (a calibration problem) and the noise (a measurement property).</P>
    </Step>
    <Step kind="code" min="engineering" concept={<P>The metrics and the CSV reader are shared with the validation lesson.</P>}>
      <P><SrcRef path="packages/experience/src/battery-guide/metrics.ts" symbol="compare, residuals, parseTimeSeriesCsv" /> · twin export <SrcRef path="packages/core/src/battery-twin/export.ts" symbol="runToCsv" />.</P>
    </Step>
    <EvidenceStep items={["Synthetic recording made from the model itself.", "Constant clock offset only (no drift)."]} />
  </>;
}

function L25() {
  const { inPackage } = useGuide();
  return <>
    <Step kind="hardware" concept={<P>The battery twin is a React and TypeScript web application with a plain TypeScript engine, a three.js 3D stage and an optional Python service. The download contains exactly that.</P>}>
      <P>The downloadable module <b>CubeTwin — Battery Digital Twin</b> contains the battery engine, the twin's workspaces, the 3D stage with the registry geometry, this guide, sample datasets, tests and documentation, and the optional PyBaMM service. {inPackage ? "You are running it now." : "Download it from the twin's header."}</P>
    </Step>
    <Step kind="principle" concept={<P>Keep the science separate from the screen: the engine has no browser code, so it can be tested on its own and reused.</P>}>
      <P><b>Architecture</b>: React 19 + TypeScript (strict), built by Vite. <b>Engine separation</b>: <span className="ct-mono">packages/core</span> has no DOM or React. <b>Workers</b>: not needed; the heaviest runs take well under a second on a laptop. <b>Python</b>: optional, separate environment. <b>Contracts</b>: run records and schemas. <b>3D</b>: three.js through React Three Fiber, registry geometry. <b>State</b>: component state; one run is the single source of truth for every view. <b>Experiments</b>: explicit Run, deterministic. <b>Charts</b>: a small SVG chart component with a table alternative. <b>Import/export</b>: CSV and JSON. <b>Tests</b>: vitest. <b>Packaging</b>: a script that traces the import closure and writes a versioned ZIP with a manifest and checksums.</P>
    </Step>
    <Step kind="model" min="engineering" concept={<P>Build from scratch in this order: engine and its tests, then the twin, then 3D, then the guide.</P>}>
      <ol className="bg-ol">
        <li>Install Node.js 22 LTS (22.12 or later); unpack the ZIP; <span className="ct-mono">npm ci</span>.</li>
        <li><span className="ct-mono">npm test</span>: the engine's tests (conservation, residuals, determinism) must pass first.</li>
        <li><span className="ct-mono">npm run dev</span>: open the printed local address.</li>
        <li><span className="ct-mono">npm run build</span> then <span className="ct-mono">npm run preview</span>: the production build.</li>
        <li>Optional: create the Python environment and start the research service (lesson 17).</li>
      </ol>
    </Step>
    <ExperimentStep />
    <Step kind="explain" concept={<P>Every path in the map exists in the repository and in the download.</P>}>
      <P>The standalone package keeps the repository's layout for the battery files, so every source reference in this guide opens the same file in both.</P>
    </Step>
    <Step kind="code" concept={<P>The commands, verified against the package.</P>}>
      <Pre>{`npm ci            # install the locked dependencies
npm test          # run the engine and guide tests
npm run dev       # start the app on http://localhost:5173
npm run build     # production build into dist/
npm run preview   # serve the production build locally`}</Pre>
      <P>Packaging script: <SrcRef path="scripts/build-battery-release.mjs" /> · package README <SrcRef path="standalone/battery/README.md" />.</P>
    </Step>
    <EvidenceStep evidence={["CONCEPTUAL MODEL"]} items={["A mobile browser runs the hosted app but cannot build the source package: building needs Node.js on a desktop operating system."]} />
  </>;
}

export default { "complete-digital-twin-architecture": L19, "build-the-battery-simulation-engine": L20, "build-the-battery-pack-and-bms": L21, "embedded-firmware-and-sensors": L22, "mqtt-and-telemetry": L23, "physical-to-digital-synchronization": L24, "build-the-complete-application": L25 } as Record<string, () => ReactElement>;
