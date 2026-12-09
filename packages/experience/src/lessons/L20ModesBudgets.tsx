"use client";
// Study 20 · Electrical Power System · "Mission loads, operating modes and electrical budgets"
//
// Can CT-REF-3U afford its payload on every orbit? The engine's mode logic (nominal, payload,
// downlink, safe with hysteresis) flies a day for the plan the reader sets (payload duty and window
// phase, passes, attitude); an orbit clock shows where the payload sits against the eclipse, a mode
// strip shows the day, a per-mode budget and per-orbit energy balance give the verdict, and a grid of
// engine days maps the design space. Models: the L1 mission run, power-chain.ts load breakdown.
import { useEffect, useMemo, useRef, useState } from "react";
import { applyOverrides, scenarioParameters, type AttitudeMode, type SimulationResult } from "@cubetwin/core";
import { HardwareStage } from "@cubetwin/three";
import { loadBreakdown } from "../../../core/src/power-chain";
import excerpts from "../generated/excerpts.json";
import { runSimulation } from "../useSimulation";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { CodeTabs, Derivation, Ideas, Launch, Note, Readout, Slider } from "../learn/kit";
import { ClockTimeline, eclipseBands, useClockTime, useInView, usePlaybackClock, type Clock } from "../learn/lab";
import { ATTITUDE_LABEL } from "./shared";
import type { LessonModuleProps } from "../learn/loaders";
import OrbitClock, { MODE_COLOR } from "./l20/OrbitClock";
import DesignMap, { type MapCell } from "./l20/DesignMap";

const NOMINAL = scenarioParameters("nominal");
const WH = 3600;
const DUTIES = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
const PHASES = [0, 0.2, 0.4, 0.6, 0.8];

interface Plan { duty: number; phase: number; passes: number; passMin: number; att: AttitudeMode }
const paramsFor = (p: Plan) => applyOverrides(NOMINAL, { operations: { payloadDuty: p.duty, payloadPhase: p.phase, passesPerDay: p.passes, passDuration: p.passMin * 60, attitude: p.att } });

function analyse(run: SimulationResult, params: typeof NOMINAL) {
  const modes: Record<string, { t: number; e: number }> = { nominal: { t: 0, e: 0 }, payload: { t: 0, e: 0 }, downlink: { t: 0, e: 0 }, safe: { t: 0, e: 0 } };
  const byLoad = { obc: 0, eps: 0, adcs: 0, radio: 0, payload: 0, heater: 0 };
  for (const s of run.samples) {
    modes[s.mode]!.t += s.dt; modes[s.mode]!.e += s.loadW * s.dt;
    const b = loadBreakdown(params, s);
    byLoad.obc += b.obcW * s.dt; byLoad.eps += b.epsW * s.dt; byLoad.adcs += b.adcsW * s.dt; byLoad.radio += b.radioW * s.dt; byLoad.payload += b.payloadW * s.dt; byLoad.heater += b.heaterW * s.dt;
  }
  const T = run.metrics.periodS, n = Math.floor(run.samples.at(-1)!.t / T);
  const orbits = Array.from({ length: n }, (_, k) => {
    let gen = 0, use = 0; for (const s of run.samples) if (s.t >= k * T && s.t < (k + 1) * T) { gen += s.busW * s.dt; use += s.loadW * s.dt; }
    return { k: k + 1, net: (gen - use) / WH, gen: gen / WH, use: use / WH };
  });
  const payloadT = run.samples.reduce((a, s) => a + (s.payloadActive ? s.dt : 0), 0);
  const payloadFull = run.samples.reduce((a, s) => a + (s.payloadActive && s.t < n * T ? s.dt : 0), 0);
  return { modes, byLoad, orbits, payloadFraction: payloadT / run.samples.at(-1)!.t, payloadFractionOrbits: payloadFull / (n * T) };
}

function Clock2({ run, clock, plan }: { run: SimulationResult; clock: Clock; plan: Plan }) {
  const t = useClockTime(clock);
  return <OrbitClock run={run} t={t} periodS={run.metrics.periodS} payloadDuty={plan.duty} payloadPhase={plan.phase} reserveSoc={NOMINAL.operations.reserveSoc} />;
}

export default function L20ModesBudgets({ info, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [plan, setPlan] = useState<Plan>({ duty: 0.3, phase: 0, passes: NOMINAL.operations.passesPerDay, passMin: NOMINAL.operations.passDuration / 60, att: NOMINAL.operations.attitude });
  const params = useMemo(() => paramsFor(plan), [plan]);
  const [run, setRun] = useState<SimulationResult | null>(null);
  useEffect(() => { let a = true; runSimulation(params).then((r) => { if (a) setRun(r); }); return () => { a = false; }; }, [params]);
  const an = useMemo(() => (run ? analyse(run, params) : null), [run, params]);
  const pb = usePlaybackClock(86400, { initial: 600, speed: 300, autoplay: !reduced });
  const affordable = !!run && run.metrics.safeEntries === 0 && run.metrics.minSoc >= NOMINAL.operations.reserveSoc;
  const everyOrbitPositive = !!an && an.orbits.every((o) => o.net >= 0);
  const eclipseNote = useMemo(() => {
    if (!run) return "";
    const T = run.metrics.periodS, first = run.samples.filter((s) => s.t < T);
    const a = first.find((s) => s.shadow), b = a ? first.find((s) => s.t > a.t && !s.shadow) : undefined;
    return a ? `the engine's eclipse occupies phase ${(a.t / T).toFixed(2)}–${((b?.t ?? T) / T).toFixed(2)} of each orbit in this scenario.` : "this orbit has no eclipse.";
  }, [run]);

  /* design-space grid (45 engine days) */
  const [cells, setCells] = useState<MapCell[]>([]);
  useEffect(() => {
    let a = true; setCells([]);
    (async () => {
      for (const ph of PHASES) for (const du of DUTIES) {
        const r = await runSimulation(paramsFor({ ...plan, duty: du, phase: ph }), 8);
        if (!a) return;
        setCells((c) => [...c, { duty: du, phase: ph, minSoc: r.metrics.minSoc, safeEntries: r.metrics.safeEntries }]);
      }
    })();
    return () => { a = false; };
  }, [plan.att, plan.passes, plan.passMin]); // eslint-disable-line react-hooks/exhaustive-deps

  const checks = useMemo(() => {
    if (!run || !an) return [];
    const total = Object.values(an.modes).reduce((x, m) => x + m.t, 0), end = run.samples.at(-1)!.t;
    const eModes = Object.values(an.modes).reduce((x, m) => x + m.e, 0), eLoads = Object.values(an.byLoad).reduce((x, v) => x + v, 0);
    const exits: number[] = [];
    for (let i = 1; i < run.samples.length; i++) if (run.samples[i - 1]!.mode === "safe" && run.samples[i]!.mode !== "safe") exits.push(run.samples[i]!.soc);
    const dl = an.modes.downlink!.t, expectDl = run.metrics.safeEntries === 0 ? plan.passes * plan.passMin * 60 : NaN;
    return [
      { name: "Mode times add up to the day", pass: Math.abs(total - end) < 1e-6, detail: `${(total / 3600).toFixed(4)} h of ${(end / 3600).toFixed(4)} h` },
      { name: "Energy by mode equals energy by load", pass: Math.abs(eModes - eLoads) < 1e-6 * eModes, detail: `${(eModes / WH).toFixed(3)} Wh = ${(eLoads / WH).toFixed(3)} Wh (load demand ${(run.ledger.loadDemandJ / WH).toFixed(3)} Wh)` },
      { name: "Payload active for exactly its duty over complete orbits (no safe mode)", pass: run.metrics.safeEntries > 0 || Math.abs(an.payloadFractionOrbits - plan.duty) < 2e-3, detail: run.metrics.safeEntries > 0 ? "safe mode deferred some windows (by design)" : `${(an.payloadFractionOrbits * 100).toFixed(2)} % over ${an.orbits.length} complete orbits; commanded ${(plan.duty * 100).toFixed(0)} % (the day's last partial orbit adds ${((an.payloadFraction - an.payloadFractionOrbits) * 100).toFixed(1)} points to the 24 h figure)` },
      { name: "Downlink time equals the pass plan", pass: !Number.isFinite(expectDl) || Math.abs(dl - expectDl) < 60, detail: Number.isFinite(expectDl) ? `${(dl / 60).toFixed(1)} min transmitting vs ${plan.passes} × ${plan.passMin} min` : "safe mode suppressed some passes" },
      { name: "Safe mode is left only above the recovery threshold (hysteresis)", pass: exits.every((x) => x >= NOMINAL.operations.recoverySoc - 1e-9), detail: exits.length ? `${exits.length} exit(s) at SOC ${exits.map((x) => (x * 100).toFixed(1)).join(", ")} % (recovery ${(NOMINAL.operations.recoverySoc * 100).toFixed(0)} %)` : `no safe-mode exit in this plan (${run.metrics.safeEntries} entries)` },
    ];
  }, [run, an, plan]);

  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const set = (k: keyof Plan) => (v: number) => setPlan((p) => ({ ...p, [k]: v }));

  const questions: Question[] = useMemo(() => [
    { id: "mode", prompt: "What does CT-REF-3U's mode logic do when the battery falls below the safe-entry threshold?", options: ["Nothing", "Enters safe mode: payload off, sun-pointing, beacon only, until the battery recovers past a higher threshold and a dwell", "Switches the OBC off", "Doubles the payload"], answer: 1,
      explain: <>Entry at {(NOMINAL.operations.safeEntrySoc * 100).toFixed(0)} %, recovery above {(NOMINAL.operations.recoverySoc * 100).toFixed(0)} % after {(NOMINAL.operations.recoveryDwell / 60).toFixed(0)} min: the hysteresis stops the spacecraft chattering between modes.</> },
    { id: "phase", prompt: "With the same payload duty, why can the window's phase change the day's minimum SOC?", options: ["It cannot", "A window inside eclipse draws on the battery at its lowest point; in sunlight the arrays carry it", "Phase changes the payload power", "Phase changes the orbit"], answer: 1,
      explain: <>The energy used is the same, but where it falls against the eclipse decides how deep the battery dips. The map shows it across phases.</> },
    { id: "budget", prompt: "Which load dominates CT-REF-3U's daily energy in your current plan?", options: ["OBC", "The one with the largest power × time", "Always the radio", "Always the heater"], answer: 1,
      explain: <>{an ? `Today: ${Object.entries(an.byLoad).sort((a, b) => b[1] - a[1])[0]![0]} at ${(Object.entries(an.byLoad).sort((a, b) => b[1] - a[1])[0]![1] / WH).toFixed(2)} Wh.` : "Power times duration."} A 4 W radio for 40 minutes costs less than a 0.8 W ADCS all day.</> },
    { id: "every", prompt: "Why ask about every orbit and not just the daily total?", options: ["Daily totals are always wrong", "A positive day can still contain orbits whose eclipse demand empties the battery below its reserve", "Orbits are all identical", "The radio needs it"], answer: 1,
      explain: <>The battery bridges each orbit's deficit; the daily average hides the worst orbit. {an ? `This plan: worst orbit ${Math.min(...an.orbits.map((o) => o.net)).toFixed(2)} Wh.` : ""}</> },
  ], [an]);

  return (
    <LessonShell
      info={info}
      duration="45–55 min"
      summary="CT-REF-3U switches between modes: a quiet nominal mode, payload windows, radio passes, and a safe mode that protects the battery. Whether the plan works is not a daily average: it is whether every orbit's eclipse can be bridged with energy to spare. Plan the payload, then let the engine fly it."
      objectives={[
        "List CT-REF-3U's operating modes, their loads and the rules that switch between them (including safe-mode hysteresis).",
        "Build a mode-by-mode and load-by-load energy budget from an engine day.",
        "Place a payload window against the eclipse and explain why its phase matters.",
        "Judge a plan per orbit, not only per day, and read the minimum state of charge against the reserve.",
        "Explore the design space of duty and phase with full mission runs.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="payload" className="l01-hero-fs">
            {webgl && heroVisible ? <HardwareStage label="CT-REF-3U's payload bay, the largest discretionary load." className="ct-stage-fill" look="cinematic" focus="payload-hm" selectedPart="payload-hm" explode={0.45} reducedMotion={reduced} autoRotate={!reduced} insets={{ top: 0, bottom: 0 }} /> : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Gauge /> Can it afford the payload?</p>
          <Slider label="Payload duty (share of every orbit)" value={plan.duty} min={0} max={0.8} step={0.05} onChange={set("duty")} format={(v) => `${Math.round(v * 100)} %`} />
          {run && an ? (
            <div className="l10-hero-readouts">
              <div><span>Lowest SOC</span><b data-metric="l20-hero-minsoc" data-value={run.metrics.minSoc}>{(run.metrics.minSoc * 100).toFixed(0)} %</b></div>
              <div><span>Safe entries</span><b>{run.metrics.safeEntries}</b></div>
              <div><span>Verdict</span><b className={affordable ? "l20-ok" : "l20-no"}>{affordable ? "Yes" : "No"}</b></div>
            </div>
          ) : <p className="ct-small" role="status">The engine is flying the day…</p>}
          <p className="l01-def">{ATTITUDE_LABEL[plan.att]}, {plan.passes} passes of {plan.passMin} min; full 24 h engine run with the mode rules.</p>
        </div>
      }
      visual={(active) => {
        if (active === "wonder" || active === "research") return (
          <div className="l01-visual"><FullscreenFrame label="payload and spacecraft" className="l01-fs">
            {webgl ? <HardwareStage label="The payload and the subsystems that share its power." className="ct-stage-fill" focus="payload-hm" selectedPart="payload-hm" explode={0.5} xray reducedMotion={reduced} insets={{ top: 0, bottom: 40 }} /> : <div className="ct-stage-fill l14-fallback"><p>3D is unavailable; the orbit clock carries the study.</p></div>}
            <div className="l05-hud"><b>Payload on LSW3 (5 V rail)</b><span>payload-hm · {NOMINAL.loads.payload} W while active</span></div>
          </FullscreenFrame></div>
        );
        return (
          <div className="l01-visual"><FullscreenFrame label="orbit clock and modes" className="l01-fs">
            <div className="l13-wrap">{run ? <Clock2 run={run} clock={pb.clock} plan={plan} /> : <p className="ct-small" role="status">The engine is flying the day…</p>}</div>
            <div className="l10-dock"><ClockTimeline pb={pb} bands={eclipseBands(run)} reducedMotion={reduced} step={300} /></div>
          </FullscreenFrame></div>
        );
      }}
      models={["eps.balance-modes.l1", "battery.energy.l1", "runtime.hybrid.l1"]}
      references={["NASA SE Handbook"]}
      extraReferences={[
        { key: "wertz", citation: "J. R. Wertz, D. F. Everett and J. J. Puschell (eds.), Space Mission Engineering: The New SMAD, Microcosm Press, 2011.", supports: "Operating modes, power budgets per mode and orbit-average power with eclipse.", status: "Not yet verified" },
        { key: "modes", citation: "CT-REF-3U operations parameters (reference-3u.json, operations and loads): duty, phase, passes, safe thresholds and dwell.", supports: "Every mode rule and load power used here (assumptions of the reference mission).", status: "Not yet verified" },
      ]}
      questions={questions}
    >
      <Stage id="wonder" title="The payload wants more." lead="The science team asks for the payload on 50 % of every orbit instead of 30 %. Operations must answer: can the spacecraft afford it, on every orbit, not just on average?">
        <p className="ct-body">Try it in the panel above. The engine flies a full day with the real mode rules: if the battery sinks below {(NOMINAL.operations.safeEntrySoc * 100).toFixed(0)} %, safe mode switches the payload off and turns the spacecraft to the Sun until it recovers.</p>
      </Stage>

      <Stage id="observe" title="Plan an orbit." lead="Set the payload window and the passes. The clock on the left shows one orbit: eclipse on the outer ring, payload on the inner ring, passes outside; below, the whole day's modes.">
        <div className="l01-controls">
          <Slider label="Payload duty" value={plan.duty} min={0} max={0.8} step={0.05} onChange={set("duty")} format={(v) => `${Math.round(v * 100)} %`} />
          <Slider label="Payload window opens at orbit phase" value={plan.phase} min={0} max={0.95} step={0.05} onChange={set("phase")} format={(v) => v.toFixed(2)} />
          <Slider label="Ground passes per day" value={plan.passes} min={0} max={8} step={1} onChange={set("passes")} format={(v) => `${v}`} />
          <Slider label="Pass duration" value={plan.passMin} min={2} max={12} step={1} onChange={set("passMin")} format={(v) => `${v} min`} />
        </div>
        <div className="ct-seg" role="radiogroup" aria-label="Attitude">{(["sun-face", "nadir"] as AttitudeMode[]).map((a) => <button data-analytics-id="l20modes-budgets-button-1" data-analytics-event="feature_use" key={a} type="button" role="radio" aria-checked={plan.att === a} onClick={() => setPlan((p) => ({ ...p, att: a }))}>{ATTITUDE_LABEL[a]}</button>)}</div>
        {run && an && (
          <div className="l14-readouts">
            <Readout label="Minimum SOC" value={run.metrics.minSoc * 100} unit="%" d={1} tone={run.metrics.minSoc >= NOMINAL.operations.reserveSoc ? "nominal" : "fault"} m="l20-minsoc" />
            <Readout label="Safe-mode entries" value={run.metrics.safeEntries} d={0} tone={run.metrics.safeEntries ? "fault" : "nominal"} />
            <Readout label="Worst orbit net" value={Math.min(...an.orbits.map((o) => o.net))} unit="Wh" d={2} tone={everyOrbitPositive ? "nominal" : "warning"} />
            <Readout label="Payload on" value={an.payloadFraction * 100} unit="% of day" d={1} tone="data" />
          </div>
        )}
      </Stage>

      <Stage id="understand" title="Modes, budgets and margins." lead="Six ideas.">
        <Ideas items={[
          { key: "modes", title: "Operating modes", body: <p>Nominal (computer, EPS, attitude control, receiver), payload (adds {NOMINAL.loads.payload} W in its window), downlink (the transmitter adds {NOMINAL.loads.radioTransmit} W during passes) and safe (minimal loads, sun-pointing, a beacon). The mode is decided every step from the plan and the battery.</p> },
          { key: "hyst", title: "Safe mode and hysteresis", body: <p>Safe mode starts below {(NOMINAL.operations.safeEntrySoc * 100).toFixed(0)} % SOC and ends only above {(NOMINAL.operations.recoverySoc * 100).toFixed(0)} % after {(NOMINAL.operations.recoveryDwell / 60).toFixed(0)} min there. Two thresholds and a dwell prevent the spacecraft from flipping back and forth.</p> },
          { key: "budget", title: "The energy budget", body: <p>Power × time, mode by mode and load by load, against what the arrays deliver. Margin = (available − required) / required, as in Study 06, now computed from a full engine day.</p> },
          { key: "orbit", title: "Per orbit, not per day", body: <p>Each orbit has a sunlit part that must cover the loads and refill what the eclipse took. A day can balance while one orbit dips below the reserve: the battery is the buffer, and its floor is a hard limit.</p> },
          { key: "phase", title: "Where the window sits", body: <p>A payload window in sunlight is carried by the arrays; the same window in eclipse is carried by the battery at its lowest point. Same energy, different minimum SOC.</p> },
          { key: "map", title: "The design space", body: <p>Two plan parameters, a grid of full mission runs, one colour per run: the map shows at a glance which plans are safe, which are marginal and where safe mode takes over.</p> },
        ]} />
      </Stage>

      <Stage id="derive" title="Budgets in equations." lead="From modes to orbit-average power.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "E_{load} = \\sum_{m} \\bar P_m\\, t_m = \\sum_{j} \\int P_j(t)\\,dt", say: <>Daily load energy by mode or by load; Validate checks both sums agree.</> },
            { tex: "\\bar P_{orbit} = \\frac{1}{T}\\int_0^T P_{load}\\,dt", say: <>Orbit-average load power.</> },
            { tex: "\\Delta E_k = \\int_{kT}^{(k+1)T} (P_{bus} - P_{load})\\,dt", say: <>Net energy of orbit k at the bus (before battery losses).</> },
            { tex: "SOC_{min} = \\min_t SOC(t) \\geq SOC_{reserve} = " + `${NOMINAL.operations.reserveSoc}`, say: <>The design rule this study checks with the engine, with no safe-mode entries.</> },
            { tex: "\\text{safe: } SOC < " + `${NOMINAL.operations.safeEntrySoc}` + "\\ \\rightarrow\\ \\text{nominal: } SOC > " + `${NOMINAL.operations.recoverySoc}` + "\\text{ for } " + `${NOMINAL.operations.recoveryDwell}` + "\\,\\mathrm{s}", say: <>Mode hysteresis in the engine.</> },
          ]} />
          {an && (
            <div className="ct-table-wrap"><table className="ct-table">
              <caption className="ct-sr">Budget by mode</caption>
              <thead><tr><th scope="col">Mode</th><th scope="col">Time</th><th scope="col">Mean power</th><th scope="col">Energy</th></tr></thead>
              <tbody>{Object.entries(an.modes).map(([m, v]) => <tr key={m}><td><span className="l20-dot" style={{ background: MODE_COLOR[m] }} /> {m}</td><td className="num">{(v.t / 3600).toFixed(2)} h</td><td className="num">{v.t > 0 ? (v.e / v.t).toFixed(2) : "—"} W</td><td className="num">{(v.e / WH).toFixed(2)} Wh</td></tr>)}</tbody>
            </table></div>
          )}
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body l14-concept-only">Add up what each mode uses, compare it with what the Sun provides each orbit, and check that the battery never has to go below its safety floor.</p></OnlyAt>
      </Stage>

      <Stage id="implement" title="The loads, in code." lead="The engine's mode decides which loads are on; the study's breakdown names them.">
        <AtLevel min="engineering">
          <CodeTabs ts={excerpts.loads.ts} extra={[{ label: "L1 battery", lang: "TypeScript", excerpt: excerpts.battery.ts }]} />
          <Note kind="honest" title="One engine, one rule set">The mode rules run inside the engine (simulate.ts); the budget here only reads its samples. <span className="ct-mono">power-chain.test.ts</span> checks the named loads against the engine's load at every sample, including safe-mode days.</Note>
        </AtLevel>
        <OnlyAt level="concept"><p className="ct-body">Each moment the code looks at the mode and the flags, and lists which devices are on and how much they draw.</p></OnlyAt>
      </Stage>

      <Stage id="experiment" title="Map the plans." lead="Each cell is a full engine day with your passes and attitude: payload duty across, window phase down. Select a cell to fly it. In sun-pointing nearly every plan is safe; switch to nadir pointing in Observe and watch the map change.">
        <DesignMap cells={cells} duties={DUTIES} phases={PHASES} reserve={NOMINAL.operations.reserveSoc} selected={{ duty: plan.duty, phase: plan.phase }} onSelect={(d, p) => setPlan((x) => ({ ...x, duty: d, phase: p }))} eclipseNote={eclipseNote} />
        {an && (
          <LineChart title="Net energy of each orbit (bus in − loads)" xLabel="orbit" yLabel="net energy" yUnit="Wh" xUnit="" fluid table thresholds={[{ y: 0, label: "balance", color: "#8a919c" }]}
            series={[{ id: "net", label: "net per orbit", color: everyOrbitPositive ? "#45e0a8" : "#ffc53d", markers: true, points: an.orbits.map((o) => ({ x: o.k, y: o.net })) }]} />
        )}
        <div className="ct-grid-2">
          <Launch href="/research/requirements-budgets-lifecycle" title="Study 06: budgets and requirements" kind="lesson">The same question as a requirement.</Launch>
          <Launch href={links.experiment} title="Eclipse-survival experiment" kind="experiment">Fault cases and load shedding (Study 21).</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Check the budget." lead="Run live on the plan you set.">
        <div className="l14-checks">{checks.map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}</div>
        <Note kind="limitation">One reference day at the epoch's β (no seasonal change, Study 12), loads at constant power per mode, no distribution losses in the run (Study 19), passes evenly spaced rather than computed from ground-station geometry (Study 27).</Note>
      </Stage>

      <Stage id="research" title="Smarter operations." lead="Open questions.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">An energy-aware scheduler</h3><p>Instead of a fixed phase, open the payload window whenever SOC is above a threshold and the spacecraft is sunlit. How much more payload time does it buy on a day of β changes?</p><span className="ct-chip warning">Engine change (scheduler)</span></li>
          <li><h3 className="ct-h3">Margins through the year</h3><p>Repeat the map at the season's worst β (Study 12). Which plans survive all year?</p><span className="ct-chip data">engine + perturbations.ts</span></li>
          <li><h3 className="ct-h3">Pass geometry</h3><p>Replace the evenly spaced passes with real visibility windows (Study 27). Do long passes cluster into one orbit and break it?</p><span className="ct-chip data">Study 27</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
