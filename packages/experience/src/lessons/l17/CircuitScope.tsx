"use client";
// Lesson 17's circuit and oscilloscope: the Thevenin equivalent circuit of one cell (OCV source, R0,
// R1 ∥ C1) feeding CT-REF-3U's loads, each element labelled with its live voltage drop from the L2 cell
// model, and the terminal voltage over the last minutes with the radio's transmit periods shaded:
// the instant ohmic step and the slower RC polarisation are what the learner sees.
import { useId } from "react";

export interface ScopePoint { t: number; v: number; i: number; ocv: number; v1: number; tx: boolean }

export default function CircuitScope({ now, trace, windowS, r0, r1, c1, reduced }: { now: ScopePoint; trace: ScopePoint[]; windowS: number; r0: number; r1: number; c1: number; reduced: boolean }) {
  const uid = useId().replace(/:/g, "");
  const W = 640, H = 460;
  const t0 = now.t - windowS;
  const win = trace.filter((p) => p.t >= t0 && p.t <= now.t);
  const vs = win.map((p) => p.v).concat(win.map((p) => p.ocv));
  const vMin = Math.min(...vs, now.v) - 0.02, vMax = Math.max(...vs, now.ocv) + 0.02;
  const SX = 60, SW = W - 80, SY = 290, SH = 140;
  const X = (t: number) => SX + ((t - t0) / windowS) * SW, Y = (v: number) => SY + (1 - (v - vMin) / (vMax - vMin || 1)) * SH;
  const bands: { a: number; b: number }[] = [];
  let a: number | null = null;
  for (const p of win) { if (p.tx && a === null) a = p.t; if (!p.tx && a !== null) { bands.push({ a, b: p.t }); a = null; } }
  if (a !== null) bands.push({ a, b: now.t });
  const line = (sel: (p: ScopePoint) => number) => win.map((p, k) => `${k ? "L" : "M"} ${X(p.t).toFixed(1)} ${Y(sel(p)).toFixed(1)}`).join(" ");
  const loop = "M 70 150 V 70 H 560 V 210 H 70 Z";
  const dur = Math.max(0.5, 3 / Math.max(0.05, now.i));
  return (
    <svg className="l17-cs" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
      <title id={`${uid}-t`}>The cell's equivalent circuit and its terminal voltage</title>
      <desc id={`${uid}-d`}>{`Current ${now.i.toFixed(2)} A${now.tx ? " (radio transmitting)" : ""}. Open-circuit voltage ${now.ocv.toFixed(3)} V, ohmic drop ${(now.i * r0 * 1000).toFixed(0)} mV, polarisation ${(now.v1 * 1000).toFixed(0)} mV, terminal voltage ${now.v.toFixed(3)} V.`}</desc>
      {/* circuit */}
      <path d={loop} className="l17-wire" />
      {!reduced && now.i > 0 && [0, 1, 2, 3].map((k) => <circle key={k} r="4" className="l17-charge"><animateMotion dur={`${dur}s`} begin={`${(k * dur) / 4}s`} repeatCount="indefinite" path={loop} /></circle>)}
      <circle cx="70" cy="140" r="26" className="l17-src" /><text x="70" y="136" textAnchor="middle" className="l17-t">+</text><text x="70" y="154" textAnchor="middle" className="l17-t">−</text>
      <text x="108" y="132" className="l17-k">OCV(SOC)</text><text x="108" y="152" className="l17-v">{now.ocv.toFixed(3)} V</text>
      <path d="M 150 70 l 8 -10 l 12 20 l 12 -20 l 12 20 l 12 -20 l 12 20 l 8 -10" className="l17-res" transform="translate(0 0)" />
      <text x="190" y="44" textAnchor="middle" className="l17-k">R0 {(r0 * 1000).toFixed(0)} mΩ</text><text x="190" y="100" textAnchor="middle" className="l17-drop">−{(now.i * r0 * 1000).toFixed(0)} mV</text>
      <rect x="290" y="44" width="120" height="52" rx="8" className="l17-rc" />
      <path d="M 302 62 l 6 -8 l 10 16 l 10 -16 l 10 16 l 10 -16 l 10 16 l 6 -8" className="l17-res" />
      <line x1="318" y1="84" x2="380" y2="84" className="l17-capl" /><line x1="318" y1="90" x2="380" y2="90" className="l17-capl" />
      <text x="350" y="32" textAnchor="middle" className="l17-k">R1 {(r1 * 1000).toFixed(0)} mΩ ∥ C1 {c1.toFixed(0)} F · τ {(r1 * c1).toFixed(0)} s</text><text x="350" y="116" textAnchor="middle" className="l17-drop">−{(now.v1 * 1000).toFixed(0)} mV</text>
      <circle cx="470" cy="70" r="5" className="l17-node" /><text x="470" y="52" textAnchor="middle" className="l17-k">terminal</text><text x="470" y="100" textAnchor="middle" className="l17-v">{now.v.toFixed(3)} V</text>
      <rect x="520" y="110" width="80" height="60" rx="10" className={`l17-load${now.tx ? " tx" : ""}`} /><text x="560" y="136" textAnchor="middle" className="l17-k">{now.tx ? "radio TX" : "loads"}</text><text x="560" y="156" textAnchor="middle" className="l17-v">{now.i.toFixed(2)} A</text>
      {/* scope */}
      <rect x={SX} y={SY - 8} width={SW} height={SH + 16} rx="10" className="l17-scope" />
      {bands.map((b, k) => <rect key={k} x={X(b.a)} y={SY - 8} width={Math.max(1, X(b.b) - X(b.a))} height={SH + 16} className="l17-txband" />)}
      <path d={line((p) => p.ocv)} className="l17-ocv" />
      <path d={line((p) => p.v)} className="l17-vt" />
      <text x={SX - 6} y={Y(vMax - 0.02) + 4} textAnchor="end" className="l17-tk">{(vMax - 0.02).toFixed(2)}</text>
      <text x={SX - 6} y={Y(vMin + 0.02) + 4} textAnchor="end" className="l17-tk">{(vMin + 0.02).toFixed(2)}</text>
      <text x={SX} y={SY - 16} className="l17-k">terminal voltage (V), last {Math.round(windowS / 60)} min · shaded: radio transmitting · dashed: OCV</text>
      <text x={SX + SW} y={SY + SH + 26} textAnchor="end" className="l17-tk">now</text>
      <text x={SX} y={SY + SH + 26} className="l17-tk">−{Math.round(windowS / 60)} min</text>
    </svg>
  );
}
