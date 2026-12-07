"use client";
// Lesson 15's converter view: the MPPT buck converter between one face's string and the battery
// (eps/buck.ts averaged model at the tracked operating point): a schematic with the input and output
// voltages, currents and duty, and every loss as a bar (conduction, diode, inductor, capacitor,
// switching edges, output path, gate drive).
import { useId } from "react";
import type { AveragedPoint } from "@cubetwin/core";

const LOSSES: [keyof AveragedPoint["losses"], string][] = [
  ["highSideConductionJ", "high-side switch I²R"], ["lowSideConductionJ", "low-side switch I²R"], ["switchingEdgeJ", "switching edges"],
  ["bodyDiodeJ", "dead-time diode"], ["inductorJ", "inductor copper"], ["capacitorEsrJ", "capacitor ESR"], ["outputPathJ", "output path"], ["gateDriveJ", "gate drive (aux)"],
];

export default function BuckView({ op, vInV, fswHz }: { op: AveragedPoint; vInV: number; fswHz: number }) {
  const uid = useId().replace(/:/g, "");
  const W = 640, H = 440;
  const total = Object.values(op.losses).reduce((s, x) => s + x, 0);
  const maxL = Math.max(1e-6, ...Object.values(op.losses));
  return (
    <svg className="l15-buck" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
      <title id={`${uid}-t`}>The MPPT buck converter and its losses</title>
      <desc id={`${uid}-d`}>{`Input ${vInV.toFixed(2)} V, ${op.iInA.toFixed(3)} A, ${op.pInW.toFixed(2)} W; output ${op.vOutV.toFixed(2)} V, ${op.iOutA.toFixed(3)} A, ${op.pOutW.toFixed(2)} W; duty ${(op.duty * 100).toFixed(1)} %; efficiency ${(op.efficiency * 100).toFixed(1)} %; losses ${(total * 1000).toFixed(0)} mW.`}</desc>
      {/* schematic */}
      <g className="l15-sch" transform="translate(24 28)">
        <text x="0" y="0" className="l15-t dim">string</text>
        <rect x="0" y="12" width="70" height="56" rx="8" className="l15-box" /><text x="35" y="45" textAnchor="middle" className="l15-t">{vInV.toFixed(2)} V</text>
        <line x1="70" y1="40" x2="150" y2="40" className="l15-wire" />
        <rect x="150" y="22" width="56" height="36" rx="6" className="l15-sw" /><text x="178" y="45" textAnchor="middle" className="l15-t">HS</text>
        <line x1="206" y1="40" x2="250" y2="40" className="l15-wire" />
        <circle cx="250" cy="40" r="4" className="l15-node" /><text x="250" y="22" textAnchor="middle" className="l15-t dim">switch node</text>
        <line x1="250" y1="44" x2="250" y2="86" className="l15-wire" />
        <rect x="222" y="86" width="56" height="36" rx="6" className="l15-sw" /><text x="250" y="109" textAnchor="middle" className="l15-t">LS</text>
        <path d="M 254 40 q 12 -16 24 0 q 12 -16 24 0 q 12 -16 24 0 q 12 -16 24 0" className="l15-ind" /><text x="304" y="16" textAnchor="middle" className="l15-t dim">L</text>
        <line x1="350" y1="40" x2="440" y2="40" className="l15-wire" />
        <line x1="400" y1="40" x2="400" y2="70" className="l15-wire" /><line x1="386" y1="72" x2="414" y2="72" className="l15-cap" /><line x1="386" y1="80" x2="414" y2="80" className="l15-cap" /><text x="420" y="86" className="l15-t dim">C</text>
        <rect x="440" y="12" width="96" height="56" rx="8" className="l15-box bat" /><text x="488" y="38" textAnchor="middle" className="l15-t">battery</text><text x="488" y="56" textAnchor="middle" className="l15-t">{op.vOutV.toFixed(2)} V</text>
        <text x="0" y="150" className="l15-t">duty D = {(op.duty * 100).toFixed(1)} % · f_sw = {(fswHz / 1000).toFixed(0)} kHz · ripple ΔI = {(op.rippleA * 1000).toFixed(0)} mA</text>
        <text x="0" y="172" className="l15-t">in {op.pInW.toFixed(3)} W → out {op.pOutW.toFixed(3)} W · efficiency <tspan className="eff">{(op.efficiency * 100).toFixed(1)} %</tspan></text>
      </g>
      {/* losses */}
      <g transform="translate(24 222)">
        <text x="0" y="0" className="l15-t dim">where {(total * 1000).toFixed(0)} mW goes</text>
        {LOSSES.map(([k, label], i) => (
          <g key={k} transform={`translate(0 ${16 + i * 24})`}>
            <text x="0" y="13" className="l15-t">{label}</text>
            <rect x="190" y="2" width={Math.max(1, (op.losses[k] / maxL) * 300)} height="14" rx="3" className={`l15-loss ${k === "gateDriveJ" ? "aux" : ""}`} />
            <text x="500" y="13" className="l15-t dim">{(op.losses[k] * 1000).toFixed(1)} mW</text>
          </g>
        ))}
      </g>
    </svg>
  );
}
