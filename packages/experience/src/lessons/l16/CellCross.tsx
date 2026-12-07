"use client";
// Lesson 16's cell cross-section: graphite anode, separator with electrolyte, layered-oxide cathode,
// current collectors and the external circuit. The lithium content of each electrode follows the
// state of charge; during discharge lithium ions cross the separator towards the cathode while
// electrons flow through the load (reversed when charging). Values come from the L2 cell model
// (eps/battery-ecm.ts); the ion animation shows direction only and stops with reduced motion.
import { useId } from "react";

export default function CellCross({ soc, iA, ocvV, terminalV, reduced, capacityAh }: { soc: number; iA: number; ocvV: number; terminalV: number; reduced: boolean; capacityAh: number }) {
  const uid = useId().replace(/:/g, "");
  const W = 640, H = 440;
  const ax = 90, aw = 170, sx = ax + aw, sw = 60, cx = sx + sw, cw = 170, top = 110, h = 230;
  const mode = iA > 1e-6 ? "discharge" : iA < -1e-6 ? "charge" : "rest";
  const anodeLi = soc, cathodeLi = 1 - soc;
  const layers = 9;
  const ions = Array.from({ length: 7 }, (_, k) => k);
  const rate = Math.abs(iA) / capacityAh; // C-rate
  const dur = rate > 0 ? Math.max(0.6, 2.4 / Math.sqrt(rate)) : 0;
  return (
    <svg className={`l16-cell ${mode}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
      <title id={`${uid}-t`}>Inside a lithium-ion cell</title>
      <desc id={`${uid}-d`}>{`State of charge ${(soc * 100).toFixed(0)} %: the graphite anode holds ${(anodeLi * 100).toFixed(0)} % of its lithium capacity, the cathode ${(cathodeLi * 100).toFixed(0)} %. ${mode === "rest" ? "No current." : `${mode === "discharge" ? "Discharging" : "Charging"} at ${Math.abs(iA).toFixed(2)} A (${rate.toFixed(2)} C): lithium ions move ${mode === "discharge" ? "from the anode to the cathode" : "from the cathode to the anode"}.`} Open-circuit voltage ${ocvV.toFixed(3)} V, terminal voltage ${terminalV.toFixed(3)} V.`}</desc>
      <defs>
        <linearGradient id={`${uid}-a`} x1="0" x2="0" y1="1" y2="0"><stop offset="0" stopColor="#3a4352" /><stop offset="1" stopColor="#566173" /></linearGradient>
        <linearGradient id={`${uid}-c`} x1="0" x2="0" y1="1" y2="0"><stop offset="0" stopColor="#3b2f4a" /><stop offset="1" stopColor="#5a4670" /></linearGradient>
      </defs>
      {/* external circuit */}
      <path d={`M ${ax - 30} ${top + h / 2} V 52 H ${cx + cw + 30} V ${top + h / 2}`} className="l16-wire" />
      <rect x={W / 2 - 84} y={34} width={168} height={36} rx={10} className="l16-load" />
      <text x={W / 2} y={57} textAnchor="middle" className="l16-t">{mode === "charge" ? "charger" : "spacecraft load"}</text>
      {mode !== "rest" && !reduced && <circle r="5" className="l16-electron"><animateMotion dur={`${dur}s`} repeatCount="indefinite" path={mode === "discharge" ? `M ${ax - 30} ${top + h / 2} V 52 H ${cx + cw + 30} V ${top + h / 2}` : `M ${cx + cw + 30} ${top + h / 2} V 52 H ${ax - 30} V ${top + h / 2}`} /></circle>}
      <text x={ax - 30} y={top + h + 34} textAnchor="middle" className="l16-t dim">e⁻ {mode === "discharge" ? "out" : mode === "charge" ? "in" : ""}</text>
      {/* collectors */}
      <rect x={ax - 36} y={top} width={12} height={h} className="l16-cu" /><text x={ax - 30} y={top - 10} textAnchor="middle" className="l16-t dim">Cu</text>
      <rect x={cx + cw + 24} y={top} width={12} height={h} className="l16-al" /><text x={cx + cw + 30} y={top - 10} textAnchor="middle" className="l16-t dim">Al</text>
      {/* anode: graphite layers with intercalated lithium */}
      <rect x={ax} y={top} width={aw} height={h} fill={`url(#${uid}-a)`} rx={4} />
      {Array.from({ length: layers }, (_, k) => {
        const y = top + 12 + k * ((h - 24) / (layers - 1));
        const filled = Math.round(anodeLi * 12);
        return <g key={k}><line x1={ax + 8} x2={ax + aw - 8} y1={y} y2={y} className="l16-graphite" />{Array.from({ length: 12 }, (_, j) => j < filled ? <circle key={j} cx={ax + 14 + j * ((aw - 28) / 11)} cy={y - 6} r={3.2} className="l16-li" /> : null)}</g>;
      })}
      <text x={ax + aw / 2} y={top + h + 22} textAnchor="middle" className="l16-t">anode · graphite</text>
      <text x={ax + aw / 2} y={top + h + 40} textAnchor="middle" className="l16-t dim">LiₓC₆ · {(anodeLi * 100).toFixed(0)} % lithiated</text>
      {/* separator and electrolyte */}
      <rect x={sx} y={top} width={sw} height={h} className="l16-sep" />
      <text x={sx + sw / 2} y={top - 10} textAnchor="middle" className="l16-t sepl">separator{mode === "rest" ? "" : mode === "discharge" ? " · Li⁺ →" : " · ← Li⁺"}</text>
      {mode !== "rest" && ions.map((k) => (
        <circle key={k} r="4.5" className="l16-ion" cx={reduced ? sx + sw / 2 : mode === "discharge" ? sx - 6 : cx + 6} cy={top + 20 + k * ((h - 40) / 6)}>
          {!reduced && <animate attributeName="cx" from={mode === "discharge" ? sx - 6 : cx + 6} to={mode === "discharge" ? cx + 6 : sx - 6} dur={`${dur}s`} begin={`${(k * dur) / 7}s`} repeatCount="indefinite" />}
        </circle>
      ))}
      {/* cathode: layered oxide */}
      <rect x={cx} y={top} width={cw} height={h} fill={`url(#${uid}-c)`} rx={4} />
      {Array.from({ length: layers }, (_, k) => {
        const y = top + 12 + k * ((h - 24) / (layers - 1));
        const filled = Math.round(cathodeLi * 12);
        return <g key={k}><line x1={cx + 8} x2={cx + cw - 8} y1={y} y2={y} className="l16-oxide" />{Array.from({ length: 12 }, (_, j) => j < filled ? <circle key={j} cx={cx + 14 + j * ((cw - 28) / 11)} cy={y - 6} r={3.2} className="l16-li" /> : null)}</g>;
      })}
      <text x={cx + cw / 2} y={top + h + 22} textAnchor="middle" className="l16-t">cathode · Li oxide</text>
      <text x={cx + cw / 2} y={top + h + 40} textAnchor="middle" className="l16-t dim">Li in oxide · {(cathodeLi * 100).toFixed(0)} % of sites</text>
      {/* readouts */}
      <g transform={`translate(${W - 10} ${H - 40})`} className="l16-read">
        <text x="0" y="0" textAnchor="end">OCV {ocvV.toFixed(3)} V · terminal {terminalV.toFixed(3)} V</text>
        <text x="0" y="20" textAnchor="end" className="dim">SOC {(soc * 100).toFixed(1)} % · {mode === "rest" ? "at rest" : `${Math.abs(iA).toFixed(2)} A (${rate.toFixed(2)} C)`}</text>
      </g>
    </svg>
  );
}
