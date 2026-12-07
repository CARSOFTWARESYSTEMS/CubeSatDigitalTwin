"use client";
// Lesson 13's spectrum view: sunlight at 1 AU (blackbody approximation scaled to 1361 W/m²,
// packages/core/src/solar-spectrum.ts) against wavelength, coloured by the junction of a triple-junction
// cell that absorbs it; photons beyond the bottom gap pass through. Each band shows its photocurrent;
// the smallest one limits the series stack.
import { useId } from "react";
import { junctionStack, spectralIrradiance, wavelengthFromEv } from "../../../../core/src/solar-spectrum";

const NAMES = ["top (InGaP-class)", "middle (GaAs-class)", "bottom (Ge-class)"];
const COLORS = ["#7cc8ff", "#45e0a8", "#ffd166"];

export default function SpectrumView({ gaps }: { gaps: readonly [number, number, number] }) {
  const uid = useId().replace(/:/g, "");
  const st = junctionStack(gaps);
  const W = 640, H = 420, L = 54, R = 16, T = 22, B = 64;
  const lMin = 250e-9, lMax = 2000e-9;
  const pts = Array.from({ length: 300 }, (_, k) => lMin + (k / 299) * (lMax - lMin));
  const eMax = 2.2e9; // W/m²/m (≈ 2.2 W/m²/nm), above the peak
  const X = (l: number) => L + ((l - lMin) / (lMax - lMin)) * (W - L - R), Y = (e: number) => T + (1 - e / eMax) * (H - T - B);
  const edges = [lMin, ...[...gaps].sort((a, b) => b - a).map(wavelengthFromEv)];
  const area = (a: number, b: number) => { const xs = pts.filter((l) => l >= a && l <= b); if (xs.length < 2) return ""; return `M ${X(xs[0]!)} ${Y(0)} ${xs.map((l) => `L ${X(l).toFixed(1)} ${Y(spectralIrradiance(l)).toFixed(1)}`).join(" ")} L ${X(xs.at(-1)!)} ${Y(0)} Z`; };
  return (
    <svg className="l13-spec" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
      <title id={`${uid}-t`}>Sunlight by wavelength and the junction that absorbs it</title>
      <desc id={`${uid}-d`}>{st.junctions.map((j, k) => `${NAMES[k]} junction, gap ${j.egEv.toFixed(2)} eV, absorbs ${j.fromNm.toFixed(0)}–${j.toNm.toFixed(0)} nm, ${(j.currentAm2 / 10).toFixed(1)} mA/cm²`).join("; ") + `. The series stack carries ${(st.stackCurrentAm2 / 10).toFixed(1)} mA/cm², limited by the ${NAMES[st.limitedBy]} junction.`}</desc>
      <line x1={L} y1={Y(0)} x2={W - R} y2={Y(0)} className="l13-ax" /><line x1={L} y1={T} x2={L} y2={Y(0)} className="l13-ax" />
      {[500, 1000, 1500, 2000].map((n) => <g key={n}><line x1={X(n * 1e-9)} x2={X(n * 1e-9)} y1={T} y2={Y(0)} className="l13-grid" /><text x={X(n * 1e-9)} y={Y(0) + 16} textAnchor="middle" className="l13-tk">{n}</text></g>)}
      {[0, 1, 2].map((e) => <text key={e} x={L - 8} y={Y(e * 1e9) + 4} textAnchor="end" className="l13-tk">{e}</text>)}
      <text x={(L + W - R) / 2} y={Y(0) + 34} textAnchor="middle" className="l13-lbl">wavelength (nm)</text>
      <text x={12} y={T + 4} className="l13-lbl">W/m² per nm</text>
      {edges.slice(0, 3).map((a, k) => <path key={k} d={area(a, edges[k + 1]!)} fill={COLORS[k]} opacity={0.28 + (k === st.limitedBy ? 0.17 : 0)} />)}
      <path d={area(edges[3]!, lMax)} fill="rgba(255,255,255,0.06)" />
      <path d={`M ${pts.map((l) => `${X(l).toFixed(1)} ${Y(spectralIrradiance(l)).toFixed(1)}`).join(" L ")}`} className="l13-specline" />
      {edges.slice(1).map((e, k) => <g key={k}><line x1={X(e)} x2={X(e)} y1={T + 8} y2={Y(0)} stroke={COLORS[k]} strokeDasharray="3 3" /><text x={X(e) + 4} y={T + 18 + k * 16} className="l13-tk" fill={COLORS[k]}>{gaps.slice().sort((a, b) => b - a)[k]!.toFixed(2)} eV</text></g>)}
      <text x={X(Math.min(lMax, edges[3]! + 80e-9))} y={Y(0.45e9)} className="l13-tk">passes through</text>
      <g transform={`translate(${L} ${H - 18})`}>
        {st.junctions.map((j, k) => <text key={k} x={k * 190} y={0} className={`l13-jn${k === st.limitedBy ? " lim" : ""}`} fill={COLORS[k]}>{k === st.limitedBy ? "▼ " : ""}{(j.currentAm2 / 10).toFixed(1)} mA/cm²</text>)}
      </g>
    </svg>
  );
}
