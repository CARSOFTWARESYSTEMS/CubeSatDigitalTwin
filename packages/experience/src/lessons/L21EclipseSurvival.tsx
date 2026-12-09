"use client";
// Study 21 · Electrical Power System · "Eclipse survival, load scheduling and fault propagation"
//
// Will CT-REF-3U survive its next eclipse, and the next fifty? The engine flies 50 orbits (L1 mission
// run, its own mode logic: payload deferral below the reserve, safe mode with hysteresis) for an
// operating plan and a fault expressed as parameters the L1 model already has (survival.ts). The
// study reads each eclipse's depth of discharge, the orbit balance, the safe-mode survival bound
// derived from the parameters alone, the fault's propagation from device to mission, and a matrix of
// every fault against every plan. The EPS L2 load switch (eps/load-switch.ts, unchanged) shows the
// barrier a switch puts between a short and the bus.
import { useEffect, useMemo, useRef, useState } from "react";
import { LOAD_SWITCHES, batteryCapacity, runLoadSwitch, scenarioParameters, type SimulationResult } from "@cubetwin/core";
import { HardwareStage } from "@cubetwin/three";
import { FAULTS, PLANS, VERDICT_LABEL, faultById, periodOf, planById, propagation, safeEclipseDod, safeModeLoadW, survival, survivalBound, survivalParameters, verdictOf, type FaultId, type PlanId } from "../../../core/src/survival";
import excerpts from "../generated/excerpts.json";
import { runSimulation } from "../useSimulation";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout } from "../learn/kit";
import { ClockTimeline, eclipseBands, useClockTime, useInView, usePlaybackClock, type Clock } from "../learn/lab";
import { ATTITUDE_LABEL } from "./shared";
import type { LessonModuleProps } from "../learn/loaders";
import SurvivalRibbon, { VERDICT_COLOR } from "./l21/SurvivalRibbon";
import PropagationChain from "./l21/PropagationChain";
import FaultMatrix, { type MatrixCell } from "./l21/FaultMatrix";

const BASE = scenarioParameters("nominal");
const T = periodOf(BASE);
const END = 50 * T;
const WH = 3600;
const SPEEDS = [600, 1500, 3000, 6000] as const;
const fmtT = (t: number) => `orbit ${(t / T + 1).toFixed(1)} · T+${(t / 3600).toFixed(1)} h`;
const SHORT: Record<FaultId, string> = {
  none: "No fault", "array-string": "Array string open", "battery-capacity": "Half capacity", "heater-stuck": "Heater stuck on",
  "payload-stuck": "Payload stuck on", "transmitter-stuck": "Transmitter stuck", "adcs-nadir": "ADCS stuck nadir",
};
const FAULT_COLOR: Record<FaultId, string> = { none: "#c9cdd4", "array-string": "#ff8a3d", "battery-capacity": "#7cc8ff", "heater-stuck": "#ff5468", "payload-stuck": "#d28eff", "transmitter-stuck": "#ffd166", "adcs-nadir": "#45e0a8" };
const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)} %`;

function Ribbon({ run, ghost, clock, bound }: { run: SimulationResult; ghost: SimulationResult | null; clock: Clock; bound: number }) {
  const t = useClockTime(clock);
  const sv = useMemo(() => survival(run), [run]);
  return <SurvivalRibbon run={run} ghost={ghost} eclipses={sv.eclipses} t={t} bound={bound} verdict={sv.verdict} firstSafeS={sv.firstSafeS} firstUnmetS={sv.firstUnmetS} worstDod={sv.worstDod} />;
}

/** LSW3 with the payload on, then a short at 5 ms (EPS L2 model, unchanged). */
function payloadShort() {
  const P = LOAD_SWITCHES.LSW3, shortAt = 0.005, rail = 5;
  const r = runLoadSwitch(P, { durationS: 0.03, dtS: 1e-4, command: () => true, loadOhm: (t) => (t < shortAt ? rail / 0.3 : 0.05), railV: () => rail });
  const trip = r.events.find((e) => e.kind === "trip-latched");
  return { P, shortAt, r, trip, maxAfter: Math.max(...r.samples.filter((s) => s.tS > shortAt + 1e-4).map((s) => s.iA)) };
}

export default function L21EclipseSurvival({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [plan, setPlan] = useState<PlanId>("nadir-science");
  const [fault, setFault] = useState<FaultId>("none");
  const params = useMemo(() => survivalParameters(BASE, plan, fault), [plan, fault]);
  const ghostParams = useMemo(() => survivalParameters(BASE, plan, "none"), [plan]);
  const [run, setRun] = useState<SimulationResult | null>(null);
  const [ghost, setGhost] = useState<SimulationResult | null>(null);
  useEffect(() => { let a = true; runSimulation(params).then((r) => { if (a) setRun(r); }); return () => { a = false; }; }, [params]);
  useEffect(() => { let a = true; runSimulation(ghostParams).then((r) => { if (a) setGhost(r); }); return () => { a = false; }; }, [ghostParams]);
  const sv = useMemo(() => (run ? survival(run) : null), [run]);
  const gv = useMemo(() => (ghost ? survival(ghost) : null), [ghost]);
  const bound = run && sv ? survivalBound(run.params, sv.meanEclipseS) : NaN;
  const steps = useMemo(() => (sv && gv ? propagation(faultById(fault), sv, gv) : []), [sv, gv, fault]);
  const pb = usePlaybackClock(END, { initial: 0, speed: 3000, autoplay: !reduced });
  const f = faultById(fault), pl = planById(plan);
  const capWh = run ? batteryCapacity(run.params).effectiveJ / WH : NaN;

  /* every fault against every plan: 21 runs of 50 orbits (metrics only) */
  const [cells, setCells] = useState<(MatrixCell & { endSoc: number[] })[]>([]);
  const started = !!run;
  useEffect(() => {
    if (!started) return;
    let a = true;
    (async () => {
      for (const p of PLANS) for (const x of FAULTS) {
        const r = await runSimulation(survivalParameters(BASE, p.id, x.id), 40);
        if (!a) return;
        setCells((c) => [...c, { plan: p.id, fault: x.id, verdict: verdictOf(r.metrics), minSoc: r.metrics.minSoc, safeEntries: r.metrics.safeEntries, unmetWh: r.metrics.unmetWh, endSoc: r.orbits.map((o) => o.endSoc) }]);
      }
    })();
    return () => { a = false; };
  }, [started]);

  /* the load-shedding ladder for this plan and fault, over one eclipse */
  const ladder = useMemo(() => {
    if (!run || !sv) return [];
    const p = run.params, L = p.loads, tE = sv.meanEclipseS, eta = p.battery.dischargeEfficiency, cap = batteryCapacity(p).effectiveJ;
    const heater = p.thermal.heaterEnabled ? p.thermal.heaterPower : 0;
    const base = L.obc + L.epsOverhead + L.radioReceive + heater;
    const rows = [
      { k: "Everything on: payload and a pass in eclipse", w: base + L.adcsPointing + L.payload + L.radioTransmit },
      { k: "Payload deferred", w: base + L.adcsPointing + L.radioTransmit },
      { k: "No pass in eclipse", w: base + L.adcsPointing },
      { k: "Safe mode: safe attitude control, beacon only", w: safeModeLoadW(p) },
    ];
    return rows.map((r) => ({ ...r, dod: (r.w * tE) / (eta * cap) }));
  }, [run, sv]);

  /* derive: measured eclipse power and the ratchet */
  const derived = useMemo(() => {
    if (!run || !sv) return null;
    const p = run.params;
    const nom = sv.eclipses.filter((e) => e.complete && !e.safe);
    const pEcl = nom.length ? nom.reduce((a, e) => a + e.servedWh, 0) / nom.reduce((a, e) => a + (e.endS - e.startS) / 3600, 0) : NaN;
    const dodPred = (pEcl * sv.meanEclipseS) / (p.battery.dischargeEfficiency * batteryCapacity(p).effectiveJ);
    const dodEngine = nom.length ? nom.reduce((a, e) => a + e.dod, 0) / nom.length : NaN;
    const before = sv.firstSafeS === null ? [] : run.orbits.filter((o) => o.endS <= sv.firstSafeS! + 1e-6);
    const loss = before.length ? -before.reduce((a, o) => a + o.batteryChangeWh, 0) / before.length : NaN;
    const nPred = loss > 0 ? ((p.initial.soc - p.operations.safeEntrySoc) * batteryCapacity(p).effectiveJ) / WH / loss : NaN;
    return { pEcl, dodPred, dodEngine, loss, nPred, nEngine: sv.firstSafeS === null ? null : sv.firstSafeS / T, dodSafe: safeEclipseDod(p, sv.meanEclipseS), pSafe: safeModeLoadW(p) };
  }, [run, sv]);

  const lsw = useMemo(payloadShort, []);

  const checks = useMemo(() => {
    if (!run || !sv) return [];
    const p = run.params, op = p.operations, cap = batteryCapacity(p).effectiveJ / WH;
    const full = sv.eclipses.filter((e) => e.complete);
    let resB = 0, resBus = 0;
    for (const e of full) { resB = Math.max(resB, Math.abs(e.storedWh + e.dischargeWh / p.battery.dischargeEfficiency)); resBus = Math.max(resBus, Math.abs(e.servedWh - e.busWh - e.dischargeWh)); }
    const durs = full.map((e) => e.endS - e.startS), spread = durs.length ? Math.max(...durs) - Math.min(...durs) : NaN;
    const exits = run.events.filter((e) => e.kind === "safe-exit").map((e) => {
      const s = run.samples.find((x) => x.t >= e.t - 1e-6) ?? run.samples.at(-1)!;
      const dwell = [...run.events].reverse().find((d) => d.kind === "recovery-dwell-start" && d.t <= e.t);
      return { soc: s.soc, dwell: dwell ? e.t - dwell.t : 0 };
    });
    let unmetAboveFloor = 0;
    for (const s of run.samples) if (s.unmetW > 1e-9 && s.soc > p.battery.socMin + 1e-6) unmetAboveFloor++;
    const tripDelay = lsw.trip ? lsw.trip.tS - lsw.shortAt : NaN;
    const boundCheck = sv.verdict === "brownout"
      ? { pass: sv.batteryWhPerSafeOrbit < 0, detail: `brownout: an orbit spent wholly in safe mode still loses ${(-sv.batteryWhPerSafeOrbit).toFixed(3)} Wh, so no threshold can save it (the bound assumes a positive safe-mode orbit)` }
      : sv.safeEntries === 0
        ? { pass: sv.minSoc >= op.safeEntrySoc - 1e-9, detail: `no safe entry: lowest SOC ${pct(sv.minSoc)} stays above the ${pct(op.safeEntrySoc, 0)} threshold` }
        : { pass: sv.minSoc >= bound - 1e-9, detail: `lowest SOC ${pct(sv.minSoc, 2)} ≥ bound ${pct(bound, 2)} = ${pct(op.safeEntrySoc, 0)} − one safe-mode eclipse (${derived ? derived.pSafe.toFixed(2) : "?"} W × ${(sv.meanEclipseS / 60).toFixed(1)} min)` };
    return [
      { name: "Every eclipse closes against the engine", pass: resB < 1e-9 * cap && resBus < 1e-9 * cap, detail: `${full.length} complete eclipses: battery −discharge/η_d residual ${resB.toExponential(1)} Wh, bus (served = bus + discharge) residual ${resBus.toExponential(1)} Wh` },
      { name: "Fifty equal eclipses (β fixed)", pass: full.length >= 49 && spread < 1, detail: `${full.length} complete, ${(sv.meanEclipseS / 60).toFixed(2)} min each, spread ${spread.toFixed(2)} s` },
      { name: "The safe-mode survival bound holds", ...boundCheck },
      { name: "Safe mode is left only above recovery, after the dwell", pass: exits.every((x) => x.soc >= op.recoverySoc - 1e-9 && x.dwell >= op.recoveryDwell - 1), detail: exits.length ? `${exits.length} exit(s), lowest at ${pct(Math.min(...exits.map((x) => x.soc)))}, dwell ≥ ${(Math.min(...exits.map((x) => x.dwell)) / 60).toFixed(1)} min (recovery ${pct(op.recoverySoc, 0)}, ${op.recoveryDwell / 60} min)` : `no exit in this run (${sv.safeEntries} entries)` },
      { name: "Loads go unpowered only at the battery floor", pass: unmetAboveFloor === 0, detail: sv.unmetWh > 1e-9 ? `${sv.unmetWh.toFixed(2)} Wh unmet, every sample at the ${pct(p.battery.socMin, 0)} floor` : "no unmet energy in this run" },
      { name: "LSW3 contains a payload short (EPS L2)", pass: lsw.maxAfter <= lsw.P.limitA + 1e-9 && Math.abs(tripDelay - lsw.P.faultDelayS) < 2e-4, detail: `current held at ${lsw.maxAfter.toFixed(2)} A (limit ${lsw.P.limitA} A), latched off ${(tripDelay * 1000).toFixed(1)} ms after the short (fault timer ${lsw.P.faultDelayS * 1000} ms)` },
    ];
  }, [run, sv, bound, derived, lsw]);

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const focusPart = f.part || "eps";
  const chips = (
    <div className="l21-chips" role="radiogroup" aria-label="Fault">
      {FAULTS.map((x) => <button data-analytics-id="l21eclipse-survival-button-1" data-analytics-event="feature_use" key={x.id} type="button" role="radio" aria-checked={fault === x.id} className="l21-chip" onClick={() => setFault(x.id)}>{SHORT[x.id]}</button>)}
    </div>
  );
  const planSeg = (
    <div className="ct-seg l21-plan" role="radiogroup" aria-label="Operating plan">
      {PLANS.map((x) => <button data-analytics-id="l21eclipse-survival-button-2" data-analytics-event="feature_use" key={x.id} type="button" role="radio" aria-checked={plan === x.id} onClick={() => setPlan(x.id)}>{x.label}</button>)}
    </div>
  );
  const planCells = cells.filter((c) => c.plan === plan);

  const questions: Question[] = useMemo(() => [
    { id: "dod", prompt: "A 36-minute eclipse with a 2 W load on a 20 Wh pack (discharge efficiency 0.95). What depth of discharge?", options: ["About 3 %", "About 6 %", "About 12 %", "About 50 %"], answer: 1,
      explain: <>2 W × 0.6 h / 0.95 = 1.26 Wh, and 1.26 / 20 = 6.3 %. The same formula, with the engine&apos;s numbers, is in Derive.</> },
    { id: "below", prompt: "Safe mode works, yet the SOC still falls below the safe-entry threshold. Why?", options: ["A bug", "Safe mode starts at the threshold, but the rest of that eclipse must still be bridged by the battery", "The threshold moves", "Safe mode adds load"], answer: 1,
      explain: <>At worst a whole eclipse is still ahead: the bound is the threshold minus one safe-mode eclipse{Number.isFinite(bound) ? ` (here ${pct(bound)})` : ""}. That is why thresholds are set with an eclipse of margin above the floor.</> },
    { id: "contain", prompt: "Which fault can CT-REF-3U's safe mode not contain in this model?", options: ["Payload stuck on", "A transmitter stuck on with its load switch failed closed", "Half battery capacity", "An open array string"], answer: 1,
      explain: <>Safe mode sheds loads through the load switches. With LSW4 failed closed the transmitter&apos;s power cannot be shed, the safe-mode orbit loses energy, and the battery runs to its floor.</> },
    { id: "half", prompt: "With half the battery capacity and the same loads, what doubles?", options: ["The energy used per orbit", "The depth of discharge of every eclipse", "The eclipse length", "The array power"], answer: 1,
      explain: <>The energy each eclipse takes is unchanged; it is now twice the share of a smaller battery. The thresholds, in percent, are reached sooner.</> },
  ], [bound]);

  return (
    <LessonShell
      info={info}
      duration="50–60 min"
      summary="Every 95 minutes the Sun goes out for 36, and the battery carries the spacecraft. One eclipse is a question about the battery; fifty are a question about the energy budget, and about what happens when something breaks. The engine flies fifty orbits with its own mode logic for the plan and the fault you choose."
      objectives={[
        "Compute an eclipse's depth of discharge from the load, the eclipse length and the battery, and check it against the engine.",
        "Explain why a positive orbit balance makes fifty eclipses safe and a negative one ratchets the battery down to safe mode.",
        "Rank loads for shedding and derive the lowest SOC safe mode can protect (the survival bound).",
        "Follow a fault from the device through generation, loads, battery and modes to the mission, and name the barrier that stops it.",
        "Compare faults across operating plans with full 50-orbit engine runs.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="fault location" className="l01-hero-fs">
            {webgl && heroVisible ? <HardwareStage label={f.id === "none" ? "CT-REF-3U's power system." : `Where the fault sits: ${f.label}.`} className="ct-stage-fill" look="cinematic" focus={focusPart} selectedPart={focusPart} explode={0.45} reducedMotion={reduced} autoRotate={!reduced} insets={{ top: 0, bottom: 0 }} /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Battery /> Will it survive the next fifty?</p>
          {chips}
          {sv ? (
            <div className="l10-hero-readouts">
              <div><span>Verdict</span><b data-metric="l21-hero-verdict" data-value={sv.verdict} style={{ color: VERDICT_COLOR[sv.verdict] }}>{sv.verdict === "survives" ? "Yes" : sv.verdict === "brownout" ? "No" : "In safe mode"}</b></div>
              <div><span>Worst eclipse</span><b>{pct(sv.worstDod, 0)} DoD</b></div>
              <div><span>Lowest SOC</span><b>{pct(sv.minSoc, 0)}</b></div>
            </div>
          ) : <p className="ct-small" role="status">The engine is flying fifty orbits…</p>}
          <p className="l01-def">{pl.label}: {pl.note} 50 orbits, full engine run with the mode rules.</p>
        </div>
      }
      visual={(active) => {
        if (active === "wonder" || active === "research") return (
          <div className="l01-visual"><FullscreenFrame label="fault location" className="l01-fs">
            {webgl ? <HardwareStage label={`Where the fault sits: ${f.label}.`} className="ct-stage-fill" focus={focusPart} selectedPart={focusPart} explode={0.5} xray reducedMotion={reduced} insets={{ top: 0, bottom: 40 }} /> : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the survival ribbon carries the study.</p></div>}
            <div className="l05-hud"><b>{f.label}</b><span>{f.id === "none" ? "the plan as flown" : `${f.layer} · ${f.part}`}</span></div>
          </FullscreenFrame></div>
        );
        return (
          <div className="l01-visual"><FullscreenFrame label="fifty orbits" className="l01-fs">
            <div className="l13-wrap">{run ? <Ribbon run={run} ghost={ghost} clock={pb.clock} bound={bound} /> : <p className="ct-small" role="status">The engine is flying fifty orbits…</p>}</div>
            <div className="l10-dock"><ClockTimeline pb={pb} bands={eclipseBands(run)} reducedMotion={reduced} step={600} speeds={SPEEDS} format={fmtT} label="Mission time" /></div>
          </FullscreenFrame></div>
        );
      }}
      models={["eps.balance-modes.l1", "battery.energy.l1", "environment.eclipse.cylindrical.l1", "runtime.hybrid.l1"]}
      references={["NASA SE Handbook"]}
      extraReferences={[
        { key: "wertz", citation: "J. R. Wertz, D. F. Everett and J. J. Puschell (eds.), Space Mission Engineering: The New SMAD, Microcosm Press, 2011.", supports: "Eclipse energy, depth of discharge, load shedding and safe modes in power subsystem design.", status: "Not yet verified" },
        { key: "ecss", citation: "ECSS-E-ST-20C Rev. 2, Space engineering: Electrical and electronic, ESA-ESTEC, 2022.", supports: "Power budgets with eclipse, battery depth of discharge and protection of the power bus from load faults.", status: "Not yet verified" },
        { key: "lsw", citation: "CT-REF-3U EPS L2 parameters (eps/parameters.ts): load-switch limits, fault timer and latch-off.", supports: "LSW3 limit 0.8 A, 8 ms fault timer, latch-off on the payload channel (assumptions of the reference design).", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="The battery's bridge." lead="Every orbit the Sun goes out for about 36 minutes, and the battery carries everything. Mission operations ask two questions: will it survive the next eclipse, and the next fifty? And what if something breaks?">
        <p className="ct-body">Choose a fault in the fault panel beside the satellite. The engine flies fifty orbits, about 79 hours, with the real mode rules: below {pct(BASE.operations.reserveSoc, 0)} the payload waits; below {pct(BASE.operations.safeEntrySoc, 0)} safe mode sheds everything it can and turns to the Sun; above {pct(BASE.operations.recoverySoc, 0)}, after {BASE.operations.recoveryDwell / 60} minutes, it resumes.</p>
      </Stage>

      <Stage id="observe" title="Fly fifty orbits." lead="Pick a plan and a fault. The ribbon is the whole run: state of charge against the thresholds, the same plan without the fault in grey, the modes, and one bar per eclipse.">
        {planSeg}
        <p className="ct-small l21-plan-note">{pl.note} {ATTITUDE_LABEL[run?.params.operations.attitude ?? "sun-face"]}{run && run.params.operations.safeAttitude !== run.params.operations.attitude ? `, safe mode ${ATTITUDE_LABEL[run.params.operations.safeAttitude].toLowerCase()}` : ""}.</p>
        {chips}
        {sv && run && (
          <>
            <p className="l21-verdict-line" style={{ ["--v" as string]: VERDICT_COLOR[sv.verdict] }} data-metric="l21-verdict" data-value={sv.verdict}><i aria-hidden="true" />{VERDICT_LABEL[sv.verdict]}<span>{sv.firstSafeS !== null ? `first safe entry in orbit ${Math.floor(sv.firstSafeS / T) + 1}, ${pct(sv.timeInSafeFrac)} of the run in safe mode` : "no safe-mode entry in 50 orbits"}</span></p>
            <div className="l14-readouts">
              <Readout label="Safe-mode entries" value={sv.safeEntries} d={0} tone={sv.safeEntries ? "warning" : "nominal"} m="l21-safe" />
              <Readout label="Lowest SOC" value={sv.minSoc * 100} unit="%" d={1} tone={sv.minSoc >= run.params.operations.reserveSoc ? "nominal" : sv.unmetWh > 0 ? "fault" : "warning"} m="l21-minsoc" />
              <Readout label="Worst eclipse DoD" value={sv.worstDod * 100} unit="%" d={1} tone="data" />
              <Readout label="Unmet energy" value={sv.unmetWh} unit="Wh" d={2} tone={sv.unmetWh > 1e-9 ? "fault" : "nominal"} />
            </div>
            <h3 className="ct-h3 l21-h3">How the fault propagates</h3>
            {steps.length ? <PropagationChain steps={steps} barrier={f.barrier} /> : <p className="ct-small" role="status">Comparing with the plan without the fault…</p>}
            <Note kind="assumption" title="How this fault is modelled">{f.modelled}</Note>
          </>
        )}
      </Stage>

      <Stage id="understand" title="Eclipses, budgets and barriers." lead="Six ideas.">
        <Ideas items={[
          { key: "one", title: "One eclipse: the battery", body: <p>In eclipse the arrays give nothing and the battery carries every load. The depth of discharge is the eclipse&apos;s load energy over the usable capacity, after the discharge efficiency{derived && Number.isFinite(derived.pEcl) ? <>: here {derived.pEcl.toFixed(2)} W for {(sv!.meanEclipseS / 60).toFixed(1)} min is {pct(derived.dodEngine)} of a {capWh.toFixed(1)} Wh battery.</> : "."}</p> },
          { key: "fifty", title: "Fifty eclipses: the budget", body: <p>If each orbit&apos;s sunlit part returns more than the eclipse took, the battery comes back every orbit and fifty eclipses are as safe as one. If it returns less, the battery ratchets down orbit after orbit until a threshold acts.</p> },
          { key: "shed", title: "Load shedding", body: (
            <div>
              <p>Safe mode removes loads in a fixed order of importance. For this plan and fault, one eclipse costs:</p>
              <div className="ct-table-wrap"><table className="ct-table l21-ladder">
                <caption className="ct-sr">Load-shedding ladder for one eclipse</caption>
                <thead><tr><th scope="col">Configuration</th><th scope="col">Load</th><th scope="col">Eclipse DoD</th></tr></thead>
                <tbody>{ladder.map((r) => <tr key={r.k}><td>{r.k}</td><td className="num">{r.w.toFixed(2)} W</td><td className="num">{pct(r.dod)}</td></tr>)}</tbody>
              </table></div>
            </div>
          ) },
          { key: "bound", title: "Safe mode is not instant", body: <p>Safe mode starts at the threshold, but the rest of that eclipse still runs on the battery. So the lowest SOC it can protect is the threshold minus one safe-mode eclipse{Number.isFinite(bound) ? `: ${pct(bound)} here, above the ${pct(BASE.battery.socMin, 0)} floor` : ""}. It works only if a whole orbit in safe mode gains energy.</p> },
          { key: "chain", title: "Faults propagate through layers", body: <p>A device fails; generation or load changes; the orbit balance moves; the battery dips deeper; modes change; the mission loses payload time, downlink or, at worst, power. A barrier (a load switch, safe mode) can stop the chain at one layer.</p> },
          { key: "noshed", title: "Some loads cannot be shed", body: <p>Safe mode sheds through the load switches. A heater stuck on, or a transmitter whose switch has failed closed, stays on in safe mode: then only isolating the device helps, which is fault detection, isolation and recovery (Study 32).</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="Survival in equations." lead="From one eclipse to fifty.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "\\begin{aligned} E_{ecl} &= \\bar P_{ecl}\\, t_{ecl} \\\\ DoD &= \\frac{E_{ecl}}{\\eta_d\\, SOH\\, E_{nom}} \\end{aligned}", say: <>One eclipse, discharge efficiency {BASE.battery.dischargeEfficiency}, usable capacity SOH × {BASE.battery.nominalEnergy} Wh.{derived && Number.isFinite(derived.pEcl) ? <> Here {derived.pEcl.toFixed(3)} W × {(sv!.meanEclipseS / 60).toFixed(2)} min gives {pct(derived.dodPred, 2)}; the engine&apos;s eclipses: {pct(derived.dodEngine, 2)}.</> : null}</> },
            { tex: "\\begin{aligned} \\Delta E_{orbit} = {} & \\eta_c \\!\\int_{sun}\\! P_{charge}\\,dt \\\\ & - \\frac{1}{\\eta_d}\\!\\int P_{discharge}\\,dt \\end{aligned}", say: <>The battery&apos;s net change per orbit (what the engine integrates, sample by sample).</> },
            { tex: "\\begin{gathered} N_{safe} \\approx \\frac{(SOC_0 - SOC_{safe})\\, E_{cap}}{-\\Delta E_{orbit}} \\\\ \\text{while } \\Delta E_{orbit} < 0 \\end{gathered}", say: <>The ratchet: orbits until safe mode.{derived && derived.nEngine !== null && Number.isFinite(derived.nPred) ? <> With the engine&apos;s own average loss before safe mode ({derived.loss.toFixed(3)} Wh per orbit): {derived.nPred.toFixed(1)} orbits; the engine entered safe mode at orbit {derived.nEngine.toFixed(1)}.</> : <> This run never ratchets to safe mode.</>}</> },
            { tex: "\\begin{gathered} SOC_{min} \\geq SOC_{safe} - \\frac{P_{safe}\\, t_{ecl}}{\\eta_d\\, E_{cap}} \\\\ \\text{if } \\Delta E_{orbit,safe} > 0 \\end{gathered}", say: <>The survival bound: safe mode&apos;s load P_safe{derived ? ` = ${derived.pSafe.toFixed(3)} W` : ""} for a whole eclipse, from the threshold down{derived ? ` (${pct(derived.dodSafe, 2)})` : ""}. Validate checks it against the engine.</> },
          ]} />
          <AtLevel min="research">
            <Derivation label="Recovery time" steps={[
              { tex: "\\begin{aligned} N_{rec} \\approx {} & \\frac{(SOC_{rec} - SOC_{safe})\\, E_{cap}}{\\Delta E_{orbit,safe}} \\\\ & + \\frac{t_{dwell}}{T} \\end{aligned}", say: <>How long safe mode lasts once entered: the hysteresis gap divided by the safe-mode orbit&apos;s gain, plus the dwell.{sv && Number.isFinite(sv.batteryWhPerSafeOrbit) ? ` A whole safe-mode orbit in this run changes the battery by ${sv.batteryWhPerSafeOrbit.toFixed(3)} Wh.` : ""}</> },
            ]} />
          </AtLevel>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">Each eclipse takes a slice of the battery. If every orbit gives it back, the spacecraft can go on for ever; if not, the battery steps down each orbit until safe mode switches things off. Safe mode needs one more eclipse of room above empty.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="Faults and ledgers, in code." lead="Faults are parameter changes the engine already models; the analysis only reads the engine's samples.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.faults.ts} extra={[
            { label: "Eclipse ledger", lang: "TypeScript", excerpt: excerpts["eclipse-ledger"].ts },
            { label: "Survival bound", lang: "TypeScript", excerpt: excerpts["survival-bound"].ts },
            { label: "Load switch (L2)", lang: "TypeScript", excerpt: excerpts["load-switch-step"].ts },
            { label: "L1 battery", lang: "TypeScript", excerpt: excerpts.battery.ts },
          ]} />
          <Note kind="honest" title="No engine change">The engine&apos;s mode logic (payload deferral, safe mode, hysteresis) decides everything; <span className="ct-mono">survival.ts</span> expresses each fault as parameters and reads the run. <span className="ct-mono">survival.test.ts</span> runs all 21 plan × fault cases and checks every eclipse ledger, the bound and the verdicts.</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">A fault becomes a change of numbers the simulation already has: less array area, a smaller battery, a load that never switches off. Then the same engine flies the spacecraft.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="Every fault, every plan." lead="Each cell is a 50-orbit engine run. Select one to fly it in the ribbon.">
        <FaultMatrix plans={PLANS} faults={FAULTS} cells={cells} selected={{ plan, fault }} onSelect={(p, x) => { setPlan(p as PlanId); setFault(x as FaultId); }} short={SHORT} />
        {planCells.length === FAULTS.length && (
          <LineChart title={`SOC at the end of each orbit · ${pl.label}`} xLabel="orbit" yLabel="SOC" yUnit="%" xUnit="" fluid table
            thresholds={[{ y: (run?.params.operations.safeEntrySoc ?? BASE.operations.safeEntrySoc) * 100, label: "safe", color: "#ff5468" }]}
            series={FAULTS.map((x) => ({ id: x.id, label: SHORT[x.id], color: FAULT_COLOR[x.id], points: planCells.find((c) => c.fault === x.id)!.endSoc.map((s, i) => ({ x: i + 1, y: s * 100 })) }))} />
        )}
        <h3 className="ct-h3 l21-h3">A barrier at work: LSW3 and a payload short</h3>
        <LineChart title="LSW3 current, payload short at 5 ms (EPS L2 model)" xLabel="time" xUnit="ms" yLabel="current" yUnit="A" fluid table
          thresholds={[{ y: lsw.P.limitA, label: "limit", color: "#ffc53d" }]}
          series={[{ id: "i", label: "switch current", color: "#d28eff", points: lsw.r.samples.filter((_, i) => i % 2 === 0).map((s) => ({ x: s.tS * 1000, y: s.iA })) }]} />
        <p className="ct-small">The switch holds the short at its {lsw.P.limitA} A limit for its {lsw.P.faultDelayS * 1000} ms fault timer, then latches off: the payload is lost, the bus is not. The fault stops at the first layer.</p>
        <div className="ct-grid-2">
          <Launch href={links.experiment} title="Eclipse-survival experiment" kind="experiment">One orbit, fifty, two weeks: the original research experiment.</Launch>
          <Launch href="/research/loads-modes-electrical-budgets" title="Study 20: modes and budgets" kind="lesson">Plan the payload against the eclipse.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the survival analysis." lead="Run live on the plan and fault you chose.">
        <div className="l14-checks">{checks.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>
        <Note kind="limitation">β fixed at the epoch (equal eclipses, no seasons: Study 12); faults present from the first orbit, as parameter changes; no per-string array geometry; the L1 safe mode does not open the heater switch; constant load powers per mode; battery capacity and resistance independent of temperature (Studies 18 and 24).</Note>
      </Stage>

      <Stage id="research" title="Beyond the reference cases." lead="Open questions.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Isolate what safe mode cannot shed</h3><p>Let safe mode open LSW4 and LSW5 when their loads persist. Which brownouts become survivable, and what new risk does a wrongly opened switch add?</p><span className="ct-chip warning">Engine change (FDIR, Study 32)</span></li>
          <li><h3 className="ct-h3">Faults at random times</h3><p>Draw fault times and durations from failure rates and run the matrix as a Monte Carlo. What is the probability of a brownout within a year?</p><span className="ct-chip data">engine + prng.ts</span></li>
          <li><h3 className="ct-h3">The season&apos;s worst eclipse</h3><p>Repeat the bound at the longest eclipse of the year (Study 12). Is a 30 % threshold still enough with half the battery?</p><span className="ct-chip data">engine + perturbations.ts</span></li>
          <li><h3 className="ct-h3">One string, real geometry</h3><p>Lose a string on the Sun-facing panel only, using the string model of Study 15. How different is it from the evenly spread loss?</p><span className="ct-chip warning">Engine change (per-string array)</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
