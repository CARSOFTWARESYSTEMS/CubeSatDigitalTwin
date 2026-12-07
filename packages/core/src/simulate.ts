// Hybrid L1 runtime (spec/models/runtime.md, documentation/13 §13.6).
// Deterministic: no randomness, no wall-clock dependence.
import { batteryCapacity } from "./battery";
import { J_PER_WH } from "./constants";
import { geometryAt, geometryContext, powerAt, shadowAt, type GeometryAt, type PowerAt } from "./geometry";
import type { MissionParameters } from "./mission";
import type { AttitudeMode } from "./spacecraft";
import { thermalStep, toCelsius, toKelvin } from "./thermal";

export const CORE_VERSION = "0.1.0";
export const MODEL_VERSIONS = {
  "orbit.circular.l1": "1.0.0",
  "environment.sun.l1": "1.0.0",
  "environment.eclipse.cylindrical.l1": "1.0.0",
  "attitude.kinematic.l1": "1.0.0",
  "solar.body-mounted.l1": "1.0.0",
  "battery.energy.l1": "1.0.0",
  "eps.balance-modes.l1": "1.0.0",
  "thermal.one-node.l1": "1.0.0",
  "runtime.hybrid.l1": "1.0.0",
} as const;

export type MissionMode = "nominal" | "payload" | "downlink" | "safe";

export type EventKind =
  | "eclipse-entry" | "eclipse-exit"
  | "safe-entry" | "safe-exit" | "recovery-dwell-start" | "recovery-dwell-cancel"
  | "payload-start" | "payload-deferred" | "payload-end"
  | "contact-start" | "contact-end"
  | "battery-full" | "battery-empty" | "heater-on" | "heater-off";

export interface SimEvent {
  t: number;
  kind: EventKind;
  /** "located" (event time solved) or "sampled" (applied at the next sub-step start). */
  timing: "located" | "scheduled" | "sampled";
  message: string;
}

/** One sub-step: state at its start time `t` and mean rates over [t, t + dt]. */
export interface Sample {
  t: number;
  dt: number;
  orbit: number;
  u: number;
  betaDeg: number;
  r: [number, number, number];
  sunDir: [number, number, number];
  shadow: boolean;
  attitude: AttitudeMode;
  quaternion: [number, number, number, number];
  attitudeIsStatistical: boolean;
  faceCos: number[];
  faceIncidenceDeg: number[];
  /** Instantaneous per-face PV power at t, W. */
  pvPerFaceW: number[];
  mode: MissionMode;
  payloadActive: boolean;
  contact: boolean;
  heaterOn: boolean;
  soc: number;
  energyJ: number;
  temperatureK: number;
  // Mean rates over the sub-step (W)
  incidentW: number;
  absorbedW: number;
  albedoW: number;
  infraredW: number;
  pvW: number;
  busW: number;
  converterHeatW: number;
  loadW: number;
  servedW: number;
  unmetW: number;
  curtailedW: number;
  chargeW: number;
  dischargeW: number;
  batteryHeatW: number;
  storedW: number;
  rfW: number;
  heatGeneratedW: number;
  radiatedW: number;
}

export interface Ledger {
  // Electrical, J
  pvJ: number;
  busJ: number;
  converterHeatJ: number;
  loadDemandJ: number;
  servedJ: number;
  unmetJ: number;
  curtailedJ: number;
  chargeJ: number;
  dischargeJ: number;
  batteryHeatJ: number;
  rfJ: number;
  heaterJ: number;
  storedStartJ: number;
  storedEndJ: number;
  /** E0 + bus - served - curtailed - batteryHeat - E_end. Should be zero. */
  electricalResidualJ: number;
  // Thermal, J
  incidentJ: number;
  absorbedJ: number;
  albedoJ: number;
  infraredJ: number;
  heatGeneratedJ: number;
  radiatedJ: number;
  thermalStoredJ: number;
  /** max over sub-steps of |H(form 1) - H(form 2)| / max(1, |H|): the ledger identity. */
  heatIdentityMaxRelError: number;
}

export interface OrbitSummary {
  orbit: number;
  startS: number;
  endS: number;
  eclipseS: number;
  generatedWh: number;
  servedWh: number;
  /** Bus energy minus served load: what the battery and losses received (Wh). Negative means a deficit. */
  balanceWh: number;
  batteryChangeWh: number;
  minSoc: number;
  endSoc: number;
}

export interface Metrics {
  periodS: number;
  orbits: number;
  minSoc: number;
  maxSoc: number;
  finalSoc: number;
  firstTimeBelowReserveS: number | null;
  timeInSafeS: number;
  safeEntries: number;
  safeExits: number;
  unmetWh: number;
  curtailedWh: number;
  minTemperatureC: number;
  maxTemperatureC: number;
  heaterDuty: number;
  meanBusW: number;
  meanServedW: number;
  /** Mean per-orbit balance over complete orbits (Wh per orbit). */
  meanOrbitBalanceWh: number;
  eclipseFraction: number;
}

export interface Provenance {
  origin: "SIMULATED";
  engine: "typescript";
  coreVersion: string;
  models: typeof MODEL_VERSIONS;
  missionId: string;
  parameterVersion: string;
  sunModel: "beta" | "ephemeris";
  eclipseModel: "cylindrical" | "artificial override";
}

export interface Diagnostics {
  /** Most iterations needed to make a located SOC crossing self-consistent. */
  maxEventIterations: number;
  /** Sub-steps where the crossing did not converge within 60 iterations (should be 0). */
  unconvergedEventSteps: number;
  /** Times a threshold was found already crossed at a sub-step start (should be 0). */
  missedThresholdCorrections: number;
}

export interface SimulationResult {
  params: MissionParameters;
  diagnostics: Diagnostics;
  samples: Sample[];
  events: SimEvent[];
  ledger: Ledger;
  orbits: OrbitSummary[];
  metrics: Metrics;
  provenance: Provenance;
}

const EPS_T = 1e-9;

type SocEventKind = "battery-full" | "battery-empty" | "safe-entry" | "recovery-up" | "recovery-down";

interface State {
  t: number;
  energyJ: number;
  tempK: number;
  safe: boolean;
  dwellStart: number | null;
  heaterOn: boolean;
  payloadWindowStart: number | null;
  payloadDeferred: boolean;
  shadow: boolean;
}

/** Next edge strictly after t of periodic windows [k*period + start, k*period + start + width). */
function nextPeriodicEdge(t: number, period: number, start: number, width: number): number {
  const k = Math.floor((t - start) / period);
  const candidates = [k, k + 1, k + 2].flatMap((j) => [j * period + start, j * period + start + width]);
  return Math.min(...candidates.filter((x) => x > t + EPS_T));
}

function inPeriodicWindow(t: number, period: number, start: number, width: number): { inside: boolean; windowStart: number } {
  const k = Math.floor((t - start) / period);
  const ws = k * period + start;
  return { inside: width > 0 && t >= ws - EPS_T && t < ws + width - EPS_T, windowStart: ws };
}

// #region excerpt:coupling
/**
 * Opt-in coupling to another model (lesson 24); without it simulate is unchanged. A co-model, such as a
 * thermal network, receives every sub-step's sample through `advance` and steps itself to the
 * sub-step's end; at the start of the next sub-step the engine reads the co-model's state back: the
 * temperature its heater thermostat sees, a factor per face on the cells' output, and how far the
 * battery's series resistance has moved from the reference (the extra ohmic loss is I²ΔR with
 * I = P / the nominal voltage). Each is held for the sub-step (sampled, like the engine's thermostat).
 */
export interface Coupling {
  /** Temperature the heater thermostat reads at the start of the sub-step at t, °C (default: the one node's). */
  thermostatC?: (t: number) => number;
  /** Factor per face (spacecraft face order) on the cells' output for the sub-step at t (default 1). */
  pvFactor?: (t: number) => readonly number[];
  /** Change of the pack's series resistance from the reference for the sub-step at t, Ω (default 0). */
  batteryExtraOhm?: (t: number) => number;
  /** Called with every sub-step's sample once the engine has computed it. */
  advance?: (sample: Sample) => void;
}
// #endregion excerpt:coupling

export function simulate(params: MissionParameters, coupling?: Coupling): SimulationResult {
  const ctx = geometryContext(params);
  const p = params;
  const T = ctx.periodS;
  const dtBase = p.simulation.step;
  const duration = p.simulation.duration;
  const { effectiveJ: capacityJ, minJ: eMin, maxJ: eMax } = batteryCapacity(p);
  const eSafe = p.operations.safeEntrySoc * capacityJ;
  const eRecovery = p.operations.recoverySoc * capacityJ;
  const L = p.loads;
  const C = p.thermal.heatCapacity;
  const contactPeriod = p.operations.passesPerDay > 0 ? 86400 / p.operations.passesPerDay : Infinity;
  const payloadStart = p.operations.payloadPhase * T;
  const payloadWidth = p.operations.payloadDuty * T;

  const s: State = {
    t: 0,
    energyJ: p.initial.soc * capacityJ,
    tempK: toKelvin(p.thermal.initialTemperature),
    safe: false,
    dwellStart: null,
    heaterOn: false,
    payloadWindowStart: null,
    payloadDeferred: false,
    shadow: false,
  };
  const events: SimEvent[] = [];
  const samples: Sample[] = [];
  const ev = (t: number, kind: EventKind, timing: SimEvent["timing"], message: string) => events.push({ t, kind, timing, message });

  if (s.energyJ <= eSafe) {
    s.safe = true;
    ev(0, "safe-entry", "scheduled", "Initial SOC below the safe-mode entry threshold.");
  }
  s.shadow = shadowAt(ctx, 0);

  const ledger: Ledger = {
    pvJ: 0, busJ: 0, converterHeatJ: 0, loadDemandJ: 0, servedJ: 0, unmetJ: 0, curtailedJ: 0, chargeJ: 0, dischargeJ: 0,
    batteryHeatJ: 0, rfJ: 0, heaterJ: 0, storedStartJ: s.energyJ, storedEndJ: 0, electricalResidualJ: 0,
    incidentJ: 0, absorbedJ: 0, albedoJ: 0, infraredJ: 0, heatGeneratedJ: 0, radiatedJ: 0, thermalStoredJ: 0, heatIdentityMaxRelError: 0,
  };
  const startTempK = s.tempK;
  const diagnostics = { maxEventIterations: 0, unconvergedEventSteps: 0, missedThresholdCorrections: 0 };
  let safeEntries = s.safe ? 1 : 0;
  let safeExits = 0;
  let timeInSafe = 0;
  let heaterOnTime = 0;
  let firstBelowReserve: number | null = s.energyJ < p.operations.reserveSoc * capacityJ ? 0 : null;
  let eclipseTime = 0;

  let guard = 0;
  while (s.t < duration - EPS_T) {
    if (++guard > 5_000_000) throw new Error("Runtime guard: too many sub-steps.");
    const t0 = s.t;

    // 1. Discrete state at t0 -------------------------------------------------------
    // Heater thermostat: sampled.
    const tempC = coupling?.thermostatC ? coupling.thermostatC(t0) : toCelsius(s.tempK);
    if (!p.thermal.heaterEnabled) {
      s.heaterOn = false;
    } else if (!s.heaterOn && tempC < p.thermal.heaterOnBelow) {
      s.heaterOn = true;
      ev(t0, "heater-on", "sampled", `Heater on: ${tempC.toFixed(2)} °C below ${p.thermal.heaterOnBelow} °C.`);
    } else if (s.heaterOn && tempC > p.thermal.heaterOffAbove) {
      s.heaterOn = false;
      ev(t0, "heater-off", "sampled", `Heater off: ${tempC.toFixed(2)} °C above ${p.thermal.heaterOffAbove} °C.`);
    }
    // Guard: a threshold crossing must have been located; if SOC is below entry while not safe, record it.
    if (!s.safe && s.energyJ < eSafe - 1e-9 * capacityJ) {
      s.safe = true; s.dwellStart = null; safeEntries++; diagnostics.missedThresholdCorrections++;
      ev(t0, "safe-entry", "sampled", "Safe mode entered at a sub-step start (threshold crossing not located; counted in diagnostics).");
    }
    // Recovery dwell completion (scheduled breakpoint).
    if (s.safe && s.dwellStart !== null && t0 - s.dwellStart >= p.operations.recoveryDwell - EPS_T) {
      s.safe = false;
      s.dwellStart = null;
      safeExits++;
      ev(t0, "safe-exit", "scheduled", "Safe mode exited: SOC stayed above the recovery threshold for the dwell time.");
    }
    // Payload window go/no-go at window opening.
    const pw = inPeriodicWindow(t0, T, payloadStart, payloadWidth);
    if (pw.inside && s.payloadWindowStart !== pw.windowStart) {
      s.payloadWindowStart = pw.windowStart;
      const soc = s.energyJ / capacityJ;
      s.payloadDeferred = s.safe || soc < p.operations.reserveSoc;
      ev(t0, s.payloadDeferred ? "payload-deferred" : "payload-start", "scheduled",
        s.payloadDeferred ? `Payload window deferred (${s.safe ? "safe mode" : `SOC ${(soc * 100).toFixed(1)} % below reserve`}).` : "Payload window opened.");
    } else if (!pw.inside && s.payloadWindowStart !== null) {
      if (!s.payloadDeferred) ev(t0, "payload-end", "scheduled", "Payload window closed.");
      s.payloadWindowStart = null;
      s.payloadDeferred = false;
    }
    if (s.safe && pw.inside && !s.payloadDeferred) {
      s.payloadDeferred = true;
      ev(t0, "payload-deferred", "scheduled", "Payload stopped: safe mode.");
    }
    const payloadActive = pw.inside && !s.payloadDeferred && !s.safe;
    const cw = Number.isFinite(contactPeriod) ? inPeriodicWindow(t0, contactPeriod, p.operations.firstPassOffset, p.operations.passDuration) : { inside: false, windowStart: 0 };
    const contact = cw.inside;
    const transmitting = contact && !s.safe;
    const mode: MissionMode = s.safe ? "safe" : transmitting ? "downlink" : payloadActive ? "payload" : "nominal";
    const attitudeMode: AttitudeMode = s.safe ? p.operations.safeAttitude : p.operations.attitude;

    const txW = transmitting ? L.radioTransmit : s.safe ? L.safeBeaconDuty * L.radioTransmit : 0;
    const loadW =
      L.obc + L.epsOverhead + L.radioReceive + (s.safe ? L.adcsSafe : L.adcsPointing) + txW +
      (payloadActive ? L.payload : 0) + (s.heaterOn ? p.thermal.heaterPower : 0);

    // 2. Next breakpoint ------------------------------------------------------------
    // Base grid t_k = k * dt, computed from the index (no accumulated rounding).
    let t1 = Math.min(duration, (Math.floor((t0 + EPS_T) / dtBase) + 1) * dtBase);
    if (payloadWidth > 0 && payloadWidth < T) t1 = Math.min(t1, nextPeriodicEdge(t0, T, payloadStart, payloadWidth));
    if (Number.isFinite(contactPeriod) && p.operations.passDuration > 0)
      t1 = Math.min(t1, nextPeriodicEdge(t0, contactPeriod, p.operations.firstPassOffset, p.operations.passDuration));
    if (s.safe && s.dwellStart !== null) t1 = Math.min(t1, s.dwellStart + p.operations.recoveryDwell);

    // 3. Shadow event ------------------------------------------------------------------
    let shadowEvent = false;
    if (shadowAt(ctx, t1) !== s.shadow) {
      let lo = t0, hi = t1;
      while (hi - lo > 1e-3) {
        const mid = 0.5 * (lo + hi);
        if (shadowAt(ctx, mid) === s.shadow) lo = mid; else hi = mid;
      }
      t1 = hi;
      shadowEvent = true;
    }

    // 4–5. Simpson-mean array power, battery rates, threshold events ---------------------
    let g0: GeometryAt, gm: GeometryAt, g1: GeometryAt, p0: PowerAt, pm: PowerAt, p1: PowerAt;
    let rates: ReturnType<typeof batteryRates>;
    let socEvent: { kind: SocEventKind; energy: number } | null = null;
    // Locate SOC crossings self-consistently: shortening the sub-step changes its mean array
    // power, which moves the crossing, so iterate until the crossing time and the step end agree.
    // Energy is never snapped to a threshold; it always follows E0 + dE/dt * h.
    const t1Max = t1;
    const shadowAtMax = shadowEvent;
    const kPv = coupling?.pvFactor?.(t0), dR = coupling?.batteryExtraOhm?.(t0);
    let iterations = 0;
    for (;; iterations++) {
      const h = t1 - t0;
      g0 = geometryAt(ctx, t0, attitudeMode);
      gm = geometryAt(ctx, t0 + h / 2, attitudeMode);
      g1 = geometryAt(ctx, t1, attitudeMode);
      p0 = powerAt(ctx, g0, s.shadow, kPv);
      pm = powerAt(ctx, gm, s.shadow, kPv);
      p1 = powerAt(ctx, g1, s.shadow, kPv);
      const busMean = (p0.busW + 4 * pm.busW + p1.busW) / 6;
      rates = batteryRates(s.energyJ, loadW - busMean, eMin, eMax, p, dR);
      if (iterations >= 60) { diagnostics.unconvergedEventSteps++; break; }
      const candidates: { kind: SocEventKind; energy: number }[] = [];
      if (rates.dEdtW > 0) {
        candidates.push({ kind: "battery-full", energy: eMax });
        if (s.safe && s.dwellStart === null) candidates.push({ kind: "recovery-up", energy: eRecovery });
      } else if (rates.dEdtW < 0) {
        candidates.push({ kind: "battery-empty", energy: eMin });
        if (!s.safe) candidates.push({ kind: "safe-entry", energy: eSafe });
        if (s.safe && s.dwellStart !== null) candidates.push({ kind: "recovery-down", energy: eRecovery });
      }
      let best: { tc: number; c: (typeof candidates)[number] } | null = null;
      for (const c of candidates) {
        const tc = t0 + (c.energy - s.energyJ) / rates.dEdtW;
        if (tc > t0 + EPS_T && (!best || tc < best.tc)) best = { tc, c };
      }
      if (!best || best.tc > t1Max + EPS_T) {
        if (socEvent === null) break; // the full step holds no crossing
        t1 = t1Max; shadowEvent = shadowAtMax; socEvent = null; // the crossing moved out: revert and recompute
        continue;
      }
      const target = Math.min(best.tc, t1Max);
      if (socEvent && socEvent.kind === best.c.kind && Math.abs(target - t1) <= 1e-9) break; // self-consistent
      t1 = target;
      socEvent = best.c;
      shadowEvent = t1 >= t1Max - EPS_T ? shadowAtMax : false;
    }
    diagnostics.maxEventIterations = Math.max(diagnostics.maxEventIterations, iterations);
    const h = t1 - t0;
    const mean = (a: number, b: number, c: number) => (a + 4 * b + c) / 6;
    const pvMean = mean(p0!.pvW, pm!.pvW, p1!.pvW);
    const busMean = mean(p0!.busW, pm!.busW, p1!.busW);
    const absorbedMean = mean(p0!.absorbedW, pm!.absorbedW, p1!.absorbedW);
    const albedoMean = mean(p0!.albedoW, pm!.albedoW, p1!.albedoW);
    const infraredMean = mean(p0!.infraredW, pm!.infraredW, p1!.infraredW);
    const incidentMean = mean(p0!.incidentW, pm!.incidentW, p1!.incidentW);
    const r = rates!;
    const servedW = loadW - r.unmetW;
    const rfW = loadW > 0 ? p.loads.radioRfFraction * txW * (servedW / loadW) : 0;

    // 6. Thermal RK4 via thermal.ts (geometry at t0, mid, t1 reused for the stages) ------------
    const thermalParams = { absorptivity: p.thermal.absorptivity, emissivity: p.thermal.emissivity, heatCapacityJPerK: C, totalAreaM2: ctx.totalAreaM2 };
    const inputsOf = (pw0: PowerAt) => ({ solarAbsorbedW: pw0.absorbedW, albedoAbsorbedW: pw0.albedoW, infraredAbsorbedW: pw0.infraredW, batteryStoredW: r.dEdtW, rfRadiatedW: rfW });
    const in0 = inputsOf(p0!), inm = inputsOf(pm!), in1 = inputsOf(p1!);
    const T0 = s.tempK;
    const T1 = thermalStep(T0, h, (x) => (x <= 0 ? in0 : x >= h ? in1 : inm), thermalParams);
    const Hof = (q: typeof in0) => q.solarAbsorbedW + q.albedoAbsorbedW + q.infraredAbsorbedW - q.batteryStoredW - q.rfRadiatedW;
    const H0 = Hof(in0), Hm = Hof(inm), H1 = Hof(in1);
    const Hmean1 = mean(H0, Hm, H1);
    // RK4 weights for a time-only input are (1, 4, 1)/6, so the radiated energy consistent with the step is:
    const radiatedJ = Hmean1 * h - C * (T1 - T0);
    const Hmean2 = (absorbedMean - pvMean) + (pvMean - busMean) + r.curtailedW + r.lossW + (servedW - rfW) + albedoMean + infraredMean;
    const identityErr = Math.abs(Hmean1 - Hmean2) / Math.max(1, Math.abs(Hmean1));

    // 7. Record sample ---------------------------------------------------------------------
    samples.push({
      t: t0, dt: h, orbit: Math.floor(t0 / T) + 1, u: g0!.u, betaDeg: g0!.betaDeg,
      r: [...g0!.r], sunDir: [...g0!.sunDir], shadow: s.shadow,
      attitude: attitudeMode, quaternion: g0!.quaternion, attitudeIsStatistical: g0!.statistical,
      faceCos: g0!.faceCos, faceIncidenceDeg: g0!.faceIncidenceDeg, pvPerFaceW: p0!.pvPerFaceW,
      mode, payloadActive, contact, heaterOn: s.heaterOn,
      soc: s.energyJ / capacityJ, energyJ: s.energyJ, temperatureK: s.tempK,
      incidentW: incidentMean, absorbedW: absorbedMean, albedoW: albedoMean, infraredW: infraredMean,
      pvW: pvMean, busW: busMean, converterHeatW: pvMean - busMean, loadW, servedW, unmetW: r.unmetW, curtailedW: r.curtailedW,
      chargeW: r.chargeW, dischargeW: r.dischargeW, batteryHeatW: r.lossW, storedW: r.dEdtW, rfW,
      heatGeneratedW: Hmean1, radiatedW: radiatedJ / h,
    });

    coupling?.advance?.(samples[samples.length - 1]!);

    // 8. Ledger ------------------------------------------------------------------------------
    ledger.pvJ += pvMean * h;
    ledger.busJ += busMean * h;
    ledger.converterHeatJ += (pvMean - busMean) * h;
    ledger.loadDemandJ += loadW * h;
    ledger.servedJ += servedW * h;
    ledger.unmetJ += r.unmetW * h;
    ledger.curtailedJ += r.curtailedW * h;
    ledger.chargeJ += r.chargeW * h;
    ledger.dischargeJ += r.dischargeW * h;
    ledger.batteryHeatJ += r.lossW * h;
    ledger.rfJ += rfW * h;
    if (s.heaterOn) ledger.heaterJ += p.thermal.heaterPower * h * (servedW / Math.max(loadW, 1e-300));
    ledger.incidentJ += incidentMean * h;
    ledger.absorbedJ += absorbedMean * h;
    ledger.albedoJ += albedoMean * h;
    ledger.infraredJ += infraredMean * h;
    ledger.heatGeneratedJ += Hmean1 * h;
    ledger.radiatedJ += radiatedJ;
    ledger.heatIdentityMaxRelError = Math.max(ledger.heatIdentityMaxRelError, identityErr);
    if (s.safe) timeInSafe += h;
    if (s.heaterOn) heaterOnTime += h;
    if (s.shadow) eclipseTime += h;

    // 9. Advance state -------------------------------------------------------------------------
    s.energyJ = s.energyJ + r.dEdtW * h;
    s.tempK = T1;
    s.t = t1;
    const eReserve = p.operations.reserveSoc * capacityJ;
    if (firstBelowReserve === null && s.energyJ < eReserve && r.dEdtW < 0) {
      // Reserve is not a mode event, but its first crossing time is solved within the linear sub-step.
      firstBelowReserve = Math.max(t0, t0 + (eReserve - (s.energyJ - r.dEdtW * h)) / r.dEdtW);
    }

    if (shadowEvent) {
      s.shadow = !s.shadow;
      ev(t1, s.shadow ? "eclipse-entry" : "eclipse-exit", "located", s.shadow ? "Entered Earth's shadow." : "Left Earth's shadow.");
    }
    if (socEvent) {
      switch (socEvent.kind) {
        case "battery-full": ev(t1, "battery-full", "located", "Battery reached the top of its usable window; surplus is curtailed."); break;
        case "battery-empty": ev(t1, "battery-empty", "located", "Battery reached the bottom of its usable window; demand is unmet."); break;
        case "safe-entry":
          s.safe = true; s.dwellStart = null; safeEntries++;
          ev(t1, "safe-entry", "located", `SOC fell through ${(p.operations.safeEntrySoc * 100).toFixed(0)} %: safe mode, payload off, sun-safe attitude.`);
          break;
        case "recovery-up":
          s.dwellStart = t1;
          ev(t1, "recovery-dwell-start", "located", `SOC rose through ${(p.operations.recoverySoc * 100).toFixed(0)} %: recovery dwell started.`);
          break;
        case "recovery-down":
          s.dwellStart = null;
          ev(t1, "recovery-dwell-cancel", "located", "SOC fell below the recovery threshold during the dwell: timer cancelled.");
          break;
      }
    }
    // Contact window edge events (scheduled)
    if (Number.isFinite(contactPeriod) && p.operations.passDuration > 0) {
      const before = inPeriodicWindow(t0, contactPeriod, p.operations.firstPassOffset, p.operations.passDuration).inside;
      const after = inPeriodicWindow(t1, contactPeriod, p.operations.firstPassOffset, p.operations.passDuration).inside;
      if (before !== after) ev(t1, after ? "contact-start" : "contact-end", "scheduled", after ? "Ground contact window opened." : "Ground contact window closed.");
    }
  }

  // Final state sample (zero-length interval, instantaneous geometry).
  const attitudeEnd: AttitudeMode = s.safe ? p.operations.safeAttitude : p.operations.attitude;
  const gEnd = geometryAt(ctx, s.t, attitudeEnd);
  const pEnd = powerAt(ctx, gEnd, s.shadow, coupling?.pvFactor?.(s.t));
  const last = samples.at(-1);
  samples.push({
    ...(last as Sample),
    t: s.t, dt: 0, orbit: Math.floor(Math.max(0, s.t - EPS_T) / T) + 1, u: gEnd.u, betaDeg: gEnd.betaDeg,
    r: [...gEnd.r], sunDir: [...gEnd.sunDir], shadow: s.shadow, attitude: attitudeEnd, quaternion: gEnd.quaternion,
    attitudeIsStatistical: gEnd.statistical, faceCos: gEnd.faceCos, faceIncidenceDeg: gEnd.faceIncidenceDeg, pvPerFaceW: pEnd.pvPerFaceW,
    soc: s.energyJ / capacityJ, energyJ: s.energyJ, temperatureK: s.tempK,
  });

  ledger.storedEndJ = s.energyJ;
  ledger.electricalResidualJ = ledger.storedStartJ + ledger.busJ - ledger.servedJ - ledger.curtailedJ - ledger.batteryHeatJ - ledger.storedEndJ;
  ledger.thermalStoredJ = C * (s.tempK - startTempK);

  const orbits = summariseOrbits(samples, T, capacityJ);
  const complete = orbits.filter((o) => o.endS - o.startS > T - 1e-6);
  // Loops rather than Math.min(...array): long runs exceed the argument-count limit of spread calls.
  let minSoc = Infinity, maxSoc = -Infinity, minT = Infinity, maxT = -Infinity;
  for (const x of samples) {
    if (x.soc < minSoc) minSoc = x.soc;
    if (x.soc > maxSoc) maxSoc = x.soc;
    const c = toCelsius(x.temperatureK);
    if (c < minT) minT = c;
    if (c > maxT) maxT = c;
  }
  const metrics: Metrics = {
    periodS: T,
    orbits: duration / T,
    minSoc,
    maxSoc,
    finalSoc: s.energyJ / capacityJ,
    firstTimeBelowReserveS: firstBelowReserve,
    timeInSafeS: timeInSafe,
    safeEntries,
    safeExits,
    unmetWh: ledger.unmetJ / J_PER_WH,
    curtailedWh: ledger.curtailedJ / J_PER_WH,
    minTemperatureC: minT,
    maxTemperatureC: maxT,
    heaterDuty: heaterOnTime / duration,
    meanBusW: ledger.busJ / duration,
    meanServedW: ledger.servedJ / duration,
    meanOrbitBalanceWh: complete.length ? complete.reduce((a, o) => a + o.balanceWh, 0) / complete.length : Number.NaN,
    eclipseFraction: eclipseTime / duration,
  };
  return {
    params,
    diagnostics,
    samples,
    events,
    ledger,
    orbits,
    metrics,
    provenance: {
      origin: "SIMULATED",
      engine: "typescript",
      coreVersion: CORE_VERSION,
      models: MODEL_VERSIONS,
      missionId: p.id,
      parameterVersion: p.version,
      sunModel: p.environment.sunModel,
      eclipseModel: p.simulation.eclipseOverride === null ? "cylindrical" : "artificial override",
    },
  };
}

/** Instantaneous battery flows for a constant bus request (window limits act only at the boundary; crossings are events). */
// #region excerpt:battery
export function batteryRates(energyJ: number, requestW: number, eMin: number, eMax: number, p: MissionParameters, extraOhm?: number) {
  const b = p.battery;
  const tol = 1e-9 * Math.max(1, eMax);
  if (requestW < 0) {
    const surplus = -requestW;
    const accepted = energyJ >= eMax - tol ? 0 : Math.min(surplus, b.maxChargePower);
    if (extraOhm !== undefined) {
      // lesson 24: the ohmic part of the loss follows the pack's resistance; the loss never goes below zero
      const base = (1 - b.chargeEfficiency) * accepted, lossW = Math.max(0, base + (accepted / b.nominalVoltage) ** 2 * extraOhm);
      return { chargeW: accepted, dischargeW: 0, curtailedW: surplus - accepted, unmetW: 0, lossW, dEdtW: accepted - lossW };
    }
    return { chargeW: accepted, dischargeW: 0, curtailedW: surplus - accepted, unmetW: 0, lossW: (1 - b.chargeEfficiency) * accepted, dEdtW: b.chargeEfficiency * accepted };
  }
  if (requestW > 0) {
    const delivered = energyJ <= eMin + tol ? 0 : Math.min(requestW, b.maxDischargePower);
    if (extraOhm !== undefined) {
      const base = delivered * (1 / b.dischargeEfficiency - 1), lossW = Math.max(0, base + (delivered / b.nominalVoltage) ** 2 * extraOhm);
      return { chargeW: 0, dischargeW: delivered, curtailedW: 0, unmetW: requestW - delivered, lossW, dEdtW: -(delivered + lossW) };
    }
    return { chargeW: 0, dischargeW: delivered, curtailedW: 0, unmetW: requestW - delivered, lossW: delivered * (1 / b.dischargeEfficiency - 1), dEdtW: -delivered / b.dischargeEfficiency };
  }
  return { chargeW: 0, dischargeW: 0, curtailedW: 0, unmetW: 0, lossW: 0, dEdtW: 0 };
}
// #endregion excerpt:battery

function summariseOrbits(samples: Sample[], T: number, capacityJ: number): OrbitSummary[] {
  const out: OrbitSummary[] = [];
  for (const x of samples) {
    if (x.dt <= 0) continue;
    const idx = Math.floor((x.t + EPS_T) / T);
    const o = (out[idx] ??= { orbit: idx + 1, startS: idx * T, endS: idx * T, eclipseS: 0, generatedWh: 0, servedWh: 0, balanceWh: 0, batteryChangeWh: 0, minSoc: x.soc, endSoc: x.soc });
    o.endS = x.t + x.dt;
    if (x.shadow) o.eclipseS += x.dt;
    o.generatedWh += (x.busW * x.dt) / J_PER_WH;
    o.servedWh += (x.servedW * x.dt) / J_PER_WH;
    o.balanceWh = o.generatedWh - o.servedWh;
    o.batteryChangeWh += (x.storedW * x.dt) / J_PER_WH;
    const socEnd = (x.energyJ + x.storedW * x.dt) / capacityJ;
    o.minSoc = Math.min(o.minSoc, x.soc, socEnd);
    o.endSoc = socEnd;
  }
  return out.filter(Boolean);
}
