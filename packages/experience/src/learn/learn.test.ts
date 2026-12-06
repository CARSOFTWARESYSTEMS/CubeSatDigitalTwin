// @vitest-environment jsdom
// Learning engine: curriculum registry, completion-gate rules, navigation table, progress store,
// and the reference lesson's engine helper against the independent fixtures.
import { beforeEach, describe, expect, test } from "vitest";
import solarFx from "../../../../spec/fixtures/solar.json";
import { simulate } from "@cubetwin/core";
import { ACCEPTED_LESSONS, AVAILABLE_LESSONS, CHAPTERS, LESSONS, lessonBySlug, neighbours, nextAvailable } from "./curriculum";
import { LESSON_LOADERS } from "./loaders";
import { navKeyFor, SITE_LINKS } from "../design/nav";
import { CURRICULUM } from "../curriculum";
import { ROUTES, routeMeta } from "../../../../apps/web/src/seo/routes";

// The master brief's curriculum, verbatim (chapter names and lesson titles must not change).
const BRIEF: [string, string[]][] = [
  ["Digital Twin Science", ["What is a Digital Twin?", "Digital model vs simulator vs emulator vs AI vs Digital Twin", "Physics-based, model-based, data-driven and hybrid twins"]],
  ["Spacecraft Systems Engineering", ["What is a satellite? Types, missions and architectures", "Interactive CubeSat anatomy and subsystem interfaces", "Mission requirements, system budgets and the engineering life cycle"]],
  ["Building a Physical CubeSat", ["Structure, electrical hardware, components and bill of materials", "Embedded firmware, sensors, drivers and interfaces", "Flight software, ground software and integrated verification"]],
  ["Orbital Mechanics", ["Gravity, Keplerian motion and orbital elements", "Coordinate systems, reference frames and numerical propagation", "Sunlight, eclipse geometry and perturbations"]],
  ["Solar Energy Engineering", ["Solar radiation and photovoltaic physics", "Why does spacecraft orientation determine energy autonomy?", "MPPT, conversion efficiency and solar array modelling"]],
  ["Battery Engineering", ["Electrochemistry, capacity, energy and state of charge", "Equivalent-circuit models, voltage response and state estimation", "Temperature, ageing, state of health and uncertainty"]],
  ["Electrical Power System", ["Generation, conversion, storage and distribution", "Mission loads, operating modes and electrical budgets", "Eclipse survival, load scheduling and fault propagation"]],
  ["Thermal Engineering", ["Radiation, conduction, absorptivity and emissivity", "Lumped thermal models and multi-node networks", "Coupled electrical and thermal behaviour"]],
  ["Attitude, Avionics and Communications", ["Attitude dynamics, quaternions, sensors and actuators", "Onboard computer, scheduling and mission state machines", "Communication links, antennas and ground-station visibility"]],
  ["Data-driven Digital Twin", ["Telemetry acquisition, timestamps, data quality and provenance", "Sensor noise, filtering, state estimation and parameter identification", "Model calibration, synchronization and residual analysis"]],
  ["Spacecraft Health and Intelligence", ["Failure modes and subsystem fault propagation", "Fault detection, isolation and recovery", "Physics-constrained AI, prognostics and uncertainty-aware prediction"]],
  ["Scientific Verification and Research", ["Numerical verification, sensitivity and uncertainty analysis", "Software-, processor- and hardware-in-the-loop and experimental validation", "Reproducible research and independent Digital Twin development"]],
];

describe("curriculum registry", () => {
  test("12 chapters and 36 lessons, titles and order exactly as in the brief", () => {
    expect(CHAPTERS.map((c) => c.title)).toEqual(BRIEF.map((b) => b[0]));
    expect(CHAPTERS.map((c) => c.lessons.map((l) => l.title))).toEqual(BRIEF.map((b) => b[1]));
    expect(LESSONS.map((l) => l.n)).toEqual(Array.from({ length: 36 }, (_, i) => i + 1));
    expect(CURRICULUM.flatMap((c) => c.lessons).map((l) => l.title)).toEqual(BRIEF.flatMap((b) => b[1]));
  });
  test("stable identifiers and unique slugs; the R1 lesson keeps its URL", () => {
    expect(new Set(LESSONS.map((l) => l.slug)).size).toBe(36);
    for (const l of LESSONS) { expect(l.id).toBe(`L${String(l.n).padStart(2, "0")}`); expect(l.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/); }
    expect(lessonBySlug("orientation-energy-autonomy")?.n).toBe(14);
  });
  test("prerequisites point to earlier lessons", () => {
    for (const l of LESSONS) for (const p of l.prerequisites) expect(p).toBeLessThan(l.n);
  });
  test("completion gate: available ⇔ accepted, and every available lesson has a module", () => {
    for (const l of LESSONS) {
      expect(l.status === "available", l.id).toBe(ACCEPTED_LESSONS.has(l.n));
      if (l.status === "available") expect(LESSON_LOADERS[l.slug], `${l.id} has no module`).toBeTypeOf("function");
    }
    // A module may exist before acceptance (in development), never the other way round.
    for (const slug of Object.keys(LESSON_LOADERS)) expect(lessonBySlug(slug), slug).not.toBeNull();
  });
  test("every available lesson has its own page metadata; planned lessons have none", () => {
    for (const l of LESSONS) {
      const meta = routeMeta(`/lesson/${l.slug}`);
      if (l.status === "available") { expect(meta?.path).toBe(`/lesson/${l.slug}`); expect(meta?.render).toBe("client"); }
      else expect(meta, l.slug).toBeUndefined();
    }
    expect(ROUTES.filter((r) => r.path.startsWith("/lesson/")).length).toBe(AVAILABLE_LESSONS.length);
  });
  test("neighbours and next available lesson", () => {
    expect(neighbours(1).prev).toBeNull();
    expect(neighbours(36).next).toBeNull();
    expect(neighbours(14).prev?.n).toBe(13);
    expect(neighbours(14).next?.n).toBe(15);
    const n = nextAvailable(0);
    expect(n?.status).toBe("available");
  });
});

describe("shared navigation table", () => {
  test("the four reported destinations exist with the expected URLs", () => {
    const by = Object.fromEntries(SITE_LINKS.map((l) => [l.label, l.href]));
    expect(by.Keynote).toBe("/keynote");
    expect(by.Lesson).toBe("/lesson/orientation-energy-autonomy");
    expect(by.Experiment).toBe("/experiment/eclipse-survival");
    expect(by.Tutorial).toBe("/tutorial");
    expect(new Set(SITE_LINKS.map((l) => l.href)).size).toBe(SITE_LINKS.length);
  });
  test("every page maps to exactly one current destination", () => {
    expect(navKeyFor("/platform/")).toBe("platform");
    expect(navKeyFor("/lesson/what-is-a-digital-twin")).toBe("lesson");
    expect(navKeyFor("/experiment/eclipse-survival")).toBe("experiment");
    expect(navKeyFor("/docs/battery")).toBe("docs");
    expect(navKeyFor("/about")).toBe("docs");
    expect(navKeyFor("/")).toBeNull();
  });
});

describe("progress store", () => {
  beforeEach(() => window.localStorage.clear());
  test("visit, stages only move forward, answers, explicit completion, reopen, reset", async () => {
    const { progress } = await import("./progress");
    const read = () => JSON.parse(window.localStorage.getItem("cubetwin.learning.v1")!);
    progress.visit("orientation-energy-autonomy");
    expect(read().last).toBe("orientation-energy-autonomy");
    expect(read().lessons["orientation-energy-autonomy"].completedAt).toBeUndefined(); // opening never completes
    progress.reachStage("orientation-energy-autonomy", "derive");
    progress.reachStage("orientation-energy-autonomy", "observe");
    expect(read().lessons["orientation-energy-autonomy"].stage).toBe("derive");
    expect(read().lessons["orientation-energy-autonomy"].seen).toEqual(["derive", "observe"]);
    progress.answer("orientation-energy-autonomy", "cos60", 1);
    expect(read().lessons["orientation-energy-autonomy"].answers.cos60).toBe(1);
    progress.complete("orientation-energy-autonomy");
    const done = read().lessons["orientation-energy-autonomy"].completedAt;
    expect(typeof done).toBe("string");
    progress.complete("orientation-energy-autonomy");
    expect(read().lessons["orientation-energy-autonomy"].completedAt).toBe(done); // completion time is kept
    progress.reopen("orientation-energy-autonomy");
    expect(read().lessons["orientation-energy-autonomy"].completedAt).toBeUndefined();
    progress.reset();
    expect(read()).toEqual({ v: 1, lessons: {} });
  });
  test("a corrupted entry is ignored, not thrown", async () => {
    window.localStorage.setItem("cubetwin.learning.v1", "{not json");
    const { progress } = await import("./progress");
    expect(() => progress.visit("orientation-energy-autonomy")).not.toThrow();
  });
});

describe("reference lesson (L14) engine helper", () => {
  test("one-orbit runs reproduce the independent orbit-average fixtures", async () => {
    const { oneOrbit, orbitAverageBus } = await import("../lessons/L14OrientationEnergy");
    const fx = (solarFx.cases as unknown as { inputs: Record<string, unknown>; expected: Record<string, number>; tolerance: { rel: number } }[]).filter((c) => "attitude" in c.inputs);
    expect(fx.length).toBe(12);
    for (const c of fx) {
      const r = simulate(oneOrbit(c.inputs.attitude as never, c.inputs.betaDeg as number));
      expect(Math.abs(orbitAverageBus(r) - c.expected.orbitAverageBusW!)).toBeLessThanOrEqual(c.tolerance.rel * c.expected.orbitAverageBusW!);
    }
  });
});

describe("L01 What is a Digital Twin? — the model-versus-shadow experiment", () => {
  test("with the default mismatch the Kalman shadow beats the open-loop model and stays consistent", async () => {
    const { kalmanSoc, stateAt, syntheticSoc } = await import("@cubetwin/core");
    const { _l01 } = await import("../lessons/L01WhatIsADigitalTwin");
    const asset = simulate(_l01.assetParams(0.8, 0.7));
    const model = simulate(_l01.modelParams());
    const meas = syntheticSoc(asset, { periodS: 120, sigma: 0.02, seed: 2026 });
    expect(meas.every((m) => m.origin === "SYNTHETIC")).toBe(true);
    const kf = kalmanSoc(model, meas, { x0: model.params.initial.soc, p0: 0.15 ** 2, q: 1e-7, r: 0.02 });
    let seM = 0, seS = 0, inside = 0;
    for (const p of kf) { const truth = stateAt(asset, p.t).soc; seM += (stateAt(model, p.t).soc - truth) ** 2; seS += (p.estimate - truth) ** 2; if (Math.abs(p.estimate - truth) <= 2 * p.sigma) inside++; }
    const rmsM = Math.sqrt(seM / kf.length), rmsS = Math.sqrt(seS / kf.length);
    expect(rmsS).toBeLessThan(rmsM / 5);
    expect(inside / kf.length).toBeGreaterThanOrEqual(0.9);
    // Reproducible: the same seed gives the same readings.
    expect(syntheticSoc(asset, { periodS: 120, sigma: 0.02, seed: 2026 })[17]!.value).toBe(meas[17]!.value);
  });
});

describe("L02 tools compared — the surrogate experiment", () => {
  test("a surrogate trained on engine data interpolates well and extrapolates badly", async () => {
    const { _l02 } = await import("../lessons/L02ToolsCompared");
    const { oneOrbit, orbitAverageBus } = await import("../lessons/shared");
    const curve = _l02.BETAS.map((b) => ({ x: b, y: orbitAverageBus(simulate(oneOrbit("nadir", b))) }));
    const m = _l02.trainSurrogate(curve, 40, 2, 0)!;
    expect(m.rmsIn).toBeLessThan(0.3); // nadir power has a cusp at β = 0 that a quadratic smooths over
    expect(m.rmsOut).toBeGreaterThan(5 * m.rmsIn);
    const m6 = _l02.trainSurrogate(curve, 40, 6, 0)!;
    expect(m6.rmsIn).toBeLessThan(m.rmsIn); // a better fit inside the data…
    expect(m6.rmsOut).toBeGreaterThan(10 * m.rmsOut); // …and a far worse one outside: overfitting
    const all = _l02.trainSurrogate(curve, 80, 2, 0)!;
    expect(Number.isNaN(all.rmsOut)).toBe(true); // nothing outside the training data
    expect(_l02.trainSurrogate(curve, 10, 6, 0)).toBeNull(); // 5 points, 7 coefficients: refused
  });
  test("every question's best tool has the capability the question needs", async () => {
    const { _l02 } = await import("../lessons/L02ToolsCompared");
    const has = (tool: string, cap: string) => _l02.CAPS.find((c) => c.key === cap)!.has.includes(tool as never);
    const need = ["geom", "time", "fsw", "data", "asset", "time"];
    _l02.QUESTIONS.forEach((q, i) => expect(has(q.best, need[i]!), q.q).toBe(true));
  });
});

describe("L03 modelling approaches — four forecasts of one battery", () => {
  test("model-based identification recovers the hidden health and beats uncalibrated physics", async () => {
    const { runsSync, study } = await import("../lessons/L03ModellingApproaches");
    for (const [soh, soc0] of [[0.8, 0.7], [0.6, 0.7], [0.9, 0.6], [0.7, 0.6]] as const) {
      const S = study(runsSync(soh, soc0, false));
      expect(Math.abs(S.identified.soh - soh)).toBeLessThan(0.03);
      expect(Math.abs(S.identified.soc0 - soc0)).toBeLessThan(0.02);
      expect(S.err.model, `soh ${soh}`).toBeLessThan(S.err.physics / 3);
      expect(S.err.hybrid, `soh ${soh}`).toBeLessThan(S.err.physics);
    }
  });
  test("after an operations change the data-driven forecast is worse than the calibrated physics", async () => {
    const { runsSync, study } = await import("../lessons/L03ModellingApproaches");
    const r = runsSync(0.8, 0.7, true);
    const S = study(r);
    expect(S.err.data).toBeGreaterThan(2 * S.err.model);
    // the linear identification is exact because the observed window reaches no battery limit
    expect(r.truthA.metrics.curtailedWh + r.truthA.metrics.unmetWh).toBe(0);
    expect(r.truthA.events.some((e) => e.kind === "safe-entry")).toBe(false);
  });
  test("a mode change inside the observed window breaks the linear identification, and the lesson detects it", async () => {
    const { runsSync, study } = await import("../lessons/L03ModellingApproaches");
    const r = runsSync(0.6, 0.5, false);
    expect(r.truthA.events.some((e) => e.kind === "safe-entry")).toBe(true); // the Validate stage flags this case
    expect(Math.abs(study(r).identified.soh - 0.6)).toBeGreaterThan(0.1);
  });
});

describe("L04 what is a satellite — orbit regimes", () => {
  test("GEO altitude from the sidereal day; LEO closed forms agree with the engine run", async () => {
    const { _l04, regimeFacts } = await import("../lessons/L04WhatIsASatellite");
    expect(Math.abs(_l04.GEO_ALT / 1e3 - 35786)).toBeLessThan(1);
    const { oneOrbit } = await import("../lessons/shared");
    const run = simulate(oneOrbit("sun-face", 0));
    const f = regimeFacts(500e3, 0, 10);
    expect(Math.abs(f.T - run.params.simulation.duration)).toBeLessThan(1e-6);
    expect(Math.abs(f.eclipseMin * 60 - run.orbits[0]!.eclipseS)).toBeLessThan(0.01); // located eclipse vs closed form (cylindrical)
    expect(f.inLeoEngineRange).toBe(true);
    expect(regimeFacts(_l04.GEO_ALT).inLeoEngineRange).toBe(false);
  });
});

describe("L05 anatomy and interfaces — dependency analysis from the registry", () => {
  test("every registry interface maps onto two subsystems of the N² chart", async () => {
    const { LINKS } = await import("../lessons/interfaces");
    const { HARDWARE } = await import("@cubetwin/core");
    expect(LINKS.length).toBe(HARDWARE.interfaces.length);
  });
  test("redundant sources, supplies and commands propagate as stated", async () => {
    const { LINKS, propagate, NOT_PROPAGATED } = await import("../lessons/interfaces");
    expect(propagate(new Set(["IF-PWR-005"])).get("eps")?.effect).not.toBe("lost"); // panels still feed the bus
    const allSources = LINKS.filter((l) => l.to === "eps" && l.kind === "PWR" && l.from !== "eps").map((l) => l.id);
    expect(allSources.length).toBe(5);
    const dark = propagate(new Set(allSources));
    for (const n of ["eps", "obc", "radio", "antenna", "payload", "adcs", "heater"] as const) expect(dark.get(n)?.effect, n).toBe("lost");
    const noObc = propagate(new Set(["IF-PWR-006"]));
    expect(noObc.get("obc")?.effect).toBe("lost");
    expect(noObc.get("radio")?.effect).toBe("lost"); // needs the OBC's data to downlink
    expect(noObc.get("adcs")?.effect).toBe("degraded"); // keeps running, loses commanding
    expect(noObc.get("antenna")?.effect).toBe("lost"); // its RF feed comes from the (lost) radio
    expect(NOT_PROPAGATED["IF-PWR-012"]).toMatch(/one-time/); // burn wire
  });
});

describe("L06 requirements and budgets", () => {
  test("mass rows add to the registry roll-up; requirements follow the engine", async () => {
    const { MASS_ROWS, budgets, planParams } = await import("../lessons/L06RequirementsBudgets");
    const { HARDWARE } = await import("@cubetwin/core");
    const root = HARDWARE.records.find((r) => r.level === 0)!;
    expect(Math.abs(MASS_ROWS.reduce((a, r) => a + r.g, 0) - root.mass!.valueG)).toBeLessThan(0.5);
    const plan = { attitude: "nadir" as const, duty: 0.3, passes: 4, payloadKbps: 4, hkBps: 200, downKbps: 9.6, eff: 0.7, growth: 0.2 };
    const run = simulate(planParams(plan));
    const b = budgets(plan, run);
    expect(b.reqs.find((r) => r.id === "REQ-PWR-01")!.pass).toBe(run.metrics.meanOrbitBalanceWh >= 0);
    expect(run.metrics.meanOrbitBalanceWh).toBeLessThan(0); // nadir + 30 % payload is energy-negative
    expect(b.reqs.find((r) => r.id === "REQ-MAS-01")!.pass).toBe(true);
    const sun = simulate(planParams({ ...plan, attitude: "sun-face" }));
    expect(budgets({ ...plan, attitude: "sun-face" }, sun).reqs.find((r) => r.id === "REQ-PWR-01")!.pass).toBe(true);
  });
});

describe("L07 structure and BOM", () => {
  test("BOM export holds every part; HW-A is within the CDS mass and CoM limits", async () => {
    const { bomRows, bomCsv } = await import("../lessons/L07StructureBom");
    const { massProperties, HARDWARE } = await import("@cubetwin/core");
    const parts = HARDWARE.records.filter((r) => r.level === 3 && r.mass).length;
    const csv = bomCsv(bomRows(null)).trim().split("\n");
    expect(csv.length - 1).toBe(parts);
    expect(csv[0]).toMatch(/^id,name,kind,assembly/);
    const mp = massProperties();
    expect(mp.massKg).toBeLessThan(mp.cds.massLimitKg3U);
    expect(Math.abs(mp.comMm[2])).toBeLessThan(mp.cds.comLimitZMm);
    const filtered = bomRows("eps");
    expect(filtered.length).toBeGreaterThan(50);
    expect(filtered.every((r) => r.assembly === "eps")).toBe(true);
  });
});

describe("L08 firmware and sensors — the measurement chain", () => {
  test("the knowledge check's claims hold for the stated chain, and the I²C frame carries the ADC code", async () => {
    const { measureTemperature, ntcResistance, aliasFrequency, i2cTransactionTime } = await import("../../../core/src/sensors");
    const { i2cFrames } = await import("../lessons/l08/SignalChain");
    const { simulate, scenarioParameters } = await import("@cubetwin/core");
    const P = { r25Ohm: 10000, betaK: 3435, rFixedOhm: 10000, vRefV: 3.3, adcBits: 12 };
    // NTC: 0 °C → 40 °C, resistance falls
    expect(ntcResistance(313.15, P)).toBeLessThan(ntcResistance(273.15, P));
    // 12 → 8 bits: about 16 × coarser near 25 °C (4095 / 255 ≈ 16.06, slope varies inside one code)
    const ratio = measureTemperature(298.15, { ...P, adcBits: 8 }).lsbK / measureTemperature(298.15, P).lsbK;
    expect(ratio).toBeGreaterThan(14); expect(ratio).toBeLessThan(18);
    // error within one code everywhere in −40…85 °C (the Validate stage's first check)
    for (let t = -40; t <= 85; t++) { const m = measureTemperature(t + 273.15, P); expect(Math.abs(m.errorK)).toBeLessThanOrEqual(m.lsbK + 1e-12); }
    // aliasing with the engine's own orbital period, sampled hourly; fast sampling meets Nyquist
    const day = simulate(scenarioParameters("nominal"));
    const f = 1 / day.metrics.periodS;
    expect(1 / 3600).toBeLessThan(2 * f);
    expect(1 / aliasFrequency(f, 1 / 3600)).toBeGreaterThan(day.metrics.periodS);
    expect(1 / 600).toBeGreaterThan(2 * f);
    // I²C: five 9-bit bytes; the data bytes decode to the ADC code; the timing formula uses the same count
    const code = measureTemperature(291.15, P).code;
    const frames = i2cFrames(code);
    expect(frames.length).toBe(5);
    expect(frames.every((fr) => fr.bits.length === 9)).toBe(true);
    const data = frames.slice(3).flatMap((fr) => fr.bits.slice(0, 8)).reduce((acc, b) => (acc << 1) | b.v, 0);
    expect(data).toBe(code);
    expect(i2cTransactionTime(frames.length, 1e5)).toBeCloseTo((5 * 9 + 3) / 1e5, 15);
    expect(frames[2]!.bits[7]!.v).toBe(1); // read bit after the repeated start
    expect(frames[0]!.bits[7]!.v).toBe(0); // write bit first
  }, 60_000);
  test("the lesson module loads", async () => {
    const mod = await LESSON_LOADERS["firmware-sensors-interfaces"]!();
    expect(mod.default).toBeTypeOf("function");
  });
});

describe("host co-brand", () => {
  test("cubetwin.gamyaa.in shows Gamyaa, cubetwin.ev.engineer shows EV.ENGINEER, every other host CubeTwin", async () => {
    const { brandForHost } = await import("../design/brand");
    expect(brandForHost("cubetwin.gamyaa.in")).toBe("gamyaa");
    expect(brandForHost("CubeTwin.Gamyaa.in.")).toBe("gamyaa");
    expect(brandForHost("cubetwin.ev.engineer")).toBe("evengineer");
    expect(brandForHost("CUBETWIN.EV.ENGINEER")).toBe("evengineer");
    for (const h of ["ev.engineer", "autonomous.ev.engineer", "gamyaa.in", "www.cubetwin.gamyaa.in", "localhost", "127.0.0.1"]) expect(brandForHost(h), h).toBe("cubetwin");
  });
});

describe("L09 flight and ground software — command path and twin check", () => {
  test("the campaign passes; the sequence-skipping mutant is caught by exactly the replay and gap tests", async () => {
    const { runCommandTests, handleTelecommand, decodeHeader } = await import("../../../core/src/flightsw");
    expect(runCommandTests().every((r) => r.pass)).toBe(true);
    const mutant = (b: ArrayLike<number>, s: Parameters<typeof handleTelecommand>[1]) => handleTelecommand(b, { ...s, expectedSequence: decodeHeader(b).sequenceCount });
    const failed = runCommandTests(mutant).filter((r) => !r.pass).map((r) => r.id);
    expect(failed).toEqual(["TC-04", "TC-05"]);
  });
  test("the twin check separates safe and unsafe payload duties with the engine", async () => {
    const { simulate, scenarioParameters, applyOverrides } = await import("@cubetwin/core");
    const base = scenarioParameters("nominal");
    const run = (duty: number, attitude: string) => simulate(applyOverrides(base, { operations: { payloadDuty: duty, attitude } }));
    const go = (r: ReturnType<typeof simulate>) => r.metrics.minSoc >= base.operations.reserveSoc && r.metrics.safeEntries === 0;
    expect(go(run(0, "sun-face"))).toBe(true);
    expect(go(run(0.8, "nadir"))).toBe(false);
    // more payload never raises the minimum SOC (same attitude)
    expect(run(0.6, "nadir").metrics.minSoc).toBeLessThanOrEqual(run(0.2, "nadir").metrics.minSoc + 1e-12);
  }, 60_000);
  test("the lesson module loads", async () => {
    const mod = await LESSON_LOADERS["flight-ground-software-verification"]!();
    expect(mod.default).toBeTypeOf("function");
  });
});
