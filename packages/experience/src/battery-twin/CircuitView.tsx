// The pack's corrected electrical circuit (battery circuit v1) at one instant of a run. Current is drawn only on
// branches that the continuity functions (currentPath, balancingPaths) report as conducting in the run's FET and
// balancing state; signal links are never drawn as current. Inferred connections are dashed.
import { balancingPaths, currentPath, POWER_BRANCHES, type SwitchState } from "@cubetwin/core";

const X: Record<string, number> = { GND: 30, Q_MID: 118, PACK_N: 206, BMS_SNS: 294, CELL1_N: 382, CELL1: 482, CELL2_N: 570, CELL2: 670, CELL2_P: 758, VBAT: 846 };
const Y = 70;
const LABEL: Record<string, string> = {
  "battery:Q2": "Q2", "battery:Q1": "Q1", "battery:R1": "R1", "battery/strip-2": "strip 2", "battery:B1": "B1",
  "battery/strip-1": "strip 1", "battery:B2": "B2", "battery/strip-3": "strip 3", "battery:F1": "F1",
};
const ROLE: Record<string, string> = {
  "battery:Q2": "discharge FET", "battery:Q1": "charge FET", "battery:R1": "shunt", "battery/strip-2": "inferred", "battery:B1": "cell",
  "battery/strip-1": "series link", "battery:B2": "cell", "battery/strip-3": "inferred", "battery:F1": "fuse",
};

export interface CircuitViewProps {
  state: SwitchState;
  /** Pack current, A (positive in discharge); sets the arrow direction and the label. */
  currentA: number;
  onSelect?: (id: string) => void;
  selected?: string | null;
}

export default function CircuitView({ state, currentA, onSelect, selected }: CircuitViewProps) {
  const path = new Set(currentPath(state));
  const flowing = Math.abs(currentA) > 1e-9 && path.size > 0;
  const dir = currentA >= 0 ? "discharge" : "charge";
  const bleed = new Set(balancingPaths(state).flat());
  const main = POWER_BRANCHES.filter((b) => LABEL[b.part]);
  const mark = (id: string) => (selected === id ? " sel" : "");
  return (
    <svg className="bt-circuit" viewBox="0 0 880 222" role="img" aria-label={`Pack circuit: ${flowing ? `current ${Math.abs(currentA).toFixed(2)} A, ${dir}` : "no current"}; charge FET ${state.chargeFet ? "on" : "off"}, discharge FET ${state.dischargeFet ? "on" : "off"}.`}>
      <defs>
        <marker id="bt-arrow" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8z" className={`bt-arrowhead ${dir}`} /></marker>
      </defs>
      {main.map((b) => {
        const x1 = Math.min(X[b.a]!, X[b.b]!), x2 = Math.max(X[b.a]!, X[b.b]!);
        const on = flowing && path.has(b.part);
        const open = b.switch && !state[b.switch];
        const mid = (x1 + x2) / 2;
        return (
          <g key={b.part} className={`bt-br ${b.kind}${on ? ` on ${dir}` : ""}${open ? " open" : ""}${b.class === "inferred" ? " inferred" : ""}${mark(b.part)}`}
            onClick={() => onSelect?.(b.part)} role="button" tabIndex={0} aria-label={`${LABEL[b.part]}${open ? ", open" : ""}${on ? ", carrying current" : ""}`}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect?.(b.part); } }}>
            <line x1={x1} y1={Y} x2={open ? mid - 10 : x2} y2={Y} markerMid={on ? "url(#bt-arrow)" : undefined} />
            {open && <line x1={mid + 10} y1={Y} x2={x2} y2={Y} />}
            {b.kind === "cell" && <><line className="sym" x1={mid - 4} y1={Y - 16} x2={mid - 4} y2={Y + 16} /><line className="sym" x1={mid + 4} y1={Y - 9} x2={mid + 4} y2={Y + 9} /></>}
            {(b.kind === "shunt" || b.kind === "fuse") && <rect className="sym" x={mid - 16} y={Y - 7} width={32} height={14} rx={2} />}
            {b.kind === "switch" && <circle className="sym" cx={mid} cy={Y} r={open ? 0 : 5} />}
            {on && <polyline className="flow" points={`${dir === "discharge" ? x1 + 8 : x2 - 8},${Y - 22} ${mid},${Y - 22}`} markerEnd="url(#bt-arrow)" />}
            <text x={mid} y={Y + 32} textAnchor="middle">{LABEL[b.part]}</text>
            <text className="role" x={mid} y={Y + 45} textAnchor="middle">{ROLE[b.part]}</text>
          </g>
        );
      })}
      {/* Return path through the EPS (stack header J901, interface IF-PWR-005). */}
      <g className={`bt-br port${flowing ? ` on ${dir}` : ""}${mark("battery:J901")}`} onClick={() => onSelect?.("battery:J901")}>
        <polyline points={`${X.VBAT},${Y} ${X.VBAT},190 ${X.GND},190 ${X.GND},${Y}`} fill="none" />
        <rect className="sym" x={358} y={176} width={164} height={28} rx={4} />
        <text x={440} y={194} textAnchor="middle">EPS load / charger · J901</text>
      </g>
      {/* Balancing bleed paths across each cell. */}
      {([["battery:R2", "battery:Q3", "CELL1_N", "CELL1", "bleed B1"], ["battery:R3", "battery:Q4", "CELL2_N", "CELL2", "bleed B2"]] as const).map(([r, q, a, b, label]) => (
        <g key={r} className={`bt-br bleed${bleed.has(r) ? " on balance" : ""}${mark(r)}`} onClick={() => onSelect?.(r)}>
          <polyline points={`${X[a]},${Y} ${X[a]},${Y + 62} ${X[b]},${Y + 62} ${X[b]},${Y}`} fill="none" />
          <text x={(X[a]! + X[b]!) / 2} y={Y + 76} textAnchor="middle">{label} · {bleed.has(r) ? "on" : "off"}</text>
        </g>
      ))}
      {Object.entries(X).map(([n, x]) => <circle key={n} className="bt-node" cx={x} cy={Y} r={3} />)}
    </svg>
  );
}
