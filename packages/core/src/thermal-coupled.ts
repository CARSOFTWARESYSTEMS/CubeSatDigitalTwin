// The CT-REF-3U, electrical and thermal together (lesson 24). The engine's mission run (simulate.ts)
// and the body network of lesson 23 (thermal-3u.ts) are stepped together, one engine sub-step at a
// time: the engine computes the sub-step's power, loads and battery with the temperatures the network
// held at its start; the network then advances over the sub-step with the heat that sub-step produced.
// Three loops close, each switchable:
//   · cells:   each face's cell output follows that face's temperature (the single-diode cell of
//              lesson 13, fitted to the AZUR 3G30 datasheet, at its reference irradiance);
//   · heater:  the thermostat reads the battery's own node (not the whole-spacecraft node) and its
//              power, drawn from the bus, heats the battery;
//   · battery: its series resistance (the cell model of lessons 16–17, R0 + R1 per cell, cells in
//              series) follows its temperature (the Arrhenius factor of lesson 18); the extra ohmic
//              loss I²ΔR is added to the engine's efficiency loss, and all of it heats the battery.
// The battery is its own node, split from the inside: the pack's parts in the hardware registry.
import { simulate, type Coupling, type SimulationResult } from "./simulate";
import { geometryContext } from "./geometry";
import { HARDWARE, massProperties } from "./hardware/registry";
import { AZUR_3G30_BOL, cellAt, cellMpp, referenceCell } from "./eps/pv";
import { resistanceFactor } from "./battery-ageing";
import { REFERENCE_CELL_ECM } from "./eps/battery-ecm";
import { EPS_L2_PARAMETERS } from "./eps/parameters";
import type { MissionParameters } from "./mission";
import { FACE_IDS, type FaceId } from "./spacecraft";
import { networkStepper, type ThermalLink, type ThermalNetwork, type ThermalNode } from "./thermal-network";
import { BODY_NODES, DEFAULT_BODY, bodyNetwork, sampleHeat, type BodyModel, type BodyNodeId, type BodySpec, type FaceFlux } from "./thermal-3u";

export type CoupledNodeId = BodyNodeId | "battery";
export const COUPLED_NODES: readonly CoupledNodeId[] = [...BODY_NODES, "battery"];

// #region excerpt:pv-temperature
/**
 * The cells' maximum power at temperature T over their power at the datasheet's reference temperature,
 * from the single-diode cell fitted to the datasheet (lesson 13) at the reference irradiance. The
 * engine's fixed cell efficiency is read as the reference-temperature value; the coupled run scales
 * each face's output by this factor. Tabulated every kelvin from −150 to +200 °C and interpolated.
 */
const PV_TABLE = (() => {
  const cell = referenceCell();
  const pRef = cellMpp(cellAt(cell, AZUR_3G30_BOL.gRefWm2, AZUR_3G30_BOL.tRefC)).pW;
  return Float64Array.from({ length: 351 }, (_, k) => cellMpp(cellAt(cell, AZUR_3G30_BOL.gRefWm2, -150 + k)).pW / pRef);
})();
export function pvTemperatureFactor(tC: number): number {
  const x = Math.min(349.999999, Math.max(0, tC + 150)), k = Math.floor(x), f = x - k;
  return PV_TABLE[k]! + (PV_TABLE[k + 1]! - PV_TABLE[k]!) * f;
}
// #endregion excerpt:pv-temperature

/** The pack's series resistance at the reference temperature: (R0 + R1) per cell, cells in series, Ω. */
export const PACK_RESISTANCE_OHM = EPS_L2_PARAMETERS.pack.cellsInSeries.value * (REFERENCE_CELL_ECM.r0Ohm + REFERENCE_CELL_ECM.r1Ohm);
/** How far the pack's resistance has moved from the reference at its temperature, Ω. */
export const packExtraOhm = (tC: number) => PACK_RESISTANCE_OHM * (resistanceFactor(tC) - 1);

/** The battery pack's parts in the registry: the cells, their cradles and strips, the heater film and the thermistors. */
export function batteryPackMassG(): number {
  return HARDWARE.records
    .filter((r) => r.level === 3 && r.mass && r.geometry.positionMm && (/^battery:(B\d|HTR|RT)/.test(r.id) || r.id.startsWith("battery/")))
    .reduce((s, r) => s + r.mass!.valueG, 0);
}

export interface CouplingSpec {
  body: BodySpec;
  /** Conductance between the battery pack and the rest of the inside (cradles, carrier board, stack), W/K. */
  batteryMountWPerK: number;
  /** Each face's cells follow its temperature. */
  pvTemperature: boolean;
  /** The heater thermostat reads the battery node (otherwise the engine's whole-spacecraft node). */
  heaterOnBattery: boolean;
  /** The battery's series resistance follows its temperature (extra ohmic loss I²ΔR). */
  batteryResistance: boolean;
}
export const DEFAULT_COUPLING: CouplingSpec = { body: DEFAULT_BODY, batteryMountWPerK: 0.2, pvTemperature: true, heaterOnBattery: true, batteryResistance: true };
/** All three loops open: the engine runs exactly as it does alone, the network only listens. */
export const OPEN_LOOPS = { pvTemperature: false, heaterOnBattery: false, batteryResistance: false } as const;

export interface CoupledModel { net: ThermalNetwork; ids: readonly (CoupledNodeId | "space")[]; body: BodyModel; capacity: Record<CoupledNodeId, number>; batteryMassG: number }

// #region excerpt:coupled-network
/** Lesson 23's body network with the battery pack split from the inside: its share of the 3600 J/K by mass, one mounting link. */
export function coupledNetwork(params: MissionParameters, spec: CouplingSpec): CoupledModel {
  const body = bodyNetwork(params, spec.body);
  const batteryMassG = batteryPackMassG();
  const cBat = (params.thermal.heatCapacity * batteryMassG) / (massProperties().massKg * 1000);
  const capacity = { ...body.capacity, inside: body.capacity.inside - cBat, battery: cBat } as Record<CoupledNodeId, number>;
  const nodes: ThermalNode[] = [
    ...COUPLED_NODES.map((n) => ({ id: n, label: n, capacityJPerK: capacity[n] })),
    { id: "space", label: "deep space", capacityJPerK: 0, fixedK: 0 },
  ];
  const links: ThermalLink[] = [...body.net.links, { kind: "conduction", a: "battery", b: "inside", conductanceWPerK: spec.batteryMountWPerK, label: "battery mounting" }];
  return { net: { nodes, links }, ids: [...COUPLED_NODES, "space"], body, capacity, batteryMassG };
}
// #endregion excerpt:coupled-network

export interface CoupledHeatAt { faces: Record<FaceId, FaceFlux>; insideW: number; batteryW: number; heaterW: number }

export interface CoupledRun {
  /** The engine's run with the loops closed as specified (with all open: simulate's own run). */
  run: SimulationResult;
  t: number[];
  T: Record<CoupledNodeId, number[]>;
  /** The factor applied to each face's cells, and the pack's extra resistance, at each recorded time. */
  pvFactor: Record<FaceId, number[]>;
  extraOhm: number[];
  /** The network's heat ledger; batteryInJ is what the battery node received (the engine's battery loss and the heater's served energy). */
  ledger: { inJ: number; toBoundaryJ: number; storedJ: number; closureJ: number; batteryInJ: number };
  model: CoupledModel;
  /** Heat per node over each engine sub-step, by sample index (for drawings). */
  heatOfSample: (i: number, t?: number) => CoupledHeatAt;
}

// #region excerpt:coupled-run
/**
 * Runs the engine and the network together. The engine asks, at the start of each sub-step, for the
 * thermostat's temperature, the cells' factors and the pack's extra resistance, all from the network's
 * current state; after the sub-step it hands over its sample, and the network takes TR-BDF2 steps
 * (at most dtS) to the sub-step's end with that sub-step's heat: faces as in lesson 23 (their cells'
 * output already scaled), the battery its own loss and the heater's served power, the inside the rest.
 */
export function runCoupled(params: MissionParameters, spec: CouplingSpec, opts: { dtS?: number; recordEveryS?: number } = {}): CoupledRun {
  const model = coupledNetwork(params, spec);
  const ctx = geometryContext(params);
  const ids = model.ids, iBat = ids.indexOf("battery"), iIn = ids.indexOf("inside");
  const faceIdx = FACE_IDS.map((f) => ids.indexOf(f));
  const T = Float64Array.from(model.net.nodes, (n) => n.fixedK ?? params.thermal.initialTemperature + 273.15);
  const T0 = T.slice();
  const stepper = networkStepper(model.net);
  const dtS = opts.dtS ?? 20, rec = opts.recordEveryS ?? 60;
  const pvNow = (): number[] => faceIdx.map((j) => (spec.pvTemperature ? pvTemperatureFactor(T[j]! - 273.15) : 1));
  const ohmNow = () => (spec.batteryResistance ? packExtraOhm(T[iBat]! - 273.15) : 0);
  const heaterOf = (smp: SimulationResult["samples"][number]) => (smp.heaterOn ? params.thermal.heaterPower * (smp.servedW / Math.max(smp.loadW, 1e-300)) : 0);
  const heatOf = (smp: SimulationResult["samples"][number], t: number, kPv: readonly number[] | undefined): CoupledHeatAt => {
    const h = sampleHeat(ctx, model.body, spec.body, smp, t, kPv);
    const heaterW = heaterOf(smp), batteryW = smp.batteryHeatW + heaterW;
    return { faces: h.faces, insideW: h.insideW - batteryW, batteryW, heaterW };
  };
  const out: Omit<CoupledRun, "run" | "model" | "heatOfSample" | "ledger"> = { t: [0], T: Object.fromEntries(COUPLED_NODES.map((n, j) => [n, [T[j]!]])) as Record<CoupledNodeId, number[]>, pvFactor: Object.fromEntries(FACE_IDS.map((f, k) => [f, [pvNow()[k]!]])) as Record<FaceId, number[]>, extraOhm: [ohmNow()] };
  let inJ = 0, toBoundaryJ = 0, batteryInJ = 0;
  const factors: (readonly number[] | undefined)[] = [];
  const coupling: Coupling = {
    thermostatC: spec.heaterOnBattery ? () => T[iBat]! - 273.15 : undefined,
    pvFactor: spec.pvTemperature ? () => pvNow() : undefined,
    batteryExtraOhm: spec.batteryResistance ? () => ohmNow() : undefined,
    advance: (smp) => {
      const kPv = spec.pvTemperature ? pvNow() : undefined; // the state has not moved since the engine read it
      factors.push(kPv);
      if (!(smp.dt > 0)) return;
      batteryInJ += (smp.batteryHeatW + heaterOf(smp)) * smp.dt;
      const q = new Float64Array(ids.length);
      const heat = (t: number) => {
        const h = heatOf(smp, t, kPv);
        FACE_IDS.forEach((f, k) => { const x = h.faces[f]; q[faceIdx[k]!] = x.solarW + x.albedoW + x.infraredW - x.electricalW; });
        q[iIn] = h.insideW; q[iBat] = h.batteryW;
        return q;
      };
      const n = Math.max(1, Math.ceil(smp.dt / dtS - 1e-9)), h = smp.dt / n;
      for (let s = 0; s < n; s++) {
        const r = stepper.step(T, smp.t + s * h, h, heat);
        inJ += r.inJ; toBoundaryJ += r.toBoundaryJ;
      }
      const tEnd = smp.t + smp.dt, k = Math.round(tEnd / rec);
      if (Math.abs(tEnd - k * rec) < 1e-6 && k > 0) {
        out.t.push(k * rec);
        COUPLED_NODES.forEach((nd, j) => out.T[nd].push(T[j]!));
        const pv = pvNow();
        FACE_IDS.forEach((f, j) => out.pvFactor[f].push(pv[j]!));
        out.extraOhm.push(ohmNow());
      }
    },
  };
  const run = simulate(params, coupling);
  let storedJ = 0;
  COUPLED_NODES.forEach((n, j) => { storedJ += model.capacity[n] * (T[j]! - T0[j]!); });
  return {
    ...out, run, model,
    ledger: { inJ, toBoundaryJ, storedJ, closureJ: storedJ - (inJ - toBoundaryJ), batteryInJ },
    heatOfSample: (i, t) => { const smp = run.samples[i]!; return heatOf(smp, t ?? smp.t, factors[i]); },
  };
}
// #endregion excerpt:coupled-run
