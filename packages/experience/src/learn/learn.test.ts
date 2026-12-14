// @vitest-environment jsdom
// Learning engine: curriculum registry, completion-gate rules, navigation table, progress store,
// and the reference lesson's engine helper against the independent fixtures.
import { beforeEach, describe, expect, test } from "vitest";
import solarFx from "../../../../spec/fixtures/solar.json";
import { simulate } from "@cubetwin/core";
import { ACCEPTED_LESSONS, AVAILABLE_LESSONS, CHAPTERS, LESSONS, lessonByNumber, lessonBySlug, lessonHref, moduleLabel, neighbours, nextAvailable, studyLabel } from "./curriculum";
import { LESSON_LOADERS } from "./loaders";
import { navKeyFor, SITE_LINKS } from "../design/nav";
import { CURRICULUM } from "../curriculum";
import { legacyRedirect, ROUTES, routeMeta } from "../../../../apps/web/src/seo/routes";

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
  test("stable identifiers and unique slugs; the R1 study keeps its slug under /research", () => {
    expect(new Set(LESSONS.map((l) => l.slug)).size).toBe(36);
    for (const l of LESSONS) { expect(l.id).toBe(`S${String(l.n).padStart(2, "0")}`); expect(l.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/); }
    expect(lessonBySlug("orientation-energy-autonomy")?.n).toBe(14);
    expect(lessonHref({ slug: "orientation-energy-autonomy" })).toBe("/research/orientation-energy-autonomy");
    expect(studyLabel(lessonByNumber(14)!)).toBe("Research Study 14");
    expect(moduleLabel(5)).toBe("Research Module 05");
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
  test("every available study has its own page metadata at /research/<slug>; planned studies have none", () => {
    for (const l of LESSONS) {
      const meta = routeMeta(`/research/${l.slug}`);
      if (l.status === "available") { expect(meta?.path).toBe(`/research/${l.slug}`); expect(meta?.render).toBe("client"); }
      else expect(meta, l.slug).toBeUndefined();
    }
    expect(ROUTES.filter((r) => r.path.startsWith("/research/")).length).toBe(AVAILABLE_LESSONS.length);
    expect(ROUTES.some((r) => r.path === "/tutorial" || r.path.startsWith("/lesson/"))).toBe(false);
  });
  test("legacy tutorial and lesson addresses map to their research equivalents", () => {
    expect(legacyRedirect("/tutorial")).toBe("/research");
    expect(legacyRedirect("/tutorial/")).toBe("/research");
    expect(legacyRedirect("/lesson")).toBe("/research");
    for (const l of LESSONS) expect(legacyRedirect(`/lesson/${l.slug}`)).toBe(`/research/${l.slug}`);
    expect(legacyRedirect("/lesson/a/b")).toBeNull();
    for (const r of ROUTES) expect(legacyRedirect(r.path), r.path).toBeNull();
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
  test("the navigation is Platform | Hardware | Research | Experiments | Keynote | Quantum Lab | Docs | Contact Us", () => {
    expect(SITE_LINKS.map((l) => l.label)).toEqual(["Platform", "Hardware", "Research", "Experiments", "Keynote", "Quantum Lab", "Docs", "Contact Us"]);
    const by = Object.fromEntries(SITE_LINKS.map((l) => [l.label, l.href]));
    expect(by.Research).toBe("/research");
    expect(by.Experiments).toBe("/experiment/eclipse-survival");
    expect(by.Keynote).toBe("/keynote");
    expect(by["Quantum Lab"]).toBe("/quantum");
    expect(new Set(SITE_LINKS.map((l) => l.href)).size).toBe(SITE_LINKS.length);
    // Course vocabulary is gone from the bar (the Keynote keeps its own chapters: it is a talk).
    for (const l of SITE_LINKS.filter((x) => x.key !== "keynote")) expect(`${l.label} ${l.title}`).not.toMatch(/\b(tutorial|lessons?|chapters?|curriculum)\b/i);
  });
  test("every page maps to exactly one current destination", () => {
    expect(navKeyFor("/platform/")).toBe("platform");
    expect(navKeyFor("/research")).toBe("research");
    expect(navKeyFor("/research/what-is-a-digital-twin")).toBe("research");
    expect(navKeyFor("/lesson/what-is-a-digital-twin")).toBe("research");
    expect(navKeyFor("/experiment/eclipse-survival")).toBe("experiment");
    expect(navKeyFor("/quantum")).toBe("quantum");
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
  test("cubetwin.gamyaa.in shows Gamyaa; every other host shows EV.ENGINEER by default (D25)", async () => {
    const { brandForHost, DEFAULT_BRAND } = await import("../design/brand");
    expect(DEFAULT_BRAND).toBe("evengineer");
    expect(brandForHost("cubetwin.gamyaa.in")).toBe("gamyaa");
    expect(brandForHost("CubeTwin.Gamyaa.in.")).toBe("gamyaa");
    // 127.0.0.1 is the Mac app (apps/mac); localhost the dev server and local previews.
    for (const h of ["cubetwin.ev.engineer", "CUBETWIN.EV.ENGINEER", "ev.engineer", "autonomous.ev.engineer", "gamyaa.in", "www.cubetwin.gamyaa.in", "localhost", "127.0.0.1"]) {
      expect(brandForHost(h), h).toBe("evengineer");
    }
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

describe("L10 gravity and Kepler — the lesson's claims", () => {
  test("500 km → ≈ 95 min; GEO → one sidereal day; RK4 shows fourth-order convergence on the default orbit", async () => {
    const { keplerPeriod, elementsToState, advance, apoapsisAfterBurn, apsides } = await import("../../../core/src/kepler");
    const { R_EARTH, propagateTwoBody } = await import("@cubetwin/core");
    const { SIDEREAL_DAY_S } = await import("../../../core/src/coverage");
    expect(keplerPeriod(R_EARTH + 500e3) / 60).toBeGreaterThan(94); expect(keplerPeriod(R_EARTH + 500e3) / 60).toBeLessThan(96);
    expect(Math.abs(keplerPeriod(R_EARTH + 35786e3) - SIDEREAL_DAY_S)).toBeLessThan(60);
    // default journey orbit: perigee 500 km, apogee 2500 km
    const rp = R_EARTH + 500e3, ra = R_EARTH + 2500e3;
    const el = { a: (rp + ra) / 2, e: (ra - rp) / (ra + rp), i: 0.9, raan: 0.2, argp: 0.7, nu: 0 };
    const T = keplerPeriod(el.a), s0 = elementsToState(el), truth = elementsToState(advance(el, T)).r;
    const err = (h: number) => { const r = propagateTwoBody(s0, T, h).r; return Math.hypot(r[0] - truth[0], r[1] - truth[1], r[2] - truth[2]); };
    const order = (Math.log10(err(160)) - Math.log10(err(20))) / (Math.log10(160) - Math.log10(20));
    expect(order).toBeGreaterThan(3.5); expect(order).toBeLessThan(4.5);
    expect(err(10)).toBeLessThan(1);
    const b = apoapsisAfterBurn(el, 150);
    expect(b.raM - apsides(el).raM).toBeGreaterThan(400e3);
  });
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["gravity-kepler-orbital-elements"]!()).default).toBeTypeOf("function");
  });
});

describe("L11 frames and propagation — the lesson's claims", () => {
  test("ground track steps west by ω⊕T per orbit; the engine's ECI positions are its circular orbit", async () => {
    const { simulate, scenarioParameters, julianDate, circularOrbit } = await import("@cubetwin/core");
    const { groundTrack, OMEGA_EARTH } = await import("../../../core/src/frames");
    const p = scenarioParameters("nominal");
    const run = simulate(p);
    const el = { altitudeM: p.orbit.altitude, inclinationDeg: p.orbit.inclination, raanDeg: p.orbit.raan, argumentOfLatitudeDeg: p.orbit.argumentOfLatitudeAtEpoch };
    for (const s of run.samples.filter((_, i) => i % 500 === 0)) { const r = circularOrbit(el, s.t).r; expect(Math.hypot(r[0] - s.r[0], r[1] - s.r[1], r[2] - s.r[2])).toBeLessThan(1e-3); }
    const g = groundTrack(julianDate(p.epochUtc), run.samples.map((s) => ({ t: s.t, r: s.r })));
    const asc = g.map((x, i) => ({ ...x, t: run.samples[i]!.t })).filter((x, i) => i > 0 && g[i - 1]!.latDeg < 0 && x.latDeg >= 0);
    expect(asc.length).toBeGreaterThan(10);
    const step = ((asc[1]!.lonDeg - asc[0]!.lonDeg + 540) % 360) - 180;
    expect(Math.abs(step + (OMEGA_EARTH * run.metrics.periodS * 180) / Math.PI)).toBeLessThan(0.3); // westward by ω⊕T (sampling: 10 s ≈ 0.6° of track)
  }, 60_000);
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["frames-and-propagation"]!()).default).toBeTypeOf("function");
  });
});

describe("L12 sunlight, eclipse and perturbations — the lesson's claims", () => {
  test("CT-REF-3U's β sweeps a cycle of weeks with J2 and stays nearly fixed without it over a month; SSO keeps β within a narrow band", async () => {
    const { scenarioParameters, julianDate, sunPosition, betaAngleDeg, R_EARTH } = await import("@cubetwin/core");
    const { j2SecularRates, sunSynchronousInclination } = await import("../../../core/src/perturbations");
    const p = scenarioParameters("nominal"), jd0 = julianDate(p.epochUtc), a = R_EARTH + p.orbit.altitude, D = Math.PI / 180;
    const beta = (iDeg: number, day: number, j2: boolean) => {
      const i = iDeg * D, raan = p.orbit.raan * D + (j2 ? j2SecularRates(a, 0, i).raanDot * day * 86400 : 0);
      return betaAngleDeg([Math.sin(raan) * Math.sin(i), -Math.cos(raan) * Math.sin(i), Math.cos(i)], sunPosition(jd0 + day).direction);
    };
    const rangeOf = (f: (d: number) => number, days: number) => { const v = Array.from({ length: days + 1 }, (_, d) => f(d)); return Math.max(...v) - Math.min(...v); };
    expect(rangeOf((d) => beta(p.orbit.inclination, d, true), 60)).toBeGreaterThan(60); // a full swing within two months
    expect(rangeOf((d) => beta(p.orbit.inclination, d, false), 30)).toBeLessThan(25); // only the Sun moves
    const iSso = sunSynchronousInclination(a) / D;
    expect(rangeOf((d) => beta(iSso, d, true), 365)).toBeLessThan(rangeOf((d) => beta(p.orbit.inclination, d, true), 365) / 2);
  });
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["sunlight-eclipse-perturbations"]!()).default).toBeTypeOf("function");
  });
});

describe("L13 solar radiation and PV — the lesson's claims", () => {
  test("hotter cells lose power; Isc ∝ G, Voc only logarithmic; L1's constant 28 % is close to the L2 cell at its rating", async () => {
    const { referenceCell, cellAt, cellMpp, cellCurrent, cellVoltage, EPS_L2_PARAMETERS, scenarioParameters } = await import("@cubetwin/core");
    const cell = referenceCell();
    const p = (t: number, g = 1361) => cellMpp(cellAt(cell, g, t)).pW;
    expect(p(80)).toBeLessThan(p(28) * 0.95);
    const isc = (g: number) => cellCurrent(cellAt(cell, g, 28), 0), voc = (g: number) => cellVoltage(cellAt(cell, g, 28), 0);
    expect(isc(680.5) / isc(1361)).toBeCloseTo(0.5, 2);
    expect(voc(1361) - voc(680.5)).toBeGreaterThan(0.05); expect(voc(1361) - voc(680.5)).toBeLessThan(0.3);
    const s = scenarioParameters("nominal");
    const l1 = 1361 * s.solar.cellAreaPerLongFace * s.solar.cellEfficiency, l2 = p(28) * EPS_L2_PARAMETERS.string.cellsInSeries.value;
    expect(Math.abs(l1 - l2) / l2).toBeLessThan(0.08);
  });
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["solar-radiation-photovoltaics"]!()).default).toBeTypeOf("function");
  });
});

describe("L15 MPPT and arrays — the lesson's claims", () => {
  test("direct connection wastes about half; MPPT through the converter recovers most; shading creates a second peak", async () => {
    const { referenceCell, pvString, stringMaxima, stringCurrent, averagedAtInputVoltage, REFERENCE_BUCK, batteryLoad } = await import("@cubetwin/core");
    const cell = referenceCell();
    const u = pvString(cell, Array.from({ length: 6 }, () => ({ gWm2: 1361, tC: 28 })));
    const m = stringMaxima(u)[0]!;
    const direct = 7.4 * stringCurrent(u, 7.4), out = averagedAtInputVoltage(REFERENCE_BUCK, stringCurrent(u, m.vV), m.vV, batteryLoad(7.4)).pOutW;
    expect(direct / m.pW).toBeLessThan(0.6);
    expect(out / m.pW).toBeGreaterThan(0.9);
    expect(out).toBeGreaterThan(1.5 * direct);
    expect(stringMaxima(pvString(cell, [1, 1, 1, 1, 0.5, 0.5].map((x) => ({ gWm2: 1361 * x, tC: 28 })))).length).toBe(2);
  });
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["mppt-solar-array-modelling"]!()).default).toBeTypeOf("function");
  });
});

describe("L16 battery capacity, energy and SOC — the lesson's claims", () => {
  test("“20 Wh, 80 %” leaves 13.3 Wh usable in the engine's bookkeeping; 80 % charge holds < 80 % energy", async () => {
    const { scenarioParameters, REFERENCE_CELL_ECM } = await import("@cubetwin/core");
    const { energyFraction } = await import("../../../core/src/battery-lab");
    const b = scenarioParameters("nominal").battery;
    expect((0.8 - b.socMin) * b.nominalEnergy * b.dischargeEfficiency).toBeCloseTo(13.3, 6);
    expect(energyFraction(REFERENCE_CELL_ECM, 0.8)).toBeLessThan(0.8);
  });
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["battery-capacity-energy-soc"]!()).default).toBeTypeOf("function");
  });
});

describe("L17 equivalent circuit and estimation — the lesson's claims", () => {
  test("the radio's transmit step from the engine's loads gives a ≈ 20 mV instant drop on one cell", async () => {
    const { scenarioParameters, EPS_L2_PARAMETERS, REFERENCE_CELL_ECM } = await import("@cubetwin/core");
    const L = scenarioParameters("nominal").loads, packV = EPS_L2_PARAMETERS.pack.cellsInSeries.value * EPS_L2_PARAMETERS.batteryCell.nominalVoltage.value;
    const dI = (L.radioTransmit - L.radioReceive) / packV;
    expect(dI * REFERENCE_CELL_ECM.r0Ohm * 1000).toBeGreaterThan(15); expect(dI * REFERENCE_CELL_ECM.r0Ohm * 1000).toBeLessThan(30);
  });
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["equivalent-circuit-state-estimation"]!()).default).toBeTypeOf("function");
  });
});

describe("L18 temperature, ageing and uncertainty — the lesson's claims", () => {
  test("CT-REF-3U's engine day gives sub-one daily full cycles; ageing leaves SOH below 1 but above 0.6 after 5 years at 20 °C", async () => {
    const { simulate, scenarioParameters } = await import("@cubetwin/core");
    const { sohAfter } = await import("../../../core/src/battery-ageing");
    const p = scenarioParameters("nominal"), r = simulate(p);
    let dis = 0, soc = 0, w = 0;
    for (const s of r.samples) { dis += s.dischargeW * s.dt; soc += s.soc * s.dt; w += s.dt; }
    const efc = dis / 3600 / p.battery.nominalEnergy;
    expect(efc).toBeGreaterThan(0.05); expect(efc).toBeLessThan(2);
    const soh = sohAfter(5 * 365, { tC: 20, meanSoc: soc / w, efcPerDay: efc }).soh;
    expect(soh).toBeLessThan(1); expect(soh).toBeGreaterThan(0.6);
  }, 60_000);
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["battery-temperature-ageing-uncertainty"]!()).default).toBeTypeOf("function");
  });
});

describe("L19 power chain — the lesson's claims", () => {
  test("a fifth or less of the sunlight on the cells is served to the loads; distribution adds a few percent", async () => {
    const { simulate, scenarioParameters } = await import("@cubetwin/core");
    const { distribution, loadBreakdown } = await import("../../../core/src/power-chain");
    const p = scenarioParameters("nominal"), r = simulate(p);
    const sun = r.ledger.pvJ / p.solar.cellEfficiency;
    expect(r.ledger.servedJ / sun).toBeLessThan(0.3);
    let loss = 0; for (const s of r.samples) loss += distribution(loadBreakdown(p, s), 7.4).lossW * s.dt;
    expect(loss / r.ledger.servedJ).toBeGreaterThan(0.01); expect(loss / r.ledger.servedJ).toBeLessThan(0.2);
  }, 60_000);
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["power-generation-to-distribution"]!()).default).toBeTypeOf("function");
  });
});

describe("L20 modes and budgets — the lesson's claims", () => {
  test("more payload never raises the day's minimum SOC; a heavy nadir plan enters safe mode and exits only above recovery", async () => {
    const { simulate, scenarioParameters, applyOverrides } = await import("@cubetwin/core");
    const base = scenarioParameters("nominal");
    const run = (duty: number, att: string) => simulate(applyOverrides(base, { operations: { payloadDuty: duty, attitude: att } }));
    expect(run(0.6, "sun-face").metrics.minSoc).toBeLessThanOrEqual(run(0.2, "sun-face").metrics.minSoc + 1e-12);
    const heavy = run(0.8, "nadir");
    expect(heavy.metrics.safeEntries).toBeGreaterThan(0);
    for (let i = 1; i < heavy.samples.length; i++) if (heavy.samples[i - 1]!.mode === "safe" && heavy.samples[i]!.mode !== "safe") expect(heavy.samples[i]!.soc).toBeGreaterThanOrEqual(base.operations.recoverySoc - 1e-9);
  }, 60_000);
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["loads-modes-electrical-budgets"]!()).default).toBeTypeOf("function");
  });
});

describe("L21 eclipse survival — the lesson's claims", () => {
  test("numbers in the text: a 95 min orbit with a 36 min eclipse, 50 orbits ≈ 79 h, the quiz's 6.3 % eclipse", async () => {
    const { simulate, scenarioParameters } = await import("@cubetwin/core");
    const { periodOf, survival, survivalParameters } = await import("../../../core/src/survival");
    const base = scenarioParameters("nominal");
    const T = periodOf(base);
    expect(Math.round(T / 60)).toBe(95);
    expect((50 * T) / 3600).toBeCloseTo(79, 0);
    const s = survival(simulate(survivalParameters(base, "reference", "none")));
    expect(Math.round(s.meanEclipseS / 60)).toBe(36);
    expect((2 * 0.6) / 0.95 / 20).toBeCloseTo(0.063, 3);
  }, 60_000);
  test("the default view (nadir science, no fault) goes through safe mode and recovers; half capacity doubles every eclipse's depth", async () => {
    const { simulate, scenarioParameters } = await import("@cubetwin/core");
    const { survival, survivalParameters } = await import("../../../core/src/survival");
    const base = scenarioParameters("nominal");
    expect(survival(simulate(survivalParameters(base, "nadir-science", "none"))).verdict).toBe("safe-recovers");
    const full = survival(simulate(survivalParameters(base, "reference", "none")));
    const half = survival(simulate(survivalParameters(base, "reference", "battery-capacity")));
    const a = full.eclipses.filter((e) => e.complete && !e.safe), b = half.eclipses.filter((e) => e.complete && !e.safe);
    // same loads, same eclipse: equal energy, twice the share of a half-size battery
    let compared = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (Math.abs(a[i]!.servedWh - b[i]!.servedWh) < 1e-9) { expect(b[i]!.dod / a[i]!.dod).toBeCloseTo(2, 9); compared++; }
    expect(compared).toBeGreaterThan(40);
  }, 60_000);
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["eclipse-survival-load-scheduling"]!()).default).toBeTypeOf("function");
  });
});

describe("L22 radiation and optical properties — the lesson's claims", () => {
  test("numbers in the text: the 3U body with one long face to the Sun (cells ≈ 0 °C, white −93 °C, OSR −127 °C, gold 184 °C, the extremes)", async () => {
    const { scenarioParameters } = await import("@cubetwin/core");
    const { FINISHES, balance, bodyAreas, finishById } = await import("../../../core/src/thermal-optics");
    const base = scenarioParameters("nominal");
    const dims = base.structure.dimensions as unknown as [number, number, number];
    const ar = bodyAreas(dims, "long-face");
    const t = (id: string) => { const f = finishById(id); return balance({ alpha: f.alpha, epsilon: f.epsilon, sunAreaM2: ar.sunAreaM2, radiatingAreaM2: ar.totalAreaM2, solarWm2: base.environment.solarIrradiance }).tK - 273.15; };
    expect(Math.abs(t("solar-cell"))).toBeLessThan(0.5); // shown as "0 °C"
    expect(Math.round(t("white-paint"))).toBe(-93);
    expect(Math.round(t("osr"))).toBe(-127);
    expect(Math.round(t("gold"))).toBe(184);
    const all = FINISHES.map((f) => t(f.id));
    expect(Math.min(...all)).toBe(t("osr"));
    expect(Math.max(...all)).toBe(t("gold"));
    // the cells' α and ε are the engine's own
    expect(finishById("solar-cell").alpha).toBe(base.thermal.absorptivity);
    expect(finishById("solar-cell").epsilon).toBe(base.thermal.emissivity);
  });
  test("the ideas and the quiz: 2^∓¼ (16 % and 19 %), 300 K → 252 K, 99.0 % of sunlight and 0.21 % of 300 K emission below 4 µm, the insulated white plate near −10 °C", async () => {
    const { blackbodyFraction, BAND_CUT_M } = await import("../../../core/src/thermal-optics");
    const { T_SUN } = await import("../../../core/src/solar-spectrum");
    expect(Math.round((1 - 2 ** -0.25) * 100)).toBe(16);
    expect(Math.round((2 ** 0.25 - 1) * 100)).toBe(19);
    expect(Math.round(300 * 2 ** -0.25)).toBe(252);
    expect((blackbodyFraction(BAND_CUT_M, T_SUN) * 100).toFixed(1)).toBe("99.0");
    expect((blackbodyFraction(BAND_CUT_M, 300) * 100).toFixed(2)).toBe("0.21");
    const plate = (0.18 * 1361 / (0.9 * 5.670374419e-8)) ** 0.25 - 273.15;
    expect(plate).toBeGreaterThan(-15);
    expect(plate).toBeLessThan(-5);
  });
  test("the default panel (1.6 mm aluminium, cells / white paint): G ≈ 1044 W/K, both faces ≈ 60 °C, conduction thousands of times the radiative conductance; FR-4 conducts hundreds of times worse", async () => {
    const { finishById } = await import("../../../core/src/thermal-optics");
    const { materialById, plateNetwork, radiativeConductance, steadyState } = await import("../../../core/src/thermal-network");
    const front = finishById("solar-cell"), back = finishById("white-paint");
    const pn = plateNetwork({ areaM2: 0.01, thicknessM: 0.0016, material: materialById("al6061"), front, back, sunCos: 1, solarWm2: 1361 });
    expect(Math.round(pn.G)).toBe(1044);
    const ss = steadyState(pn.net, pn.heat());
    expect(ss.T[0]! - 273.15).toBeCloseTo(60.2, 1);
    expect(ss.T[1]! - 273.15).toBeCloseTo(60.2, 1);
    const gRad = radiativeConductance(front.epsilon * 0.01, ss.T[0]!) + radiativeConductance(back.epsilon * 0.01, ss.T[1]!);
    expect(pn.G / gRad).toBeGreaterThan(1000);
    expect(materialById("al6061").conductivity / materialById("fr4").conductivity).toBeGreaterThan(300);
  });
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["radiation-conduction-optical-properties"]!()).default).toBeTypeOf("function");
  });
});

describe("L23 lumped thermal networks — the lesson's claims", () => {
  const lastOrbitSpread = async (joint: number, stack: number, dtS = 60) => {
    const { applyOverrides, orbitalPeriod, scenarioParameters, semiMajorAxis } = await import("@cubetwin/core");
    const { BODY_NODES, DEFAULT_BODY, runBody } = await import("../../../core/src/thermal-3u");
    const p = applyOverrides(scenarioParameters("nominal"), { operations: { attitude: "sun-face" } });
    const run = simulate(p);
    const body = runBody(p, { ...DEFAULT_BODY, jointWPerK: joint, stackWPerK: stack }, run, { dtS, recordEveryS: 60 });
    const P = orbitalPeriod(semiMajorAxis(p.orbit.altitude)), tEnd = body.t.at(-1)!;
    let spread = 0;
    body.t.forEach((t, i) => { if (t >= tEnd - P - 1e-6) { const v = BODY_NODES.map((n) => body.T[n][i]!); spread = Math.max(spread, Math.max(...v) - Math.min(...v)); } });
    return { spread, body, run, P, tEnd };
  };
  test("the default sun-facing network: tens of kelvin between nodes, +X the hottest face, more than half the one-node swing (\"misleads\")", async () => {
    const { spread, body, run, P, tEnd } = await lastOrbitSpread(1, 0.3, 20);
    expect(spread).toBeGreaterThan(20);
    const win = body.t.map((t, i) => [t, i] as const).filter(([t]) => t >= tEnd - P - 1e-6);
    const max = (n: "+X" | "-X" | "+Y" | "-Y" | "+Z" | "-Z") => Math.max(...win.map(([, i]) => body.T[n][i]!));
    expect((["-X", "+Y", "-Y", "+Z", "-Z"] as const).every((f) => max("+X") > max(f))).toBe(true);
    const eng = run.samples.filter((s) => s.t >= tEnd - P).map((s) => s.temperatureK);
    expect(spread / (Math.max(...eng) - Math.min(...eng))).toBeGreaterThan(0.5);
  }, 60_000);
  test("the sweep and the quiz: with the stack at 0.3 W/K, 1 → 10 W/K joints about halves the spread and it then levels off; with the stack as stiff as the joints it keeps falling", async () => {
    const s1 = (await lastOrbitSpread(1, 0.3)).spread, s10 = (await lastOrbitSpread(10, 0.3)).spread, s1000 = (await lastOrbitSpread(1000, 0.3)).spread;
    expect(s10 / s1).toBeGreaterThan(0.35);
    expect(s10 / s1).toBeLessThan(0.65);
    expect(s1000).toBeGreaterThan(10); // levels off: the inside sets it
    expect(Math.abs(s1000 - s10) / s10).toBeLessThan(0.1);
    const k10 = (await lastOrbitSpread(10, 10)).spread, k1000 = (await lastOrbitSpread(1000, 1000)).spread;
    expect(k10).toBeLessThan(s10);
    expect(k1000).toBeLessThan(0.5);
  }, 120_000);
  test("view factors in the quiz (nadir ≈ 0.86, edge-on ≈ 0.27, sphere ≈ 0.31 at 500 km) and the modes (slowest ≥ the one-node time constant)", async () => {
    const { R_EARTH, STEFAN_BOLTZMANN, scenarioParameters, semiMajorAxis, sphereViewFactorToEarth } = await import("@cubetwin/core");
    const { DEFAULT_BODY, bodyNetwork, plateViewFactorToSphere, thermalModes } = await import("../../../core/src/thermal-3u");
    const base = scenarioParameters("nominal"), r = semiMajorAxis(base.orbit.altitude);
    expect(plateViewFactorToSphere(r, 0).toFixed(2)).toBe("0.86");
    expect(plateViewFactorToSphere(r, Math.PI / 2).toFixed(2)).toBe("0.27");
    expect(sphereViewFactorToEarth(r, R_EARTH).toFixed(2)).toBe("0.31");
    const model = bodyNetwork(base, DEFAULT_BODY);
    const m = thermalModes(model, 275);
    const one = base.thermal.heatCapacity / (["+X", "-X", "+Y", "-Y", "+Z", "-Z"] as const).reduce((s, f) => s + 4 * STEFAN_BOLTZMANN * model.optics[f].epsilon * model.areaM2[f] * 275 ** 3, 0);
    expect(m.tauS[0]!).toBeGreaterThanOrEqual(one);
    expect(m.tauS.length).toBe(8);
  });
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["lumped-thermal-networks"]!()).default).toBeTypeOf("function");
  });
});

describe("L24 coupled electrical and thermal — the lesson's claims", () => {
  const day = async (attitude: "nadir" | "sun-face", loops: Partial<{ pvTemperature: boolean; heaterOnBattery: boolean; batteryResistance: boolean }>, setC = 0) => {
    const { ALL_OPEN, runJob } = await import("../lessons/l24/coupled");
    return runJob({ kind: "run", setup: { attitude, setC, heaterW: 1, mountWPerK: 0.2, loops: { ...ALL_OPEN, ...loops } } }) as import("../lessons/l24/coupled").Summary;
  };
  test("nadir (Wonder): the thermostat on the battery and the other loops cut the heater's energy and the time in safe mode; the battery runs colder, its heater short of authority", async () => {
    const open = await day("nadir", {}), all = await day("nadir", { pvTemperature: true, heaterOnBattery: true, batteryResistance: true });
    expect(all.energy.heaterJ / open.energy.heaterJ).toBeLessThan(0.8);
    expect(all.metrics.timeInSafeS).toBeLessThan(open.metrics.timeInSafeS - 3600);
    expect(open.battery.min - 273.15).toBeGreaterThan(-0.05);
    expect(all.battery.min - 273.15).toBeLessThan(0);
    // the authority: 1 W (and the battery's own loss) through 0.2 W/K holds the battery at most ~5.7 K
    // above the inside; the inside falls far enough that a 0 °C set point is out of reach at its coldest
    const authority = (1 + all.energy.batteryHeatJ / 86400) / 0.2;
    expect(authority).toBeGreaterThan(5);
    expect(authority).toBeLessThan(6.5);
    expect(all.inside.min - 273.15 + authority).toBeLessThan(0);
    for (const s of [open, all]) { expect(Math.abs(s.ledger.closureJ)).toBeLessThan(1e-9 * s.ledger.inJ); expect(Math.abs(s.ledger.batteryInJ - s.energy.batteryHeatJ - s.energy.heaterJ)).toBeLessThan(1e-6); }
  }, 60_000);
  test("sun-facing (Experiment's 'try'): the engine's one-node thermostat heats a battery that is already warm", async () => {
    const open = await day("sun-face", {}), bat = await day("sun-face", { heaterOnBattery: true });
    expect(open.energy.heaterJ).toBeGreaterThan(40e3);
    expect(bat.energy.heaterJ).toBeLessThan(0.1 * open.energy.heaterJ);
  }, 60_000);
  test("the quiz and the weak loops: cells at 10 °C give about 4 % more; the cells' and the resistance's loops change the day by a few per cent", async () => {
    const { pvTemperatureFactor } = await import("../../../core/src/thermal-coupled");
    expect(pvTemperatureFactor(10)).toBeGreaterThan(1.03);
    expect(pvTemperatureFactor(10)).toBeLessThan(1.05);
    const open = await day("nadir", {}), cells = await day("nadir", { pvTemperature: true }), res = await day("nadir", { batteryResistance: true });
    expect(Math.abs(cells.cellGain - 1)).toBeLessThan(0.06);
    expect(res.energy.batteryHeatJ).toBeGreaterThan(open.energy.batteryHeatJ);
    expect(res.energy.batteryHeatJ / open.energy.batteryHeatJ).toBeLessThan(1.3);
  }, 60_000);
  test("the Validate identity: every loop open, the engine's run is its own, bit for bit", async () => {
    const { ALL_OPEN, runJob } = await import("../lessons/l24/coupled");
    const r = runJob({ kind: "identity", setup: { attitude: "nadir", setC: 0, heaterW: 1, mountWPerK: 0.2, loops: ALL_OPEN } }) as import("../lessons/l24/coupled").IdentityResult;
    expect(r.maxEnergyDiffJ).toBe(0);
    expect(r.maxTempDiffK).toBe(0);
    expect(r.heaterMismatches).toBe(0);
    expect(r.maxNodeGapK).toBeLessThan(0.01);
  }, 60_000);
  test("the lesson module loads", async () => {
    expect((await LESSON_LOADERS["coupled-electrical-thermal"]!()).default).toBeTypeOf("function");
  });
});

describe("L25 attitude dynamics — the lesson's claims", () => {
  const A = () => import("../lessons/l25/attitude");
  const slewBase = { angleDeg: 90, axis: "x" as const, hMaxMnms: 1, tauMaxMnm: 0.2, knowledge: false, grade: "mems" as const };

  test("Wonder: the deployer's tip-off is 10.8 °/s; the textbook B-dot gain stops it inside one orbit, in about 69 min", async () => {
    const { TIPOFF_DEG, DETUMBLED_DEG, PERIOD_S, runDetumble } = await A();
    expect(Math.hypot(...TIPOFF_DEG)).toBeCloseTo(10.77, 2);
    const d = runDetumble({ gainMul: 1 });
    expect(d.detumbledS).not.toBeNull();
    expect(d.detumbledS!).toBeLessThan(PERIOD_S);
    expect(d.detumbledS! / 60).toBeGreaterThan(60);
    expect(d.detumbledS! / 60).toBeLessThan(78);
    expect(d.finalRateDeg).toBeLessThan(DETUMBLED_DEG);
    // the torquers take the spin's energy away: almost none is left
    expect(d.energyJ.at(-1)! / d.energyJ[0]!).toBeLessThan(0.01);
  }, 120_000);

  test("Derive: three times the gain detumbles sooner and works the torquers harder; a third of it is slower; the order holds", async () => {
    const { runDetumble } = await A();
    const [d1, d3, d03] = [1, 3, 0.3].map((gainMul) => runDetumble({ gainMul }));
    expect(d3!.detumbledS).not.toBeNull();
    expect(d03!.detumbledS ?? Infinity).toBeGreaterThan(d1!.detumbledS!);
    expect(d3!.detumbledS!).toBeLessThan(d1!.detumbledS!);
    expect(d3!.meanUse).toBeGreaterThan(d1!.meanUse);
  }, 180_000);

  test("Observe: about the middle axis it turns over again and again; about the long axis it cones steadily; about the greatest axis a small wobble stays, a large one tumbles; energy and |H| are kept", async () => {
    const { runFree } = await A();
    const y = runFree({ spin: "y", rateDeg: 10, wobbleDeg: 2 });
    expect(y.flips.length).toBeGreaterThanOrEqual(2);
    expect(y.theory.growth).toBeGreaterThan(0);
    const midOf = (r: typeof y) => Math.max(...r.hP.map((v) => Math.abs(v[1])));
    // (flips counts sign changes of the middle-axis component; about the long axis that is only the wobble, so the page shows flips for the middle axis alone)
    const z = runFree({ spin: "z", rateDeg: 10, wobbleDeg: 2 });
    expect(Math.max(...z.coneDeg)).toBeLessThan(10);
    expect(midOf(z)).toBeLessThan(0.2);
    expect(midOf(runFree({ spin: "x", rateDeg: 10, wobbleDeg: 2 }))).toBeLessThan(0.5);
    expect(midOf(runFree({ spin: "x", rateDeg: 10, wobbleDeg: 25 }))).toBeGreaterThanOrEqual(0.5);
    for (const r of [y, z]) { expect(r.maxEnergyRel).toBeLessThan(1e-6); expect(r.maxHRel).toBeLessThan(1e-6); expect(r.normDrift).toBeLessThan(1e-9); }
  }, 120_000);

  test("Implement and the quiz: TRIAD in sunlight to about 1.7° RMS; through the eclipse the gyro's bias decides (tactical < calibrated MEMS ≈ 0.01 °/s × the eclipse ≈ 20° < raw MEMS)", async () => {
    const { runKnow, GYRO_GRADES } = await A();
    const [mems, tac, raw] = (["mems", "tactical", "mems-raw"] as const).map((grade) => runKnow({ grade }));
    expect(mems!.rmsSunlitDeg).toBeGreaterThan(1);
    expect(mems!.rmsSunlitDeg).toBeLessThan(2.5);
    expect(mems!.maxSunlitDeg).toBeLessThan(10);
    expect(tac!.eclipseEndDeg).toBeLessThan(5);
    expect(mems!.eclipseEndDeg).toBeGreaterThan(12);
    expect(mems!.eclipseEndDeg).toBeLessThan(26);
    expect(raw!.eclipseEndDeg).toBeGreaterThan(90);
    expect(tac!.eclipseEndDeg).toBeLessThan(mems!.eclipseEndDeg);
    // the quiz's arithmetic: bias × eclipse ≈ 20°
    const est = GYRO_GRADES.mems.biasDegS * mems!.eclipseS;
    expect(est).toBeGreaterThan(15);
    expect(est).toBeLessThan(25);
  }, 120_000);

  test("Experiment: 90° about X settles within 1° in about 41 s against a 33 s bound; about the long axis it is quicker; bigger wheels help until the torque limit decides; steering by its own estimate leaves an error it cannot remove", async () => {
    const { runSlew, runTrade } = await A();
    const x = runSlew(slewBase), z = runSlew({ ...slewBase, axis: "z" });
    expect(x.settle1S).not.toBeNull();
    expect(x.settle1S!).toBeGreaterThan(35);
    expect(x.settle1S!).toBeLessThan(46);
    expect(x.fastestS).toBeGreaterThan(30);
    expect(x.fastestS).toBeLessThan(35);
    expect(x.settle1S!).toBeGreaterThan(x.fastestS);
    expect(x.peakHMnms).toBeLessThanOrEqual(1 + 1e-9);
    expect(z.settle1S!).toBeLessThan(x.settle1S!);
    const pts = runTrade(slewBase).points;
    for (let i = 1; i < pts.length; i++) expect(pts[i]!.settle1S!).toBeLessThanOrEqual(pts[i - 1]!.settle1S! + 0.5);
    for (const p of pts) expect(p.settle1S!).toBeGreaterThanOrEqual(p.fastestS);
    const gainSmall = pts[0]!.settle1S! - pts[1]!.settle1S!, gainLarge = pts[3]!.settle1S! - pts[4]!.settle1S!;
    expect(gainLarge).toBeLessThan(0.1 * gainSmall);
    const own = runSlew({ ...slewBase, knowledge: true });
    expect(own.finalErrDeg).toBeGreaterThan(0.1);
    expect(own.finalErrDeg).toBeGreaterThan(10 * x.finalErrDeg);
  }, 180_000);

  test("Validate: the heavy checks the page runs hold against their closed forms", async () => {
    const { runChecks } = await A();
    const c = runChecks();
    expect(Math.abs(c.growth.measured / c.growth.theory - 1)).toBeLessThan(0.01);
    expect(Math.abs(c.nutation.measured / c.nutation.theory - 1)).toBeLessThan(0.01);
    expect(Math.abs(c.libration.measuredS / c.libration.theoryS - 1)).toBeLessThan(0.01);
    expect(c.halving.ratio).toBeGreaterThan(12);
    expect(c.halving.ratio).toBeLessThan(20);
    expect(c.wheels.hRel).toBeLessThan(1e-6);
    expect(c.triadDeg).toBeLessThan(1e-9);
    // the field at the pole against 2B₀ and at the equator against B₀
    expect(Math.abs(c.dipole.pole - 1)).toBeLessThan(1e-9);
    expect(Math.abs(c.dipole.equator - 1)).toBeLessThan(1e-9);
    expect(c.dipole.divergenceRel).toBeLessThan(1e-6);
    expect(c.free.energyRel).toBeLessThan(1e-6);
  }, 180_000);
});
