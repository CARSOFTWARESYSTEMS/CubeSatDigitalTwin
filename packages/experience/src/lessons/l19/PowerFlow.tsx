"use client";
// Lesson 19's power-flow diagram at one instant of the engine's day, drawn as a Sankey. Band widths
// are proportional to power on ONE scale for the whole day (set by the day's peak sunlight), so a band
// that narrows really carries less. Sunlight on the cells → cell output (what the cells do not convert
// drops away as heat) → bus after the array converter (its conversion heat drops away) → loads, battery
// charge or curtailment; in eclipse the battery discharges into the bus. The loads are split by name
// (power-chain.ts loadBreakdown, verified against the engine). The dashed box is the EPS L2 refinement
// (rails and switches), not part of the L1 run.
//
// Three drawings, chosen from the measured box so text stays legible: tall (the desktop column), wide
// (a short band, as on tablets) and phone (the loads become one stacked bar).
import { useId } from "react";
import type { DistributionFlow, LoadBreakdown } from "../../../../core/src/power-chain";
import { diagramLayout, diagramZoom, useBoxSize, type DiagramLayout } from "../../learn/lab";

export interface FlowState { sunW: number; pvW: number; busW: number; convHeatW: number; chargeW: number; dischargeW: number; batteryHeatW: number; curtailedW: number; servedW: number; unmetW: number; shadow: boolean; soc: number; mode: string }

const LOADS: [keyof LoadBreakdown, string, string][] = [["radioW", "UHF radio", "#ff8a3d"], ["payloadW", "Payload", "#d28eff"], ["adcsW", "ADCS", "#7cc8ff"], ["obcW", "OBC", "#45e0a8"], ["heaterW", "Heater", "#ff5468"], ["epsW", "EPS MCU", "#c9cdd4"]];
const DIMS: Record<DiagramLayout, [number, number]> = { tall: [720, 480], wide: [820, 330], phone: [400, 294] };

const n1 = (x: number) => x.toFixed(1);
const f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2);

/** A band of constant thickness w from the vertical edge [y1, y1 + w] at x1 to [y2, y2 + w] at x2. */
function ribbon(x1: number, y1: number, x2: number, y2: number, w: number): string {
  const m = (x1 + x2) / 2;
  return `M ${n1(x1)} ${n1(y1)} C ${n1(m)} ${n1(y1)}, ${n1(m)} ${n1(y2)}, ${n1(x2)} ${n1(y2)} L ${n1(x2)} ${n1(y2 + w)} C ${n1(m)} ${n1(y2 + w)}, ${n1(m)} ${n1(y1 + w)}, ${n1(x1)} ${n1(y1 + w)} Z`;
}

function Node({ x, y, w, h, label, value, extra, cls = "" }: { x: number; y: number; w: number; h: number; label: string; value: string; extra?: string; cls?: string }) {
  const three = extra !== undefined;
  return (
    <g transform={`translate(${x} ${y})`} className={`l19-node ${cls}`}>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={10} />
      <text y={three ? -h / 2 + 17 : -5} textAnchor="middle" className="l19-k">{label}</text>
      <text y={three ? -h / 2 + 35 : 14} textAnchor="middle" className="l19-v">{value}</text>
      {three && <text y={-h / 2 + 51} textAnchor="middle" className="l19-lv l19-bx">{extra}</text>}
    </g>
  );
}

function batteryLine(f: FlowState) {
  return f.chargeW > 1e-6 ? `in ${f2(f.chargeW)} W` : f.dischargeW > 1e-6 ? `out ${f2(f.dischargeW)} W` : "idle";
}
const batteryCls = (f: FlowState) => (f.chargeW > 1e-6 ? "charging" : f.dischargeW > 1e-6 ? "discharging" : "");

/** Tall and wide drawings: the full Sankey with the loads fanned out by name. */
function FullFlow({ f, loads, dist, peakSunW, wide, W, H }: { f: FlowState; loads: LoadBreakdown; dist: DistributionFlow; peakSunW: number; wide: boolean; W: number; H: number }) {
  const G = wide
    ? { row: 116, drop: 232, sun: 70, cells: 230, bus: 396, batt: 226, loadsX: 590, rowsY: 70, rowDy: 30, l2Y: 260, kPx: 66 }
    : { row: 196, drop: 380, sun: 66, cells: 228, bus: 392, batt: 330, loadsX: 572, rowsY: 112, rowDy: 38, l2Y: 352, kPx: 96 };
  const NW = 104, NH = 52, BH = 64;
  const k = G.kPx / Math.max(25, peakSunW);
  const w = (x: number) => (x > 1e-6 ? Math.max(1.5, x * k) : 0);
  const heat = f.sunW - f.pvW;
  const conv = (G.cells + G.bus) / 2;
  const nTop = G.row - NH / 2, nBot = G.row + NH / 2, bTop = G.batt - BH / 2, bBot = G.batt + BH / 2;
  const rows = LOADS.map(([key, label, color], i) => ({ key, label, color, v: loads[key], wv: w(loads[key]), y: G.rowsY + i * G.rowDy }));
  const fanW = rows.reduce((a, r) => a + r.wv, 0);
  let sy = G.row - fanW / 2;
  const fan = rows.map((r) => { const y0 = sy; sy += r.wv; return { ...r, y0 }; });
  const battW = f.chargeW > 1e-6 ? f.chargeW : f.dischargeW;
  const loadsTotal = rows.reduce((a, r) => a + r.v, 0);
  const curt = f.curtailedW > 0.005, unmet = f.unmetW > 0.005;
  return (
    <>
      {/* bands first, nodes on top */}
      {!f.shadow && <path d={ribbon(G.sun + NW / 2, G.row - w(f.pvW) / 2, G.cells - NW / 2, G.row - w(f.pvW) / 2, w(f.pvW))} className="l19-rib solar" />}
      {!f.shadow && heat > 0 && <rect x={G.sun - w(heat) / 2} y={nBot} width={w(heat)} height={G.drop - nBot} className="l19-rib heat" />}
      {f.busW > 0 && <path d={ribbon(G.cells + NW / 2, G.row - w(f.busW) / 2, G.bus - NW / 2, G.row - w(f.busW) / 2, w(f.busW))} className="l19-rib power" />}
      {f.convHeatW > 0 && <rect x={conv - w(f.convHeatW) / 2} y={G.row + w(f.busW) / 2} width={w(f.convHeatW)} height={G.drop - G.row - w(f.busW) / 2} className="l19-rib heat" />}
      {battW > 1e-6 && <rect x={G.bus - w(battW) / 2} y={nBot} width={w(battW)} height={bTop - nBot} className={`l19-rib ${f.chargeW > 1e-6 ? "charge" : "discharge"}`} />}
      {f.batteryHeatW > 0 && <rect x={G.bus - w(f.batteryHeatW) / 2} y={bBot} width={w(f.batteryHeatW)} height={22} className="l19-rib heat" />}
      {curt && <rect x={G.bus - w(f.curtailedW) / 2} y={nTop - 40} width={w(f.curtailedW)} height={40} className="l19-rib curtail" />}
      {fan.map((r) => (r.wv > 0 ? <path key={r.key} d={ribbon(G.bus + NW / 2, r.y0, G.loadsX - 4, r.y - r.wv / 2, r.wv)} fill={r.color} className="l19-rib load" /> : null))}

      <Node x={G.sun} y={G.row} w={NW} h={NH} label="Sun → cells" value={f.shadow ? "eclipse" : `${f1(f.sunW)} W`} cls={f.shadow ? "dark" : "sun"} />
      <Node x={G.cells} y={G.row} w={NW} h={NH} label="Cells" value={`${f2(f.pvW)} W`} cls="cells" />
      <Node x={G.bus} y={G.row} w={NW} h={NH} label="Bus" value={`${f2(f.busW + f.dischargeW)} W`} cls="bus" />
      <Node x={G.bus} y={G.batt} w={NW} h={BH} label="Battery" value={`${(f.soc * 100).toFixed(0)} % SOC`} extra={batteryLine(f)} cls={batteryCls(f)} />
      <text x={conv} y={nTop - 10} textAnchor="middle" className="l19-k">converter</text>

      {!f.shadow && heat > 0 && <text x={G.sun} y={G.drop + 16} textAnchor="middle" className="l19-loss">not converted<tspan x={G.sun} dy={15}>{f1(heat)} W</tspan></text>}
      {f.convHeatW > 0 && <text x={conv - 6} y={G.drop + 16} textAnchor="end" className="l19-loss">conversion<tspan x={conv - 6} dy={15}>{f2(f.convHeatW)} W</tspan></text>}
      {f.batteryHeatW > 0 && <text x={G.bus + 10} y={bBot + 18} className="l19-loss">battery heat {f2(f.batteryHeatW)} W</text>}
      {curt && <text x={G.bus} y={nTop - 48} textAnchor="middle" className="l19-cur">curtailed {f2(f.curtailedW)} W</text>}
      {unmet && <text x={G.bus} y={nTop - (curt ? 66 : 48)} textAnchor="middle" className="l19-unmet">unmet {f2(f.unmetW)} W</text>}

      <text x={G.loadsX} y={G.rowsY - 42} className="l19-k">loads · {f2(loadsTotal)} W</text>
      <text x={G.loadsX} y={G.rowsY - 25} className="l19-lv">mode: {f.mode}</text>
      {rows.map((r) => (
        <g key={r.key} transform={`translate(${G.loadsX} ${r.y})`} opacity={r.v > 0 ? 1 : 0.45}>
          <circle cx={2} r={4} fill={r.color} />
          <text x={12} y={4} className="l19-l">{r.label} <tspan className="l19-lv">{f2(r.v)} W</tspan></text>
        </g>
      ))}
      <g transform={`translate(${G.loadsX} ${G.l2Y})`}>
        <rect x={-8} y={-18} width={Math.min(170, W - G.loadsX - 4)} height={76} rx={8} className="l19-l2" />
        <text y={0} className="l19-k">EPS L2 detail</text>
        <text y={17} className="l19-l">rails + switches</text>
        <text y={34} className="l19-v l19-l2v">+{f2(dist.lossW)} W</text>
        <text y={50} className="l19-lv">not in the L1 run</text>
      </g>
      <text x={20} y={H - 10} className="l19-lv">band width ∝ power · {(1 / k).toFixed(2)} W per pixel, one scale for the whole day</text>
    </>
  );
}

/** Phone drawing: the same chain in one row, the loads as one stacked bar. The bottom edge stays clear
 *  for the timeline and full-screen button; the L2 note is in the stage text and the description. */
function PhoneFlow({ f, loads, peakSunW }: { f: FlowState; loads: LoadBreakdown; peakSunW: number }) {
  const row = 34, NW = 96, NH = 44, BH = 58, sun = 52, cells = 176, bus = 300, batt = 124, drop = 170;
  const k = 44 / Math.max(25, peakSunW);
  const w = (x: number) => (x > 1e-6 ? Math.max(1.5, x * k) : 0);
  const heat = f.sunW - f.pvW;
  const conv = (cells + NW / 2 + bus - NW / 2) / 2;
  const nBot = row + NH / 2, bTop = batt - BH / 2;
  const battW = f.chargeW > 1e-6 ? f.chargeW : f.dischargeW;
  const items = LOADS.map(([key, label, color]) => ({ key, label, color, v: loads[key] }));
  const total = items.reduce((a, r) => a + r.v, 0);
  const wl = w(total);
  const BX = 8, BW = 384, BY = 226;
  let bx = BX;
  const segs = items.map((r) => { const x = bx; const ww = total > 0 ? (r.v / total) * BW : 0; bx += ww; return { ...r, x, ww }; });
  return (
    <>
      {!f.shadow && <rect x={sun + NW / 2} y={row - w(f.pvW) / 2} width={cells - sun - NW} height={w(f.pvW)} className="l19-rib solar" />}
      {!f.shadow && heat > 0 && <rect x={sun - w(heat) / 2} y={nBot} width={w(heat)} height={drop - nBot} className="l19-rib heat" />}
      {f.busW > 0 && <rect x={cells + NW / 2} y={row - w(f.busW) / 2} width={bus - cells - NW} height={w(f.busW)} className="l19-rib power" />}
      {f.convHeatW > 0 && <rect x={conv - w(f.convHeatW) / 2} y={row + w(f.busW) / 2} width={w(f.convHeatW)} height={drop - row - w(f.busW) / 2} className="l19-rib heat" />}
      {battW > 1e-6 && <rect x={bus - w(battW) / 2} y={nBot} width={w(battW)} height={bTop - nBot} className={`l19-rib ${f.chargeW > 1e-6 ? "charge" : "discharge"}`} />}
      {wl > 0 && <path d={`M ${bus + NW / 2} ${row} H 366 Q 378 ${row} 378 ${row + 12} V ${BY}`} className="l19-trunk" strokeWidth={wl} />}

      <Node x={sun} y={row} w={NW} h={NH} label="Sun" value={f.shadow ? "eclipse" : `${f1(f.sunW)} W`} cls={f.shadow ? "dark" : "sun"} />
      <Node x={cells} y={row} w={NW} h={NH} label="Cells" value={`${f2(f.pvW)} W`} cls="cells" />
      <Node x={bus} y={row} w={NW} h={NH} label="Bus" value={`${f2(f.busW + f.dischargeW)} W`} cls="bus" />
      <Node x={bus} y={batt} w={NW} h={BH} label="Battery" value={`${(f.soc * 100).toFixed(0)} % SOC`} extra={batteryLine(f)} cls={batteryCls(f)} />

      {!f.shadow && heat > 0 && <text x={sun} y={drop + 16} textAnchor="middle" className="l19-loss">not converted<tspan x={sun} dy={16}>{f1(heat)} W</tspan></text>}
      {f.convHeatW > 0 && <text x={conv - 6} y={drop + 16} textAnchor="end" className="l19-loss">conversion<tspan x={conv - 6} dy={16}>{f2(f.convHeatW)} W</tspan></text>}
      {/* right column, clear of the loads trunk at x = 378 */}
      {f.batteryHeatW > 0 && <text x={366} y={bTop + BH + 15} textAnchor="end" className="l19-loss">battery heat {f2(f.batteryHeatW)} W</text>}
      {f.curtailedW > 0.005 && <text x={366} y={drop + 16} textAnchor="end" className="l19-cur">curtailed {f2(f.curtailedW)} W</text>}
      {f.unmetW > 0.005 && <text x={110} y={120} className="l19-unmet">unmet {f2(f.unmetW)} W</text>}

      <text x={BX} y={BY - 8} className="l19-k">loads · {f2(total)} W · {f.mode}</text>
      {segs.map((s) => (s.ww > 0.5 ? <rect key={s.key} x={s.x} y={BY} width={Math.max(0.5, s.ww - 1)} height={14} fill={s.color} rx={2} /> : null))}
      {items.map((r, i) => (
        <g key={r.key} transform={`translate(${BX + (i % 3) * 130} ${BY + 32 + Math.floor(i / 3) * 18})`} opacity={r.v > 0 ? 1 : 0.45}>
          <circle cx={4} cy={-4} r={4} fill={r.color} />
          <text x={12} y={0} className="l19-l">{r.label} <tspan className="l19-lv">{f2(r.v)}</tspan></text>
        </g>
      ))}
    </>
  );
}

export default function PowerFlow({ f, loads, dist, peakSunW }: { f: FlowState; loads: LoadBreakdown; dist: DistributionFlow; peakSunW: number }) {
  const uid = useId().replace(/:/g, "");
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const [W, H] = DIMS[layout];
  const desc = f.shadow
    ? `In eclipse: the battery discharges ${f2(f.dischargeW)} W into the bus and loses ${f2(f.batteryHeatW)} W as heat; the loads draw ${f2(f.servedW)} W.`
    : `Sunlight on the cells ${f1(f.sunW)} W; cells deliver ${f2(f.pvW)} W; ${f2(f.busW)} W reach the bus after ${f2(f.convHeatW)} W of conversion heat; loads ${f2(f.servedW)} W, battery charging ${f2(f.chargeW)} W, curtailed ${f2(f.curtailedW)} W.`;
  return (
    <div ref={ref} className="l19-box">
      <svg className={`l19-flow ${layout}${layout === "tall" ? diagramZoom(box, W, H) : ""}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>Where the power goes at this instant</title>
        <desc id={`${uid}-d`}>{`${desc} L2 rails and switches would add ${f2(dist.lossW)} W.`}</desc>
        {layout === "phone" ? <PhoneFlow f={f} loads={loads} peakSunW={peakSunW} /> : <FullFlow f={f} loads={loads} dist={dist} peakSunW={peakSunW} wide={layout === "wide"} W={W} H={H} />}
      </svg>
    </div>
  );
}
