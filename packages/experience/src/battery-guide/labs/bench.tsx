"use client";
// Multi-pack labs: the twin's parallel-network solver (runNetwork, unchanged) on the virtual laboratory bench, shown
// with the twin's own bench views; and one network solve on linear branches checked against its closed form.
import { useEffect, useMemo, useState } from "react";
import { networkWarnings, runNetwork, solveParallel, validateNetworkConfig, type NetworkRun } from "../../../../core/src/battery-twin/network";
import { BenchCharts, BenchCircuitView, BenchReadout, PACK_COLORS, PackComparison, sampleAtN } from "../../battery-twin/BenchViews";
import { ClockTimeline, useClockTime, usePlaybackClock } from "../../learn/lab";
import { useReducedMotion } from "../../ui/capabilities";
import { twinHref } from "../curriculum";
import { useGuide } from "../parts";
import { BENCH_DEFAULTS, benchConfig, WEAK_CELLS, type BenchForm, type BenchPreset } from "./bench-config";
import { LabFrame, Num, Out, Outs, Range, fmt } from "./kit";

export type { BenchPreset } from "./bench-config";

export function BenchLab({ preset = "sharing" }: { preset?: BenchPreset }) {
  const reduced = useReducedMotion();
  const { inPackage } = useGuide();
  const [f, setF] = useState<BenchForm>(BENCH_DEFAULTS[preset]);
  const cfg = useMemo(() => benchConfig(f, preset), [f, preset]);
  const errors = validateNetworkConfig(cfg);
  const warnings = networkWarnings(cfg);
  const [run, setRun] = useState<NetworkRun | null>(null);
  const [ranWith, setRanWith] = useState("");
  const [busy, setBusy] = useState(false);
  const key = JSON.stringify(cfg);
  const go = () => { setBusy(true); requestAnimationFrame(() => { setRun(runNetwork(cfg, () => 0)); setRanWith(key); setBusy(false); }); };
  useEffect(() => { go(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const end = run?.samples.at(-1)?.tS ?? 0;
  const pb = usePlaybackClock(end, { speed: 60, initial: preset === "isolation" ? 0 : Math.min(end, 900) });
  const t = useClockTime(pb.clock);
  const s = run && run.samples.length ? sampleAtN(run.samples, t) : undefined;
  const last = `P${f.packs}`;
  const [selected, setSelected] = useState(last);
  const iso = run?.events.find((e) => e.kind === "isolated");
  const set = (p: Partial<BenchForm>) => setF((x) => ({ ...x, ...p }));
  return (
    <LabFrame title={preset === "isolation" ? "A weak pack isolates itself and the others take its share" : preset === "solver" ? "Kirchhoff's laws solved at every step" : "How parallel packs share the load"}
      evidence={["SIMULATED", "REPRESENTATIVE PARAMETERS"]}
      concept={preset === "isolation" ? "When one pack's BMS opens its FETs, the bus current is redistributed over the remaining packs: each of them now carries more." : preset === "solver" ? "All connected packs share one bus voltage (KVL); their branch currents add up to the load current (KCL). A pack with higher resistance carries less." : "Packs at different states of charge connected in parallel exchange current until their voltages agree, even with no load."}
      model={<>Parallel-network solver {run ? <span className="ct-mono">{run.record.model.id} {run.record.model.version}</span> : "runNetwork"}: Newton on KCL/KVL each step, exact cell steps (zero-order hold), BMS state machine per pack. Virtual laboratory bench, zero interconnect resistance.</>}
      inputs={<>
        <Range label="Packs in parallel" value={f.packs} min={2} max={4} step={1} onChange={(v) => { set({ packs: v, busA: Math.round(v * 1.4 * 10) / 10 }); setSelected(`P${v}`); }} />
        <Num label="Bus discharge current" unit="A" value={f.busA} min={0.1} max={10 * f.packs} step={0.1} onChange={(v) => set({ busA: v })} />
        <Num label="Discharge" unit="min" value={f.minutes} min={1} max={240} onChange={(v) => set({ minutes: v })} />
        <Num label="Rest after" unit="min" value={f.restMin} min={0} max={120} onChange={(v) => set({ restMin: v })} />
        <Num label={WEAK_CELLS[preset].length === 1 ? `Initial SOC of ${last}.${WEAK_CELLS[preset][0]}` : `Initial SOC of ${last}`} unit="%" value={Math.round(f.weakSoc * 100)} min={1} max={100} onChange={(v) => set({ weakSoc: v / 100 })} hint={WEAK_CELLS[preset].length === 1 ? `one cell; every other cell starts at 90 %` : `others start at 90 %`} />
        <Num label={`R0 of each ${last} cell`} unit="mΩ" value={Math.round(f.weakR0 * 1000)} min={0} max={500} onChange={(v) => set({ weakR0: v < 5 ? 0 : v / 1000 })} hint="0 = the seeded reference value; 5 to 500 mΩ" />
      </>}
      onReset={() => setF(BENCH_DEFAULTS[preset])}
      run={{ onRun: go, stale: !!run && ranWith !== key, busy, label: "Run the bench", disabled: errors.length > 0 }}
      limits={<>A virtual bench, not spacecraft wiring: P1 is the CT-REF-3U pack and P2–P4 further instances of the same design. No interconnect resistance, precharge or current limiting (not specified). An under-voltage-isolated pack cannot reconnect without charge current.</>}>
      {errors.map((e) => <p key={e} className="bg-error" role="alert">{e}</p>)}
      {warnings.map((w) => <p key={w} className="bg-warn">{w}</p>)}
      {run && s ? (
        <>
          <BenchReadout s={s} end={end} />
          <PackComparison s={s} run={run} selected={selected} onSelect={setSelected} />
          <div className="bt-card ct-glass">
            <BenchCircuitView s={s} selected={selected} onSelect={setSelected} />
            <ClockTimeline pb={pb} label="Simulation time" step={run.record.solver.dtS} reducedMotion={reduced} format={(x) => `${(x / 60).toFixed(1)} min`} />
          </div>
          <Outs>
            <Out label="Largest KCL residual" text={run.residuals.maxKclA.toExponential(1)} unit="A" note="|Σ branch − bus| over all steps" />
            <Out label="Largest KVL residual" text={run.residuals.maxKvlV.toExponential(1)} unit="V" note={`tolerance ${run.record.solver.kvlToleranceV} V`} />
            <Out label="Newton iterations" text={`≤ ${run.residuals.maxNewtonIterations}`} note="per step" />
            <Out label="Pack-to-pack transfer" value={run.bus.internalTransferJ / 3600} unit="Wh" d={4} note="internal, never delivered to the load" />
            <Out label="Energy closure" text={run.residuals.aggregateClosureJ.toExponential(1)} unit="J" note="chemical − (terminal + heat + RC + balancing)" />
            {iso && <Out label={`${iso.pack} isolated at`} value={iso.tS / 60} unit="min" d={1} tone="fault" />}
          </Outs>
          <BenchCharts run={run} t={t} selected={selected} />
          <p className="bg-p"><a className="ct-btn small" href={twinHref("operate", f.packs)}>{inPackage ? "Run this bench in Operate" : `Open Operate with ${f.packs} packs`}</a></p>
        </>
      ) : <p className="bg-p" role="status">{run ? run.record.termination : "Solving…"}</p>}
    </LabFrame>
  );
}

/** One bus solve with linear branches V̄_k(I) = E_k − R_k I, compared with the closed form. */
export function NetworkSolveLab() {
  const [E, setE] = useState([8.2, 8.1, 7.9]);
  const [R, setR] = useState([0.06, 0.06, 0.12]);
  const [I, setI] = useState(4.2);
  const br = E.map((e, k) => ({ meanV: (i: number) => e - R[k]! * i, slope: () => -R[k]! }));
  const sol = solveParallel(br, { kind: "current", iA: I });
  const g = R.reduce((a, r) => a + 1 / r, 0);
  const vExact = (E.reduce((a, e, k) => a + e / R[k]!, 0) - I) / g;
  const iExact = E.map((e, k) => (e - vExact) / R[k]!);
  const setAt = (arr: number[], k: number, v: number, f: (x: number[]) => void) => f(arr.map((x, j) => (j === k ? v : x)));
  return (
    <LabFrame title="One step of the network solver, checked by hand" evidence={["NUMERICALLY VERIFIED", "EDUCATIONAL CALCULATION"]}
      concept="Each pack is a voltage source behind a resistance. One bus voltage satisfies all of them and the load: Newton finds it; for straight-line branches it has a closed form to compare with."
      model={<>solveParallel from the twin's network solver, called with linear branch models; the closed form is V = (Σ Eₖ/Rₖ − I) / Σ 1/Rₖ.</>}
      inputs={<>
        {E.map((e, k) => <Num key={`e${k}`} label={`E${k + 1}`} unit="V" value={e} min={6} max={8.4} step={0.01} onChange={(v) => setAt(E, k, v, setE)} />)}
        {R.map((r, k) => <Num key={`r${k}`} label={`R${k + 1}`} unit="Ω" value={r} min={0.01} max={1} step={0.01} onChange={(v) => setAt(R, k, v, setR)} />)}
        <Num label="Load current" unit="A" value={I} min={-12} max={30} step={0.1} onChange={setI} />
      </>}
      onReset={() => { setE([8.2, 8.1, 7.9]); setR([0.06, 0.06, 0.12]); setI(4.2); }}
      limits="Linear branches are a teaching simplification: in the twin each branch is the step-average voltage of two cells with OCV curves and RC states.">
      <div className="bg-scroll" tabIndex={0}><table className="bg-table">
        <thead><tr><th scope="col">Branch</th><th scope="col">Newton current (A)</th><th scope="col">Closed form (A)</th><th scope="col">Difference (A)</th></tr></thead>
        <tbody>{sol.currents.map((i, k) => <tr key={k}><th scope="row"><i className="bg-dot" style={{ background: PACK_COLORS[k] }} />P{k + 1}</th><td className="ct-mono">{fmt(i, 6)}</td><td className="ct-mono">{fmt(iExact[k]!, 6)}</td><td className="ct-mono">{(i - iExact[k]!).toExponential(1)}</td></tr>)}</tbody>
      </table></div>
      <Outs>
        <Out label="Bus voltage (Newton)" value={sol.busV} unit="V" d={6} />
        <Out label="Bus voltage (closed form)" value={vExact} unit="V" d={6} />
        <Out label="Iterations" text={String(sol.iterations)} />
        <Out label="KCL residual" text={sol.kclResidualA.toExponential(1)} unit="A" />
        <Out label="KVL residual" text={sol.kvlResidualV.toExponential(1)} unit="V" />
        {iExact.some((i) => i < 0) && <Out label="Note" text="a branch charges" tone="charge" note="its E is below the bus voltage: the other packs charge it" />}
      </Outs>
    </LabFrame>
  );
}
