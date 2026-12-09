// Battery Digital Twin, B2 bench views: aggregate readout, pack comparison, the bench circuit (virtual common bus with
// one branch per pack), per-pack charts, ledgers and the instance-aware component state. Every value comes from one
// network run sample at time t; nothing a model did not compute is shown (unsupported quantities are stated, never
// shown as zero).
import type { ReactNode } from "react";
import {
  BENCH_ASSUMPTIONS, CLOSED, NETWORK_QUANTITIES, REFERENCE_BMS, hardwareById,
  type CellOverride, type NetworkPackSample, type NetworkRun, type NetworkSample, type SwitchState,
} from "@cubetwin/core";
import { Gauge } from "../design/widgets";
import { LineChart } from "../ui/primitives";

/** Pack identity colours: existing tokens that do not carry the charge (green) or fault meanings of the twin. */
export const PACK_COLORS = ["var(--ct-data)", "var(--ct-discharge)", "var(--ct-power)", "var(--ct-ink-2)"] as const;
export const fmt = (v: number, d = 3) => (Number.isFinite(v) ? v.toFixed(d) : "—");
const pct = (v: number, d = 1) => fmt(v * 100, d);
const FAULT_LABEL: Record<string, string> = {
  overVoltage: "over-voltage", underVoltage: "under-voltage", overCurrentDischarge: "discharge over-current", overCurrentCharge: "charge over-current",
  overTemperature: "over-temperature", underTemperatureCharge: "cold charge block",
};
export const BENCH_EVENT_LABEL: Record<string, string> = {
  overVoltage: "Over-voltage fault", underVoltage: "Under-voltage fault", overCurrentDischarge: "Discharge over-current (latched)", overCurrentCharge: "Charge over-current (latched)",
  overTemperature: "Over-temperature fault", underTemperatureCharge: "Charge blocked (cold)", isolated: "Isolated from the bench bus · currents redistributed",
  reconnected: "Reconnected (BMS released)", "charge-start": "Bench CC/CV charge started", "cv-reached": "Constant-voltage phase (highest cell 4.2 V)",
  "charge-terminated": "Charge terminated", "all-packs-isolated": "All packs isolated · bus carries no current",
};

export const sampleAtN = (s: readonly NetworkSample[], t: number) => {
  let lo = 0, hi = s.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m]!.tS <= t) lo = m; else hi = m - 1; }
  return s[lo];
};
export const packRole = (id: string) => (id === "P1" ? "spacecraft pack" : "bench instance");
export const switchOf = (p: NetworkPackSample): SwitchState => ({ ...CLOSED, chargeFet: p.chargeFet, dischargeFet: p.dischargeFet, balance1: p.balancing[0]!, balance2: p.balancing[1]! });
const flowWord = (i: number) => (i > 1e-9 ? "discharging" : i < -1e-9 ? "charging" : "no current");

function Stat({ label, value, unit, note, tone, small }: { label: string; value: string; unit: string; note?: string; tone?: "fault" | "warn"; small?: boolean }) {
  return (
    <div className={`ct-stat sm bt-stat${tone ? ` ${tone}` : ""}${small ? " word" : ""}`}>
      <span className="ct-stat-label">{label}</span>
      <span className="ct-stat-value">{value}{unit && <small>{unit}</small>}</span>
      {note && <span className="bt-stat-note">{note}</span>}
    </div>
  );
}

/** Aggregate bench telemetry at time t. */
export function BenchReadout({ s, end }: { s: NetworkSample; end: number }) {
  const state = s.state === "all-isolated" ? "all packs isolated" : s.state === "charging-cc" ? `CC charge ${fmt(-s.busA, 2)} A` : s.state === "charging-cv" ? `CV charge ${fmt(-s.busA, 2)} A`
    : s.state === "discharging" ? `delivering ${fmt(s.busA, 2)} A` : s.state === "charging" ? `charging ${fmt(-s.busA, 2)} A` : "at rest";
  return (
    <div className="bt-card bt-readout ct-glass">
      <Gauge value={s.socBench} tone={s.busA > 1e-9 ? "discharge" : s.busA < -1e-9 ? "charge" : "idle"} label="Bench charge SOC (all packs, each limited by its lowest cell)" state={state} markers={[]} />
      <div className="bt-stats">
        <Stat label="Bus voltage" value={s.busV === null ? "—" : fmt(s.busV, 3)} unit={s.busV === null ? "" : "V"} note={s.busV === null ? "no pack connected" : "common bench bus"} />
        <Stat label="Bus current" value={fmt(s.busA, 3)} unit="A" note={Math.abs(s.unservedA) > 1e-9 ? `unserved ${fmt(s.unservedA, 2)} A` : "+ = to the load"} tone={Math.abs(s.unservedA) > 1e-9 ? "warn" : undefined} />
        <Stat label="Bus power" value={fmt(s.busPowerW, 2)} unit="W" />
        <Stat label="Lowest pack SOC" value={pct(s.socLowest)} unit="%" note="L2 pack SOC of the weakest pack" />
        <Stat label="Packs connected" value={`${s.activePacks} / ${s.packs.length}`} unit="" note={s.isolatedPacks ? `${s.isolatedPacks} isolated` : "none isolated"} tone={s.activePacks === 0 ? "fault" : s.isolatedPacks ? "warn" : undefined} />
        <Stat label="Stored energy" value={fmt(s.storedWh, 2)} unit="Wh" note={`connected ${fmt(s.connectedStoredWh, 2)} Wh · open-circuit`} />
      </div>
      <p className="bt-readout-foot"><span className="ct-chip data"><i />SIMULATED</span><span className="ct-mono">t = {fmt(s.tS / 60, 1)} min of {fmt(end / 60, 1)} min</span><span className="bt-bench-note">Virtual laboratory bench · not spacecraft wiring</span></p>
    </div>
  );
}

/** One card per pack: its own telemetry, side by side for comparison; the card selects the pack. */
export function PackComparison({ s, run, selected, onSelect }: { s: NetworkSample; run: NetworkRun; selected: string; onSelect: (id: string) => void }) {
  return (
    <div className="bt-card ct-glass">
      <div className="bt-card-head"><h3 className="bt-card-title">Packs</h3><span className="bt-card-note">select a pack to inspect it</span></div>
      <div className="bt-packs">
        {s.packs.map((p, k) => {
          const setup = run.record.packs[k]!;
          return (
            <button data-analytics-id="bench-views-button-1" data-analytics-event="feature_use" key={p.id} type="button" className={`bt-pack${p.id === selected ? " sel" : ""}${p.connected ? "" : " iso"}`} aria-pressed={p.id === selected} onClick={() => onSelect(p.id)}
              aria-label={`${p.id}, ${packRole(p.id)}, ${p.connected ? "connected" : "isolated"}, branch current ${fmt(p.iA, 2)} A`}>
              <span className="bt-pack-head"><i style={{ background: PACK_COLORS[k] }} /><b>{p.id}</b><span>{packRole(p.id)}</span></span>
              <span className={`ct-chip ${p.connected ? "nominal" : "fault"}`}><i />{p.connected ? "connected" : `isolated${p.faults.length ? ` · ${p.faults.map((f) => FAULT_LABEL[f] ?? f).join(", ")}` : ""}`}</span>
              <dl className="bt-pack-dl">
                <div><dt>Branch current</dt><dd>{fmt(p.iA, 3)} A</dd></div>
                <div><dt>Terminal voltage</dt><dd>{fmt(p.terminalV, 3)} V</dd></div>
                <div><dt>Power</dt><dd>{fmt(p.powerW, 2)} W</dd></div>
                <div><dt>Pack SOC (lowest cell)</dt><dd>{pct(p.socLimiting)} %</dd></div>
                <div><dt>Cells B1 / B2</dt><dd>{fmt(p.cellV[0]!, 3)} / {fmt(p.cellV[1]!, 3)} V</dd></div>
                <div><dt>Cell SOC B1 / B2</dt><dd>{pct(p.soc[0]!)} / {pct(p.soc[1]!)} %</dd></div>
                <div><dt>Heat generation</dt><dd>{fmt(p.heatW, 3)} W</dd></div>
                <div><dt>Stored energy</dt><dd>{fmt(p.storedWh, 2)} Wh</dd></div>
                <div><dt>BMS mode</dt><dd>{p.mode}{p.balancing.some(Boolean) ? " · balancing" : ""}</dd></div>
                <div><dt>FETs CHG / DSG</dt><dd>{p.chargeFet ? "on" : "off"} / {p.dischargeFet ? "on" : "off"}</dd></div>
                <div><dt>Temperature (input)</dt><dd>{setup.cells.map((c) => `${c.temperatureC}`).join(" / ")} °C</dd></div>
              </dl>
              {setup.overridden.length > 0 && <span className="bt-pack-tag">research inputs: {setup.overridden.map((x) => x.split(".")[1]).join(", ")}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** The bench: packs as parallel branches between the virtual bus and its return, the load or charger on the right. */
export function BenchCircuitView({ s, selected, onSelect }: { s: NetworkSample; selected: string; onSelect: (id: string) => void }) {
  const n = s.packs.length;
  const xs = s.packs.map((_, k) => (n === 1 ? 200 : 64 + (k * 336) / (n - 1)));
  const top = 40, bot = 214, xl = 500;
  const busFlow = Math.abs(s.busA) > 1e-9;
  return (
    <svg className="bt-circuit bt-bench" viewBox="0 0 580 246" role="img"
      aria-label={`Bench circuit: ${n} packs in parallel on a virtual bus at ${s.busV === null ? "no voltage (all isolated)" : `${s.busV.toFixed(3)} V`}; bus current ${s.busA.toFixed(2)} A. ${s.packs.map((p) => `${p.id} ${p.connected ? `${p.iA.toFixed(2)} A` : "isolated"}`).join(", ")}.`}>
      <defs>
        <marker id="bt-arrow-d" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 8 4 0 8z" className="bt-arrowhead discharge" /></marker>
        <marker id="bt-arrow-c" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 8 4 0 8z" className="bt-arrowhead charge" /></marker>
      </defs>
      <g className="bt-br virtual"><line x1={20} y1={top} x2={xl + 30} y2={top} /><line x1={20} y1={bot} x2={xl + 30} y2={bot} /></g>
      <text className="bt-bus-label" x={20} y={top - 14}>+ bench bus (virtual){s.busV === null ? "" : ` · ${s.busV.toFixed(3)} V`}</text>
      <text className="bt-bus-label" x={20} y={bot + 24}>− bench return (virtual)</text>
      {s.packs.map((p, k) => {
        const x = xs[k]!, dir = p.iA >= 0 ? "discharge" : "charge", on = p.connected && Math.abs(p.iA) > 1e-9;
        return (
          <g key={p.id} className={`bt-br bench-pack${on ? ` on ${dir}` : ""}${p.connected ? "" : " open"}${p.id === selected ? " sel" : ""}`} role="button" tabIndex={0}
            aria-label={`${p.id}: ${p.connected ? `${flowWord(p.iA)} ${Math.abs(p.iA).toFixed(2)} A` : "isolated, open"}`} onClick={() => onSelect(p.id)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(p.id); } }}>
            <line x1={x} y1={top} x2={x} y2={p.connected ? 70 : 56} />
            {!p.connected && <line x1={x + 9} y1={60} x2={x} y2={70} />}
            <rect className="sym" x={x - 44} y={70} width={88} height={64} rx={7} />
            <text x={x} y={p.chargeFet && p.dischargeFet ? 96 : 92} textAnchor="middle" className="bt-pack-name" style={{ fill: PACK_COLORS[k] }}>{p.id}</text>
            {p.chargeFet && p.dischargeFet
              ? <text className="bt-fet" x={x} y={118} textAnchor="middle">FETs on</text>
              : <text className="bt-fet" x={x} y={112} textAnchor="middle">{/* two lines: the label fits the pack box at four packs */}
                  <tspan x={x}>{!p.chargeFet && !p.dischargeFet ? "both FETs" : !p.chargeFet ? "CHG FET" : "DSG FET"}</tspan><tspan x={x} dy={15}>open</tspan>
                </text>}
            <line x1={x} y1={134} x2={x} y2={bot} />
            {on && <polyline className="flow" points={dir === "discharge" ? `${x + 14},${200} ${x + 14},${160}` : `${x + 14},${160} ${x + 14},${200}`} markerEnd={`url(#bt-arrow-${dir === "discharge" ? "d" : "c"})`} />}
            <text x={x + 22} y={186} className="bt-amp">{p.connected ? `${Math.abs(p.iA).toFixed(2)} A` : "isolated"}</text>
            <circle className="bt-node" cx={x} cy={top} r={3.5} /><circle className="bt-node" cx={x} cy={bot} r={3.5} />
          </g>
        );
      })}
      <g className={`bt-br port${busFlow ? ` on ${s.busA > 0 ? "discharge" : "charge"}` : ""}`}>
        <line x1={xl} y1={top} x2={xl} y2={96} /><line x1={xl} y1={150} x2={xl} y2={bot} />
        <rect className="sym" x={xl - 46} y={96} width={92} height={54} rx={6} />
        <text x={xl} y={118} textAnchor="middle">{s.state.startsWith("charging") ? "charger" : "load"}</text>
        <text className="bt-amp" x={xl} y={138} textAnchor="middle">{fmt(Math.abs(s.busA), 2)} A</text>
        <circle className="bt-node" cx={xl} cy={top} r={3.5} /><circle className="bt-node" cx={xl} cy={bot} r={3.5} />
      </g>
    </svg>
  );
}

const series = (run: NetworkRun, pick: (x: NetworkSample) => number | null, id: string, label: string, color: string, dashed?: boolean) => ({
  id, label, color, dashed,
  points: run.samples.filter((_, i, a) => a.length < 1500 || i % Math.ceil(a.length / 1500) === 0).flatMap((x) => { const y = pick(x); return y === null ? [] : [{ x: x.tS / 60, y }]; }),
});

export function BenchCharts({ run, t, selected }: { run: NetworkRun; t: number; selected: string }) {
  const k = Math.max(0, run.packs.findIndex((p) => p.id === selected));
  const ids = run.packs.map((p) => p.id);
  return (
    <div className="bt-charts">
      <section data-analytics-section="bench-views-section-1" className="bt-card ct-glass bt-chart"><div className="bt-card-head"><h3 className="bt-card-title">Branch currents</h3><span className="bt-card-note">KCL: their sum is the bus current</span></div>
        <LineChart title="Branch currents" xLabel="time (min)" yLabel="A" yUnit="A" xUnit="min" fluid height={200} cursor={t / 60}
          series={[...ids.map((id, j) => series(run, (x) => x.packs[j]!.iA, id, id, PACK_COLORS[j]!)), series(run, (x) => x.busA, "bus", "bus", "var(--ct-ink-3)", true)]} />
      </section>
      <section data-analytics-section="bench-views-section-2" className="bt-card ct-glass bt-chart"><div className="bt-card-head"><h3 className="bt-card-title">Bus voltage</h3><span className="bt-card-note">KVL: every connected pack's terminal voltage</span></div>
        <LineChart title="Bus voltage" xLabel="time (min)" yLabel="V" yUnit="V" xUnit="min" fluid height={200} cursor={t / 60}
          series={[series(run, (x) => x.busV, "v", "bus voltage", "var(--ct-power)")]} />
      </section>
      <section data-analytics-section="bench-views-section-3" className="bt-card ct-glass bt-chart"><div className="bt-card-head"><h3 className="bt-card-title">Pack SOC</h3><span className="bt-card-note">lowest cell per pack · bench SOC dashed</span></div>
        <LineChart title="Pack state of charge" xLabel="time (min)" yLabel="%" yUnit="%" xUnit="min" fluid height={200} cursor={t / 60} yMin={0} yMax={100}
          series={[...ids.map((id, j) => series(run, (x) => x.packs[j]!.socLimiting * 100, `s${id}`, id, PACK_COLORS[j]!)), series(run, (x) => x.socBench * 100, "bench", "bench", "var(--ct-ink-3)", true)]} />
      </section>
      <section data-analytics-section="bench-views-section-4" className="bt-card ct-glass bt-chart"><div className="bt-card-head"><h3 className="bt-card-title">Cell voltages · {selected}</h3><span className="bt-card-note">BMS thresholds: research configuration</span></div>
        <LineChart title={`Cell voltages of ${selected}`} xLabel="time (min)" yLabel="V" yUnit="V" xUnit="min" fluid height={200} cursor={t / 60}
          thresholds={[{ y: REFERENCE_BMS.uvV, label: "UV trip", color: "var(--ct-fault)" }, { y: REFERENCE_BMS.chargeVoltageV, label: "CV 4.2 V", color: "var(--ct-warning)" }]}
          series={[series(run, (x) => x.packs[k]!.cellV[0]!, "c1", `${selected} B1`, PACK_COLORS[k]!), series(run, (x) => x.packs[k]!.cellV[1]!, "c2", `${selected} B2`, PACK_COLORS[k]!, true)]} />
      </section>
    </div>
  );
}

const wh = (j: number) => (Math.abs(j / 3600) < 5e-5 ? "0.0000" : fmt(j / 3600, 4));

export function BenchLedger({ run, selected }: { run: NetworkRun; selected: string }) {
  const A = run.aggregate, B = run.bus, R = run.residuals;
  return (
    <>
      <h3 className="bt-h">Bench energy ledger (exact, Wh)</h3>
      <dl className="bt-state">
        <div><dt>Chemical released</dt><dd className="ct-mono">{wh(A.chemicalJ)}</dd></div>
        <div><dt>Delivered to the load</dt><dd className="ct-mono">{wh(B.deliveredJ)}</dd></div>
        <div><dt>Received from the charger</dt><dd className="ct-mono">{wh(B.receivedJ)}</dd></div>
        <div><dt>Pack-to-pack transfer</dt><dd className="ct-mono">{wh(B.internalTransferJ)} <span className="ct-small">(internal, not external)</span></dd></div>
        <div><dt>Heat in R0 / R1</dt><dd className="ct-mono">{wh(A.heatR0J)} / {wh(A.heatR1J)}</dd></div>
        <div><dt>RC stored / balancing</dt><dd className="ct-mono">{wh(A.rcStoredJ)} / {wh(A.balanceJ)}</dd></div>
        <div><dt>Closure (packs / bus)</dt><dd className="ct-mono">{R.aggregateClosureJ.toExponential(1)} / {R.busClosureJ.toExponential(1)} J</dd></div>
      </dl>
      <h3 className="bt-h">Per pack (Wh)</h3>
      <table className="bt-table">
        <thead><tr><th scope="col">Pack</th><th scope="col">To bus</th><th scope="col">Heat</th><th scope="col">Closure J</th></tr></thead>
        <tbody>{run.packs.map((p) => { const l = run.ledgers[p.id]!; return (
          <tr key={p.id} className={p.id === selected ? "sel" : ""}><th scope="row">{p.id}</th><td>{wh(l.terminalJ)}</td><td>{wh(l.heatR0J + l.heatR1J)}</td><td>{(R.packClosureJ[p.id] ?? 0).toExponential(1)}</td></tr>); })}</tbody>
      </table>
    </>
  );
}

export function BenchDefinitions() {
  return (
    <details className="bt-details"><summary data-analytics-id="bench-views-summary-1" data-analytics-event="feature_open">Bench quantities and assumptions</summary>
      <dl className="bt-state">{NETWORK_QUANTITIES.map((q) => <div key={q.id}><dt>{q.label} ({q.unit})</dt><dd>{q.meaning}</dd></div>)}</dl>
      <ol className="ct-small bt-assume">{BENCH_ASSUMPTIONS.map((a) => <li key={a}>{a}</li>)}</ol>
    </details>
  );
}

/** Per-cell research inputs: empty fields keep the common or seeded value. */
export function OverridesEditor({ packCount, overrides, onChange, defaults }: {
  packCount: number; overrides: Record<string, CellOverride>; onChange: (o: Record<string, CellOverride>) => void;
  defaults: (cell: string) => { capacityAh: number; r0Ohm: number; initialSoc: number; temperatureC: number };
}) {
  const cells = Array.from({ length: packCount }, (_, p) => [1, 2].map((c) => `P${p + 1}.B${c}`)).flat();
  const set = (cell: string, key: keyof CellOverride, raw: string, scale = 1) => {
    const next = { ...overrides, [cell]: { ...overrides[cell] } };
    if (raw === "") delete next[cell]![key]; else next[cell]![key] = +raw / scale;
    if (!Object.keys(next[cell]!).length) delete next[cell];
    onChange(next);
  };
  const count = cells.filter((c) => overrides[c] && Object.keys(overrides[c]!).length).length;
  const field = (cell: string, key: keyof CellOverride, label: string, scale: number, step: number, digits: number) => {
    const v = overrides[cell]?.[key];
    const d = defaults(cell)[key];
    return <input data-analytics-id="bench-views-input-1" data-analytics-event="parameter_change" type="number" step={step} aria-label={`${cell} ${label}`} placeholder={(d * scale).toFixed(digits)} value={v === undefined ? "" : +(v * scale).toFixed(6)} onChange={(e) => set(cell, key, e.target.value, scale)} />;
  };
  return (
    <details className="bt-overrides" open={count > 0}>
      <summary data-analytics-id="bench-views-summary-2" data-analytics-event="feature_open">Per-cell research inputs{count ? ` · ${count} cell${count > 1 ? "s" : ""}` : ""}</summary>
      <p className="ct-small">Empty fields keep the common setting or the seeded reference value (shown greyed). Values entered here are user-defined research inputs, not measurements.</p>
      <div className="bt-ovr" role="group" aria-label="Per-cell research inputs">
        <span /><span>SOC %</span><span>Q Ah</span><span>R0 mΩ</span><span>T °C</span>
        {cells.map((c) => (
          <div key={c} className={`bt-ovr-row${overrides[c] ? " set" : ""}`}>
            <span className="ct-mono">{c}</span>
            {field(c, "initialSoc", "initial SOC (%)", 100, 1, 0)}
            {field(c, "capacityAh", "capacity (Ah)", 1, 0.01, 3)}
            {field(c, "r0Ohm", "R0 (mΩ)", 1000, 1, 1)}
            {field(c, "temperatureC", "temperature (°C)", 1, 1, 0)}
          </div>
        ))}
      </div>
      {count > 0 && <button data-analytics-id="bench-views-button-2" data-analytics-event="feature_use" type="button" className="ct-btn small" onClick={() => onChange({})}>Clear research inputs</button>}
    </details>
  );
}

/** What the bench run says about one registry part of one pack instance. Unmodelled behaviour is stated. */
export function BenchComponentState({ pack, id, s, run }: { pack: string; id: string; s: NetworkSample | undefined; run: NetworkRun | null }) {
  const r = hardwareById(id);
  if (!run || !s) return <p className="ct-small">Run an experiment in <b>Operate</b> to see this component's state.</p>;
  const k = run.packs.findIndex((p) => p.id === pack);
  const p = s.packs[k];
  if (!p) return null;
  const setup = run.record.packs[k]!;
  const cell = /^battery:B([12])/.exec(id);
  const rows: [string, ReactNode][] = [];
  if (id === "battery" || id === "battery:J901") rows.push(["Connection", p.connected ? "connected to the bench bus" : `isolated (${p.faults.map((f) => FAULT_LABEL[f] ?? f).join(", ") || "FET open"})`],
    ["Terminal voltage", `${fmt(p.terminalV)} V (step mean)`], ["Branch current", `${fmt(p.iA)} A`], ["Power", `${fmt(p.powerW)} W`], ["Pack SOC (lowest cell)", `${pct(p.socLimiting)} %`], ["Heat generation", `${fmt(p.heatW, 3)} W`], ["Stored energy", `${fmt(p.storedWh, 3)} Wh (open-circuit)`]);
  if (cell) { const j = Number(cell[1]) - 1; rows.push(["Cell voltage", `${fmt(p.cellV[j]!)} V`], ["SOC (charge)", `${pct(p.soc[j]!, 2)} %`], ["SOC (energy)", `${pct(p.socEnergy[j]!, 2)} %`], ["RC overpotential", `${fmt(p.v1V[j]! * 1000, 1)} mV`], ["Cell current", `${fmt(p.cellA[j]!)} A`], ["Capacity / R0", `${fmt(setup.cells[j]!.capacityAh, 3)} Ah / ${fmt(setup.cells[j]!.r0Ohm * 1000, 1)} mΩ${setup.overridden.includes(`${pack}.B${j + 1}`) ? " (research input)" : ""}`]); }
  if (id === "bms" || id === "battery:U1") rows.push(["BMS mode", p.mode], ["Charge FET (Q1)", p.chargeFet ? "on" : "off"], ["Discharge FET (Q2)", p.dischargeFet ? "on" : "off"], ["Active faults", p.faults.map((f) => FAULT_LABEL[f] ?? f).join(", ") || "none"]);
  if (id === "battery:Q1") rows.push(["State", p.chargeFet ? "on (conducting)" : "off (open)"], ["Ratings, body diode", "Not specified"]);
  if (id === "battery:Q2") rows.push(["State", p.dischargeFet ? "on (conducting)" : "off (open)"], ["Ratings, body diode", "Not specified"]);
  if (id === "battery:R1") rows.push(["Current", `${fmt(p.iA)} A`], ["Sense voltage I·R", `${fmt(p.iA * 5, 2)} mV`], ["Basis", "model current × registry value 5 mΩ (assumption)"]);
  if (id === "battery:F1" || id.startsWith("battery/strip")) rows.push(["Current", `${fmt(p.iA)} A`], ["Resistance", "Not modelled (not specified)"]);
  if (id === "battery:R2" || id === "battery:Q3") rows.push(["Balancing cell 1", p.balancing[0] ? "bleeding" : "off"], ["Bleed resistance", `${setup.balancingOhm} Ω (configured)`]);
  if (id === "battery:R3" || id === "battery:Q4") rows.push(["Balancing cell 2", p.balancing[1] ? "bleeding" : "off"], ["Bleed resistance", `${setup.balancingOhm} Ω (configured)`]);
  if (id === "battery:RT1" || id === "battery:RT2") { const j = Number(id.slice(-1)) - 1; rows.push(["Cell temperature", `${setup.cells[j]?.temperatureC ?? "—"} °C — configured input, not computed or measured`]); }
  if (id === "battery:HTR1" || id === "thermal-heater-battery") rows.push(["Heater", "Not modelled by the circuit model (isothermal)."]);
  if (!rows.length) rows.push(["Behaviour", "None modelled for this part in the circuit and BMS model."]);
  return (
    <dl className="bt-state">
      <div className="bt-state-head"><span className="ct-chip data"><i />SIMULATED</span><span className="ct-small">t = {fmt(s.tS / 60, 1)} min · <b>{pack}</b> {packRole(pack)} · {r?.name ?? id}</span></div>
      {pack !== "P1" && <p className="ct-small bt-instance-note">Bench instance of the same reference design (registry record shared with P1); not part of the spacecraft.</p>}
      {rows.map(([key, v]) => <div key={key}><dt>{key}</dt><dd className="ct-mono">{v}</dd></div>)}
    </dl>
  );
}
