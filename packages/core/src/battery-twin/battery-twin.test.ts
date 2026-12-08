// Battery Digital Twin B1: quantities, contract, single-pack operation, parameter traceability.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { REFERENCE_CELL_ECM, runPack, initialBms, ocvIntegral } from "../eps/battery-ecm";
import { EPS_L2_PARAMETERS } from "../eps/parameters";
import { hardwareById } from "../hardware";
import { referenceMission } from "../reference";
import { availability, CIRCUIT_BMS_MODEL, MISSION_ENERGY_MODEL, pybammModel } from "./contract";
import { BALANCING_OHM, configWarnings, DEFAULT_CONFIG, packFor, runIdOf, runMissionEnergy, runPackTwin, validateConfig, type PackTwinConfig } from "./pack-twin";
import { chargeSocFromEnergySoc, deliverableEnergyWh, energySocFromChargeSoc, missionNominalEnergyWh, nameplateEnergyWh, openCircuitEnergyWh, packChargeSoc, usableMissionEnergyWh } from "./quantities";

const fixed = () => 0; // deterministic runtime for comparisons
const cfg = (over: Partial<PackTwinConfig>): PackTwinConfig => ({ ...DEFAULT_CONFIG, ...over });

describe("canonical battery quantities (BP-02, BP-03)", () => {
  it("explain 20, 20.16 and 20.84 Wh as three different quantities", () => {
    expect(missionNominalEnergyWh()).toBe(20);
    expect(nameplateEnergyWh()).toBeCloseTo(2 * 3.6 * 2.8, 12);
    expect(openCircuitEnergyWh()).toBeCloseTo(2 * 2.8 * ocvIntegral(REFERENCE_CELL_ECM.ocv, 1), 12);
    expect(openCircuitEnergyWh()).toBeCloseTo(20.844, 3);
    expect(usableMissionEnergyWh()).toBeCloseTo(18, 12);
  });
  it("deliverable energy is below the open-circuit energy and falls with rate", () => {
    const slow = deliverableEnergyWh(0.28, 3.0), fast = deliverableEnergyWh(2.8, 3.0);
    expect(slow).toBeLessThan(openCircuitEnergyWh());
    expect(fast).toBeLessThan(slow);
    expect(fast).toBeGreaterThan(0);
  });
  it("converts between charge-based and energy-based SOC and back", () => {
    for (const s of [0, 0.1, 0.5, 0.9, 1]) expect(chargeSocFromEnergySoc(energySocFromChargeSoc(s))).toBeCloseTo(s, 9);
    expect(packChargeSoc([0.8, 0.75])).toBe(0.75);
  });
});

describe("battery subsystem contract", () => {
  it("reports quantities a model does not provide as unavailable", () => {
    const l1 = availability(MISSION_ENERGY_MODEL), l2 = availability(CIRCUIT_BMS_MODEL), spm = availability(pybammModel("spm", "Chen2020"));
    expect([l1.packVoltage, l1.packCurrent, l1.temperature]).toEqual([false, false, false]);
    expect([l2.packVoltage, l2.cellVoltage, l2.bmsState, l2.temperature]).toEqual([true, true, true, false]);
    expect([spm.electrodeConcentration, spm.electrolyteConcentration, spm.packVoltage]).toEqual([true, false, false]);
  });
  it("keeps the model classes distinct and states their relation to the hardware", () => {
    const classes = new Set([CIRCUIT_BMS_MODEL.class, MISSION_ENERGY_MODEL.class, pybammModel("dfn", "Chen2020").class]);
    expect(classes.size).toBe(3);
    expect(pybammModel("dfn", "Chen2020").parameterSet.relationToHardware).toMatch(/None established/);
    for (const m of [CIRCUIT_BMS_MODEL, MISSION_ENERGY_MODEL, pybammModel("ecm", "ECM_Example")]) expect(m.limitations.length).toBeGreaterThan(0);
  });
});

describe("single-pack operation (circuit and BMS model)", () => {
  it("is the existing pack model, called unchanged (bit-identical samples)", () => {
    const c = cfg({ steps: [{ kind: "discharge", currentA: 1.4, durationS: 600 }] });
    const twin = runPackTwin(c, fixed);
    const { params } = packFor(c);
    const direct = runPack(params, c.initialSoc.map((soc) => ({ soc, v1V: 0 })), { durationS: 600, dtS: c.dtS, request: () => ({ kind: "current", iA: 1.4 }), temperatureC: () => c.temperatureC, bms: initialBms() });
    expect(twin.samples.map((s) => [s.tS, s.iA, s.packV, ...s.soc])).toEqual(direct.samples.map((s) => [s.tS, s.iA, s.packV, ...s.soc]));
  });

  it("follows the sign convention: discharge positive, charge negative", () => {
    const dis = runPackTwin(cfg({ steps: [{ kind: "discharge", currentA: 1, durationS: 300 }] }), fixed);
    const chg = runPackTwin(cfg({ initialSoc: [0.5, 0.5], steps: [{ kind: "charge", currentA: 1, durationS: 300 }] }), fixed);
    const d = dis.samples.at(-1)!, c = chg.samples.at(-1)!;
    expect(d.iA).toBeGreaterThan(0); expect(d.packPowerW).toBeGreaterThan(0); expect(d.soc[0]).toBeLessThan(0.9);
    expect(c.iA).toBeLessThan(0); expect(c.packPowerW).toBeLessThan(0); expect(c.soc[0]).toBeGreaterThan(0.5);
  });

  it("closes the energy ledger and conserves charge", () => {
    const r = runPackTwin(cfg({ cells: "identical", initialSoc: [0.8, 0.8], steps: [{ kind: "profile", segments: [{ currentA: 2, durationS: 600 }, { currentA: -1, durationS: 300 }, { currentA: 0, durationS: 300 }] }] }), fixed);
    expect(Math.abs(r.ledgerResidualJ)).toBeLessThan(1e-9 * Math.abs(r.ledger.chemicalJ) + 1e-9);
    const q = REFERENCE_CELL_ECM.capacityAh * 3600;
    for (let k = 0; k < 2; k++) expect(0.8 - r.samples.at(-1)!.soc[k]!).toBeCloseTo(r.ledger.chargeC[k]! / q, 12);
  });

  it("runs the BMS: over-current latches, under-voltage stops the discharge, CC/CV terminates", () => {
    const oc = runPackTwin(cfg({ steps: [{ kind: "discharge", currentA: 5, durationS: 60 }] }), fixed);
    expect(oc.events.map((e) => e.kind)).toContain("overCurrentDischarge");
    expect(oc.samples.at(-1)!.iA).toBe(0);
    const uv = runPackTwin(cfg({ initialSoc: [0.08, 0.08], steps: [{ kind: "discharge", currentA: 2.8, durationS: 1800 }] }), fixed);
    expect(uv.events.map((e) => e.kind)).toContain("underVoltage");
    const cv = runPackTwin(cfg({ initialSoc: [0.6, 0.6], steps: [{ kind: "charge-cccv", durationS: 3 * 3600 }] }), fixed);
    expect(cv.events.map((e) => e.kind)).toContain("charge-terminated");
  });

  it("is reproducible: the same configuration gives the same run and identifier", () => {
    const a = runPackTwin(DEFAULT_CONFIG, fixed), b = runPackTwin(DEFAULT_CONFIG, fixed);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(runIdOf(DEFAULT_CONFIG)).not.toBe(runIdOf(cfg({ temperatureC: 21 })));
    expect(a.record.provenance).toBe("SIMULATED");
  });

  it("rejects invalid configurations with reasons and produces no telemetry", () => {
    expect(validateConfig(cfg({ steps: [{ kind: "rest", durationS: 7 }] }))).toEqual(["Step durations must be positive multiples of the 5 s solver step."]);
    expect(validateConfig(cfg({ initialSoc: [1.2, 0.5] })).length).toBe(1);
    const bad = runPackTwin(cfg({ steps: [] }), fixed);
    expect(bad.record.status).toBe("invalid");
    expect(bad.samples).toEqual([]);
    expect(configWarnings(cfg({ steps: [{ kind: "discharge", currentA: 5, durationS: 60 }] }))[0]).toMatch(/over-current/);
  });
});

describe("mission energy model through the contract (backward-compatible adapter)", () => {
  it("matches the L1 closed form for a constant discharge", () => {
    const m = referenceMission();
    const r = runMissionEnergy([{ powerW: 5, durationS: 3600 }]);
    const e0 = m.initial.soc * m.battery.nominalEnergy;
    expect(r.samples.at(-1)!.storedWh).toBeCloseTo(e0 - 5 / m.battery.dischargeEfficiency, 9);
  });
});

describe("parameter traceability and discrepancies", () => {
  const reg = JSON.parse(readFileSync(fileURLToPath(new URL("../../../../spec/parameters/battery-discrepancies.json", import.meta.url)), "utf8"));
  const entry = (id: string) => reg.entries.find((e: { id: string }) => e.id === id);
  it("BP-01: both balancing values are recorded where they live, and none is called authoritative", () => {
    expect(entry("BP-01").authoritative).toBeNull();
    expect(BALANCING_OHM.model).toBe(EPS_L2_PARAMETERS.pack.balancingResistance.value);
    expect(entry("BP-01").values.map((v: { value: number }) => v.value).sort()).toEqual([BALANCING_OHM.hardwareRecord, BALANCING_OHM.model].sort());
    for (const id of ["battery:R2", "battery:R3"]) expect(hardwareById(id)!.value).toBe(`${BALANCING_OHM.hardwareRecord} Ω`);
    expect(DEFAULT_CONFIG.balancingOhm).toBe(BALANCING_OHM.model); // legacy behaviour preserved
  });
  it("BP-02: the recorded energies are the computed ones", () => {
    const v = entry("BP-02").values.map((x: { value: number }) => x.value);
    expect(v[0]).toBe(missionNominalEnergyWh());
    expect(v[1]).toBeCloseTo(nameplateEnergyWh(), 9);
    expect(v[2]).toBeCloseTo(openCircuitEnergyWh(), 3);
  });
});
