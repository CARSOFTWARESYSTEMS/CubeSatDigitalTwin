"use client";
// Lesson 18's battery health gauge: one cell drawn as an 18650 whose height is its as-new capacity,
// divided into what calendar ageing took, what cycling took, what the cold locks away, and what is
// usable now (battery-ageing.ts); a thermometer with the temperature's ageing and resistance
// multipliers; and the eclipse energy margin of the pack against the engine's eclipse demand.
import { useId } from "react";

export interface GaugeData { calendar: number; cycle: number; coldLocked: number; usable: number; tC: number; ageingRate: number; rFactor: number; r0mOhm: number; packUsableWh: number; eclipseNeedWh: number; years: number }

export default function HealthGauge({ d }: { d: GaugeData }) {
  const uid = useId().replace(/:/g, "");
  const W = 640, H = 440, cx = 36, cw = 118, top = 60, h = 320;
  const segs = [
    { k: "usable now", v: d.usable, c: "url(#" + uid + "-u)" },
    { k: "locked by cold", v: d.coldLocked, c: "#3f6fb0" },
    { k: "lost to cycling", v: d.cycle, c: "#5a4a3a" },
    { k: "lost to calendar", v: d.calendar, c: "#3a3f48" },
  ];
  let y = top + h;
  const rects = segs.map((s) => { const hh = Math.max(0, s.v) * h; y -= hh; return { ...s, y, hh }; });
  const tMin = -20, tMax = 60, tx = 378, ty = 70, th = 260;
  const T = (t: number) => ty + th - ((Math.min(tMax, Math.max(tMin, t)) - tMin) / (tMax - tMin)) * th;
  const margin = d.packUsableWh / Math.max(1e-9, d.eclipseNeedWh);
  const bx = 432, bw = 190;
  return (
    <svg className="l18-g" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
      <title id={`${uid}-t`}>Where the battery's capacity has gone</title>
      <desc id={`${uid}-d`}>{`After ${d.years.toFixed(1)} years at ${d.tC.toFixed(0)} °C: ${(d.calendar * 100).toFixed(1)} % lost to calendar ageing, ${(d.cycle * 100).toFixed(1)} % to cycling, ${(d.coldLocked * 100).toFixed(1)} % locked by the cold, ${(d.usable * 100).toFixed(1)} % usable. Resistance ${d.r0mOhm.toFixed(0)} mΩ. Usable pack energy ${d.packUsableWh.toFixed(1)} Wh against ${d.eclipseNeedWh.toFixed(1)} Wh needed for the longest eclipse.`}</desc>
      <defs><linearGradient id={`${uid}-u`} x1="0" x2="0" y1="1" y2="0"><stop offset="0" stopColor="#1f8f6a" /><stop offset="1" stopColor="#45e0a8" /></linearGradient></defs>
      {/* the cell */}
      <rect x={cx + cw / 2 - 18} y={top - 14} width={36} height={14} rx={4} className="l18-cap" />
      <rect x={cx} y={top} width={cw} height={h} rx={18} className="l18-shell" />
      <clipPath id={`${uid}-c`}><rect x={cx} y={top} width={cw} height={h} rx={18} /></clipPath>
      <g clipPath={`url(#${uid}-c)`}>{rects.map((r) => <rect key={r.k} x={cx} y={r.y} width={cw} height={r.hh} fill={r.c} />)}</g>
      {rects.filter((r) => r.hh > 14).map((r) => <g key={r.k}><line x1={cx + cw + 4} x2={cx + cw + 18} y1={r.y + r.hh / 2} y2={r.y + r.hh / 2} className="l18-lead" /><text x={cx + cw + 22} y={r.y + r.hh / 2 + 4} className="l18-t">{r.k} {(r.v * 100).toFixed(1)} %</text></g>)}
      <text x={cx + cw / 2} y={top + h + 30} textAnchor="middle" className="l18-big">{(d.usable * 100).toFixed(0)} %</text>
      <text x={cx + cw / 2} y={top + h + 48} textAnchor="middle" className="l18-t dim">of as-new capacity usable</text>
      {/* thermometer */}
      <rect x={tx - 9} y={ty} width={18} height={th} rx={9} className="l18-tube" />
      <rect x={tx - 5} y={T(d.tC)} width={10} height={ty + th - T(d.tC)} rx={5} className={d.tC < 10 ? "l18-merc cold" : d.tC > 35 ? "l18-merc hot" : "l18-merc"} />
      <circle cx={tx} cy={ty + th + 14} r={16} className={d.tC < 10 ? "l18-bulb cold" : d.tC > 35 ? "l18-bulb hot" : "l18-bulb"} />
      {[-20, 0, 20, 40, 60].map((t) => <text key={t} x={tx - 18} y={T(t) + 4} textAnchor="end" className="l18-t dim">{t}</text>)}
      <text x={tx} y={ty - 14} textAnchor="middle" className="l18-t">{d.tC.toFixed(0)} °C</text>
      {/* readouts */}
      <g transform={`translate(${bx} 80)`}>
        <text x="0" y="0" className="l18-k">ageing rate vs 25 °C</text><text x="0" y="28" className="l18-v">×{d.ageingRate.toFixed(2)}</text>
        <text x="0" y="70" className="l18-k">internal resistance R0</text><text x="0" y="98" className="l18-v">{d.r0mOhm.toFixed(0)} mΩ <tspan className="l18-t dim">(×{d.rFactor.toFixed(2)})</tspan></text>
        <text x="0" y="140" className="l18-k">eclipse energy margin</text>
        <rect x="0" y="152" width={bw} height="14" rx="7" className="l18-mbg" />
        <rect x="0" y="152" width={Math.min(bw, (bw * Math.min(margin, 4)) / 4)} height="14" rx="7" className={margin >= 2 ? "l18-m ok" : margin >= 1.2 ? "l18-m warn" : "l18-m bad"} />
        <line x1={bw / 4} x2={bw / 4} y1="146" y2="172" className="l18-need" />
        <text x="0" y="192" className="l18-t">{d.packUsableWh.toFixed(1)} / {d.eclipseNeedWh.toFixed(1)} Wh = ×{margin.toFixed(1)}</text>
        <text x="0" y="212" className="l18-t dim">{margin >= 2 ? "comfortable" : margin >= 1.2 ? "thin margin" : "short of one eclipse"} · tick = 1 eclipse</text>
      </g>
    </svg>
  );
}
