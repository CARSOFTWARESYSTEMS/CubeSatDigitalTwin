"use client";
// Stage 05 labs: the experiments a battery engineer runs, on the twin's own runners. Bench protocols run the circuit
// and BMS model (runPackTwin, or runNetwork with one pack for aged cells); orbit experiments run the mission engine
// (simulate) and the eclipse geometry. Every run is explicit (Run button, stale indicator) and deterministic.
import { useEffect, useMemo, useState } from "react";
import { DEFAULT_CONFIG, configWarnings, runMissionEnergy, runPackTwin, validateConfig, type PackTwinConfig, type ProtocolStep, type TwinRun } from "../../../../core/src/battery-twin/pack-twin";
import { DEFAULT_NETWORK_CONFIG, runNetwork, type NetworkRun } from "../../../../core/src/battery-twin/network";
import { REFERENCE_BMS, REFERENCE_CELL_ECM } from "../../../../core/src/eps/battery-ecm";
import { agedCell, sohAfter } from "../../../../core/src/battery-ageing";
import { referenceMission, scenarioParameters, REFERENCE_SCENARIOS } from "../../../../core/src/reference";
import { applyOverrides } from "../../../../core/src/mission";
import { simulate, type SimulationResult } from "../../../../core/src/simulate";
import { eclipseFraction } from "../../../../core/src/eclipse";
import { orbitalPeriod, semiMajorAxis } from "../../../../core/src/orbit";
import { eclipseBands } from "../../learn/lab";
import { twinHref } from "../curriculum";
import { useGuide } from "../parts";
import { LabFrame, Num, Out, Outs, Plot, Range, Seg, fmt, thin } from "./kit";

export type ExperimentPreset = "discharge" | "cccv" | "pulse" | "peak" | "aged";
const B = REFERENCE_BMS;
const r5 = (s: number) => Math.max(5, Math.round(s / 5) * 5);

interface Trace { t: number; v1: number; v2: number; i: number; soc: number; mode: string }
const fromTwin = (r: TwinRun): Trace[] => r.samples.map((s) => ({ t: s.tS, v1: s.cellV[0]!, v2: s.cellV[1]!, i: s.iA, soc: s.socPack, mode: s.mode }));
const fromNet = (r: NetworkRun): Trace[] => r.samples.map((s) => ({ t: s.tS, v1: s.packs[0]!.cellV[0]!, v2: s.packs[0]!.cellV[1]!, i: s.packs[0]!.iA, soc: s.packs[0]!.socLimiting, mode: s.packs[0]!.mode }));

interface Form { currentA: number; soc: number; tempC: number; hours: number; pulseA: number; pulseS: number; restS: number; pulses: number; baseA: number; peakA: number; peakMin: number; soh: number }
const F: Form = { currentA: 1.4, soc: 1, tempC: 20, hours: 3, pulseA: 2.8, pulseS: 60, restS: 120, pulses: 10, baseA: 0.4, peakA: 3.5, peakMin: 10, soh: 0.8 };
const DEFAULTS: Record<ExperimentPreset, Partial<Form>> = { discharge: { soc: 1 }, cccv: { soc: 0.2 }, pulse: { soc: 0.9 }, peak: { soc: 0.6 }, aged: { soc: 1, tempC: 5 } };

function stepsOf(p: ExperimentPreset, f: Form): ProtocolStep[] {
  if (p === "cccv") return [{ kind: "charge-cccv", durationS: r5(f.hours * 3600) }];
  if (p === "pulse") return [{ kind: "profile", segments: Array.from({ length: f.pulses }, () => [{ currentA: f.pulseA, durationS: r5(f.pulseS) }, { currentA: 0, durationS: r5(f.restS) }]).flat() }];
  if (p === "peak") return [{ kind: "profile", segments: [{ currentA: f.baseA, durationS: 600 }, { currentA: f.peakA, durationS: r5(f.peakMin * 60) }, { currentA: f.baseA, durationS: 900 }] }];
  // discharge (and aged): long enough to reach the under-voltage trip, then a rest to see the recovery
  const hours = Math.min(12, (1.25 * REFERENCE_CELL_ECM.capacityAh * f.soc) / Math.max(0.05, f.currentA));
  return [{ kind: "discharge", currentA: f.currentA, durationS: r5(hours * 3600) }, { kind: "rest", durationS: 900 }];
}

export function ExperimentLab({ preset = "discharge" }: { preset?: ExperimentPreset }) {
  const { packs } = useGuide();
  const init = { ...F, ...DEFAULTS[preset] };
  const [f, setF] = useState<Form>(init);
  const set = (k: keyof Form) => (v: number) => setF((x) => ({ ...x, [k]: v }));
  const cfg: PackTwinConfig = useMemo(() => ({ ...DEFAULT_CONFIG, initialSoc: [f.soc, f.soc], temperatureC: f.tempC, cells: preset === "aged" ? "identical" : "reference", steps: stepsOf(preset, f) }), [f, preset]);
  const errors = validateConfig(cfg);
  const warnings = configWarnings(cfg);
  const aged = useMemo(() => agedCell(REFERENCE_CELL_ECM, f.soh, f.tempC), [f.soh, f.tempC]);
  const [res, setRes] = useState<{ a: Trace[]; b?: Trace[]; twin?: TwinRun; net?: [NetworkRun, NetworkRun]; key: string } | null>(null);
  const key = JSON.stringify([cfg, preset === "aged" ? f.soh : 0]);
  const go = () => {
    if (preset === "aged") {
      const base = { ...DEFAULT_NETWORK_CONFIG, packCount: 1, common: { ...DEFAULT_NETWORK_CONFIG.common, initialSoc: f.soc, temperatureC: f.tempC, cells: "identical" as const }, steps: cfg.steps };
      const fresh = runNetwork({ ...base, common: { ...base.common, temperatureC: 25 } }, () => 0);
      const old = runNetwork({ ...base, overrides: { "P1.B1": { capacityAh: aged.capacityAh, r0Ohm: aged.r0Ohm }, "P1.B2": { capacityAh: aged.capacityAh, r0Ohm: aged.r0Ohm } } }, () => 0);
      setRes({ a: fromNet(fresh), b: fromNet(old), net: [fresh, old], key });
    } else {
      const twin = runPackTwin(cfg, () => 0);
      setRes({ a: fromTwin(twin), twin, key });
    }
  };
  useEffect(() => { if (!errors.length) go(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const tr = res?.a ?? [];
  const pts = thin(tr, 700);
  const minV = tr.length ? Math.min(...tr.map((x) => Math.min(x.v1, x.v2))) : NaN;
  const ev = res?.twin?.events ?? res?.net?.[1].events ?? [];
  const trip = ev.find((e) => e.kind === "underVoltage" || e.kind === "overCurrentDischarge");
  const L = res?.twin?.ledger ?? res?.net?.[0].aggregate;
  const ah = L ? L.chargeC.reduce((a, c) => a + c, 0) / L.chargeC.length / 3600 : NaN;
  const ahAged = res?.net ? res.net[1].aggregate.chargeC.reduce((a, c) => a + c, 0) / 2 / 3600 : NaN;
  const cv = ev.find((e) => e.kind === "cv-entry"), term = ev.find((e) => e.kind === "charge-terminated");
  const title = { discharge: "Constant-current discharge to the protection limit", cccv: "CC/CV charging to 4.2 V per cell", pulse: "Pulse loads: the instant drop and the recovery", peak: "A payload peak on top of the base load", aged: "The same discharge with an aged, cold pack" }[preset];
  const concept = {
    discharge: "At constant current the voltage falls with SOC along the OCV curve, offset by the I·R drop. The BMS opens the discharge FET when the lowest cell reaches the under-voltage threshold.",
    cccv: "The charger holds the current constant until a cell reaches 4.2 V, then holds the voltage while the current tapers; it stops at C/20. The last part of the charge takes the longest.",
    pulse: "Each pulse drops the voltage at once by I·R0 and then slowly by the RC polarisation; in the rest the voltage recovers, but SOC does not.",
    peak: "A short high-current peak lowers the cell voltage much more than the base load. The question is the margin to the under-voltage and over-current limits at the worst moment.",
    aged: "An aged cell has less capacity and more resistance; cold raises the resistance further. The same current then reaches the cut-off earlier.",
  }[preset];
  return (
    <LabFrame title={title} concept={concept} evidence={preset === "aged" ? ["SIMULATED", "REPRESENTATIVE PARAMETERS"] : ["SIMULATED"]}
      model={preset === "aged" ? <>Circuit and BMS model through the network runner with one pack (runNetwork): new cells at 25 °C against cells aged by the ageing model to SOH {fmt(f.soh * 100, 0)} % at {f.tempC} °C (capacity and R0 overridden; R1 unchanged).</> : <>Circuit and BMS model (runPackTwin, <span className="ct-mono">{res?.twin?.record.model.id ?? "battery.thevenin.l2"}</span>), CT-REF-3U pack with the seeded cell spread, {res?.twin?.record.solver.dtS ?? 5} s exact steps with event location.</>}
      inputs={<>
        {(preset === "discharge" || preset === "aged") && <Num label="Discharge current" unit="A" value={f.currentA} min={0.14} max={6} step={0.01} onChange={set("currentA")} hint={`C/20 = 0.14 A · 1C = ${REFERENCE_CELL_ECM.capacityAh} A`} />}
        {preset === "cccv" && <Num label="Charge time allowed" unit="h" value={f.hours} min={0.5} max={8} step={0.25} onChange={set("hours")} />}
        {preset === "pulse" && <>
          <Num label="Pulse current" unit="A" value={f.pulseA} min={0.1} max={6} step={0.1} onChange={set("pulseA")} />
          <Num label="Pulse length" unit="s" value={f.pulseS} min={5} max={1200} step={5} onChange={set("pulseS")} />
          <Num label="Rest between" unit="s" value={f.restS} min={5} max={1200} step={5} onChange={set("restS")} />
          <Num label="Pulses" value={f.pulses} min={1} max={100} onChange={set("pulses")} />
        </>}
        {preset === "peak" && <>
          <Num label="Base load current" unit="A" value={f.baseA} min={0} max={2} step={0.05} onChange={set("baseA")} hint={`reference baseline ≈ ${fmt(1.7 / 7.2, 2)} A at 7.2 V`} />
          <Num label="Peak current" unit="A" value={f.peakA} min={0.5} max={6} step={0.1} onChange={set("peakA")} hint={`OC trip above ${B.ocDischargeA} A`} />
          <Num label="Peak length" unit="min" value={f.peakMin} min={1} max={60} onChange={set("peakMin")} />
        </>}
        {preset === "aged" && <Range label="State of health" value={f.soh} min={0.6} max={1} step={0.05} onChange={set("soh")} format={(v) => `${Math.round(v * 100)} %`} />}
        <Num label="Initial SOC" unit="%" value={Math.round(f.soc * 100)} min={1} max={100} onChange={(v) => set("soc")(v / 100)} />
        <Num label={preset === "aged" ? "Aged pack temperature" : "Cell temperature (input)"} unit="°C" value={f.tempC} min={preset === "aged" ? 1 : -20} max={60} onChange={set("tempC")} hint={preset === "aged" ? `1 to 60 °C (at ${B.utChargeC} °C or below the bench isolates the pack); the new pack stays at 25 °C` : "−20 to 60 °C; sets the BMS limits (isothermal model)"} />
      </>}
      onReset={() => setF(init)}
      run={{ onRun: go, stale: !!res && res.key !== key, label: "Run the experiment", disabled: errors.length > 0 }}
      limits={<>Isothermal: temperature is an input that only sets the BMS limits{preset === "aged" ? " and the aged parameters" : ""}. One RC pair; seeded cell spread; BMS thresholds are a research configuration. {preset === "cccv" ? "The charger is ideal (no ripple, no supply limit)." : ""}</>}>
      {errors.map((e) => <p key={e} className="bg-error" role="alert">{e}</p>)}
      {warnings.map((w) => <p key={w} className="bg-warn">{w}</p>)}
      {res && tr.length > 0 && <>
        <Plot title="Cell voltages" summary={`Lowest cell voltage ${fmt(minV, 3)} V${trip ? `; protection trip at ${fmt(trip.tS / 60, 1)} min` : ""}.`} xLabel="time (min)" yLabel="V" yUnit="V" xUnit="min"
          thresholds={[{ y: B.uvV, label: "UV trip", color: "var(--ct-fault)" }, { y: B.chargeVoltageV, label: "CV 4.2 V", color: "var(--ct-warning)" }]}
          series={[{ id: "b1", label: preset === "aged" ? "new pack, B1" : "B1", color: "var(--ct-data)", points: pts.map((x) => ({ x: x.t / 60, y: x.v1 })) },
            ...(preset === "aged" && res.b ? [{ id: "ab1", label: `aged ${Math.round(f.soh * 100)} %, B1`, color: "var(--ct-discharge)", points: thin(res.b, 700).map((x) => ({ x: x.t / 60, y: x.v1 })) }]
              : [{ id: "b2", label: "B2", color: "var(--ct-discharge)", dashed: true, points: pts.map((x) => ({ x: x.t / 60, y: x.v2 })) }])]} />
        <Plot title="Pack current and SOC" summary="Current positive in discharge; SOC is the lowest cell's charge-based SOC." xLabel="time (min)" yLabel="A · SOC/10" xUnit="min" height={190}
          series={[{ id: "i", label: "current A", color: "var(--ct-power)", points: pts.map((x) => ({ x: x.t / 60, y: x.i })) },
            { id: "s", label: "SOC (%/10)", color: "var(--ct-charge)", points: pts.map((x) => ({ x: x.t / 60, y: x.soc * 10 })) }]} />
        <Outs>
          <Out label="Lowest cell voltage" value={minV} unit="V" d={3} note={`margin to UV ${fmt((minV - B.uvV) * 1000, 0)} mV`} tone={minV <= B.uvV + 1e-6 ? "fault" : minV - B.uvV < 0.2 ? "warning" : "nominal"} />
          {(preset === "discharge" || preset === "aged") && <Out label={preset === "aged" ? "Charge delivered (new)" : "Charge delivered"} value={ah} unit="Ah" d={3} note={`${fmt((ah / REFERENCE_CELL_ECM.capacityAh) * 100, 1)} % of ${REFERENCE_CELL_ECM.capacityAh} Ah`} />}
          {preset === "aged" && <Out label="Charge delivered (aged)" value={ahAged} unit="Ah" d={3} tone="warning" note={`aged Q ${fmt(aged.capacityAh, 3)} Ah · R0 ${fmt(aged.r0Ohm * 1000, 1)} mΩ`} />}
          {(preset === "discharge" || preset === "peak" || preset === "aged") && <Out label="Protection trip" text={trip ? `${trip.kind === "underVoltage" ? "under-voltage" : "over-current"} at ${fmt(trip.tS / 60, 1)} min` : "none"} tone={trip ? "fault" : "nominal"} />}
          {L && <Out label="Energy at the terminals" value={L.terminalJ / 3600} unit="Wh" d={3} note={L.terminalJ < 0 ? "negative: received while charging" : undefined} />}
          {L && <Out label="Heat in R0 + R1" value={(L.heatR0J + L.heatR1J) / 3600} unit="Wh" d={4} />}
          {preset === "cccv" && <Out label="CC → CV" text={cv ? `${fmt(cv.tS / 60, 1)} min` : "not reached"} />}
          {preset === "cccv" && <Out label="Charge terminated (C/20)" text={term ? `${fmt(term.tS / 60, 1)} min` : "not within the time allowed"} tone={term ? "nominal" : "warning"} />}
          {res.twin && <Out label="Run" text={res.twin.record.runId} note={res.twin.record.termination} />}
        </Outs>
        <p className="bg-p"><a className="ct-btn small" href={twinHref("operate", packs)}>Repeat in the Operate workspace</a></p>
      </>}
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L29 · eclipse survival */
export function EclipseLab() {
  const m = referenceMission();
  const baseline = m.loads.obc + m.loads.epsOverhead + m.loads.adcsPointing + m.loads.radioReceive;
  const [altKm, setAlt] = useState(500);
  const [beta, setBeta] = useState(0);
  const [loadW, setLoad] = useState(+(baseline + m.loads.payload).toFixed(2));
  const [soc, setSoc] = useState(0.8);
  const a = semiMajorAxis(altKm * 1000), period = orbitalPeriod(a), ecl = eclipseFraction(a, beta) * period;
  const eclS = r5(Math.max(5, ecl));
  const energy = useMemo(() => runMissionEnergy([{ powerW: loadW, durationS: Math.round(eclS / 10) * 10 || 10 }]), [loadW, eclS]);
  // The circuit model at the equivalent constant current (load ÷ nominal pack voltage), from the same SOC.
  const iA = loadW / m.battery.nominalVoltage;
  const circuit = useMemo(() => runPackTwin({ ...DEFAULT_CONFIG, initialSoc: [soc, soc], steps: [{ kind: "discharge", currentA: Math.min(6, iA), durationS: eclS }] }, () => 0), [soc, iA, eclS]);
  const endE = energy.samples.at(-1)!;
  // runMissionEnergy starts from the reference mission's initial SOC; shift to the learner's SOC (energy is linear here).
  const dSoc = energy.samples[0]!.socEnergy - endE.socEnergy;
  const endSoc = soc - dSoc;
  const minV = Math.min(...circuit.samples.map((s) => Math.min(...s.cellV)));
  return (
    <LabFrame title="Does the battery carry the spacecraft through the eclipse?" evidence={["SIMULATED", "EDUCATIONAL CALCULATION"]}
      concept="The longest eclipse at a given altitude happens at β = 0°. The battery must supply the whole eclipse load and stay above the reserve SOC, with voltage margin to the protection limit."
      model={<>Eclipse duration: cylindrical shadow (eclipseFraction × orbitalPeriod). Energy: the mission energy model (runMissionEnergy, η = {m.battery.dischargeEfficiency}). Voltage: the circuit and BMS model at the equivalent current {fmt(iA, 3)} A = P / {m.battery.nominalVoltage} V.</>}
      inputs={<>
        <Num label="Altitude" unit="km" value={altKm} min={300} max={1200} step={10} onChange={setAlt} />
        <Range label="β angle" unit="°" value={beta} min={0} max={80} step={1} onChange={setBeta} />
        <Num label="Eclipse load" unit="W" value={loadW} min={0.2} max={40} step={0.1} onChange={setLoad} hint={`baseline ${fmt(baseline, 1)} W; + payload ${m.loads.payload} W`} />
        <Num label="SOC at eclipse entry" unit="%" value={Math.round(soc * 100)} min={10} max={100} onChange={(v) => setSoc(v / 100)} />
      </>}
      onReset={() => { setAlt(500); setBeta(0); setLoad(+(baseline + m.loads.payload).toFixed(2)); setSoc(0.8); }}
      limits="Constant load through the eclipse; the circuit model runs at the equivalent constant current, not at constant power (the current would rise slightly as the voltage falls). Energy SOC and charge SOC differ (see lesson 12).">
      <Outs>
        <Out label="Orbit period" value={period / 60} unit="min" d={1} />
        <Out label="Eclipse" value={ecl / 60} unit="min" d={1} note={ecl ? `${fmt((ecl / period) * 100, 1)} % of the orbit` : "no eclipse at this β (full sun)"} />
        <Out label="Energy drawn" value={(loadW * ecl) / 3600} unit="Wh" d={2} note={`from the battery ≈ ${fmt((loadW * ecl) / 3600 / m.battery.dischargeEfficiency, 2)} Wh`} />
        <Out label="Depth of discharge" value={dSoc * 100} unit="% (energy)" d={1} />
        <Out label="SOC at eclipse exit" value={endSoc * 100} unit="%" d={1} tone={endSoc < m.operations.safeEntrySoc ? "fault" : endSoc < m.operations.reserveSoc ? "warning" : "nominal"} note={`reserve ${m.operations.reserveSoc * 100} % · safe mode ${m.operations.safeEntrySoc * 100} %`} />
        <Out label="Lowest cell voltage" value={minV} unit="V" d={3} tone={minV <= B.uvV + 1e-6 ? "fault" : "nominal"} note={`circuit model · UV ${B.uvV} V`} />
      </Outs>
      <Plot title="Circuit model through the eclipse" summary={`The lowest cell falls to ${fmt(minV, 3)} V during ${fmt(ecl / 60, 1)} min of eclipse at ${fmt(iA, 2)} A.`} xLabel="time in eclipse (min)" yLabel="V" yUnit="V" xUnit="min" height={190}
        thresholds={[{ y: B.uvV, label: "UV trip", color: "var(--ct-fault)" }]}
        series={[{ id: "v", label: "lowest cell", color: "var(--ct-data)", points: thin(circuit.samples, 400).map((s) => ({ x: s.tS / 60, y: Math.min(...s.cellV) })) }]} />
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L30 · orbital cycling */
export function OrbitCyclingLab() {
  const [orbits, setOrbits] = useState(15);
  const [beta, setBeta] = useState(0);
  const [attitude, setAttitude] = useState<"sun-face" | "nadir">("sun-face");
  const [scenario, setScenario] = useState("nominal");
  const cfgKey = JSON.stringify([orbits, beta, attitude, scenario]);
  const [res, setRes] = useState<{ r: SimulationResult; key: string } | null>(null);
  const go = () => {
    const base = scenarioParameters(scenario);
    const period = orbitalPeriod(semiMajorAxis(base.orbit.altitude));
    setRes({ r: simulate(applyOverrides(base, { environment: { betaAngle: beta }, operations: { attitude }, simulation: { duration: Math.round(period * orbits) } })), key: cfgKey });
  };
  useEffect(() => { go(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const r = res?.r;
  const days = r ? (r.samples.at(-1)!.t / 86400) : 1;
  const thruWh = r ? r.samples.reduce((a, s) => a + (s.dischargeW * s.dt) / 3600, 0) : 0;
  const efcPerDay = r ? thruWh / r.params.battery.nominalEnergy / days : 0;
  const meanSoc = r ? r.samples.reduce((a, s) => a + s.soc * s.dt, 0) / r.samples.reduce((a, s) => a + s.dt, 0) : 0.7;
  const life = sohAfter(365 * 3, { tC: 20, meanSoc, efcPerDay });
  const pts = r ? thin(r.samples, 700) : [];
  return (
    <LabFrame title="Charge and discharge, orbit after orbit" evidence={["SIMULATED", "REPRESENTATIVE PARAMETERS"]}
      concept="In low Earth orbit the battery cycles every orbit, about 15 times a day. A shallow cycle each orbit adds up to thousands of cycles a year: depth and count set the cycle ageing."
      model={<>Mission engine (simulate) for the chosen scenario of the reference mission; equivalent full cycles = discharged energy ÷ {r?.params.battery.nominalEnergy ?? 20} Wh; ageing projection with the representative ageing model at 20 °C.</>}
      inputs={<>
        <Num label="Orbits" value={orbits} min={1} max={60} onChange={setOrbits} />
        <Range label="β angle" unit="°" value={beta} min={0} max={80} step={5} onChange={setBeta} />
        <Seg label="Attitude" value={attitude} onChange={setAttitude} options={[["sun-face", "Sun-pointing"], ["nadir", "Earth-pointing"]]} />
        <Seg label="Scenario" value={scenario} onChange={setScenario} options={REFERENCE_SCENARIOS.map((s) => [s.id, s.name] as const)} />
      </>}
      onReset={() => { setOrbits(15); setBeta(0); setAttitude("sun-face"); setScenario("nominal"); }}
      run={{ onRun: go, stale: !!res && res.key !== cfgKey, label: "Simulate the orbits" }}
      limits="Energy model (no voltage); constant β over the run; ageing projection uses representative coefficients at a fixed 20 °C.">
      {r && <>
        <Plot title="State of charge over the orbits" summary={`Over ${orbits} orbits SOC ranges from ${fmt(r.metrics.minSoc * 100, 1)} % to ${fmt(r.metrics.maxSoc * 100, 1)} %, ending at ${fmt(r.metrics.finalSoc * 100, 1)} %.`}
          xLabel="time (h)" yLabel="SOC" yUnit="%" xUnit="h" yMin={0} yMax={100} bands={eclipseBands(r).map((b) => ({ from: b.from / 3600, to: b.to / 3600 }))}
          thresholds={[{ y: r.params.operations.reserveSoc * 100, label: "reserve", color: "var(--ct-warning)" }, { y: r.params.operations.safeEntrySoc * 100, label: "safe mode", color: "var(--ct-fault)" }]}
          series={[{ id: "soc", label: "SOC (energy)", color: "var(--ct-charge)", points: pts.map((s) => ({ x: s.t / 3600, y: s.soc * 100 })) }]} />
        <Outs>
          <Out label="Lowest SOC" value={r.metrics.minSoc * 100} unit="%" d={1} tone={r.metrics.minSoc < r.params.operations.reserveSoc ? "warning" : "nominal"} />
          <Out label="Mean balance per orbit" value={r.metrics.meanOrbitBalanceWh} unit="Wh" d={2} tone={r.metrics.meanOrbitBalanceWh < 0 ? "warning" : "nominal"} />
          <Out label="Unmet load" value={r.metrics.unmetWh} unit="Wh" d={2} tone={r.metrics.unmetWh > 0 ? "fault" : undefined} />
          <Out label="Equivalent full cycles" value={efcPerDay} unit="per day" d={2} />
          <Out label="Mean SOC" value={meanSoc * 100} unit="%" d={1} />
          <Out label="SOH after 3 years" value={life.soh * 100} unit="%" d={1} note="ageing model, 20 °C, these conditions" />
        </Outs>
      </>}
    </LabFrame>
  );
}

/* ------------------------------------------------------------------ L34 · mission energy assessment */
export function AssessmentLab() {
  const [days, setDays] = useState(1);
  const [beta, setBeta] = useState(0);
  const key = JSON.stringify([days, beta]);
  const [res, setRes] = useState<{ rows: { id: string; name: string; question: string; r: SimulationResult }[]; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const go = () => { setBusy(true); requestAnimationFrame(() => { setRes({ rows: REFERENCE_SCENARIOS.map((s) => ({ id: s.id, name: s.name, question: s.question, r: simulate(scenarioParameters(s.id, { environment: { betaAngle: beta }, simulation: { duration: Math.round(days * 86400) } })) })), key }); setBusy(false); }); };
  useEffect(() => { go(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <LabFrame title="Is there enough energy for the mission, with margin?" evidence={["SIMULATED"]}
      concept="An energy assessment runs every operating scenario, finds the lowest state of charge and any unmet load, and compares the margins with the operating limits (reserve and safe-mode SOC)."
      model={<>Mission engine (simulate) for each scenario of the reference mission's scenario file ({REFERENCE_SCENARIOS.length} scenarios).</>}
      inputs={<>
        <Num label="Duration" unit="days" value={days} min={0.25} max={7} step={0.25} onChange={setDays} />
        <Range label="β angle" unit="°" value={beta} min={0} max={80} step={5} onChange={setBeta} />
      </>}
      onReset={() => { setDays(1); setBeta(0); }}
      run={{ onRun: go, stale: !!res && res.key !== key, busy, label: "Assess all scenarios" }}
      limits="Fictional reference spacecraft; energy model only; one β for the whole run. A flight assessment also covers worst-case season, degradation at end of life, and measured load and array data.">
      {res && <div className="bg-scroll" tabIndex={0}><table className="bg-table">
        <thead><tr><th scope="col">Scenario</th><th scope="col">Lowest SOC</th><th scope="col">Final SOC</th><th scope="col">Balance / orbit</th><th scope="col">Unmet</th><th scope="col">Safe-mode entries</th><th scope="col">Verdict</th></tr></thead>
        <tbody>{res.rows.map(({ id, name, question, r }) => {
          const v = r.metrics.unmetWh > 0 || r.metrics.safeEntries > 0 ? "fails" : r.metrics.minSoc < r.params.operations.reserveSoc ? "below reserve" : "margin";
          return <tr key={id}><th scope="row" title={question}>{name}</th><td className="ct-mono">{fmt(r.metrics.minSoc * 100, 1)} %</td><td className="ct-mono">{fmt(r.metrics.finalSoc * 100, 1)} %</td>
            <td className="ct-mono">{fmt(r.metrics.meanOrbitBalanceWh, 2)} Wh</td><td className="ct-mono">{fmt(r.metrics.unmetWh, 2)} Wh</td><td className="ct-mono">{r.metrics.safeEntries}</td>
            <td><span className={`ct-chip ${v === "margin" ? "nominal" : v === "fails" ? "fault" : "warning"}`}><i />{v}</span></td></tr>;
        })}</tbody>
      </table></div>}
      {res && <p className="bg-p bg-small">Reserve SOC {fmt(res.rows[0]!.r.params.operations.reserveSoc * 100, 0)} %, safe-mode entry {fmt(res.rows[0]!.r.params.operations.safeEntrySoc * 100, 0)} %. “Margin”: lowest SOC above reserve with no unmet load and no safe-mode entry.</p>}
    </LabFrame>
  );
}
