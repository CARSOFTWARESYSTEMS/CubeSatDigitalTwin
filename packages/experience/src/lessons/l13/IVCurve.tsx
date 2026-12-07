"use client";
// Lesson 13's I–V and P–V view of one Azur 3G30 cell (single-diode model of packages/core/src/eps/pv.ts,
// fitted to the datasheet): current and power against voltage at the chosen irradiance and temperature,
// the datasheet condition as a faded reference, the maximum power point and the fill-factor rectangles.
import { useId } from "react";
import { cellAt, cellCurrent, cellMpp, cellVoltage, type CellParams } from "@cubetwin/core";

export interface IVProps { cell: CellParams; gWm2: number; tC: number; refG: number; refT: number }

export function curve(cell: CellParams, g: number, t: number, n = 120) {
  const c = cellAt(cell, g, t);
  const voc = cellVoltage(c, 0), isc = cellCurrent(c, 0), mpp = cellMpp(c);
  const pts = Array.from({ length: n + 1 }, (_, k) => { const v = (k / n) * voc; const i = Math.max(0, cellCurrent(c, v)); return { v, i, p: v * i }; });
  return { voc, isc, mpp, pts, ff: mpp.pW / (voc * isc || 1) };
}

export default function IVCurve({ cell, gWm2, tC, refG, refT }: IVProps) {
  const uid = useId().replace(/:/g, "");
  const now = curve(cell, gWm2, tC), ref = curve(cell, refG, refT);
  const W = 640, H = 440, L = 56, R = 60, T = 40, B = 48;
  const vMax = Math.max(3.1, now.voc * 1.05, ref.voc * 1.05), iMax = Math.max(0.6, now.isc * 1.15, ref.isc * 1.15), pMax = Math.max(1.4, now.mpp.pW * 1.2, ref.mpp.pW * 1.2);
  const X = (v: number) => L + (v / vMax) * (W - L - R), YI = (i: number) => T + (1 - i / iMax) * (H - T - B), YP = (p: number) => T + (1 - p / pMax) * (H - T - B);
  const line = (pts: { v: number; y: number }[], y: (x: number) => number) => pts.map((p, k) => `${k ? "L" : "M"} ${X(p.v).toFixed(1)} ${y(p.y).toFixed(1)}`).join(" ");
  const ticksV = [0, 0.5, 1, 1.5, 2, 2.5, 3].filter((v) => v <= vMax);
  return (
    <svg className="l13-iv" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
      <title id={`${uid}-t`}>Current and power of one solar cell against its voltage</title>
      <desc id={`${uid}-d`}>{`At ${gWm2.toFixed(0)} W/m² and ${tC.toFixed(0)} °C: short-circuit current ${(now.isc * 1000).toFixed(0)} mA, open-circuit voltage ${now.voc.toFixed(3)} V, maximum power ${(now.mpp.pW * 1000).toFixed(0)} mW at ${now.mpp.vV.toFixed(3)} V, fill factor ${(now.ff * 100).toFixed(1)} %.`}</desc>
      {/* axes */}
      <line x1={L} y1={H - B} x2={W - R} y2={H - B} className="l13-ax" /><line x1={L} y1={T} x2={L} y2={H - B} className="l13-ax" /><line x1={W - R} y1={T} x2={W - R} y2={H - B} className="l13-ax" />
      {ticksV.map((v) => <g key={v}><line x1={X(v)} x2={X(v)} y1={T} y2={H - B} className="l13-grid" /><text x={X(v)} y={H - B + 16} textAnchor="middle" className="l13-tk">{v.toFixed(1)}</text></g>)}
      {[0, 0.2, 0.4, 0.6].filter((i) => i <= iMax).map((i) => <text key={i} x={L - 8} y={YI(i) + 4} textAnchor="end" className="l13-tk i">{(i * 1000).toFixed(0)}</text>)}
      {[0, 0.5, 1, 1.5].filter((p) => p <= pMax).map((p) => <text key={p} x={W - R + 8} y={YP(p) + 4} className="l13-tk p">{(p * 1000).toFixed(0)}</text>)}
      <text x={(L + W - R) / 2} y={H - 10} textAnchor="middle" className="l13-lbl">voltage (V)</text>
      <text x={L} y={18} className="l13-lbl i">current (mA)</text>
      <text x={W - R} y={18} textAnchor="end" className="l13-lbl p">power (mW)</text>
      {/* fill-factor rectangles */}
      <rect x={L} y={YI(now.isc)} width={X(now.voc) - L} height={H - B - YI(now.isc)} className="l13-ffbox" />
      <rect x={L} y={YI(now.mpp.iA)} width={X(now.mpp.vV) - L} height={H - B - YI(now.mpp.iA)} className="l13-mpbox" />
      {/* reference (datasheet) condition */}
      <path d={line(ref.pts.map((p) => ({ v: p.v, y: p.i })), YI)} className="l13-ref" />
      <path d={line(ref.pts.map((p) => ({ v: p.v, y: p.p })), YP)} className="l13-ref p" />
      {/* now */}
      <path d={line(now.pts.map((p) => ({ v: p.v, y: p.i })), YI)} className="l13-i" />
      <path d={line(now.pts.map((p) => ({ v: p.v, y: p.p })), YP)} className="l13-p" />
      <circle cx={X(now.mpp.vV)} cy={YP(now.mpp.pW)} r={6} className="l13-mpp" />
      <circle cx={X(now.mpp.vV)} cy={YI(now.mpp.iA)} r={4} className="l13-mpp i" />
      <text x={X(now.mpp.vV) - 8} y={YP(now.mpp.pW) - 12} textAnchor="end" className="l13-note">MPP {(now.mpp.pW * 1000).toFixed(0)} mW</text>
      <text x={L + 6} y={YI(now.isc) - 8} className="l13-note">I_sc {(now.isc * 1000).toFixed(0)} mA</text>
      <text x={X(now.voc)} y={H - B - 8} textAnchor="end" className="l13-note">V_oc {now.voc.toFixed(3)} V</text>
      <g transform={`translate(${L + 8} ${H - B - 52})`} className="l13-key">
        <text x="0" y="0">fill factor {(now.ff * 100).toFixed(1)} % = inner / outer rectangle</text>
        <text x="0" y="18" className="dim">faded: datasheet condition {refG} W/m², {refT} °C</text>
      </g>
    </svg>
  );
}
