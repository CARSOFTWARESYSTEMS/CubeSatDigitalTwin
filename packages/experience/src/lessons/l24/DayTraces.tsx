"use client";
// The coupled day (Study 24), three panels on one time axis: the battery's temperature (with the
// thermostat's band and the engine's one node, which the engine's own thermostat reads), when the
// heater is on, and the battery's state of charge (with the safe-mode threshold and the time spent in
// safe mode). Two runs: the loops as set (amber) and all loops open (blue: the engine alone, with the
// network only listening). Whole day or the last orbit; point to move the moment.
import { useId, useRef, type PointerEvent } from "react";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";
import { BASE, type Summary } from "./coupled";

interface G { W: number; H: number; L: number; R: number; T: number; h1: number; gap: number; h2: number; h3: number; B: number }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 640, H: 700, L: 52, R: 78, T: 104, h1: 250, gap: 34, h2: 58, h3: 170, B: 52 },
  wide: { W: 860, H: 440, L: 58, R: 110, T: 64, h1: 150, gap: 28, h2: 44, h3: 104, B: 44 },
  phone: { W: 400, H: 330, L: 34, R: 8, T: 58, h1: 108, gap: 22, h2: 22, h3: 68, B: 30 },
};
const K = 273.15;
const cTxt = (v: number, d = 1) => { const s = v.toFixed(d); return `${Number(s) === 0 ? (0).toFixed(d) : s.replace(/^-/, "−")} °C`; };

export default function DayTraces({ a, b, same, setC, offC, cursorS, onScrub, win, onWin, label }: {
  a: Summary; b: Summary | null; same: boolean; setC: number; offC: number; cursorS: number; onScrub: (t: number) => void; win: "day" | "orbit"; onWin: (w: "day" | "orbit") => void; label: string;
}) {
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H, L, R, T } = g;
  const phone = layout === "phone";
  const uid = useId().replace(/:/g, "");
  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";
  const svg = useRef<SVGSVGElement>(null);

  const tEnd = a.t.at(-1)!, t0 = win === "day" ? 0 : tEnd - a.metrics.periodS;
  const i0 = a.t.findIndex((t) => t >= t0 - 1e-6);
  const idx = Array.from({ length: a.t.length - i0 }, (_, k) => i0 + k);
  const X = (t: number) => L + ((t - t0) / (tEnd - t0)) * (W - L - R);
  const y1 = T, y1b = T + g.h1, y2 = y1b + g.gap, y2b = y2 + g.h2, y3 = y2b + g.gap, y3b = y3 + g.h3;
  const runs = (same || !b ? [{ s: a, id: "b" }] : [{ s: b, id: "b" }, { s: a, id: "a" }]) as { s: Summary; id: "a" | "b" }[];

  // panel 1: temperatures
  const vals = runs.flatMap(({ s }) => idx.map((i) => s.T.battery[i]! - K)).concat(idx.map((i) => (b ?? a).engineK[i]! - K), setC, offC);
  const lo = Math.floor(Math.min(...vals) / 2) * 2 - 1, hi = Math.ceil(Math.max(...vals) / 2) * 2 + 1;
  const Y1 = (v: number) => y1 + (1 - (v - lo) / (hi - lo)) * g.h1;
  const step = hi - lo > 40 ? 10 : hi - lo > 16 ? 5 : 2;
  const ticks1 = []; for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) ticks1.push(v);
  const path = (ys: readonly number[], f: (v: number) => number) => idx.map((i, k) => `${k ? "L" : "M"}${X(a.t[i]!).toFixed(1)},${f(ys[i]!).toFixed(1)}`).join("");
  // panel 3: state of charge
  const Y3 = (v: number) => y3 + (1 - v) * g.h3;
  const safeSoc = BASE.operations.safeEntrySoc;
  const clip = (iv: [number, number][]) => iv.filter(([p, q]) => q > t0 && p < tEnd).map(([p, q]) => [Math.max(p, t0), Math.min(q, tEnd)] as [number, number]);
  const ecl = clip(a.shadow);

  const tick = win === "day" ? 3 * 3600 : 15 * 60;
  const tTicks = []; for (let t = Math.ceil(t0 / tick) * tick; t <= tEnd + 1e-6; t += tick) tTicks.push(t);
  const tLab = (t: number, last = false) => (win === "day" ? `${(t / 3600).toFixed(0)}${last && phone ? " h" : ""}` : `${((t - t0) / 60).toFixed(0)}${last && phone ? " min" : ""}`);

  const k = a.t.reduce((best, t, j) => (Math.abs(t - cursorS) < Math.abs(a.t[best]! - cursorS) ? j : best), 0);
  const cx = X(Math.min(tEnd, Math.max(t0, cursorS)));
  const scrub = (e: PointerEvent<SVGRectElement>) => {
    if (e.type === "pointermove" && e.buttons === 0 && e.pointerType !== "mouse") return;
    const r = svg.current!.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width) * W;
    onScrub(Math.min(tEnd, Math.max(t0, t0 + ((x - L) / (W - L - R)) * (tEnd - t0))));
  };
  const kJ = (s: Summary) => (s.energy.heaterJ / 1000).toFixed(1);
  const hrs = (s: Summary) => (s.metrics.timeInSafeS / 3600).toFixed(1);
  const legendY = phone ? 38 : layout === "tall" ? 70 : 46;
  const desc = `${label}. ${runs.map(({ s, id }) => `${id === "a" ? "Loops as set" : "All loops open"}: battery ${cTxt(s.battery.min - K)} to ${cTxt(s.battery.max - K)}, heater ${kJ(s)} kJ over the day, state of charge down to ${s.metrics.minSoc.toFixed(2)}, ${hrs(s)} h in safe mode`).join(". ")}. The thermostat switches on below ${cTxt(setC, 0)} and off above ${cTxt(offC, 0)}.`;

  return (
    <div ref={ref} className="l19-box l24-dtbox">
      <div className="l24-win" role="radiogroup" aria-label="Time window">
        {(["day", "orbit"] as const).map((w) => <button data-analytics-id="day-traces-button-1" data-analytics-event="feature_use" key={w} type="button" role="radio" aria-checked={win === w} className="l21-chip" onClick={() => onWin(w)}>{w === "day" ? "Whole day" : "Last orbit"}</button>)}
      </div>
      <svg ref={svg} className={`l24-dt ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>The battery through the day: temperature, heater, charge</title>
        <desc id={`${uid}-d`}>{desc}</desc>
        <text x={phone ? 8 : L} y={phone ? 18 : 22} className="l24-k">{phone ? "The battery" : "The battery: temperature, heater, charge"}</text>
        {layout === "tall" && <text x={L} y={44} className="l24-dim">{`${label} · grey: eclipse · strips under the charge: safe mode`}</text>}
        {layout === "wide" && <text x={W - 16} y={legendY} textAnchor="end" className="l24-dim">{label}</text>}
        {/* legend: always present, two runs and the engine's node */}
        <g transform={`translate(${phone ? 8 : L} ${legendY})`} className="l24-legend-row">
          {!same && b && <g className="l24-s a"><line x1={0} x2={phone ? 14 : 18} y1={-4} y2={-4} /><text x={phone ? 19 : 24} y={0}>{phone ? "as set" : "loops as set"}</text></g>}
          <g className="l24-s b" transform={`translate(${!same && b ? (phone ? 74 : 126) : 0} 0)`}><line x1={0} x2={phone ? 14 : 18} y1={-4} y2={-4} /><text x={phone ? 19 : 24} y={0}>{same ? (phone ? "loops open" : "all loops open (the engine alone)") : phone ? "open" : "all loops open"}</text></g>
          <g className="l24-s eng" transform={`translate(${phone ? (!same && b ? 136 : 120) : !same && b ? 252 : 236} 0)`}><line x1={0} x2={phone ? 14 : 18} y1={-4} y2={-4} /><text x={phone ? 19 : 24} y={0}>{phone ? "one node" : "engine's one node"}</text></g>
        </g>

        {ecl.map(([p, q], i) => <rect key={i} x={X(p)} y={y1} width={Math.max(0.6, X(q) - X(p))} height={y3b - y1} className="l24-ecl" />)}

        {/* 1 · temperature */}
        <text x={L} y={y1 - 8} className="l24-pt">{phone ? "battery, °C" : "battery temperature, °C"}</text>
        <rect x={L} y={Y1(offC)} width={W - L - R} height={Math.max(0, Y1(setC) - Y1(offC))} className="l24-band" />
        <text x={W - R} y={y1 - 8} textAnchor="end" className="l24-tk band">{phone ? `band: ${cTxt(setC, 0)} to ${cTxt(offC, 0)}` : `shaded: thermostat band, ${cTxt(setC, 0)} to ${cTxt(offC, 0)}`}</text>
        {ticks1.map((v) => <g key={v}><line x1={L} x2={W - R} y1={Y1(v)} y2={Y1(v)} className="l24-grid" /><text x={L - 6} y={Y1(v) + 4} textAnchor="end" className="l24-tk">{v === 0 ? "0" : String(v).replace("-", "−")}</text></g>)}
        <path d={path((b ?? a).engineK.map((x) => x - K), Y1)} className="l24-line eng" />
        {runs.map(({ s, id }) => <path key={id} d={path(s.T.battery.map((x) => x - K), Y1)} className={`l24-line ${id}`} />)}

        {/* 2 · heater */}
        <text x={L} y={y2 - 6} className="l24-pt">{phone ? "heater on" : "heater on (kJ over the day)"}</text>
        {runs.map(({ s, id }, j) => {
          const hh = runs.length === 2 ? g.h2 / 2 - 3 : g.h2 - 6, yy = y2 + 3 + j * (g.h2 / 2);
          return <g key={id} className={`l24-strip ${id}`}>
            <rect x={L} y={yy} width={W - L - R} height={hh} className="l24-strip-bg" />
            {clip(s.heater).map(([p, q], i) => <rect key={i} x={X(p)} y={yy} width={Math.max(0.8, X(q) - X(p))} height={hh} />)}
            {!phone && <text x={W - R + 8} y={yy + hh / 2 + 4} className="l24-tl">{`${kJ(s)} kJ`}</text>}
          </g>;
        })}

        {/* 3 · state of charge */}
        <text x={L} y={y3 - 6} className="l24-pt">state of charge</text>
        {(phone ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((v) => <g key={v}><line x1={L} x2={W - R} y1={Y3(v)} y2={Y3(v)} className="l24-grid" /><text x={L - 6} y={Y3(v) + 4} textAnchor="end" className="l24-tk">{v.toFixed(2).replace(/0$/, "")}</text></g>)}
        <line x1={L} x2={W - R} y1={Y3(safeSoc)} y2={Y3(safeSoc)} className="l24-ref" />
        {!phone && <text x={L + 6} y={Y3(safeSoc) + 14} className="l24-tk ref">{`safe mode below ${safeSoc}`}</text>}
        {runs.map(({ s, id }) => <path key={id} d={path(s.soc, Y3)} className={`l24-line ${id}`} />)}
        {runs.map(({ s, id }, j) => <g key={id} className={`l24-safe ${id}`}>
          {clip(s.safe).map(([p, q], i) => <rect key={i} x={X(p)} y={y3b + 4 + j * 6} width={Math.max(0.8, X(q) - X(p))} height={4} />)}
        </g>)}
        {!phone && runs.map(({ s, id }, j) => <text key={id} x={W - R + 8} y={Y3(s.soc[idx.at(-1)!]!) + 4 + (runs.length === 2 ? (j === 0 ? (s.soc[idx.at(-1)!]! >= runs[1]!.s.soc[idx.at(-1)!]! ? -7 : 7) : (s.soc[idx.at(-1)!]! > runs[0]!.s.soc[idx.at(-1)!]! ? -7 : 7)) : 0)} className={`l24-tl ${id}`}>{`${hrs(s)} h safe`}</text>)}

        {/* time axis */}
        {tTicks.filter((_, j) => !phone || win === "orbit" || j % 2 === 0).map((t, j, all) => <text key={t} x={X(t)} y={y3b + (phone ? 22 : 26)} textAnchor={phone && j === all.length - 1 ? "end" : "middle"} className="l24-tk">{tLab(t, j === all.length - 1)}</text>)}
        {!phone && <text x={W - R} y={y3b + 44} textAnchor="end" className="l24-tk">{win === "day" ? "hours since the start of the day" : "minutes into the last orbit"}</text>}
        {layout === "wide" && <text x={L} y={y3b + 44} className="l24-tk">grey bands: eclipse · strips: safe mode</text>}

        {/* cursor */}
        <line x1={cx} x2={cx} y1={y1} y2={y3b} className="l24-cursor" />
        {runs.map(({ s, id }) => <circle key={id} cx={cx} cy={Y1(s.T.battery[k]! - K)} r={4.5} className={`l24-dot ${id}`} />)}
        <rect x={L} y={y1} width={W - L - R} height={y3b - y1} className="l24-hit" onPointerDown={scrub} onPointerMove={scrub} />
      </svg>
    </div>
  );
}
