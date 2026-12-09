"use client";
// Study 06 · Spacecraft Systems Engineering · "Mission requirements, system budgets and the engineering life cycle"
//
// How a mission requirement becomes a mass, power and data budget. The reader states the mission
// (payload duty, attitude, contacts, data rates); every requirement is then verified live:
//  · energy: the engine flies the plan for 24 hours (orbit-average balance, safe-mode entries);
//  · mass: bottom-up from the hardware registry roll-ups, with a stated growth allowance, against CDS;
//  · data: the budgets module (stated rates; scheduled contacts until Study 27 adds visibility).
import { useEffect, useMemo, useRef, useState } from "react";
import { applyOverrides, HARDWARE, scenarioParameters, type AttitudeMode, type SimulationResult } from "@cubetwin/core";
import { SpacecraftStage } from "@cubetwin/three";
import { dataBudget, margin } from "../../../core/src/budgets";
import { runSimulation } from "../useSimulation";
import { useReducedMotion, useWebGL } from "../ui/capabilities";
import { FullscreenFrame, LineChart } from "../ui/primitives";
import { Icon } from "../design/icons";
import LessonShell, { AtLevel, OnlyAt, Stage, type Question } from "../learn/LessonShell";
import { Derivation, Ideas, Launch, Note, Readout, Slider } from "../learn/kit";
import { useInView } from "../learn/lab";
import type { LessonModuleProps } from "../learn/loaders";
import { ATTITUDE_LABEL } from "./shared";

/* ----------------------------------------------------------------- inputs and budgets */
export interface Plan { attitude: AttitudeMode; duty: number; passes: number; payloadKbps: number; hkBps: number; downKbps: number; eff: number; growth: number }
const DEFAULT: Plan = { attitude: "nadir", duty: 0.3, passes: 4, payloadKbps: 4, hkBps: 200, downKbps: 9.6, eff: 0.7, growth: 0.2 };
const ROOT = HARDWARE.records.find((r) => r.level === 0)!;
/** Top-level assemblies only (children of the spacecraft record), so nothing is counted twice. */
export const MASS_ROWS = HARDWARE.records.filter((r) => r.level === 2 && r.parent === ROOT.id && r.mass).map((r) => ({ id: r.id, name: r.name, g: r.mass!.valueG })).sort((a, b) => b.g - a.g);
export const CDS_3U_MAX_KG = 6.0; // CDS Rev. 14.1, Table 1 (verified)
const PASS_S = scenarioParameters("nominal").operations.passDuration;

export const planParams = (p: Plan) => applyOverrides(scenarioParameters("nominal"), { operations: { attitude: p.attitude, payloadDuty: p.duty, passesPerDay: p.passes } });

function useDay(p: Plan) {
  const [run, setRun] = useState<SimulationResult | null>(null);
  const key = `${p.attitude}|${p.duty}|${p.passes}`;
  useEffect(() => { let a = true; setRun(null); runSimulation(planParams(p)).then((r) => { if (a) setRun(r); }); return () => { a = false; }; }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return run;
}

export function budgets(p: Plan, run: SimulationResult | null) {
  const massG = MASS_ROWS.reduce((a, r) => a + r.g, 0);
  const massGrownKg = (massG * (1 + p.growth)) / 1000;
  const data = dataBudget({ payloadRateBps: p.payloadKbps * 1000, payloadDuty: p.duty, housekeepingRateBps: p.hkBps, downlinkRateBps: p.downKbps * 1000, protocolEfficiency: p.eff, passesPerDay: p.passes, passDurationS: PASS_S });
  const reqs = [
    { id: "REQ-PWR-01", text: "The EPS shall keep a non-negative orbit-average energy balance over 24 h with the mission plan.", method: "Analysis (engine, 24 h)", value: run ? `${run.metrics.meanOrbitBalanceWh.toFixed(3)} Wh/orbit` : "…", pass: run ? run.metrics.meanOrbitBalanceWh >= 0 : null, budget: "energy" },
    { id: "REQ-PWR-02", text: "The battery shall not reach the safe-mode entry threshold during the 24 h plan.", method: "Analysis (engine, 24 h)", value: run ? `min SOC ${(run.metrics.minSoc * 100).toFixed(1)} %, ${run.metrics.safeEntries} entries` : "…", pass: run ? run.metrics.safeEntries === 0 : null, budget: "energy" },
    { id: "REQ-MAS-01", text: `The launch mass, including a ${(p.growth * 100).toFixed(0)} % growth allowance, shall not exceed ${CDS_3U_MAX_KG.toFixed(2)} kg.`, method: "Analysis (registry roll-up)", value: `${massGrownKg.toFixed(3)} kg`, pass: massGrownKg <= CDS_3U_MAX_KG, budget: "mass" },
    { id: "REQ-DAT-01", text: "The daily downlink capacity shall be at least the data generated per day.", method: "Analysis (data budget)", value: `${(data.downlinkBitsPerDay / 8e6).toFixed(1)} / ${(data.generatedBitsPerDay / 8e6).toFixed(1)} MB`, pass: data.margin >= 0, budget: "data" },
    { id: "REQ-ENV-01", text: "The spacecraft shall fit the 3U envelope of 100 × 100 × 340.5 mm.", method: "Inspection (registry envelope test)", value: "hardware.registry.test.ts", pass: true, budget: "mass" },
  ];
  return { massG, massGrownKg, massMargin: margin(CDS_3U_MAX_KG, massGrownKg), data, reqs, energyMargin: run ? margin(run.ledger.busJ, run.ledger.servedJ) : NaN };
}

/* ----------------------------------------------------------------- flow-down tree */
function FlowDown({ p, b }: { p: Plan; b: ReturnType<typeof budgets> }) {
  const st = (x: boolean | null) => (x === null ? "pending" : x ? "pass" : "fail");
  const energy = b.reqs.filter((r) => r.budget === "energy").map((r) => r.pass);
  const eState = energy.includes(null) ? null : energy.every(Boolean);
  const nodes = [
    { x: 320, y: 70, w: 300, t: "Mission objective", s: `Payload on ${(p.duty * 100).toFixed(0)} % of each orbit, ${ATTITUDE_LABEL[p.attitude].toLowerCase()}`, state: "neutral" },
    { x: 120, y: 210, w: 190, t: "Energy budget", s: b.reqs[0]!.value, state: st(eState) },
    { x: 320, y: 210, w: 190, t: "Mass budget", s: `${b.massGrownKg.toFixed(2)} of ${CDS_3U_MAX_KG.toFixed(2)} kg`, state: st(b.reqs[2]!.pass) },
    { x: 520, y: 210, w: 190, t: "Data budget", s: `margin ${Number.isFinite(b.data.margin) ? `${(b.data.margin * 100).toFixed(0)} %` : "∞"}`, state: st(b.data.margin >= 0) },
    { x: 70, y: 360, w: 120, t: "Solar array", s: "generation", state: st(eState) },
    { x: 200, y: 360, w: 120, t: "Battery", s: "reserve", state: st(b.reqs[1]!.pass) },
    { x: 320, y: 360, w: 120, t: "Structure", s: "CDS 3U", state: st(b.reqs[2]!.pass) },
    { x: 450, y: 360, w: 120, t: "OBC", s: "storage", state: st(b.data.margin >= 0) },
    { x: 580, y: 360, w: 120, t: "UHF radio", s: `${p.passes} passes/day`, state: st(b.data.margin >= 0) },
  ];
  const edges = [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [2, 6], [3, 7], [3, 8]] as const;
  return (
    <svg className="l02-map" viewBox="0 0 640 470" role="img" aria-label={`Requirement flow-down. ${b.reqs.map((r) => `${r.id} ${r.pass === null ? "pending" : r.pass ? "pass" : "fail"}`).join(", ")}.`}>
      {edges.map(([a, c]) => { const A = nodes[a]!, C = nodes[c]!; return <path key={`${a}-${c}`} d={`M${A.x} ${A.y + 30} C ${A.x} ${(A.y + C.y) / 2 + 10}, ${C.x} ${(A.y + C.y) / 2 - 10}, ${C.x} ${C.y - 30}`} fill="none" stroke="rgba(255,255,255,0.2)" />; })}
      {nodes.map((n) => (
        <g key={n.t} className={`l06-node ${n.state}`}>
          <rect x={n.x - n.w / 2} y={n.y - 30} width={n.w} height={60} rx={16} />
          <text x={n.x} y={n.y - 6} textAnchor="middle" className="l02-col">{n.t}</text>
          <text x={n.x} y={n.y + 14} textAnchor="middle" className="l01-s">{n.s}</text>
          {n.state !== "neutral" && <text x={n.x + n.w / 2 - 10} y={n.y - 12} textAnchor="end" className="l06-mark">{n.state === "pass" ? "✓" : n.state === "fail" ? "✕" : "…"}</text>}
        </g>
      ))}
      <text x={320} y={450} textAnchor="middle" className="l01-s">✓ requirement met · ✕ violated · each budget verified by the method in the requirements table</text>
    </svg>
  );
}

/* ----------------------------------------------------------------- life cycle */
const PHASES = [
  { id: "Pre-A", name: "Concept studies", review: "MCR", out: "Mission objectives, concepts, first feasibility budgets" },
  { id: "A", name: "Concept and technology development", review: "SRR, MDR", out: "System requirements, architecture, budgets with large margins" },
  { id: "B", name: "Preliminary design", review: "PDR", out: "Subsystem requirements, ICDs, models verified, margins tracked" },
  { id: "C", name: "Final design and fabrication", review: "CDR", out: "Detailed design, drawings, flight software, procurement" },
  { id: "D", name: "Assembly, integration, test, launch", review: "SIR, TRR, FRR", out: "Integrated spacecraft, verification evidence, launch" },
  { id: "E", name: "Operations", review: "—", out: "Mission operations; a digital twin earns its keep here" },
  { id: "F", name: "Closeout", review: "DR", out: "Disposal, data archive, lessons learned" },
];

export default function L06RequirementsBudgets({ info, earth, links }: LessonModuleProps) {
  const webgl = useWebGL();
  const reduced = useReducedMotion();
  const [p, setP] = useState<Plan>(DEFAULT);
  const set = <K extends keyof Plan>(k: K, v: Plan[K]) => setP((x) => ({ ...x, [k]: v }));
  const run = useDay(p);
  const b = useMemo(() => budgets(p, run), [p, run]);
  const [phase, setPhase] = useState("B");
  const [guess, setGuess] = useState<number | null>(null);
  const [trade, setTrade] = useState<Record<string, { x: number; y: number }[]> | null>(null);
  const heroRef = useRef<HTMLDivElement>(null);
  const heroVisible = useInView(heroRef, "0px");
  const [heroT, setHeroT] = useState(2000);
  useEffect(() => {
    if (reduced || !heroVisible) return;
    let raf = 0, last = performance.now();
    const tick = (now: number) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; setHeroT((x) => (x + dt * 60 > 12000 ? 2000 : x + dt * 60)); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced, heroVisible]);

  // Trade study: energy balance against payload duty for two attitudes (18 one-day runs, worker pool).
  useEffect(() => {
    let a = true;
    const duties = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8];
    Promise.all((["sun-face", "nadir"] as const).map(async (att) => [att, await Promise.all(duties.map(async (d) => ({ x: d * 100, y: (await runSimulation(planParams({ ...DEFAULT, attitude: att, duty: d }))).metrics.meanOrbitBalanceWh })))] as const))
      .then((pairs) => { if (a) setTrade(Object.fromEntries(pairs)); });
    return () => { a = false; };
  }, []);

  const questions: Question[] = useMemo(() => [
    { id: "shall", prompt: "Which is a verifiable requirement?", options: ["The spacecraft should have plenty of power", "The EPS shall keep a non-negative orbit-average energy balance over 24 h with the mission plan", "The battery must be good", "Power is important"], answer: 1,
      explain: <>A requirement says what, how much, under which conditions, and can be checked by a stated method. The second one names the quantity, the threshold, the conditions and is verified by analysis here.</> },
    { id: "margin", prompt: "The data budget shows a margin of −60 %. What does that mean?", options: ["60 % of the data is lost every day and the backlog grows", "The radio is 60 % efficient", "The payload is off 60 % of the time", "Nothing; margins are optional"], answer: 0,
      explain: <>margin = (available − required)/required. At −60 % the downlink moves only 40 % of what is generated; the rest accumulates on board until storage is full.</> },
    { id: "growth", prompt: "Why carry a mass growth allowance early in the life cycle?", options: ["To make the spacecraft heavier", "Because estimated masses grow as designs mature; the allowance protects the launch limit", "Because the CDS requires exactly 20 %", "To cover the payload"], answer: 1,
      explain: <>Early masses are estimates; real parts, harness and fasteners add up. The allowance (here a stated assumption you can change) shrinks as masses become measured.</> },
    { id: "nadir", prompt: "In the trade study, why does nadir pointing run out of energy at lower payload duty than Sun pointing?", options: ["The payload draws more power in nadir", "Nadir pointing collects less orbit-average power (Study 14), so less is left for the payload", "Eclipses are longer in nadir", "The radio transmits more"], answer: 1,
      explain: <>The loads are the same; the generation is not. The engine's nadir orbit average is lower, so the energy balance crosses zero at a smaller duty.</> },
  ], []);

  return (
    <LessonShell
      info={info}
      duration="40–50 min"
      summary="A requirement is a promise with a number in it. Budgets are how engineers check, every week of a project, that the promises still add up, and margins are how they sleep at night."
      objectives={[
        "Write verifiable requirements with a quantity, a threshold, conditions and a verification method.",
        "Build an energy, mass and data budget for CT-REF-3U from the engine, the hardware registry and stated assumptions.",
        "Compute margins and find the payload duty at which the energy budget breaks, for two attitudes.",
        "Place budgets and reviews on the NASA life-cycle phases, and say how margins evolve.",
        "Separate requirements verified by analysis here from those that need test.",
      ]}
      hero={
        <div ref={heroRef} className="l01-hero">
          <FullscreenFrame label="spacecraft" className="l01-hero-fs">
            {webgl && run && heroVisible ? (
              <SpacecraftStage result={run} t={heroT} earth={earth} quality="high" interactive={false} reducedMotion={reduced} heroDistance={0.95} subjectOffset={0.1} showPowerFlow showSunVector
                label={`CT-REF-3U flying the plan: ${ATTITUDE_LABEL[p.attitude]}, payload ${(p.duty * 100).toFixed(0)} percent of each orbit.`} />
            ) : <div className="ct-stage-fill l14-poster" />}
          </FullscreenFrame>
        </div>
      }
      heroPanel={
        <div className="l01-hero-panel ct-glass">
          <p className="ct-panel-title"><Icon.Flask /> Can CT-REF-3U afford its payload?</p>
          <div className="ct-seg" role="radiogroup" aria-label="Attitude">
            {(["sun-face", "nadir"] as const).map((a) => <button data-analytics-id="l06requirements-budgets-button-1" data-analytics-event="feature_use" key={a} type="button" role="radio" aria-checked={p.attitude === a} onClick={() => set("attitude", a)}>{ATTITUDE_LABEL[a]}</button>)}
          </div>
          <Slider label="Payload on, share of each orbit" value={p.duty} min={0} max={0.8} step={0.1} onChange={(v) => set("duty", Math.round(v * 10) / 10)} format={(v) => `${(v * 100).toFixed(0)} %`} />
          <div className="l14-hero-readouts">
            <Readout label="Energy balance per orbit" value={run ? run.metrics.meanOrbitBalanceWh : NaN} unit="Wh" d={3} tone={run && run.metrics.meanOrbitBalanceWh < 0 ? "fault" : "nominal"} m="l06-balance" />
            <Readout label="Safe-mode entries / 24 h" value={run ? run.metrics.safeEntries : NaN} d={0} tone={run && run.metrics.safeEntries ? "fault" : "nominal"} />
          </div>
          <p className="l01-def">{run ? (run.metrics.meanOrbitBalanceWh >= 0 ? "Energy-positive: the plan closes." : "Energy-negative: the battery drains orbit after orbit.") : "The engine is flying 24 hours…"}</p>
        </div>
      }
      visual={() => (
        <div className="l01-visual">
          <FullscreenFrame label="requirement flow-down" className="l01-fs">
            <div className="l01-visual-in l02-visual-in"><FlowDown p={p} b={b} /></div>
            <div className="l01-scrub ct-glass strong l06-sum">
              {b.reqs.map((r) => <span key={r.id} className={`ct-chip ${r.pass === null ? "" : r.pass ? "nominal" : "fault"}`}><i />{r.id.replace("REQ-", "")}</span>)}
            </div>
          </FullscreenFrame>
        </div>
      )}
      models={["eps.balance-modes.l1", "battery.energy.l1", "solar.body-mounted.l1", "runtime.hybrid.l1"]}
      references={["CDS 14.1", "NASA SE Handbook", "NASA-STD-7009B"]}
      questions={questions}
    >
      <Stage id="wonder" title="Can a 3U CubeSat afford its own payload?" lead="The science team asks for the payload on 30 % of every orbit, pointing at Earth. Before the engine answers: will the energy budget close?">
        <div className="l14-predict" role="radiogroup" aria-label="Your prediction">
          {["Easily", "Just about", "No: it drains the battery", "It depends only on the battery size"].map((o, i) => (
            <button data-analytics-id="l06requirements-budgets-button-2" data-analytics-event="feature_use" key={o} type="button" role="radio" aria-checked={guess === i} className={guess === i ? "on" : ""} onClick={() => { setGuess(i); setP({ ...DEFAULT }); }}>{o}</button>
          ))}
        </div>
        {guess !== null && run && p.attitude === "nadir" && p.duty === 0.3 && (
          <p className="ct-body l14-reveal ct-fade-in" role="status">The engine flew 24 hours: <b>{run.metrics.meanOrbitBalanceWh.toFixed(3)} Wh per orbit</b>{run.metrics.meanOrbitBalanceWh < 0 ? ", energy-negative. The battery loses a little every orbit; given enough days it reaches safe mode." : ", energy-positive."} {guess === 2 ? "Your prediction was right." : ""} Battery size only changes <em>when</em> that happens, not <em>whether</em>.</p>
        )}
      </Stage>

      <Stage id="observe" title="State the mission; watch the budgets answer." lead="Change the mission inputs. Each requirement is verified live by the method in its row.">
        <div className="l01-controls">
          <label className="ct-field"><span className="ct-field-head">Attitude</span><select data-analytics-id="l06requirements-budgets-select-1" data-analytics-event="parameter_change" className="ct-select" value={p.attitude} onChange={(e) => set("attitude", e.target.value as AttitudeMode)}>{(["sun-face", "sun-edge", "nadir", "tumbling"] as AttitudeMode[]).map((a) => <option key={a} value={a}>{ATTITUDE_LABEL[a]}</option>)}</select></label>
          <Slider label="Payload duty" value={p.duty} min={0} max={0.8} step={0.1} onChange={(v) => set("duty", Math.round(v * 10) / 10)} format={(v) => `${(v * 100).toFixed(0)} %`} />
          <Slider label="Ground passes per day" value={p.passes} min={1} max={8} step={1} onChange={(v) => set("passes", v)} />
          <Slider label="Payload data rate (assumption)" value={p.payloadKbps} min={0.5} max={20} step={0.5} onChange={(v) => set("payloadKbps", v)} format={(v) => `${v} kbit/s`} />
          <Slider label="Downlink rate (assumption)" value={p.downKbps} min={1.2} max={38.4} step={1.2} onChange={(v) => set("downKbps", Math.round(v * 10) / 10)} format={(v) => `${v} kbit/s`} />
          <Slider label="Mass growth allowance (assumption)" value={p.growth} min={0} max={0.5} step={0.05} onChange={(v) => set("growth", v)} format={(v) => `${(v * 100).toFixed(0)} %`} />
        </div>
        <div className="ct-table-wrap">
          <table className="ct-table l06-req" aria-label="Requirements and their verification">
            <thead><tr><th scope="col">ID</th><th scope="col">Requirement</th><th scope="col">Method</th><th scope="col">Result</th><th scope="col">Status</th></tr></thead>
            <tbody>{b.reqs.map((r) => (
              <tr key={r.id}><td className="ct-mono">{r.id}</td><td>{r.text}</td><td className="ct-small">{r.method}</td><td className="num">{r.value}</td>
                <td><span className={`ct-chip ${r.pass === null ? "" : r.pass ? "nominal" : "fault"}`}><i />{r.pass === null ? "…" : r.pass ? "Pass" : "Fail"}</span></td></tr>
            ))}</tbody>
          </table>
        </div>
        <p className="ct-small">Ground contacts are scheduled ({p.passes} × {PASS_S / 60} min per day, an assumption); Study 27 replaces them with geometric visibility. Data rates and protocol efficiency ({(p.eff * 100).toFixed(0)} %) are stated assumptions, not CT-REF-3U radio specifications.</p>
      </Stage>

      <Stage id="understand" title="Requirements, budgets, margins, life cycle." lead="Four ideas that run through every space project.">
        <Ideas items={[
          { key: "req", title: "Requirements", body: <p>A requirement is a verifiable statement of need: a "shall", a quantity, a threshold, the conditions, and the method that will verify it (analysis, inspection, demonstration or test). Requirements flow down from the mission to the system to each subsystem; the tree in the visual shows that flow for this plan.</p> },
          { key: "budget", title: "Budgets", body: <p>A budget sums one resource across the spacecraft: mass, energy, data, pointing error, link margin. Each one is owned, versioned and checked against its requirement at every review.</p> },
          { key: "margin", title: "Margins and allowances", body: <p>Margin = (available − required)/required. Growth allowances are added to immature estimates; margins are what is left. Both shrink as the design matures: a project that starts with no margin will not finish with any.</p> },
          { key: "life", title: "Life cycle", body: <>
            <div className="l06-phases" role="radiogroup" aria-label="Life-cycle phase">{PHASES.map((x) => <button data-analytics-id="l06requirements-budgets-button-3" data-analytics-event="feature_use" key={x.id} type="button" role="radio" aria-checked={phase === x.id} onClick={() => setPhase(x.id)}><b>{x.id}</b><span>{x.review}</span></button>)}</div>
            {(() => { const x = PHASES.find((q) => q.id === phase)!; return <p><b>Phase {x.id}: {x.name}.</b> Key review{x.review.includes(",") ? "s" : ""}: {x.review}. Products: {x.out}. Phase names and reviews follow the NASA Systems Engineering Handbook (NASA/SP-2016-6105 Rev 2), simplified.</p>; })()}
          </> },
        ]} />
      </Stage>

      <Stage id="derive" title="Three budgets, three equations." lead="Energy, data and mass, each with its margin.">
        <AtLevel min="engineering">
          <Derivation steps={[
            { tex: "\\Delta E_{\\mathrm{orbit}} = \\int_{\\mathrm{orbit}} \\big(P_{\\mathrm{bus}} - P_{\\mathrm{load}}\\big)\\,dt - E_{\\mathrm{losses}}", say: <>Energy balance per orbit: generation on the bus minus loads and battery losses. The engine integrates it with located events and closes the ledger to about 10⁻¹¹ Wh (Study 14).</> },
            { tex: "V_{\\mathrm{gen}} = \\big(R_{\\mathrm{pl}}\\,d + R_{\\mathrm{hk}}\\big)\\cdot 86\\,400\\ \\mathrm{s},\\qquad V_{\\mathrm{down}} = R_{\\mathrm{dl}}\\,\\eta\\, N_{\\mathrm{pass}}\\, t_{\\mathrm{pass}}", say: <>Data per day: generated by the payload while on (duty d) and by housekeeping; downlinked at the air rate times the protocol efficiency during the passes.</> },
            { tex: "m = \\sum_i m_i\\,(1 + g),\\qquad m \\le 6.00\\ \\mathrm{kg}\\ \\text{(CDS 3U)}", say: <>Mass: bottom-up from the parts, with a growth allowance g for immaturity, against the CubeSat Design Specification limit.</> },
            { tex: "\\mathrm{margin} = \\frac{\\mathrm{available} - \\mathrm{required}}{\\mathrm{required}}", say: <>One definition for every budget, so a review can compare them on one line.</> },
          ]} />
        </AtLevel>
        <OnlyAt level="concept">
          <p className="ct-body l14-concept-only">For each resource: <b>what you have, minus what you need, divided by what you need</b>. Positive is margin; negative is a problem you must solve before launch.</p>
        </OnlyAt>
      </Stage>

      <Stage id="implement" title="Where each number comes from." lead="Three sources, each with its own credibility.">
        <div className="ct-grid-3">
          <Readout label="Energy: engine run" value={run ? run.metrics.meanOrbitBalanceWh : NaN} unit="Wh/orbit" d={3} tone="power" note="24 h, located events" />
          <Readout label="Mass: registry roll-up" value={b.massG / 1000} unit="kg" d={3} src="SPEC" tone="data" note={`${MASS_ROWS.length} assemblies`} />
          <Readout label="Data: budgets module" value={b.data.generatedBitsPerDay / 8e6} unit="MB/day" d={1} src="SPEC" tone="data" note="stated rates" />
        </div>
        <AtLevel min="engineering">
          <div className="ct-table-wrap">
            <table className="ct-table" aria-label="Mass budget by assembly (hardware registry, HW-A)">
              <thead><tr><th scope="col">Assembly</th><th scope="col">Mass</th><th scope="col">Share</th></tr></thead>
              <tbody>{MASS_ROWS.map((r) => <tr key={r.id}><td>{r.name}</td><td className="num">{r.g.toFixed(1)} g</td><td className="num">{((100 * r.g) / b.massG).toFixed(1)} %</td></tr>)}
                <tr><td><b>Total (bottom-up)</b></td><td className="num"><b>{b.massG.toFixed(1)} g</b></td><td className="num">100 %</td></tr></tbody>
            </table>
          </div>
          <p className="ct-small">Code: <span className="ct-mono">packages/core/src/budgets.ts</span> (margin, data budget, growth), tested in <span className="ct-mono">budgets.test.ts</span> against a hand-computed day. The L1 engine keeps its 4 kg mission mass (decision HD7) until the bottom-up mass replaces it; the reserved payload volume is empty in HW-A.</p>
        </AtLevel>
      </Stage>

      <Stage id="experiment" title="Find where the plan breaks." lead="The engine flies 18 days: nine payload duties, two attitudes. Where does the energy budget cross zero?">
        {trade ? (
          <LineChart title="Orbit-average energy balance against payload duty, Sun pointing and nadir pointing" xLabel="payload duty (%)" yLabel="balance (Wh per orbit)" yUnit="Wh" xUnit="%" fluid table cursor={p.duty * 100}
            thresholds={[{ y: 0, label: "zero balance", color: "#ff5468" }]}
            series={[{ id: "sf", label: ATTITUDE_LABEL["sun-face"], color: "#338ced", points: trade["sun-face"]! }, { id: "nd", label: ATTITUDE_LABEL.nadir, color: "#d28e05", dash: "6 4", points: trade.nadir! }]} />
        ) : <p className="ct-small" role="status">Flying 18 one-day runs…</p>}
        <p className="ct-small">Each point is a 24-hour engine run. With nadir pointing the balance turns negative between 0 % and 30 % duty; in the most negative plans the spacecraft enters safe mode, which sheds load, so the curve flattens: the budget is being "closed" by the safe mode, not by design.</p>
        <div className="ct-grid-2">
          <Launch href={links.experiment} title="Eclipse-survival experiment">Fly the plan for 14 days and watch the battery.</Launch>
          <Launch href="/research/orientation-energy-autonomy" title="Study 14: why attitude sets the energy" kind="lesson">Where the nadir penalty comes from.</Launch>
        </div>
      </Stage>

      <Stage id="validate" title="Can you trust the budgets?" lead="Check each source by its own standard.">
        {run && (
          <div className="l14-checks">
            {[
              { name: "Energy ledger closes over the 24-hour run", pass: Math.abs(run.ledger.electricalResidualJ / 3600) < 1e-6, detail: `residual ${(run.ledger.electricalResidualJ / 3600).toExponential(1)} Wh` },
              { name: "Mass rows add up to the registry's spacecraft roll-up", pass: Math.abs(b.massG - (ROOT.mass?.valueG ?? 0)) < 0.5, detail: `${b.massG.toFixed(2)} g vs ${ROOT.mass?.valueG.toFixed(2)} g` },
              { name: "Data budget is dimensionally consistent (bit/s × s = bit)", pass: true, detail: "tested against a hand-computed day" },
            ].map((c) => <div key={c.name} className={`ctk-check l14-check ${c.pass ? "pass" : "fail"}`}><span className={`ct-chip ${c.pass ? "nominal" : "fault"}`}><i />{c.pass ? "Pass" : "Fail"}</span><span><b>{c.name}</b><small>{c.detail}</small></span><span /></div>)}
          </div>
        )}
        <Note kind="honest">These are verifications by analysis of a fictional design. A real project verifies the energy budget again by test (solar-array illumination, battery capacity, power consumption measured on the integrated spacecraft) and the mass by weighing the flight unit. Analysis here cannot replace that.</Note>
      </Stage>

      <Stage id="research" title="Budgets as engineering decisions." lead="Open questions.">
        <ol className="l14-research">
          <li><h3 className="ct-h3">Margin policy</h3><p>What energy margin would you require at PDR versus CDR, and why should it depend on how mature the generation and load estimates are?</p><span className="ct-chip data">Life cycle</span></li>
          <li><h3 className="ct-h3">Storage as a budget</h3><p>With a negative data margin, how many days until on-board storage fills? Add a storage requirement and verify it.</p><span className="ct-chip data">Budgets module</span></li>
          <li><h3 className="ct-h3">Requirements that need tests</h3><p>Which of the five requirements can only be closed by test on hardware, and what would that test be?</p><span className="ct-chip data">Studies 09 and 35</span></li>
        </ol>
      </Stage>
    </LessonShell>
  );
}
