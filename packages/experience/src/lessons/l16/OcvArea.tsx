"use client";
// Lesson 16's energy view: the cell's open-circuit voltage against state of charge (eps/battery-ecm.ts
// OCV table). The area under the curve from SOC 0 to the current SOC is the chemical energy left,
// Q · ∫ OCV dSOC (shaded); an optional terminal-voltage curve from a constant-current discharge shows
// the energy lost to resistance between them.
import { useId } from "react";
import { ocvAt, ocvIntegral, type OcvTable } from "@cubetwin/core";

export default function OcvArea({ table, soc, capacityAh, discharge, cutoffV }: { table: OcvTable; soc: number; capacityAh: number; discharge?: { label: string; points: { soc: number; v: number }[] } | null; cutoffV: number }) {
  const uid = useId().replace(/:/g, "");
  const W = 640, H = 430, L = 56, R = 20, T = 30, B = 52;
  const vMin = 2.4, vMax = 4.3;
  const X = (s: number) => L + s * (W - L - R), Y = (v: number) => T + (1 - (v - vMin) / (vMax - vMin)) * (H - T - B);
  const pts = Array.from({ length: 201 }, (_, k) => k / 200);
  const curve = pts.map((s, k) => `${k ? "L" : "M"} ${X(s).toFixed(1)} ${Y(ocvAt(table, s)).toFixed(1)}`).join(" ");
  const under = pts.filter((s) => s <= soc);
  const area = under.length > 1 ? `M ${X(0)} ${Y(vMin)} ${under.map((s) => `L ${X(s).toFixed(1)} ${Y(ocvAt(table, s)).toFixed(1)}`).join(" ")} L ${X(soc).toFixed(1)} ${Y(ocvAt(table, soc)).toFixed(1)} L ${X(soc)} ${Y(vMin)} Z` : "";
  const eLeft = capacityAh * ocvIntegral(table, soc), eFull = capacityAh * ocvIntegral(table, 1);
  return (
    <svg className="l16-ocv" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
      <title id={`${uid}-t`}>Open-circuit voltage against state of charge; the area is the energy</title>
      <desc id={`${uid}-d`}>{`At ${(soc * 100).toFixed(0)} % state of charge the open-circuit voltage is ${ocvAt(table, soc).toFixed(3)} V and the chemical energy left in the cell is ${eLeft.toFixed(2)} Wh of ${eFull.toFixed(2)} Wh (${((eLeft / eFull) * 100).toFixed(1)} %).${discharge ? ` The terminal voltage of a ${discharge.label} discharge lies below the curve.` : ""}`}</desc>
      <line x1={L} y1={Y(vMin)} x2={W - R} y2={Y(vMin)} className="l13-ax" /><line x1={L} y1={T} x2={L} y2={Y(vMin)} className="l13-ax" />
      {[0, 0.2, 0.4, 0.6, 0.8, 1].map((s) => <g key={s}><line x1={X(s)} x2={X(s)} y1={T} y2={Y(vMin)} className="l13-grid" /><text x={X(s)} y={Y(vMin) + 16} textAnchor="middle" className="l13-tk">{(s * 100).toFixed(0)}</text></g>)}
      {[2.5, 3, 3.5, 4].map((v) => <text key={v} x={L - 8} y={Y(v) + 4} textAnchor="end" className="l13-tk">{v.toFixed(1)}</text>)}
      <text x={(L + W - R) / 2} y={H - 12} textAnchor="middle" className="l13-lbl">state of charge (%)</text>
      <text x={L + 6} y={T - 10} className="l13-lbl">voltage (V)</text>
      {area && <path d={area} className="l16-area" />}
      <line x1={L} x2={W - R} y1={Y(cutoffV)} y2={Y(cutoffV)} className="l16-cutoff" /><text x={W - R} y={Y(cutoffV) - 6} textAnchor="end" className="l13-tk">cut-off {cutoffV.toFixed(1)} V</text>
      <path d={curve} className="l16-ocvline" />
      {discharge && discharge.points.length > 1 && <path d={discharge.points.map((p, k) => `${k ? "L" : "M"} ${X(p.soc).toFixed(1)} ${Y(Math.max(vMin, p.v)).toFixed(1)}`).join(" ")} className="l16-term" />}
      <circle cx={X(soc)} cy={Y(ocvAt(table, soc))} r={6} className="l16-dot" />
      <text x={X(Math.min(soc, 0.78)) + 10} y={Y(ocvAt(table, soc)) - 12} className="l13-note">{ocvAt(table, soc).toFixed(3)} V</text>
      <g transform={`translate(${L + 12} ${Y(vMin) - 40})`}>
        <text x="0" y="0" className="l16-et">energy left {eLeft.toFixed(2)} Wh</text>
        <text x="0" y="20" className="l13-tk">= Q · ∫ OCV dSOC · {((eLeft / eFull) * 100).toFixed(1)} % of {eFull.toFixed(2)} Wh</text>
      </g>
      {discharge && <text x={W - R} y={T + 12} textAnchor="end" className="l16-tl">{discharge.label} terminal voltage</text>}
    </svg>
  );
}
