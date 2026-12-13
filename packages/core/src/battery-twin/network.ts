// Multi-pack network of the Battery Digital Twin (B2): one to four complete CT-REF-3U packs (each two cells in series
// with its own BMS) on a common VIRTUAL laboratory bus, parallel only (decision D28). Each pack keeps the exact
// single-pack physics (eps/battery-ecm.ts: cellStep, bmsEvaluate and runPack's balancing and CV rules, all called or
// restated unchanged). Specification and algorithm: spec/models/battery-network.md.
//
// Per step of length h every branch current I_k is held constant (the zero-order hold of the single-pack runner)
// and solved from
//   KCL  Σ_k I_k = I_bus                       (current request)        or the bench charger's CV limit
//   KVL  V̄_k(I_k) = V_bus  for every connected pack k,   V̄_k = (1/h) Σ_cells ∫ V_cell dt  (closed form)
// by Newton iteration with an analytic linear solve per iteration. Consequence: pack k's terminal energy over the
// step is exactly I_k V_bus h, so external energy, pack-to-pack transfers and losses balance to rounding.
// Current and power are positive in discharge. A pack with either protection FET open is isolated in both
// directions: conduction through an open FET (body diode) is not specified, so it is not modelled.

import {
  bmsEvaluate, cellStep, cellTerminalVoltage, initialBms, ocvAt, ocvIntegral, ocvSlope, REFERENCE_BMS, REFERENCE_CELL_ECM, referencePack,
  type BmsFaults, type BmsState, type BmsThresholds, type CellEcmParams, type CellEcmState, type OcvTable, type PackLedger, type PackParams,
} from "../eps/battery-ecm";
import { EPS_L2_PARAMETERS } from "../eps/parameters";
import { BATTERY_CONTRACT_VERSION, CIRCUIT_BMS_MODEL, type ModelDescriptor, type TelemetryProvenance } from "./contract";
import { BALANCING_OHM, type ProtocolStep } from "./pack-twin";
import { energySocFromChargeSoc } from "./quantities";

export const MAX_PACKS = 4;
export const CELLS_PER_PACK = EPS_L2_PARAMETERS.pack.cellsInSeries.value;

export const NETWORK_MODEL: ModelDescriptor = {
  ...CIRCUIT_BMS_MODEL,
  id: "battery.network.l2", version: "1.0.0", label: "CubeTwin multi-pack bench (circuit and BMS model per pack)", scope: "bench",
  protocols: ["discharge", "charge", "charge-cccv", "rest", "profile"],
  limitations: [
    ...CIRCUIT_BMS_MODEL.limitations,
    "Virtual laboratory test bench: packs P2 to P4 are not part of the spacecraft and the bench is not an approved wiring design.",
    "Parallel connection only; series connection of complete packs is rejected.",
    "Ideal common bus: interconnect resistance is not specified and is zero.",
    "A pack with either protection FET open is isolated in both directions (conduction through an open FET is not specified).",
  ],
};

/** Numerical settings of the network solver (documented in spec/models/battery-network.md §4). */
export const NETWORK_SOLVER = {
  /** Newton stops when max_k |V̄_k(I_k) − V_bus| is at or below this, V. */
  kvlToleranceV: 1e-12,
  /** A stalled iteration is accepted only below this residual, V; otherwise the run fails. */
  kvlAcceptV: 1e-9,
  maxIterations: 50,
  /** Event location tolerance, s (the single-pack runner's). */
  eventToleranceS: 1e-6,
  /** Sub-step of the constant-voltage phase, s (the single-pack runner's). */
  cvSubStepS: 1,
} as const;

/** Seed of pack n's cell spread: the single-pack seed for P1, one more per further pack (documented assumption). */
export const packSeed = (n: number) => EPS_L2_PARAMETERS.pack.seed.value + (n - 1);

export interface CellSetup { capacityAh: number; r0Ohm: number; initialSoc: number; temperatureC: number }
export type CellOverride = Partial<CellSetup>;

export interface MultiPackConfig {
  packCount: number;
  /** Only "parallel" runs; "series" is rejected (FET ratings, isolation and BMS architecture are not specified). */
  topology: "parallel" | "series";
  /** Settings every cell starts from. */
  common: { initialSoc: number; temperatureC: number; cells: "reference" | "identical"; balancingOhm: number };
  /** User-defined research inputs per cell, keyed by instance-qualified cell ID ("P2.B1"). */
  overrides: Record<string, CellOverride>;
  /** Bench protocol: currents are BUS currents (the sum over the packs). */
  steps: ProtocolStep[];
  dtS: number;
}

export const DEFAULT_NETWORK_CONFIG: MultiPackConfig = {
  packCount: 2, topology: "parallel",
  common: { initialSoc: 0.9, temperatureC: 20, cells: "reference", balancingOhm: BALANCING_OHM.model }, overrides: {},
  steps: [{ kind: "discharge", currentA: 2.8, durationS: 3600 }, { kind: "rest", durationS: 900 }], dtS: 5,
};

export interface PackSetup {
  /** Instance ID: "P1" … "P4". P1 is the spacecraft's pack; the others are bench instances. */
  id: string;
  index: number;
  params: PackParams;
  cells: CellSetup[];
  /** Seed of the cell spread, null for identical cells. */
  seed: number | null;
  /** Cells with user-defined research inputs. */
  overridden: string[];
}

export interface NetworkPackSample {
  id: string;
  connected: boolean;
  /** Branch current into the bus, A (positive in discharge). */
  iA: number;
  /** Step-average terminal voltage over the step adjacent to the sample, V (equals the bus voltage when connected). */
  terminalV: number;
  /** Branch power into the bus, W. */
  powerW: number;
  /** Instantaneous cell terminal voltages at the sample under the held cell currents, V (what the BMS sees). */
  cellV: number[];
  /** Cell currents, A (branch current plus balancing bleed). */
  cellA: number[];
  soc: number[];
  socEnergy: number[];
  v1V: number[];
  balancing: boolean[];
  /** Limiting-cell (lowest) charge SOC: the L2 pack SOC. */
  socLimiting: number;
  mode: BmsState["mode"];
  chargeFet: boolean;
  dischargeFet: boolean;
  faults: (keyof BmsFaults)[];
  /** Instantaneous heat generation in R0 and R1 of the pack's cells at the sample, W. */
  heatW: number;
  /** Open-circuit energy content of the pack, Wh. */
  storedWh: number;
}

export interface NetworkSample {
  tS: number;
  /** Bus voltage of the step adjacent to the sample (ending at tS; the first step at tS = 0), V; null when all packs are isolated. */
  busV: number | null;
  /** Bus current the packs deliver, A (Σ branch currents; negative while charging). */
  busA: number;
  /** Bus current requested by the protocol or the bench charger, A. */
  requestA: number;
  /** Requested but not served, A (non-zero only when packs are isolated). */
  unservedA: number;
  busPowerW: number;
  packs: NetworkPackSample[];
  activePacks: number;
  isolatedPacks: number;
  /** Bench charge SOC: Σ charge each pack can deliver before its first cell is empty ÷ Σ its smallest cell capacity. */
  socBench: number;
  /** Lowest limiting-cell SOC of any pack. */
  socLowest: number;
  /** Open-circuit energy content of all packs, Wh, and of the connected ones. */
  storedWh: number;
  connectedStoredWh: number;
  /** storedWh ÷ the packs' full open-circuit energy content. */
  energySocBench: number;
  state: "discharging" | "charging" | "charging-cc" | "charging-cv" | "rest" | "all-isolated";
}

export interface NetworkEvent { tS: number; pack: string; kind: string }

export interface BusLedger {
  /** Energy delivered to the external load, J. */
  deliveredJ: number;
  /** Energy received from the bench charger, J. */
  receivedJ: number;
  /** Energy all packs delivered to the bus, and received from it, J (Σ per step over the packs). */
  packOutJ: number;
  packInJ: number;
  /** Energy moved from pack to pack through the bus, J: Σ over steps of min(out, in). Never external. */
  internalTransferJ: number;
}

export interface NetworkResiduals {
  /** Largest |Σ I_k − I_bus| over all steps, A. */
  maxKclA: number;
  /** Largest max_k |V̄_k(I_k) − V_bus| over all steps, V. */
  maxKvlV: number;
  maxNewtonIterations: number;
  /** Largest |Σ cell V − V_bus| of a connected pack at a sample, V: the zero-order-hold deviation within one step. */
  maxInstantDeviationV: number;
  /** Chemical − (terminal + R0 + R1 + RC stored + balancing) per pack and in total, J. */
  packClosureJ: Record<string, number>;
  aggregateClosureJ: number;
  /** Σ pack terminal energy − (delivered − received), J. */
  busClosureJ: number;
  /** Largest of |packOut − (delivered + internal)| and |packIn − (received + internal)|, J. */
  transferClosureJ: number;
}

export interface NetworkRecord {
  schema: "cubetwin.battery-network-run/1";
  runId: string;
  provenance: TelemetryProvenance;
  model: { id: string; version: string; class: string; limitations: readonly string[] };
  cellModel: { id: string; version: string };
  parameterSet: ModelDescriptor["parameterSet"];
  topology: { kind: "parallel"; bus: "virtual laboratory bench"; packs: string[]; spacecraftPack: "P1" };
  packs: { id: string; seed: number | null; spread: "reference" | "identical"; overridden: string[]; cells: (CellSetup & { id: string; r1Ohm: number; c1F: number })[]; balancingOhm: number }[];
  bms: BmsThresholds;
  protocol: ProtocolStep[];
  assumptions: readonly string[];
  solver: typeof NETWORK_SOLVER & { method: string; dtS: number };
  termination: string;
  status: "completed" | "invalid" | "solver-failure";
  runtimeMs: number;
  contractVersion: string;
}

export interface NetworkRun {
  record: NetworkRecord;
  /** The configuration as run (the bench protocol, common settings and research overrides): re-running it reproduces the run. */
  config: MultiPackConfig;
  packs: PackSetup[];
  samples: NetworkSample[];
  events: NetworkEvent[];
  ledgers: Record<string, PackLedger>;
  aggregate: PackLedger;
  bus: BusLedger;
  residuals: NetworkResiduals;
  messages: string[];
}

/** Assumptions of the virtual parallel bench (spec/models/battery-network.md §2), recorded in every run. */
export const BENCH_ASSUMPTIONS: readonly string[] = [
  "Virtual laboratory test bench. P1 is the CT-REF-3U pack; P2 to P4 are further instances of the same reference design on the bench, not in the spacecraft. Not an approved wiring design.",
  "Complete packs in parallel on one common bus with zero interconnect resistance (not specified). Series connection is rejected.",
  "A pack is connected while both of its protection FETs are closed; with either open it carries no current in either direction (conduction through an open FET is not specified).",
  "An isolated pack reconnects only when its own BMS state machine releases every fault (threshold hysteresis). The under-voltage fault releases only under charge current, which an isolated pack cannot receive, so an under-voltage-isolated pack stays isolated for the rest of the run.",
  "Bench charger (CC/CV request): constant current of 1.4 A per connected pack; constant-voltage phase holding the highest cell of any connected pack at 4.2 V at the start of each 1 s sub-step; ends when the bus charge current falls below 0.14 A per connected pack.",
  "Each pack's BMS compares over-temperature with its hottest cell and cold-charge blocking with its coldest cell (the thermistor placement is not specified). Temperatures are inputs; the model is isothermal.",
  "Balancing follows the bench request as in the single-pack model: no balancing during a bench discharge; an isolated pack may balance.",
  "Protection thresholds are a research configuration, not values of a specific BMS IC.",
  "Branch currents are held over each solver step and satisfy KVL in the step average; instantaneous voltages inside a step deviate by the reported zero-order-hold deviation.",
  "Pack n's cell spread uses seed 20261206 + (n − 1); P1 is identical to the single-pack twin.",
];

// ------------------------------------------------------------------------------------------- configuration

/** Every reason a configuration cannot run. Empty = valid. */
export function validateNetworkConfig(c: MultiPackConfig): string[] {
  const e: string[] = [];
  if (c.topology !== "parallel") e.push("Series connection of complete packs is disabled: FET ratings, isolation and the BMS architecture for a series string of packs are not specified (decision D28).");
  if (!(Number.isInteger(c.packCount) && c.packCount >= 1 && c.packCount <= MAX_PACKS)) e.push(`Pack count must be 1 to ${MAX_PACKS} (at most ${MAX_PACKS * CELLS_PER_PACK} cells and ${MAX_PACKS} BMS).`);
  if (!(c.dtS > 0 && c.dtS <= 60)) e.push("Solver step must be between 0 and 60 s.");
  if (!(c.common.initialSoc >= 0 && c.common.initialSoc <= 1)) e.push("Initial SOC must be between 0 and 1.");
  if (!(c.common.temperatureC >= -40 && c.common.temperatureC <= 85)) e.push("Cell temperature must be between −40 and 85 °C.");
  if (!(c.common.balancingOhm > 0)) e.push("Balancing resistance must be positive.");
  for (const [key, o] of Object.entries(c.overrides)) {
    const m = /^P([1-4])\.B([1-9])$/.exec(key);
    if (!m || Number(m[1]) > c.packCount || Number(m[2]) > CELLS_PER_PACK) { e.push(`Override ${key} does not name a cell of this configuration.`); continue; }
    if (o.capacityAh !== undefined && !(o.capacityAh >= 0.5 && o.capacityAh <= 5)) e.push(`${key}: capacity must be 0.5 to 5 Ah.`);
    if (o.r0Ohm !== undefined && !(o.r0Ohm >= 0.005 && o.r0Ohm <= 0.5)) e.push(`${key}: R0 must be 0.005 to 0.5 Ω.`);
    if (o.initialSoc !== undefined && !(o.initialSoc >= 0 && o.initialSoc <= 1)) e.push(`${key}: initial SOC must be 0 to 1.`);
    if (o.temperatureC !== undefined && !(o.temperatureC >= -40 && o.temperatureC <= 85)) e.push(`${key}: temperature must be −40 to 85 °C.`);
  }
  if (!c.steps.length) e.push("The protocol has no steps.");
  let total = 0;
  const limit = 10 * Math.max(1, Math.min(MAX_PACKS, Math.floor(c.packCount) || 1));
  c.steps.forEach((s, i) => {
    const segs = s.kind === "profile" ? s.segments : [s];
    if (s.kind === "profile" && !s.segments.length) e.push(`Step ${i + 1}: the load profile is empty.`);
    for (const g of segs) {
      total += g.durationS;
      if (!(g.durationS > 0) || Math.abs(g.durationS / c.dtS - Math.round(g.durationS / c.dtS)) > 1e-9) e.push(`Step durations must be positive multiples of the ${c.dtS} s solver step.`);
      if ("currentA" in g && !(Number.isFinite(g.currentA) && Math.abs(g.currentA) <= limit)) e.push(`Step ${i + 1}: bus current must be within ±${limit} A.`);
    }
    if ((s.kind === "discharge" || s.kind === "charge") && !(s.currentA > 0)) e.push(`Step ${i + 1}: enter a positive current; the direction comes from the step.`);
  });
  if (total > 7 * 86400) e.push("The protocol is longer than 7 days.");
  return [...new Set(e)];
}

/** The packs a configuration selects: each pack's cells from its own seeded spread (or identical), the common initial
 *  SOC and temperature, then the per-cell overrides (user-defined research inputs). */
export function resolvePacks(c: MultiPackConfig): PackSetup[] {
  const k = EPS_L2_PARAMETERS.pack;
  const n = Math.max(1, Math.min(MAX_PACKS, Math.floor(c.packCount) || 1));
  const out: PackSetup[] = [];
  for (let p = 1; p <= n; p++) {
    const base: CellEcmParams[] = c.common.cells === "identical" ? Array.from({ length: CELLS_PER_PACK }, () => REFERENCE_CELL_ECM) : referencePack(packSeed(p)).params.cells;
    const overridden: string[] = [];
    const cells: CellSetup[] = base.map((cell, i) => {
      const o = c.overrides[`P${p}.B${i + 1}`] ?? {};
      if (Object.values(o).some((v) => v !== undefined)) overridden.push(`P${p}.B${i + 1}`);
      return { capacityAh: o.capacityAh ?? cell.capacityAh, r0Ohm: o.r0Ohm ?? cell.r0Ohm, initialSoc: o.initialSoc ?? c.common.initialSoc, temperatureC: o.temperatureC ?? c.common.temperatureC };
    });
    const params: PackParams = {
      cells: base.map((cell, i) => ({ ...cell, capacityAh: cells[i]!.capacityAh, r0Ohm: cells[i]!.r0Ohm })),
      balanceOhm: c.common.balancingOhm, balanceThresholdV: k.balancingThreshold.value, balanceMinV: k.balancingMinimumVoltage.value,
    };
    out.push({ id: `P${p}`, index: p, params, cells, seed: c.common.cells === "identical" ? null : packSeed(p), overridden });
  }
  return out;
}

/** Warnings that do not block a run. */
export function networkWarnings(c: MultiPackConfig): string[] {
  const b = REFERENCE_BMS;
  const w: string[] = [];
  const packs = resolvePacks(c);
  const temps = packs.flatMap((p) => p.cells.map((x) => x.temperatureC));
  const n = packs.length;
  if (c.steps.some((s) => s.kind === "discharge" && s.currentA > b.ocDischargeA * n)) w.push(`A discharge step exceeds ${n} × ${b.ocDischargeA} A: every pack trips over-current and latches.`);
  if (c.steps.some((s) => s.kind === "charge" && s.currentA > b.ocChargeA * n)) w.push(`A charge step exceeds ${n} × ${b.ocChargeA} A: every pack trips over-current and latches.`);
  if (temps.some((t) => t <= b.utChargeC)) w.push(`A cell at or below ${b.utChargeC} °C opens its pack's charge FET; on the bench that isolates the pack for charge and discharge.`);
  if (temps.some((t) => t >= b.otC)) w.push(`A cell at or above ${b.otC} °C opens both FETs of its pack.`);
  if (c.common.balancingOhm !== BALANCING_OHM.model) w.push(`Balancing resistance ${c.common.balancingOhm} Ω differs from the model's legacy value (${BALANCING_OHM.model} Ω).`);
  if (packs.some((p) => p.overridden.length)) w.push("Per-cell overrides are user-defined research inputs, not measured values.");
  const idle = connectionInrush(packs);
  if (idle) {
    // Protection is assessed with the first step's bus current applied from t = 0; the circulation figure is at no load.
    const first = connectionInrush(packs, firstBusA(c, n))!;
    // The pack furthest beyond its threshold (ratio of the branch current to the over-current threshold in its direction).
    const ratio = first.currents.map((i) => (i >= 0 ? i / b.ocDischargeA : -i / b.ocChargeA));
    const k = ratio.indexOf(Math.max(...ratio));
    if (ratio[k]! > 1) w.push(`At connection the packs' open-circuit voltages differ by ${idle.spreadV.toFixed(3)} V (${idle.hi} highest, ${idle.lo} lowest). With only the cells' ohmic resistance in each branch, ${packs[k]!.id} is estimated to carry ${first.currents[k]!.toFixed(1)} A at t = 0 with the first step's bus current, beyond its over-current threshold (${b.ocDischargeA} A discharge, ${b.ocChargeA} A charge): packs trip at t = 0. The bench has no precharge or current limiting (not specified).`);
    else if (idle.maxA > 0.5) w.push(`At connection the packs' open-circuit voltages differ by ${idle.spreadV.toFixed(3)} V: up to ${idle.maxA.toFixed(1)} A circulates between the packs at no load (an internal transfer, not delivered to the load).`);
  }
  return w;
}

/** Bus current of the first protocol step at t = 0 (A, positive = discharge). */
function firstBusA(c: MultiPackConfig, n: number): number {
  const s = c.steps[0];
  if (!s) return 0;
  switch (s.kind) {
    case "discharge": return s.currentA;
    case "charge": return -s.currentA;
    case "charge-cccv": return -REFERENCE_BMS.chargeCurrentA * n;
    case "profile": return s.segments[0]?.currentA ?? 0;
    default: return 0;
  }
}

/** Instantaneous branch currents when the packs are first connected, with bus current busA (A, positive = discharge;
 *  0 = no load): each branch is its pack's open-circuit voltage behind the sum of its cells' R0 (RC branches relaxed
 *  at t = 0), solved by KCL on the bus. A pre-run estimate for the warning above; the run itself uses the step-average
 *  network solution, in which the RC branches start to charge within the first step. */
export function connectionInrush(packs: readonly PackSetup[], busA = 0): { currents: number[]; busV: number; spreadV: number; maxA: number; hi: string; lo: string } | null {
  if (packs.length < 2) return null;
  const e = packs.map((p) => p.params.cells.reduce((a, cell, i) => a + ocvAt(cell.ocv, p.cells[i]!.initialSoc), 0));
  const r = packs.map((p) => p.params.cells.reduce((a, cell) => a + cell.r0Ohm, 0));
  const busV = (e.reduce((a, x, k) => a + x / r[k]!, 0) - busA) / r.reduce((a, x) => a + 1 / x, 0);
  const currents = e.map((x, k) => (x - busV) / r[k]!);
  const kHi = e.indexOf(Math.max(...e)), kLo = e.indexOf(Math.min(...e));
  return { currents, busV, spreadV: e[kHi]! - e[kLo]!, maxA: Math.max(...currents.map(Math.abs)), hi: packs[kHi]!.id, lo: packs[kLo]!.id };
}

/** Deterministic identifier of a configuration (FNV-1a over its canonical JSON with sorted keys). */
export function networkRunId(c: MultiPackConfig): string {
  const s = JSON.stringify(c, (_k, v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((x) => [x, (v as Record<string, unknown>)[x]])) : v));
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `n2-${h.toString(16).padStart(8, "0")}`;
}

// ------------------------------------------------------------------------------------------- step-average voltage

function segmentOf(t: OcvTable, s: number): number {
  const n = t.soc.length;
  if (s <= t.soc[0]!) return 0;
  if (s >= t.soc[n - 1]!) return n - 2;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (t.soc[mid]! <= s) lo = mid; else hi = mid; }
  return lo;
}

/** Mean OCV over the SOC interval between a and b, piece by piece (exact for the piecewise-linear table and free of
 *  the cancellation of (U(a) − U(b))/(a − b) at small currents). */
export function meanOcv(t: OcvTable, a: number, b: number): number {
  const lo = Math.min(a, b), hi = Math.max(a, b);
  const kLo = segmentOf(t, lo), kHi = segmentOf(t, hi);
  if (kLo === kHi) return ocvAt(t, 0.5 * (lo + hi));
  let num = 0, den = 0;
  const piece = (x0: number, x1: number) => { const w = x1 - x0; num += w * ocvAt(t, 0.5 * (x0 + x1)); den += w; };
  piece(lo, t.soc[kLo + 1]!);
  for (let j = kLo + 1; j < kHi; j++) piece(t.soc[j]!, t.soc[j + 1]!);
  piece(t.soc[kHi]!, hi);
  return num / den;
}

/** Step-average terminal voltage of a cell over h at constant current i: the closed form of cellStep's ∫V dt / h. */
export function cellMeanVoltage(p: CellEcmParams, s: CellEcmState, i: number, h: number): number {
  const qC = 3600 * p.capacityAh;
  const tau = p.r1Ohm * p.c1F;
  const soc1 = s.soc - (i * h) / qC;
  const em1 = -Math.expm1(-h / tau);
  const A = i * p.r1Ohm;
  return meanOcv(p.ocv, s.soc, soc1) - i * p.r0Ohm - (A * h + (s.v1V - A) * tau * em1) / h;
}

/** d cellMeanVoltage / di (exact within one OCV segment; a Newton slope elsewhere). Always negative. */
function cellMeanSlope(p: CellEcmParams, s: CellEcmState, i: number, h: number): number {
  const qC = 3600 * p.capacityAh;
  const tau = p.r1Ohm * p.c1F;
  const mid = s.soc - (i * h) / (2 * qC);
  return -ocvSlope(p.ocv, mid) * h / (2 * qC) - p.r0Ohm - p.r1Ohm * (1 + tau * Math.expm1(-h / tau) / h);
}

// ------------------------------------------------------------------------------------------- parallel solve

/** One branch of the bus: its step-average terminal voltage as a function of its current, and the slope. */
export interface BranchModel { meanV(i: number): number; slope(i: number): number }
export type BusMode = { kind: "current"; iA: number } | { kind: "voltage"; v: number };
export interface BusSolution { busV: number; currents: number[]; iterations: number; kvlResidualV: number; kclResidualA: number }

/**
 * Solves parallel branches on one bus: Σ I_k = iA (current mode) or V_bus = v (voltage mode) with V̄_k(I_k) = V_bus.
 * Newton: linearise every branch, V̄_k ≈ c_k + s_k I, solve the linear network exactly
 * (V = (iA + Σ c_k/s_k) / Σ 1/s_k, I_k = (V − c_k)/s_k), repeat until max_k |V̄_k(I_k) − V| ≤ kvlToleranceV.
 * KCL holds by construction in every iteration. Throws if the residual stalls above kvlAcceptV.
 */
// #region excerpt:network-solve
export function solveParallel(br: readonly BranchModel[], mode: BusMode): BusSolution {
  const n = br.length;
  if (!n) throw new Error("No connected branch.");
  if (mode.kind === "current" && n === 1) return { busV: br[0]!.meanV(mode.iA), currents: [mode.iA], iterations: 0, kvlResidualV: 0, kclResidualA: 0 };
  let I = br.map(() => (mode.kind === "current" ? mode.iA / n : 0));
  let best = Infinity, stall = 0;
  for (let it = 1; it <= NETWORK_SOLVER.maxIterations; it++) {
    const s = I.map((x, j) => br[j]!.slope(x));
    const c = I.map((x, j) => br[j]!.meanV(x) - s[j]! * x);
    const V = mode.kind === "voltage" ? mode.v : (mode.iA + c.reduce((a, x, j) => a + x / s[j]!, 0)) / s.reduce((a, x) => a + 1 / x, 0);
    I = c.map((x, j) => (V - x) / s[j]!);
    const kvl = Math.max(...I.map((x, j) => Math.abs(br[j]!.meanV(x) - V)));
    const kcl = mode.kind === "current" ? Math.abs(I.reduce((a, x) => a + x, 0) - mode.iA) : 0;
    if (kvl <= NETWORK_SOLVER.kvlToleranceV) return { busV: V, currents: I, iterations: it, kvlResidualV: kvl, kclResidualA: kcl };
    if (kvl < 0.5 * best) { best = kvl; stall = 0; } else stall++;
    if (stall >= 3 && kvl <= NETWORK_SOLVER.kvlAcceptV) return { busV: V, currents: I, iterations: it, kvlResidualV: kvl, kclResidualA: kcl };
  }
  throw new Error(`The bus did not converge in ${NETWORK_SOLVER.maxIterations} Newton iterations (KVL residual ${best.toExponential(2)} V).`);
}
// #endregion excerpt:network-solve

// ------------------------------------------------------------------------------------------- pack helpers

interface PackRuntime { setup: PackSetup; st: CellEcmState[]; bms: BmsState; ledger: PackLedger; temps: number[] }

const emptyLedger = (n: number): PackLedger => ({ chemicalJ: 0, terminalJ: 0, heatR0J: 0, heatR1J: 0, rcStoredJ: 0, balanceJ: 0, chargeC: Array.from({ length: n }, () => 0) });
const closure = (l: PackLedger) => l.chemicalJ - (l.terminalJ + l.heatR0J + l.heatR1J + l.rcStoredJ + l.balanceJ);

/** runPack's balancing rule, unchanged: rest voltages (OCV − v1); never while discharging; above the minimum voltage and
 *  the lowest cell by more than the threshold; bleed current set at the step start and held. */
function bleed(p: PackParams, st: readonly CellEcmState[], discharging: boolean) {
  const u = st.map((s, k) => ocvAt(p.cells[k]!.ocv, s.soc) - s.v1V);
  const uMin = Math.min(...u);
  const on = u.map((x) => !discharging && x > p.balanceMinV && x - uMin > p.balanceThresholdV);
  const currents = (iPack: number) => on.map((b, k) => iPack + (b ? (u[k]! - iPack * p.cells[k]!.r0Ohm) / (p.balanceOhm + p.cells[k]!.r0Ohm) : 0));
  const gain = on.map((b, k) => (b ? 1 - p.cells[k]!.r0Ohm / (p.balanceOhm + p.cells[k]!.r0Ohm) : 1));
  return { on, u, currents, gain };
}
type Bleed = ReturnType<typeof bleed>;

function branchOf(r: PackRuntime, bl: Bleed, h: number): BranchModel {
  const cells = r.setup.params.cells;
  return {
    meanV: (i) => { const ci = bl.currents(i); let v = 0; for (let k = 0; k < cells.length; k++) v += cellMeanVoltage(cells[k]!, r.st[k]!, ci[k]!, h); return v; },
    slope: (i) => { const ci = bl.currents(i); let s = 0; for (let k = 0; k < cells.length; k++) s += cellMeanSlope(cells[k]!, r.st[k]!, ci[k]!, h) * bl.gain[k]!; return s; },
  };
}

/** runPack's constant-voltage pack current, unchanged: holds the pack's highest cell at the CV voltage under its own
 *  current (pack current plus its bleed, V_cv/R_bal) at the start of the sub-step. ≤ 0. */
function cvCurrent(r: PackRuntime, bl: Bleed, b: BmsThresholds): number {
  const p = r.setup.params;
  return Math.min(0, Math.max(...r.st.map((_, k) => (bl.u[k]! - b.chargeVoltageV) / p.cells[k]!.r0Ohm - (bl.on[k] ? b.chargeVoltageV / p.balanceOhm : 0))));
}

/** The pack's BMS (bmsEvaluate, unchanged) with per-cell temperatures: over-temperature against the hottest cell,
 *  cold-charge blocking against the coldest. Both calls share the prior state; with T_min ≤ T_max the cold call's
 *  over-temperature implies the hot call's and the hot call's cold-charge fault implies the cold call's, so the FETs
 *  and mode below are exactly bmsEvaluate's rules applied to the combined faults. */
export function evaluatePackBms(b: BmsThresholds, st: BmsState, cellV: readonly number[], iA: number, temps: readonly number[]): BmsState {
  const tMax = Math.max(...temps), tMin = Math.min(...temps);
  const hot = bmsEvaluate(b, st, cellV, iA, tMax);
  if (tMin === tMax) return hot;
  const cold = bmsEvaluate(b, st, cellV, iA, tMin);
  return {
    ...hot, faults: { ...hot.faults, underTemperatureCharge: cold.faults.underTemperatureCharge },
    chargeFet: hot.chargeFet && cold.chargeFet, dischargeFet: hot.dischargeFet && cold.dischargeFet, mode: hot.mode === "fault" ? hot.mode : cold.mode,
  };
}

const isConnected = (s: BmsState) => s.chargeFet && s.dischargeFet;
export const FAULT_KEYS: readonly (keyof BmsFaults)[] = ["overVoltage", "underVoltage", "overCurrentDischarge", "overCurrentCharge", "overTemperature", "underTemperatureCharge"];

// ------------------------------------------------------------------------------------------- run

type Req = { kind: "current"; iA: number } | { kind: "rest" } | { kind: "cccv" };

/** Runs one to four packs on the virtual parallel bench through the protocol. */
export function runNetwork(c: MultiPackConfig, now: () => number = () => Date.now()): NetworkRun {
  const t0 = now();
  const b = REFERENCE_BMS;
  const packs = resolvePacks(c);
  const errors = validateNetworkConfig(c);
  const ledgers: Record<string, PackLedger> = Object.fromEntries(packs.map((p) => [p.id, emptyLedger(p.cells.length)]));
  const bus: BusLedger = { deliveredJ: 0, receivedJ: 0, packOutJ: 0, packInJ: 0, internalTransferJ: 0 };
  const res: NetworkResiduals = { maxKclA: 0, maxKvlV: 0, maxNewtonIterations: 0, maxInstantDeviationV: 0, packClosureJ: {}, aggregateClosureJ: 0, busClosureJ: 0, transferClosureJ: 0 };
  const samples: NetworkSample[] = [];
  const events: NetworkEvent[] = [];
  const messages: string[] = [];

  const finish = (status: NetworkRecord["status"], termination: string): NetworkRun => {
    const aggregate = emptyLedger(0);
    for (const p of packs) {
      const l = ledgers[p.id]!;
      aggregate.chemicalJ += l.chemicalJ; aggregate.terminalJ += l.terminalJ; aggregate.heatR0J += l.heatR0J; aggregate.heatR1J += l.heatR1J;
      aggregate.rcStoredJ += l.rcStoredJ; aggregate.balanceJ += l.balanceJ; aggregate.chargeC.push(...l.chargeC);
      res.packClosureJ[p.id] = closure(l);
    }
    res.aggregateClosureJ = closure(aggregate);
    res.busClosureJ = aggregate.terminalJ - (bus.deliveredJ - bus.receivedJ);
    res.transferClosureJ = Math.max(Math.abs(bus.packOutJ - (bus.deliveredJ + bus.internalTransferJ)), Math.abs(bus.packInJ - (bus.receivedJ + bus.internalTransferJ)));
    const record: NetworkRecord = {
      schema: "cubetwin.battery-network-run/1", runId: networkRunId(c), provenance: "SIMULATED",
      model: { id: NETWORK_MODEL.id, version: NETWORK_MODEL.version, class: NETWORK_MODEL.class, limitations: NETWORK_MODEL.limitations },
      cellModel: { id: CIRCUIT_BMS_MODEL.id, version: CIRCUIT_BMS_MODEL.version }, parameterSet: CIRCUIT_BMS_MODEL.parameterSet,
      topology: { kind: "parallel", bus: "virtual laboratory bench", packs: packs.map((p) => p.id), spacecraftPack: "P1" },
      packs: packs.map((p) => ({ id: p.id, seed: p.seed, spread: c.common.cells, overridden: p.overridden, balancingOhm: p.params.balanceOhm,
        cells: p.cells.map((x, i) => ({ id: `${p.id}.B${i + 1}`, ...x, r1Ohm: p.params.cells[i]!.r1Ohm, c1F: p.params.cells[i]!.c1F })) })),
      bms: b, protocol: c.steps, assumptions: BENCH_ASSUMPTIONS,
      solver: { ...NETWORK_SOLVER, method: "step-average KVL with held branch currents; Newton with exact linear network solve; closed-form ECM step per cell; crossings by bisection with the bus re-solved", dtS: c.dtS },
      termination, status, runtimeMs: now() - t0, contractVersion: BATTERY_CONTRACT_VERSION,
    };
    return { record, config: c, packs, samples, events, ledgers, aggregate, bus, residuals: res, messages };
  };
  if (errors.length) { messages.push(...errors); return finish("invalid", errors.join(" ")); }

  const rts: PackRuntime[] = packs.map((p) => ({ setup: p, st: p.cells.map((x) => ({ soc: x.initialSoc, v1V: 0 })), bms: initialBms(), ledger: ledgers[p.id]!, temps: p.cells.map((x) => x.temperatureC) }));
  const fullWh = rts.map((r) => r.setup.params.cells.reduce((a, p) => a + p.capacityAh * ocvIntegral(p.ocv, 1), 0));

  // Protocol → request at time t (segment boundaries are multiples of the step, validated above).
  const segs: { start: number; end: number; req: Req }[] = [];
  let tEnd = 0;
  for (const s of c.steps) {
    const parts: { d: number; r: Req }[] = s.kind === "profile" ? s.segments.map((g) => ({ d: g.durationS, r: g.currentA === 0 ? { kind: "rest" } : { kind: "current", iA: g.currentA } }))
      : s.kind === "rest" ? [{ d: s.durationS, r: { kind: "rest" } }] : s.kind === "charge-cccv" ? [{ d: s.durationS, r: { kind: "cccv" } }]
      : [{ d: s.durationS, r: { kind: "current", iA: s.kind === "discharge" ? s.currentA : -s.currentA } }];
    for (const p of parts) { segs.push({ start: tEnd, end: tEnd + p.d, req: p.r }); tEnd += p.d; }
  }
  const requestAt = (t: number) => (segs.find((g) => t >= g.start - 1e-9 && t < g.end - 1e-9) ?? segs[segs.length - 1]!).req;

  const faultEvents = (k: number, before: BmsState, tS: number) => {
    const r = rts[k]!;
    for (const key of FAULT_KEYS) if (r.bms.faults[key] && !before.faults[key]) events.push({ tS, pack: r.setup.id, kind: key });
    if (isConnected(before) && !isConnected(r.bms)) events.push({ tS, pack: r.setup.id, kind: "isolated" });
    if (!isConnected(before) && isConnected(r.bms)) events.push({ tS, pack: r.setup.id, kind: "reconnected" });
  };

  let t = 0;
  let phase: "cc" | "cv" | null = null;
  let chargeDone = false;
  let allIsolatedReported = false;
  try {
    while (t < tEnd - 1e-12) {
      const req = requestAt(t);
      // A CC/CV charge starts when requested and stays done after termination until the request changes.
      if (req.kind !== "cccv") { chargeDone = false; phase = null; }
      if (req.kind === "cccv" && phase === null && !chargeDone) { phase = "cc"; events.push({ tS: t, pack: "bus", kind: "charge-start" }); }
      const benchDischarging = phase === null && req.kind === "current" && req.iA > 0;
      const blD = rts.map((r) => bleed(r.setup.params, r.st, benchDischarging));
      const blR = rts.map((r) => bleed(r.setup.params, r.st, false));
      let h = Math.min(phase === "cv" ? NETWORK_SOLVER.cvSubStepS : c.dtS, tEnd - t);
      const stepLength = () => Math.min(phase === "cv" ? NETWORK_SOLVER.cvSubStepS : c.dtS, tEnd - t);

      // 1. Packs isolated at the step start: their BMS at zero current (a release reconnects them from this step).
      for (let k = 0; k < rts.length; k++) {
        const r = rts[k]!;
        if (isConnected(r.bms)) continue;
        const before = r.bms;
        r.bms = evaluatePackBms(b, { ...r.bms, chargePhase: phase }, r.st.map((s, i) => cellTerminalVoltage(r.setup.params.cells[i]!, s, blR[k]!.currents(0)[i]!)), 0, r.temps);
        faultEvents(k, before, t);
      }
      let conn = rts.map((r, k) => (isConnected(r.bms) ? k : -1)).filter((k) => k >= 0);
      const bleedOf = (k: number, cn: readonly number[]) => (cn.includes(k) ? blD[k]! : blR[k]!);

      // Bus solution for a connection set and step length: the request, or the bench charger's CC or CV.
      const solve = (cn: readonly number[], hh: number): { sol: BusSolution | null; requestA: number } => {
        if (!cn.length) return { sol: null, requestA: phase === "cc" || phase === "cv" ? 0 : req.kind === "current" ? req.iA : 0 };
        const br = cn.map((k) => branchOf(rts[k]!, bleedOf(k, cn), hh));
        if (phase === "cv") {
          const lim = cn.map((k, j) => { const ic = cvCurrent(rts[k]!, bleedOf(k, cn), b); return { ic, v: br[j]!.meanV(ic) }; });
          const vBus = Math.min(...lim.map((x) => x.v));
          const free = cn.map((_, j) => j).filter((j) => lim[j]!.v !== vBus);
          const sub = free.length ? solveParallel(free.map((j) => br[j]!), { kind: "voltage", v: vBus }) : null;
          const I = lim.map((x, j) => (x.v === vBus ? x.ic : sub!.currents[free.indexOf(j)]!));
          return { sol: { busV: vBus, currents: I, iterations: sub?.iterations ?? 0, kvlResidualV: sub?.kvlResidualV ?? 0, kclResidualA: 0 }, requestA: I.reduce((a, x) => a + x, 0) };
        }
        const requestA = phase === "cc" ? -b.chargeCurrentA * cn.length : req.kind === "current" ? req.iA : 0;
        return { sol: solveParallel(br, { kind: "current", iA: requestA }), requestA };
      };

      // 2. Constant-voltage termination (before the BMS, as in the single-pack runner).
      if (phase === "cv" && conn.length) {
        const { sol } = solve(conn, h);
        if (sol && -sol.currents.reduce((a, x) => a + x, 0) < b.terminationCurrentA * conn.length) {
          phase = null; chargeDone = true; events.push({ tS: t, pack: "bus", kind: "charge-terminated" });
          h = stepLength(); // the terminated step runs at the full solver step, as in the single-pack runner
        }
      }

      // 3. Solve, then every connected pack's BMS on its own branch current; isolate, re-solve, redistribute until no
      //    further pack opens a FET (at most one pass per pack). Packs are evaluated in index order.
      let { sol, requestA } = solve(conn, h);
      for (let pass = 0; pass <= rts.length; pass++) {
        const opened: number[] = [];
        conn.forEach((k, j) => {
          const r = rts[k]!;
          const iK = sol!.currents[j]!;
          const before = r.bms;
          r.bms = evaluatePackBms(b, { ...r.bms, chargePhase: phase }, r.st.map((s, i) => cellTerminalVoltage(r.setup.params.cells[i]!, s, bleedOf(k, conn).currents(iK)[i]!)), iK, r.temps);
          faultEvents(k, before, t);
          if (!isConnected(r.bms)) opened.push(k);
        });
        if (!opened.length) break;
        conn = conn.filter((k) => !opened.includes(k));
        ({ sol, requestA } = solve(conn, h));
      }
      if (!conn.length && !allIsolatedReported) {
        events.push({ tS: t, pack: "bus", kind: "all-packs-isolated" });
        messages.push(`All packs isolated at ${t.toFixed(1)} s: the bench carries no current from then on unless a pack's BMS releases.`);
      }
      allIsolatedReported = !conn.length;

      // 4. Crossings inside the step (CV voltage reached, over- and under-voltage), located by bisection with the bus
      //    re-solved at every trial length. The kind is that of the full step, as in the single-pack runner.
      const cellCurrents = (s: BusSolution | null, cn: readonly number[]) => rts.map((_, k) => { const j = cn.indexOf(k); return bleedOf(k, cn).currents(j >= 0 && s ? s.currents[j]! : 0); });
      const crosses = (hh: number): string | null => {
        if (!conn.length) return null;
        const { sol: s } = solve(conn, hh);
        const ci = cellCurrents(s, conn);
        const ends = conn.map((k, j) => {
          const r = rts[k]!;
          const next = r.st.map((st, i) => cellStep(r.setup.params.cells[i]!, st, ci[k]![i]!, hh).state);
          return { iK: s!.currents[j]!, v: next.map((st, i) => cellTerminalVoltage(r.setup.params.cells[i]!, st, ci[k]![i]!)) };
        });
        if (phase === "cc" && ends.some((e) => e.iK < 0 && Math.max(...e.v) >= b.chargeVoltageV)) return "cv-reached";
        if (ends.some((e) => e.iK < 0 && Math.max(...e.v) >= b.ovV)) return "overVoltage";
        if (ends.some((e) => e.iK > 0 && Math.min(...e.v) <= b.uvV)) return "underVoltage";
        return null;
      };
      const kind = crosses(h);
      if (kind) {
        let lo = 0, hi = h;
        while (hi - lo > NETWORK_SOLVER.eventToleranceS) { const mid = 0.5 * (lo + hi); if (crosses(mid)) hi = mid; else lo = mid; }
        h = hi;
        ({ sol, requestA } = solve(conn, h));
      }
      if (sol) {
        res.maxKclA = Math.max(res.maxKclA, sol.kclResidualA);
        res.maxKvlV = Math.max(res.maxKvlV, sol.kvlResidualV);
        res.maxNewtonIterations = Math.max(res.maxNewtonIterations, sol.iterations);
      }
      const ci = cellCurrents(sol, conn);
      const branchI = rts.map((_, k) => { const j = conn.indexOf(k); return j >= 0 && sol ? sol.currents[j]! : 0; });
      const meanV = rts.map((r, k) => branchOf(r, bleedOf(k, conn), h).meanV(branchI[k]!));
      const busA = branchI.reduce((a, x) => a + x, 0);
      const connAtStep = conn;
      const solAtStep = sol;
      const requestAtStep = requestA;

      const push = (tS: number) => {
        const ps: NetworkPackSample[] = rts.map((r, k) => {
          const cells = r.setup.params.cells;
          const cellV = r.st.map((s, i) => cellTerminalVoltage(cells[i]!, s, ci[k]![i]!));
          const connected = connAtStep.includes(k);
          if (connected && solAtStep) res.maxInstantDeviationV = Math.max(res.maxInstantDeviationV, Math.abs(cellV.reduce((a, x) => a + x, 0) - solAtStep.busV));
          return {
            id: r.setup.id, connected, iA: branchI[k]!, terminalV: meanV[k]!, powerW: branchI[k]! * meanV[k]!, cellV, cellA: ci[k]!,
            soc: r.st.map((s) => s.soc), socEnergy: r.st.map((s, i) => energySocFromChargeSoc(s.soc, cells[i]!)), v1V: r.st.map((s) => s.v1V),
            balancing: bleedOf(k, connAtStep).on, socLimiting: Math.min(...r.st.map((s) => s.soc)), mode: r.bms.mode, chargeFet: r.bms.chargeFet, dischargeFet: r.bms.dischargeFet,
            faults: FAULT_KEYS.filter((f) => r.bms.faults[f]),
            heatW: r.st.reduce((a, s, i) => a + ci[k]![i]! ** 2 * cells[i]!.r0Ohm + s.v1V ** 2 / cells[i]!.r1Ohm, 0),
            storedWh: r.st.reduce((a, s, i) => a + cells[i]!.capacityAh * ocvIntegral(cells[i]!.ocv, s.soc), 0),
          };
        });
        const qRem = rts.map((r) => Math.max(0, Math.min(...r.st.map((s, i) => s.soc * r.setup.params.cells[i]!.capacityAh))));
        const qCap = rts.map((r) => Math.min(...r.setup.params.cells.map((x) => x.capacityAh)));
        const stored = ps.reduce((a, p) => a + p.storedWh, 0);
        const busV = solAtStep && connAtStep.length ? solAtStep.busV : null;
        samples.push({
          tS, busV, busA, requestA: requestAtStep, unservedA: requestAtStep - busA, busPowerW: busV === null ? 0 : busV * busA, packs: ps,
          activePacks: connAtStep.length, isolatedPacks: rts.length - connAtStep.length,
          socBench: qRem.reduce((a, x) => a + x, 0) / qCap.reduce((a, x) => a + x, 0), socLowest: Math.min(...ps.map((p) => p.socLimiting)),
          storedWh: stored, connectedStoredWh: ps.filter((p) => p.connected).reduce((a, p) => a + p.storedWh, 0), energySocBench: stored / fullWh.reduce((a, x) => a + x, 0),
          state: !connAtStep.length ? "all-isolated" : phase === "cc" ? "charging-cc" : phase === "cv" ? "charging-cv" : busA > 0 ? "discharging" : busA < 0 ? "charging" : "rest",
        });
      };
      if (samples.length === 0) push(0);

      // 5. Exact step of every cell with its held current; ledgers per pack and on the bus.
      let outStep = 0, inStep = 0;
      rts.forEach((r, k) => {
        const iK = branchI[k]!;
        let packJ = 0;
        r.st = r.st.map((s, i) => {
          const x = cellStep(r.setup.params.cells[i]!, s, ci[k]![i]!, h);
          r.ledger.chemicalJ += x.chemicalJ; r.ledger.heatR0J += x.heatR0J; r.ledger.heatR1J += x.heatR1J; r.ledger.rcStoredJ += x.rcStoredJ;
          r.ledger.terminalJ += iK * x.vIntegralVs; r.ledger.balanceJ += (ci[k]![i]! - iK) * x.vIntegralVs; r.ledger.chargeC[i]! += x.chargeC;
          packJ += iK * x.vIntegralVs;
          return x.state;
        });
        if (packJ > 0) outStep += packJ; else inStep -= packJ;
      });
      bus.packOutJ += outStep; bus.packInJ += inStep;
      bus.internalTransferJ += Math.min(outStep, inStep);
      if (sol) { const ext = sol.busV * busA * h; if (ext > 0) bus.deliveredJ += ext; else bus.receivedJ -= ext; }
      t += h;

      // 6. After a located crossing: the CV phase begins, or every connected pack's BMS sees its end-of-step voltages.
      if (kind === "cv-reached") { phase = "cv"; events.push({ tS: t, pack: "bus", kind }); }
      else if (kind) {
        conn.forEach((k) => {
          const r = rts[k]!;
          const before = r.bms;
          r.bms = evaluatePackBms(b, { ...r.bms, chargePhase: phase }, r.st.map((s, i) => cellTerminalVoltage(r.setup.params.cells[i]!, s, ci[k]![i]!)), branchI[k]!, r.temps);
          faultEvents(k, before, t);
        });
      }
      push(t);
    }
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    messages.push(m);
    return finish("solver-failure", `Solver failure at ${t.toFixed(3)} s: ${m}`);
  }
  const prot = events.find((e) => (FAULT_KEYS as readonly string[]).includes(e.kind));
  return finish("completed", prot ? `Protocol completed; first BMS event "${prot.kind}" on ${prot.pack} at ${prot.tS.toFixed(1)} s` : "Protocol completed");
}

/** Definitions of the bench quantities (meaning, unit), for the interface and the export. */
export const NETWORK_QUANTITIES = [
  { id: "busV", label: "Bus voltage", unit: "V", meaning: "Common bench bus voltage: the step-average terminal voltage every connected pack shares (KVL)." },
  { id: "busA", label: "Bus current", unit: "A", meaning: "Sum of the branch currents (KCL); positive while the bench delivers to the load." },
  { id: "busPowerW", label: "Bus power", unit: "W", meaning: "Bus voltage × bus current: power to the external load (negative: from the charger)." },
  { id: "unservedA", label: "Unserved current", unit: "A", meaning: "Requested bus current that isolated packs cannot carry." },
  { id: "socBench", label: "Bench charge SOC", unit: "%", meaning: "Σ charge each pack can deliver before its first cell is empty ÷ Σ its smallest cell capacity. Not the L2 pack SOC." },
  { id: "socLowest", label: "Lowest pack SOC", unit: "%", meaning: "The lowest limiting-cell SOC of any pack (the L2 pack SOC of the weakest pack)." },
  { id: "energySocBench", label: "Bench energy SOC", unit: "%", meaning: "Open-circuit energy content of all packs ÷ their full open-circuit content." },
  { id: "storedWh", label: "Stored energy", unit: "Wh", meaning: "Open-circuit energy content of all packs (an upper bound of what can be delivered)." },
  { id: "connectedStoredWh", label: "Connected energy", unit: "Wh", meaning: "Open-circuit energy content of the connected packs." },
  { id: "iA", label: "Branch current", unit: "A", meaning: "Current from a pack into the bus; negative while it is charged (by the charger or by another pack)." },
  { id: "terminalV", label: "Terminal voltage", unit: "V", meaning: "A pack's step-average terminal voltage; equal to the bus voltage while connected." },
  { id: "socLimiting", label: "Pack SOC", unit: "%", meaning: "Lowest cell charge SOC of the pack (L2 definition)." },
  { id: "heatW", label: "Heat generation", unit: "W", meaning: "I²R0 + v1²/R1 of the pack's cells at the sample. Not a temperature: the model is isothermal." },
  { id: "internalTransferJ", label: "Pack-to-pack transfer", unit: "Wh", meaning: "Energy moved between packs through the bus; never counted as delivered or received." },
] as const;
