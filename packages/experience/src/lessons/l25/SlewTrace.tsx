"use client";
// Turning itself (lesson 25). A rest-to-rest slew on the reaction wheels: the pointing error (log
// scale) with the 1° line, the wheels' momentum against their limit (the body's spin goes into the
// wheels and comes back), and the trade: how long the same slew takes with smaller or larger wheels,
// against the fastest any controller could do with those limits (accelerate, coast, brake).
import { useId, useState, type PointerEvent } from "react";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";
import type { SlewSummary, TradePoint } from "./attitude";

interface G { W: number; H: number; L: number; R: number; T: number; A: number; M: number; B: number; trade: null | { x: number; y: number; w: number; h: number } }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 640, H: 700, L: 58, R: 70, T: 104, A: 210, M: 130, B: 238, trade: { x: 58, y: 572, w: 512, h: 86 } },
  wide: { W: 860, H: 440, L: 60, R: 300, T: 84, A: 170, M: 104, B: 50, trade: { x: 640, y: 100, w: 196, h: 236 } },
  phone: { W: 400, H: 340, L: 40, R: 40, T: 60, A: 128, M: 80, B: 44, trade: null },
};
const LO = -2, HI = Math.log10(180);
const fmt = (v: number) => (v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2));
const AX = ["X", "Y", "Z"] as const;

export default function SlewTrace({ s, trade, axis, hMax, label }: { s: SlewSummary | null; trade: readonly TradePoint[] | null; axis: 0 | 1 | 2; hMax: number; label: string }) {
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H, L, R, T, A, M, B } = g;
  const phone = layout === "phone";
  const uid = useId().replace(/:/g, "");
  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";
  const [cur, setCur] = useState<number | null>(null);
  const tEnd = s?.t.at(-1) ?? 1;
  const X = (t: number) => L + (t / tEnd) * (W - L - R);
  const Ya = (v: number) => T + (1 - (Math.log10(Math.max(10 ** LO, v)) - LO) / (HI - LO)) * A;
  const m0 = T + A + 34, hLim = Math.max(hMax, s?.peakHMnms ?? 0) * 1.1, Ym = (v: number) => m0 + M / 2 - (v / hLim) * (M / 2);
  const step = tEnd > 400 ? 100 : tEnd > 160 ? 40 : 20;
  const ticks: number[] = []; for (let x = 0; x <= tEnd + 1e-9; x += step) ticks.push(x);
  const line = (v: readonly number[], y: (x: number) => number) => (s ? s.t.map((t, i) => `${i ? "L" : "M"}${X(t).toFixed(1)},${y(v[i]!).toFixed(1)}`).join("") : "");
  const at = cur !== null && s ? Math.max(0, Math.min(s.t.length - 1, Math.round((cur / tEnd) * (s.t.length - 1)))) : null;
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    setCur(Math.max(0, Math.min(tEnd, ((((e.clientX - r.left) / r.width) * W - L) / (W - L - R)) * tEnd)));
  };
  // the trade panel: settle time against wheel size (log x)
  const tr = g.trade;
  const tp = trade ?? [];
  const tMax = Math.max(60, ...tp.map((p) => Math.max(p.settle1S ?? 0, p.fastestS))) * 1.08;
  const Xt = (h: number) => (tr ? tr.x + ((Math.log2(h) + 2) / 4) * tr.w : 0);
  const Yt = (v: number) => (tr ? tr.y + tr.h - (v / tMax) * tr.h : 0);
  const tStep = tMax > 240 ? 100 : tMax > 120 ? 50 : 20;
  const tTicks: number[] = []; for (let v = 0; v <= tMax; v += tStep) tTicks.push(v);
  const desc = s ? `${label}. Within 1° after ${s.settle1S === null ? "more than the run" : `${s.settle1S.toFixed(1)} s`}; the fastest these limits allow is ${s.fastestS.toFixed(1)} s. Peak wheel momentum ${s.peakHMnms.toFixed(2)} mN·m·s of ${hMax}; peak torque ${s.peakTauMnm.toFixed(2)} mN·m.${tp.length ? ` Wheel sizes: ${tp.map((p) => `${p.hMaxMnms} mN·m·s → ${p.settle1S === null ? "not settled" : `${p.settle1S.toFixed(0)} s`}`).join(", ")}.` : ""}` : label;

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l24-dt ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>A slew on the reaction wheels: pointing error, wheel momentum, and the wheel-size trade</title>
        <desc id={`${uid}-d`}>{desc}</desc>
        <text x={phone ? 6 : L} y={phone ? 16 : 24} className="l24-k">{phone ? "Slew on the wheels" : "Turning on the reaction wheels"}</text>
        {!phone && <text x={W - 16} y={24} textAnchor="end" className="l24-dim">{label}</text>}
        <g className="l24-legend-row" transform={`translate(${phone ? 6 : L} ${phone ? 36 : 50})`}>
          <g className="l24-s a"><line x1={0} x2={20} y1={-4} y2={-4} /><text x={26} y={0}>{phone ? "pointing error" : "pointing error (truth against target)"}</text></g>
          {s?.knowErrDeg && <g className="l24-s b" transform={`translate(${phone ? 132 : 280} 0)`}><line x1={0} x2={20} y1={-4} y2={-4} /><text x={26} y={0}>{phone ? "knowledge error" : "what it believes, wrong by"}</text></g>}
        </g>
        {[0.01, 0.1, 1, 10, 100].map((v) => <g key={v}><line x1={L} x2={W - R} y1={Ya(v)} y2={Ya(v)} className="l24-grid" /><text x={L - 6} y={Ya(v) + 4} textAnchor="end" className="l24-tk">{v}</text></g>)}
        <line x1={L} x2={W - R} y1={Ya(1)} y2={Ya(1)} className="l24-ref" />
        <text x={L} y={T - 10} className="l24-tk">{phone ? "error, ° (log)" : "angle from the target, degrees (log scale)"}</text>
        {s && <path d={line(s.errDeg, Ya)} className="l24-line a" />}
        {s?.knowErrDeg && <path d={line(s.knowErrDeg, Ya)} className="l24-line b" />}
        {s?.settle1S != null && <g><circle cx={X(s.settle1S)} cy={Ya(1)} r={5} className="l24-dot a" /><text x={X(s.settle1S) + 8} y={Ya(1) - 8} className="l24-pt">{`within 1° at ${s.settle1S.toFixed(0)} s`}</text></g>}
        {s && <line x1={X(s.fastestS)} x2={X(s.fastestS)} y1={T} y2={T + A} className="l25-fast" />}
        {s && !phone && <text x={X(s.fastestS) - 6} y={T + 14} textAnchor="end" className="l24-tk">{`fastest possible ${s.fastestS.toFixed(0)} s`}</text>}
        {/* wheel momentum */}
        <text x={L} y={m0 - 10} className="l24-tk">{phone ? "wheel momentum, mN·m·s" : "wheel momentum, mN·m·s (limit dashed)"}</text>
        <line x1={L} x2={W - R} y1={Ym(0)} y2={Ym(0)} className="l24-grid" />
        {[hMax, -hMax].map((v) => <g key={v}><line x1={L} x2={W - R} y1={Ym(v)} y2={Ym(v)} className="l25-lim" /><text x={W - R + 6} y={Ym(v) + 4} className="l24-tk">{(v > 0 ? "+" : "−") + Math.abs(v)}</text></g>)}
        {s && [0, 1, 2].filter((k) => k !== axis).map((k) => <path key={k} d={line(s.h[k as 0 | 1 | 2], Ym)} className="l24-line eng" />)}
        {s && <path d={line(s.h[axis], Ym)} className="l24-line a" />}
        {s && !phone && <text x={X(s.t[s.h[axis].reduce((b, v, i, a) => (Math.abs(v) > Math.abs(a[b]!) ? i : b), 0)]!) + 8} y={Ym(s.h[axis].reduce((b, v) => (Math.abs(v) > Math.abs(b) ? v : b), 0)) + (s.h[axis].reduce((b, v) => (Math.abs(v) > Math.abs(b) ? v : b), 0) < 0 ? 16 : -8)} className="l24-pt">{`${AX[axis]} wheel · others dashed`}</text>}
        {ticks.map((x) => <text key={x} x={X(x)} y={m0 + M + 18} textAnchor="middle" className="l24-tk">{x}</text>)}
        <text x={W - R} y={m0 + M + (phone ? 34 : 38)} textAnchor="end" className="l24-tk">seconds</text>
        {at !== null && s && <g>
          <line x1={X(s.t[at]!)} x2={X(s.t[at]!)} y1={T} y2={m0 + M} className="l24-cursor" />
          <circle cx={X(s.t[at]!)} cy={Ya(s.errDeg[at]!)} r={4} className="l24-dot a" />
          <text x={X(s.t[at]!) + (X(s.t[at]!) > (L + W - R) / 2 ? -8 : 8)} y={T + 32} textAnchor={X(s.t[at]!) > (L + W - R) / 2 ? "end" : "start"} className="l24-pt l25-read">{`${s.t[at]!.toFixed(1)} s · off by ${fmt(s.errDeg[at]!)}° · ${AX[axis]} wheel ${s.h[axis][at]!.toFixed(2)} mN·m·s · ${s.rateDeg[at]!.toFixed(2)} °/s`}</text>
        </g>}
        <rect x={L} y={T} width={W - L - R} height={m0 + M - T} className="l24-hit" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setCur(null)} />
        {/* the trade */}
        {tr && <g>
          <text x={tr.x} y={tr.y - (layout === "wide" ? 40 : 34)} className="l24-k">Wheel size against time</text>
          <text x={tr.x} y={tr.y - (layout === "wide" ? 22 : 16)} className="l24-tk">{layout === "wide" ? "time to within 1°, s" : "time to within 1°, s · same slew, each wheel size"}</text>
          {tTicks.map((v) => <g key={v}><line x1={tr.x} x2={tr.x + tr.w} y1={Yt(v)} y2={Yt(v)} className="l24-grid" /><text x={tr.x - 6} y={Yt(v) + 4} textAnchor="end" className="l24-tk">{v}</text></g>)}
          {[0.25, 0.5, 1, 2, 4].map((h) => <text key={h} x={Xt(h)} y={tr.y + tr.h + 16} textAnchor="middle" className="l24-tk">{h}</text>)}
          <text x={tr.x + tr.w} y={tr.y + tr.h + 32} textAnchor="end" className="l24-tk">wheel limit, mN·m·s</text>
          {tp.length > 0 && <path d={tp.map((p, i) => `${i ? "L" : "M"}${Xt(p.hMaxMnms).toFixed(1)},${Yt(p.fastestS).toFixed(1)}`).join("")} className="l24-line eng" />}
          {tp.length > 0 && <path d={tp.filter((p) => p.settle1S !== null).map((p, i) => `${i ? "L" : "M"}${Xt(p.hMaxMnms).toFixed(1)},${Yt(p.settle1S!).toFixed(1)}`).join("")} className="l24-line a" />}
          {tp.map((p) => p.settle1S !== null && <circle key={p.hMaxMnms} cx={Xt(p.hMaxMnms)} cy={Yt(p.settle1S)} r={4} className="l24-dot a"><title>{`${p.hMaxMnms} mN·m·s: within 1° at ${p.settle1S.toFixed(1)} s; fastest possible ${p.fastestS.toFixed(1)} s`}</title></circle>)}
          {tp.length > 0 && (() => { const c = tp.reduce((b, p) => (Math.abs(Math.log2(p.hMaxMnms / hMax)) < Math.abs(Math.log2(b.hMaxMnms / hMax)) ? p : b)); return Math.abs(Math.log2(c.hMaxMnms / hMax)) < 0.05 && c.settle1S !== null ? <circle cx={Xt(c.hMaxMnms)} cy={Yt(c.settle1S)} r={9} className="l24-now" /> : null; })()}
          {tp.length > 0 && <g className="l24-legend-row" transform={`translate(${tr.x + (layout === "wide" ? 0 : tr.w - 262)} ${layout === "wide" ? tr.y + tr.h + 52 : tr.y - 34})`}>
            <g className="l24-s a"><line x1={0} x2={18} y1={-4} y2={-4} /><text x={24} y={0}>this controller</text></g>
            <g className="l24-s eng" transform={`translate(${layout === "wide" ? 0 : 136} ${layout === "wide" ? 18 : 0})`}><line x1={0} x2={18} y1={-4} y2={-4} /><text x={24} y={0}>fastest possible</text></g>
          </g>}
        </g>}
      </svg>
    </div>
  );
}
