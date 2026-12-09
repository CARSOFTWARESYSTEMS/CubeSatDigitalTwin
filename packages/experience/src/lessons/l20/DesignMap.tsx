"use client";
// Study 20's design-space map: one engine day per cell, payload duty across, payload window phase
// down; colour = the day's minimum state of charge, a ring = safe mode was entered. Selecting a cell
// loads that plan into the study. Every cell is a full L1 mission run.
export interface MapCell { duty: number; phase: number; minSoc: number; safeEntries: number }

export default function DesignMap({ cells, duties, phases, reserve, selected, onSelect, eclipseNote }: { cells: MapCell[]; duties: number[]; phases: number[]; reserve: number; selected: { duty: number; phase: number }; onSelect: (d: number, p: number) => void; eclipseNote: string }) {
  const color = (s: number) => {
    const f = Math.max(0, Math.min(1, (s - reserve) / (1 - reserve)));
    return s < reserve ? "#7a1f2b" : `hsl(${10 + f * 140}, 70%, ${30 + f * 18}%)`;
  };
  return (
    <div className="l20-map" role="grid" aria-label="Minimum state of charge for each payload duty (columns) and window phase (rows)">
      <div className="l20-map-row head" role="row"><span role="columnheader" className="l20-map-corner">phase ↓ duty →</span>{duties.map((d) => <span key={d} role="columnheader">{Math.round(d * 100)} %</span>)}</div>
      {phases.map((p) => (
        <div key={p} className="l20-map-row" role="row">
          <span role="rowheader">{p.toFixed(1)}</span>
          {duties.map((d) => {
            const c = cells.find((x) => Math.abs(x.duty - d) < 1e-9 && Math.abs(x.phase - p) < 1e-9);
            const sel = Math.abs(selected.duty - d) < 1e-9 && Math.abs(selected.phase - p) < 1e-9;
            return (
              <button data-analytics-id="design-map-button-1" data-analytics-event="feature_use" key={d} type="button" role="gridcell" aria-selected={sel} className={`l20-cell${sel ? " sel" : ""}${c && c.safeEntries > 0 ? " safe" : ""}`} style={{ background: c ? color(c.minSoc) : "rgba(255,255,255,0.04)" }}
                onClick={() => onSelect(d, p)} aria-label={c ? `Duty ${Math.round(d * 100)} %, phase ${p.toFixed(1)}: minimum SOC ${(c.minSoc * 100).toFixed(0)} %${c.safeEntries ? `, ${c.safeEntries} safe-mode entries` : ""}` : "running"}>
                {c ? `${Math.round(c.minSoc * 100)}` : "…"}
              </button>
            );
          })}
        </div>
      ))}
      <p className="ct-small">Numbers: the day's minimum SOC in %. Red: below the {Math.round(reserve * 100)} % reserve. Ringed: safe mode entered. Phase 0 opens the window at the epoch's orbit position; {eclipseNote}</p>
    </div>
  );
}
