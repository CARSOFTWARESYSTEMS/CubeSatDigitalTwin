"use client";
// Study 21's fault matrix: every fault against every operating plan, one 50-orbit engine run per
// cell. The verdict comes from the run's metrics (survival.ts verdictOf); selecting a cell flies it.
import type { FaultDef, PlanDef, Verdict } from "../../../../core/src/survival";
import { VERDICT_LABEL } from "../../../../core/src/survival";
import { VERDICT_COLOR } from "./SurvivalRibbon";

export interface MatrixCell { plan: string; fault: string; verdict: Verdict; minSoc: number; safeEntries: number; unmetWh: number }
const GLYPH: Record<Verdict, string> = { survives: "✓", "safe-recovers": "↻", "safe-holds": "■", brownout: "✕" };

export default function FaultMatrix({ plans, faults, cells, selected, onSelect, short }: { plans: readonly PlanDef[]; faults: readonly FaultDef[]; cells: MatrixCell[]; selected: { plan: string; fault: string }; onSelect: (plan: string, fault: string) => void; short: Record<string, string> }) {
  return (
    <div className="l21-matrix-wrap">
      <div className="l21-matrix" role="grid" aria-label="Verdict for every fault (rows) under every plan (columns), 50 orbits each">
        <div className="l21-mrow head" role="row"><span role="columnheader" className="l21-mcorner">fault ↓ plan →</span>{plans.map((p) => <span key={p.id} role="columnheader">{p.label}</span>)}</div>
        {faults.map((f) => (
          <div key={f.id} className="l21-mrow" role="row">
            <span role="rowheader">{short[f.id] ?? f.label}</span>
            {plans.map((p) => {
              const c = cells.find((x) => x.plan === p.id && x.fault === f.id);
              const sel = selected.plan === p.id && selected.fault === f.id;
              return (
                <button data-analytics-id="fault-matrix-button-1" data-analytics-event="feature_use" key={p.id} type="button" role="gridcell" aria-selected={sel} className={`l21-mcell${sel ? " sel" : ""}`} style={c ? { ["--v" as string]: VERDICT_COLOR[c.verdict] } : undefined} onClick={() => onSelect(p.id, f.id)}
                  aria-label={c ? `${f.label}, ${p.label}: ${VERDICT_LABEL[c.verdict]}, lowest SOC ${(c.minSoc * 100).toFixed(0)} %, ${c.safeEntries} safe entries${c.unmetWh > 1e-9 ? `, ${c.unmetWh.toFixed(1)} Wh unmet` : ""}` : "running"}>
                  {c ? <><i aria-hidden="true">{GLYPH[c.verdict]}</i><b>{(c.minSoc * 100).toFixed(0)}<small>%</small></b><span>{c.unmetWh > 1e-9 ? `${c.unmetWh.toFixed(0)} Wh unmet` : c.safeEntries ? `${c.safeEntries}× safe` : "no safe"}</span></> : <span>…</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <p className="ct-small l21-mkey">{(Object.keys(GLYPH) as Verdict[]).map((v) => <span key={v}><i style={{ color: VERDICT_COLOR[v] }}>{GLYPH[v]}</i> {VERDICT_LABEL[v]}</span>)} · number: lowest SOC over 50 orbits.</p>
    </div>
  );
}
