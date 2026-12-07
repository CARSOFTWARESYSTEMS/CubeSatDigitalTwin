import { describe, expect, test } from "vitest";
import { applyOverrides } from "./mission";
import { scenarioParameters } from "./reference";
import { simulate } from "./simulate";
import { AZUR_3G30_BOL, cellAt, cellMpp, referenceCell } from "./eps/pv";
import { resistanceFactor, T_REF_C } from "./battery-ageing";
import { networkStepper, runNetwork } from "./thermal-network";
import { BODY_NODES, DEFAULT_BODY, bodyNetwork, runBody } from "./thermal-3u";
import { COUPLED_NODES, DEFAULT_COUPLING, OPEN_LOOPS, PACK_RESISTANCE_OHM, batteryPackMassG, coupledNetwork, packExtraOhm, pvTemperatureFactor, runCoupled } from "./thermal-coupled";

const base = scenarioParameters("nominal");
const heaterOn = (p = base) => applyOverrides(p, { thermal: { heaterEnabled: true } });

describe("thermal-coupled.ts (lesson 24)", () => {
  test("the cells' temperature factor: 1 at the datasheet's reference, the single-diode model's own values, about −0.22 %/K", () => {
    expect(pvTemperatureFactor(AZUR_3G30_BOL.tRefC)).toBeCloseTo(1, 12);
    const cell = referenceCell();
    const P = (t: number) => cellMpp(cellAt(cell, AZUR_3G30_BOL.gRefWm2, t)).pW;
    for (const t of [-60, -20.5, 0, 28, 61.3, 120]) expect(Math.abs(pvTemperatureFactor(t) - P(t) / P(AZUR_3G30_BOL.tRefC))).toBeLessThan(2e-5);
    const slope = (pvTemperatureFactor(29) - pvTemperatureFactor(27)) / 2;
    expect(slope).toBeLessThan(-0.0018);
    expect(slope).toBeGreaterThan(-0.0027);
    // the datasheet's own coefficients predict the same slope to first order: dP/P = dV/V + dI/I at the maximum-power point
    // (the open-circuit voltage's coefficient stands in for the maximum-power voltage's, so only roughly)
    const ds = AZUR_3G30_BOL, approx = ds.kVVperK / ds.vmpV + ds.kIAperK / ds.impA;
    expect(Math.abs(slope - approx) / Math.abs(approx)).toBeLessThan(0.3);
  });

  test("the battery's resistance factor: 1 at 25 °C, rising as it gets colder; the pack's mass from the registry", () => {
    expect(resistanceFactor(T_REF_C)).toBeCloseTo(1, 14);
    expect(resistanceFactor(0)).toBeGreaterThan(2);
    expect(resistanceFactor(40)).toBeLessThan(1);
    expect(PACK_RESISTANCE_OHM).toBeCloseTo(0.12, 12); // 2 × (0.04 + 0.02) Ω
    expect(packExtraOhm(T_REF_C)).toBeCloseTo(0, 14);
    expect(batteryPackMassG()).toBeGreaterThan(90);
    expect(batteryPackMassG()).toBeLessThan(110);
    const m = coupledNetwork(base, DEFAULT_COUPLING);
    expect(COUPLED_NODES.reduce((s, n) => s + m.capacity[n], 0)).toBeCloseTo(base.thermal.heatCapacity, 9);
  });

  test("the stepper takes runNetwork's own steps", () => {
    const model = bodyNetwork(base, DEFAULT_BODY);
    const heat = (t: number) => Float64Array.from(model.ids, (id, j) => (id === "space" ? 0 : 2 + Math.sin(t / 300 + j)));
    const ref = runNetwork(model.net, { T0K: 280, durationS: 3000, dtS: 20, heat, recordEveryS: 3000, method: "trbdf2", breaksS: [] });
    const st = networkStepper(model.net);
    const T = Float64Array.from(model.net.nodes, (n) => n.fixedK ?? 280);
    for (let k = 0; k < 150; k++) st.step(T, k * 20, 20, heat);
    ref.samples.at(-1)!.T.forEach((x, i) => expect(Math.abs(x - T[i]!)).toBeLessThan(1e-9));
  });

  test("all loops open: the engine's run is simulate's own, bit for bit, and the network matches lesson 23's offline run", () => {
    const p = heaterOn();
    const alone = simulate(p);
    const c = runCoupled(p, { ...DEFAULT_COUPLING, ...OPEN_LOOPS, batteryMountWPerK: 1e4 }, { dtS: 10 });
    expect(c.run.samples.length).toBe(alone.samples.length);
    c.run.samples.forEach((s, i) => { expect(s.energyJ).toBe(alone.samples[i]!.energyJ); expect(s.temperatureK).toBe(alone.samples[i]!.temperatureK); expect(s.heaterOn).toBe(alone.samples[i]!.heaterOn); });
    // with the battery welded to the inside, the nine nodes are lesson 23's eight
    const off = runBody(p, DEFAULT_BODY, alone, { dtS: 10, recordEveryS: 60 });
    let d = 0;
    for (const n of BODY_NODES) off.T[n].forEach((x, i) => { d = Math.max(d, Math.abs(x - c.T[n][i]!)); });
    expect(d).toBeLessThan(0.02);
    c.T.battery.forEach((x, i) => expect(Math.abs(x - c.T.inside[i]!)).toBeLessThan(0.01));
  }, 60_000);

  test("loops closed: both ledgers close; halving the steps moves no node by more than 0.05 K without the switching heater, and with it the heater's energy and the battery's range barely move", () => {
    const nadir = applyOverrides(base, { operations: { attitude: "nadir" } });
    const a = runCoupled(nadir, DEFAULT_COUPLING, { dtS: 10 });
    expect(Math.abs(a.ledger.closureJ)).toBeLessThan(1e-9 * a.ledger.inJ);
    expect(Math.abs(a.run.ledger.electricalResidualJ)).toBeLessThan(1e-6 * a.run.ledger.busJ);
    expect(a.run.ledger.heatIdentityMaxRelError).toBeLessThan(1e-9);
    // the battery node receives exactly the engine's battery loss and the heater's served energy
    expect(Math.abs(a.ledger.batteryInJ - (a.run.ledger.batteryHeatJ + a.run.ledger.heaterJ))).toBeLessThan(1e-9 * a.ledger.batteryInJ);
    const b = runCoupled(applyOverrides(nadir, { simulation: { step: 5 } }), DEFAULT_COUPLING, { dtS: 5 });
    let d = 0;
    for (const n of COUPLED_NODES) a.T[n].forEach((x, i) => { d = Math.max(d, Math.abs(x - b.T[n][i]!)); });
    expect(d).toBeLessThan(0.05);
    // a thermostat is a switch: its switching times move with the sampling, so compare what it does, not when
    const sun = applyOverrides(base, { thermal: { heaterEnabled: true, heaterOnBelow: 5, heaterOffAbove: 8 } });
    const h1 = runCoupled(sun, DEFAULT_COUPLING, { dtS: 10 }), h2 = runCoupled(applyOverrides(sun, { simulation: { step: 5 } }), DEFAULT_COUPLING, { dtS: 5 });
    expect(h1.run.ledger.heaterJ).toBeGreaterThan(0);
    expect(Math.abs(h1.run.ledger.heaterJ - h2.run.ledger.heaterJ) / h1.run.ledger.heaterJ).toBeLessThan(0.02);
    expect(Math.abs(Math.min(...h1.T.battery) - Math.min(...h2.T.battery))).toBeLessThan(0.1);
    expect(Math.abs(Math.max(...h1.T.battery) - Math.max(...h2.T.battery))).toBeLessThan(0.1);
  }, 120_000);

  test("the loops act the right way: cells cooler than 28 °C while lit give more power, a cold battery loses more, the heater follows the battery", () => {
    const p = heaterOn(applyOverrides(base, { operations: { attitude: "nadir" } }));
    const open = runCoupled(p, { ...DEFAULT_COUPLING, ...OPEN_LOOPS });
    const cells = runCoupled(applyOverrides(p, { thermal: { heaterEnabled: false } }), { ...DEFAULT_COUPLING, ...OPEN_LOOPS, pvTemperature: true });
    const openNoHeater = runCoupled(applyOverrides(p, { thermal: { heaterEnabled: false } }), { ...DEFAULT_COUPLING, ...OPEN_LOOPS });
    // the cells' temperature weighted by what they produce: below the reference, the loop adds power
    let w = 0, wt = 0;
    openNoHeater.run.samples.forEach((s) => { const k = Math.min(cells.t.length - 1, Math.round(s.t / 60)); (["+X", "-X", "+Y", "-Y"] as const).forEach((f, j) => { const e = s.pvPerFaceW[j]! * s.dt; w += e; wt += e * cells.T[f][k]!; }); });
    const lit = wt / w - 273.15;
    expect(Math.sign(cells.run.ledger.pvJ - openNoHeater.run.ledger.pvJ)).toBe(lit < AZUR_3G30_BOL.tRefC ? 1 : -1);
    const bat = runCoupled(applyOverrides(p, { thermal: { heaterEnabled: false } }), { ...DEFAULT_COUPLING, ...OPEN_LOOPS, batteryResistance: true });
    expect(Math.max(...bat.T.battery) - 273.15).toBeLessThan(T_REF_C); // always colder than the reference here
    expect(bat.run.ledger.batteryHeatJ).toBeGreaterThan(openNoHeater.run.ledger.batteryHeatJ);
    // the extra loss is the pack's I²ΔR, so far smaller than the engine's efficiency loss itself
    expect(bat.run.ledger.batteryHeatJ / openNoHeater.run.ledger.batteryHeatJ).toBeLessThan(1.5);
    // the thermostat reads the battery node: whenever the battery is below the on threshold, the heater is on
    // (it may still not hold it there: 1 W against a colder inside through the mounting is a sizing question)
    const heat = runCoupled(p, { ...DEFAULT_COUPLING, ...OPEN_LOOPS, heaterOnBattery: true });
    expect(heat.run.metrics.heaterDuty).toBeGreaterThan(0);
    let checked = 0;
    heat.t.forEach((t, i) => {
      if (heat.T.battery[i]! - 273.15 >= p.thermal.heaterOnBelow - 0.05 || t === 0) return;
      const smp = heat.run.samples.find((x) => x.t <= t + 1e-9 && t < x.t + x.dt - 1e-9);
      if (smp) { expect(smp.heaterOn).toBe(true); checked++; }
    });
    expect(checked).toBeGreaterThan(0);
    // and it is not the whole-spacecraft node's: the duty differs from the engine's own thermostat
    expect(heat.run.metrics.heaterDuty).not.toBeCloseTo(open.run.metrics.heaterDuty, 3);
  }, 120_000);
});
