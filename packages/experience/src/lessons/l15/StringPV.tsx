"use client";
// Lesson 15's string view: one face's six-cell string (eps/pv.ts, bypass diodes, partial shading):
// the six cells with their light levels, the P–V curve with every local maximum, the operating point
// of a direct battery connection, and the MPPT operating point (perturb and observe, eps/buck.ts).
import { useId } from "react";
import type { OperatingPoint, StringCurve } from "@cubetwin/core";

export default function StringPV({ curve, maxima, masks, vBat, pBat, vOp, pOp, trail }: { curve: StringCurve; maxima: OperatingPoint[]; masks: readonly number[]; vBat: number; pBat: number; vOp: number | null; pOp: number | null; trail?: { v: number; p: number }[] }) {
  const uid = useId().replace(/:/g, "");
  const W = 640, H = 440, L = 56, R = 18, T = 96, B = 46;
  const vMax = Math.max(17, ...curve.vV) * 1.02, pMax = Math.max(1, ...curve.pW) * 1.15;
  const X = (v: number) => L + (v / vMax) * (W - L - R), Y = (p: number) => T + (1 - p / pMax) * (H - T - B);
  const d = curve.vV.map((v, k) => `${k ? "L" : "M"} ${X(v).toFixed(1)} ${Y(curve.pW[k]!).toFixed(1)}`).join(" ");
  const global = maxima[0];
  const cw = (W - L - R - 5 * 8) / 6;
  return (
    <svg className="l15-pv" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
      <title id={`${uid}-t`}>Power of one six-cell string against its voltage</title>
      <desc id={`${uid}-d`}>{`Cell light levels ${masks.map((m) => `${Math.round(m * 100)} %`).join(", ")}. ${maxima.length} power peak${maxima.length === 1 ? "" : "s"}; the highest is ${global ? `${global.pW.toFixed(2)} W at ${global.vV.toFixed(2)} V` : "none"}. Connected directly to a ${vBat.toFixed(1)} V battery the string gives ${pBat.toFixed(2)} W.${vOp !== null && pOp !== null ? ` The tracker operates at ${vOp.toFixed(2)} V, ${pOp.toFixed(2)} W.` : ""}`}</desc>
      {/* the six cells, lit as set */}
      {masks.map((m, k) => (
        <g key={k} transform={`translate(${L + k * (cw + 8)} 14)`}>
          <rect width={cw} height={44} rx={6} className="l15-cell" style={{ fill: `rgba(60, 110, 220, ${0.15 + 0.75 * m})` }} />
          {m < 1 && <rect width={cw} height={44} rx={6} className="l15-shade" style={{ opacity: 1 - m }} />}
          <text x={cw / 2} y={28} textAnchor="middle" className="l15-cl">{Math.round(m * 100)} %</text>
        </g>
      ))}
      <text x={L} y={76} className="l15-t dim">six cells in series, each with a bypass diode · light on each cell</text>
      <line x1={L} y1={Y(0)} x2={W - R} y2={Y(0)} className="l15-ax" /><line x1={L} y1={T} x2={L} y2={Y(0)} className="l15-ax" />
      {[0, 4, 8, 12, 16].map((v) => <text key={v} x={X(v)} y={Y(0) + 16} textAnchor="middle" className="l15-tk">{v}</text>)}
      {[0, 1, 2, 3, 4, 5].filter((p) => p <= pMax).map((p) => <text key={p} x={L - 8} y={Y(p) + 4} textAnchor="end" className="l15-tk">{p}</text>)}
      <text x={(L + W - R) / 2} y={H - 8} textAnchor="middle" className="l15-lbl">string voltage (V)</text>
      <text x={L + 6} y={T + 14} className="l15-lbl">power (W)</text>
      {/* battery line: a direct connection forces the string to the battery voltage */}
      <line x1={X(vBat)} x2={X(vBat)} y1={T} y2={Y(0)} className="l15-bat" />
      <text x={X(vBat) + 6} y={Y(0) - 8} className="l15-t bat">battery {vBat.toFixed(1)} V</text>
      <path d={d} className="l15-curve" />
      {maxima.map((m, k) => <g key={k}><circle cx={X(m.vV)} cy={Y(m.pW)} r={k === 0 ? 7 : 5} className={k === 0 ? "l15-gmax" : "l15-lmax"} /><text x={X(m.vV)} y={Y(m.pW) - 12} textAnchor="middle" className="l15-t">{k === 0 ? "global" : "local"} {m.pW.toFixed(2)} W</text></g>)}
      <circle cx={X(vBat)} cy={Y(pBat)} r={6} className="l15-direct" />
      <text x={X(vBat) - 10} y={Y(pBat) + 20} textAnchor="end" className="l15-t bat">direct {pBat.toFixed(2)} W</text>
      {trail && trail.length > 1 && <path d={trail.map((p, k) => `${k ? "L" : "M"} ${X(p.v).toFixed(1)} ${Y(p.p).toFixed(1)}`).join(" ")} className="l15-trail" />}
      {vOp !== null && pOp !== null && <circle cx={X(vOp)} cy={Y(pOp)} r={6} className="l15-op" />}
    </svg>
  );
}
