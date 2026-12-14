// Every number in the film comes from here: runs of CubeTwin's own engine (packages/core) with the reference mission's
// parameters. The recurring story is one change to those parameters, an extra load, followed through the same model
// that shows the normal orbit. Nothing is typed by hand except the changes themselves, which are listed in STORY.
import { applyOverrides, scenarioParameters, simulate, type Coupling, type MissionOverrides, type MissionParameters, type SimulationResult } from "@cubetwin/core";
import { ocvAt, REFERENCE_CELL_ECM } from "../../../core/src/eps/battery-ecm";
import { xoshiro128ss } from "../../../core/src/prng";
import type { Hypothesis, Option, Story, Trace } from "../../../three/src/concept/story";

/** The choices made for the story. Everything that follows from them is computed. */
export const STORY = {
  /** Orbit of the reference mission that becomes x = 0: the battery's cycle is steady by then. */
  orbit: 4,
  extraW: 3, onset: 1, now: 3.4, act: 4, span: 8.6, dx: 1 / 120,
  /** Noise and spacing of the received values, which are simulated telemetry. */
  noise: 0.005, every: 0.05, seed: 11,
  sun: 0.85, soh: 0.75, bias: -0.05, heater: { heaterEnabled: true, heaterOnBelow: 8, heaterOffAbove: 12 },
  coldAbsorptivity: 0.62, panelFactor: 0.4, restOrbits: 3,
  payloads: [1.5, 3, 4.5, 6],
  /** The contact shown as the first one, in orbits, and the sensor noise of its three values: V, °C, degrees. */
  hello: 4.92, cells: 2, helloNoise: [0.012, 0.25, 0.5],
} as const;

/**
 * Carries a run on from its time t0 with changed parameters: the energy, the temperature and the pass schedule continue
 * where the first run stood. With no change it reproduces that run (data.test.ts).
 */
export function carryOn(run: SimulationResult, t0: number, orbits: number, change: MissionOverrides = {}, coupling?: Coupling): SimulationResult {
  const p = run.params, T = run.metrics.periodS, s = [...run.samples].reverse().find((x) => x.t <= t0 + 1e-6)!, every = 86400 / Math.max(1, p.operations.passesPerDay);
  const capacity = s.energyJ / s.soc, soc = Math.min(p.battery.socMax, Math.max(p.battery.socMin, s.soc + (s.storedW * (t0 - s.t)) / capacity));
  const start = applyOverrides(p, {
    orbit: { argumentOfLatitudeAtEpoch: (p.orbit.argumentOfLatitudeAtEpoch + (360 * t0) / T) % 360 },
    operations: { firstPassOffset: (((p.operations.firstPassOffset - t0) % every) + every) % every, payloadPhase: (((p.operations.payloadPhase - t0 / T) % 1) + 1) % 1 },
    initial: { soc }, thermal: { initialTemperature: s.temperatureK - 273.15 }, simulation: { duration: orbits * T },
  });
  return simulate(applyOverrides(start, change), coupling);
}

/** Even samples of a run from its start; `x0`: the orbit of the story at which it starts. */
export function trace(run: SimulationResult, x0: number, orbits: number, t0 = 0): Trace {
  const T = run.metrics.periodS, dx = STORY.dx, n = Math.floor(orbits / dx + 1e-6) + 1, out: Trace = { x0, dx, soc: [], tempC: [], pvW: [], loadW: [], shadow: [], payload: [], contact: [], safe: [], heater: [] };
  const a = run.samples; let i = 0;
  const r = (v: number, d = 1e4) => Math.round(v * d) / d;
  for (let k = 0; k < n; k++) {
    const t = t0 + k * dx * T; while (i < a.length - 2 && a[i + 1]!.t <= t) i++;
    const s = a[i]!, capacity = s.energyJ / s.soc;
    out.soc.push(r(s.soc + (s.storedW * Math.min(t - s.t, s.dt)) / capacity, 1e5)); out.tempC.push(r(s.temperatureK - 273.15)); out.pvW.push(r(s.pvW)); out.loadW.push(r(s.servedW));
    out.shadow.push(+s.shadow); out.payload.push(+s.payloadActive); out.contact.push(+s.contact); out.safe.push(+(s.mode === "safe")); out.heater.push(+s.heaterOn);
  }
  return out;
}
/** One trace after another, joined at `x`. */
function join(a: Trace, b: Trace, x: number): Trace {
  const n = Math.round((x - a.x0) / a.dx), out = { x0: a.x0, dx: a.dx } as Trace;
  for (const k of ["soc", "tempC", "pvW", "loadW", "shadow", "payload", "contact", "safe", "heater"] as const) out[k] = [...a[k].slice(0, n), ...b[k]];
  return out;
}

export function computeStory(nominal: SimulationResult): Story {
  const S = STORY, p: MissionParameters = scenarioParameters("nominal"), T = nominal.metrics.periodS, t0 = S.orbit * T, on = (S.orbit + S.onset) * T;
  const expected = trace(nominal, 0, S.span, t0), after = (change: MissionOverrides, orbits = S.span - S.onset, coupling?: Coupling) => carryOn(nominal, on, orbits, change, coupling);
  const full = (run: SimulationResult) => join(expected, trace(run, S.onset, Math.floor((run.params.simulation.duration / T) * 120 - 0.5) / 120), S.onset);
  const load: MissionOverrides = { loads: { epsOverhead: p.loads.epsOverhead + S.extraW } };
  const drainRun = after(load), drain = full(drainRun);

  // What the ground would receive: the drain run with sensor noise, up to the moment of decision. The search for the cause uses those up to `now`.
  const rnd = xoshiro128ss(S.seed), gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()), received: Story["received"] = [];
  const at = (tr: Trace, x: number) => { const i = Math.min(tr.soc.length - 1, Math.round((x - tr.x0) / tr.dx)); return tr.soc[i]!; };
  for (let x = 0; x <= S.act + 1e-9; x += S.every) received.push({ x: +x.toFixed(4), soc: at(drain, x) + S.noise * gauss() });

  const orbits = S.now - S.onset + 0.2, biased: Trace = { ...expected, soc: expected.soc.map((v, i) => v + (expected.x0 + i * expected.dx >= S.onset ? S.bias : 0)) };
  const rms = (tr: Trace) => { const q = received.filter((r) => r.x > S.onset && r.x <= S.now + 1e-6); return Math.sqrt(q.reduce((a, r) => a + (at(tr, r.x) - r.soc) ** 2, 0) / q.length); };
  const candidates: [Hypothesis["id"], Trace][] = [
    ["sun", full(after({ environment: { solarIrradiance: p.environment.solarIrradiance * S.sun } }, orbits))], ["age", full(after({ initial: { soh: S.soh } }, orbits))],
    ["cold", full(after({ thermal: { ...S.heater } }, orbits))], ["sensor", biased], ["load", full(after(load, orbits))],
  ];
  const hypotheses = candidates.map(([id, tr]) => ({ id, trace: tr, rms: rms(tr) }));

  // The options, each a run from the moment of decision. Safe mode is the engine's own: it is entered at once and held.
  const from = (S.act - S.onset) * T, rest = S.span - S.act, off: MissionOverrides = { loads: { epsOverhead: p.loads.epsOverhead } };
  const go = (change: MissionOverrides, n = rest) => carryOn(drainRun, from, n, change);
  const quiet = go({ ...off, operations: { payloadDuty: 0 } }, S.restOrbits + 0.01), again = carryOn(quiet, S.restOrbits * T, rest - S.restOrbits, { operations: { payloadDuty: p.operations.payloadDuty } });
  const steady = (n: number) => Math.floor(n * 120 - 0.5) / 120;
  const options: Option[] = ([["nothing", trace(go({}), S.act, steady(rest))], ["reduce", join(trace(quiet, S.act, S.restOrbits), trace(again, S.act + S.restOrbits, steady(rest - S.restOrbits)), S.act + S.restOrbits)], ["safe", trace(go({ operations: { safeEntrySoc: 0.98, recoverySoc: 0.999 } }), S.act, steady(rest))]] as const)
    .map(([id, tr]) => ({ id, trace: tr, minSoc: Math.min(...tr.soc) }));

  // Rehearsal: a colder spacecraft whose heater works, and a sunlit panel that gives only part of its power.
  const cold = full(after({ thermal: { absorptivity: S.coldAbsorptivity, heaterEnabled: true } }, 4)), weak = [S.panelFactor, 1, 1, 1, 1, 1];
  const panel = full(after({}, 4, { pvFactor: () => weak }));

  // The first contact: the battery at rest (open-circuit voltage of two cells), the body's temperature and the angle between the Sun and the panel that faces it best.
  const first = [...nominal.samples].reverse().find((x) => x.t <= t0 + S.hello * T)!, noise = xoshiro128ss(S.seed + 1), bell = () => Math.sqrt(-2 * Math.log(1 - noise())) * Math.cos(2 * Math.PI * noise());
  const hello = ([["Battery voltage", "V", 2, S.cells * ocvAt(REFERENCE_CELL_ECM.ocv, first.soc)], ["Temperature", "°C", 1, first.temperatureK - 273.15], ["Sun angle", "°", 1, Math.min(...first.faceIncidenceDeg)]] as const)
    .map(([name, unit, digits, v], i) => ({ name, unit, digits, predicted: v, received: i === 2 ? Math.abs(v + S.helloNoise[i]! * bell()) : v + S.helloNoise[i]! * bell() }));

  const trade = S.payloads.map((w) => { const r = simulate(applyOverrides(p, { loads: { payload: w } })); return { payloadW: w, balanceWh: r.metrics.meanOrbitBalanceWh, minSoc: Math.min(...r.orbits.slice(2).map((o) => o.minSoc)), meanLoadW: r.metrics.meanServedW }; });
  return {
    hello, periodS: T, startS: t0, reserve: p.operations.reserveSoc, safeSoc: p.operations.safeEntrySoc, extraW: S.extraW, onset: S.onset, expected, drain, received, now: S.now, hypotheses, act: S.act, options,
    rehearsal: { cold, panel, panelFactor: S.panelFactor }, trade,
    limits: { sunMin: ((1 - nominal.metrics.eclipseFraction) * T) / 60, eclipseMin: (nominal.metrics.eclipseFraction * T) / 60, passMin: p.operations.passDuration / 60, passesPerDay: p.operations.passesPerDay, massKg: p.structure.mass },
  };
}
