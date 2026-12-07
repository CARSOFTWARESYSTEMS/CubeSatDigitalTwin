"use client";
// Stopping the tumble (lesson 25). Three B-dot runs from the same deployer tip-off, at three gains:
// the body's rate (log scale) over three orbits, the 0.5 °/s line where the lesson calls it
// detumbled, the eclipses (the magnetometer and torquers work in the dark too), and how much of the
// torquers' dipole the chosen gain uses. Every number is from the engine's run.
import { useId, useState, type PointerEvent } from "react";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";
import type { DetumbleSummary } from "./attitude";

export interface GainRun { id: "a" | "b" | "eng"; label: string; short: string; data: DetumbleSummary | null }
interface G { W: number; H: number; L: number; R: number; T: number; A: number; S: number; B: number }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 640, H: 600, L: 58, R: 92, T: 112, A: 300, S: 70, B: 56 },
  wide: { W: 860, H: 440, L: 60, R: 118, T: 88, A: 210, S: 56, B: 50 },
  phone: { W: 400, H: 340, L: 40, R: 50, T: 62, A: 176, S: 36, B: 44 },
};
const LO = -2, HI = 1.5; // log10 °/s
const fmtRate = (v: number) => (v >= 1 ? v.toFixed(1) : v >= 0.1 ? v.toFixed(2) : v.toFixed(3));

export default function DetumbleTrace({ runs, threshold, label }: { runs: readonly GainRun[]; threshold: number; label: string }) {
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H, L, R, T, A, S, B } = g;
  const phone = layout === "phone";
  const uid = useId().replace(/:/g, "");
  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";
  const [cur, setCur] = useState<number | null>(null);
  const main = runs.find((r) => r.id === "a")?.data ?? runs.find((r) => r.data)?.data ?? null;
  const tEnd = main?.t.at(-1) ?? 1;
  const X = (t: number) => L + (t / tEnd) * (W - L - R);
  const Ya = (v: number) => T + (1 - (Math.log10(Math.max(10 ** LO, v)) - LO) / (HI - LO)) * A;
  const s0 = T + A + 26, Ys = (u: number) => s0 + (1 - u) * S;
  const hours: number[] = []; for (let h = 0; h <= tEnd / 3600 + 1e-9; h += layout === "phone" ? 1 : 0.5) hours.push(h);
  const decades = [-2, -1, 0, 1].filter((d) => d >= LO && d <= HI);
  const path = (d: DetumbleSummary, y: (v: number) => number, v: readonly number[]) => d.t.map((t, i) => `${i ? "L" : "M"}${X(t).toFixed(1)},${y(v[i]!).toFixed(1)}`).join("");
  const at = cur !== null && main ? Math.max(0, Math.min(main.t.length - 1, Math.round((cur / tEnd) * (main.t.length - 1)))) : null;
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    setCur(Math.max(0, Math.min(tEnd, ((x - L) / (W - L - R)) * tEnd)));
  };
  const desc = `${label}. ${runs.filter((r) => r.data).map((r) => `${r.label}: ${r.data!.detumbledS === null ? "still above" : `below`} ${threshold} °/s${r.data!.detumbledS === null ? " after three orbits" : ` after ${(r.data!.detumbledS / 60).toFixed(0)} min`}, settling near ${fmtRate(r.data!.finalRateDeg)} °/s`).join("; ")}.`;

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l24-dt ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>The body&apos;s rate under B-dot, three gains, three orbits</title>
        <desc id={`${uid}-d`}>{desc}</desc>
        <text x={phone ? 6 : L} y={phone ? 16 : 24} className="l24-k">{phone ? "Detumbling · three gains" : "Stopping the tumble with the torquers"}</text>
        {!phone && <text x={W - 16} y={24} textAnchor="end" className="l24-dim">{label}</text>}
        <g className="l24-legend-row" transform={`translate(${phone ? 6 : L} ${phone ? 36 : 50})`}>
          {runs.map((r, i) => <g key={r.id} transform={`translate(${i * (phone ? 120 : 190)} 0)`} className={`l24-s ${r.id}`}><line x1={0} x2={20} y1={-4} y2={-4} /><text x={26} y={0}>{phone ? r.short : r.label}</text></g>)}
        </g>
        {main?.shadow.map(([a, b], j) => <rect key={j} x={X(a)} y={T} width={Math.max(1, X(b) - X(a))} height={A} className="l24-ecl" />)}
        {!phone && main?.shadow[0] && <text x={(X(main.shadow[0][0]) + X(main.shadow[0][1])) / 2} y={T + 14} textAnchor="middle" className="l24-tk">eclipse</text>}
        {decades.map((d) => <g key={d}><line x1={L} x2={W - R} y1={Ya(10 ** d)} y2={Ya(10 ** d)} className="l24-grid" /><text x={L - 6} y={Ya(10 ** d) + 4} textAnchor="end" className="l24-tk">{d >= 0 ? String(10 ** d) : (10 ** d).toFixed(-d)}</text></g>)}
        <line x1={L} x2={W - R} y1={Ya(threshold)} y2={Ya(threshold)} className="l24-ref" />
        <text x={W - R + 6} y={Ya(threshold) + 4} className="l24-tk ref">{phone ? `${threshold}` : `${threshold} °/s`}</text>
        <text x={L} y={T - 10} className="l24-tk">{phone ? "rate, °/s (log)" : "the body's rate, °/s (log scale)"}</text>
        {runs.map((r) => r.data && <path key={r.id} d={path(r.data, Ya, r.data.rateDeg)} className={`l24-line ${r.id}`} />)}
        {!phone && runs.map((r) => { const d = r.data; if (!d) return null; const y = Ya(d.rateDeg.at(-1)!); return <text key={r.id} x={W - R + 6} y={y + 4} className="l24-pt">{r.short}</text>; })}
        {runs.map((r) => r.data?.detumbledS != null && <circle key={r.id} cx={X(r.data.detumbledS)} cy={Ya(threshold)} r={4.5} className={`l24-dot ${r.id}`} />)}
        {/* the chosen gain's dipole use */}
        <text x={L} y={s0 - 8} className="l24-tk">{phone ? "dipole used (gain ×1)" : `torquer dipole used, ${runs[0]?.label ?? ""}`}</text>
        <rect x={L} y={s0} width={W - L - R} height={S} className="l24-strip-bg" />
        {main && <path d={`${path(main, Ys, main.dipoleUse)}L${X(tEnd)},${Ys(0)}L${X(0)},${Ys(0)}Z`} className="l25-use" />}
        <text x={W - R + 6} y={s0 + 10} className="l24-tk">100 %</text>
        <text x={W - R + 6} y={s0 + S} className="l24-tk">0</text>
        {hours.map((h) => <text key={h} x={X(h * 3600)} y={H - B + 18} textAnchor="middle" className="l24-tk">{h}</text>)}
        <text x={W - R} y={H - B + (phone ? 34 : 38)} textAnchor="end" className="l24-tk">hours after release</text>
        {at !== null && main && <g>
          <line x1={X(main.t[at]!)} x2={X(main.t[at]!)} y1={T} y2={s0 + S} className="l24-cursor" />
          {runs.map((r) => r.data && <circle key={r.id} cx={X(r.data.t[at]!)} cy={Ya(r.data.rateDeg[at]!)} r={4} className={`l24-dot ${r.id}`} />)}
          <text x={X(main.t[at]!) + (X(main.t[at]!) > W / 2 ? -8 : 8)} y={T + 30} textAnchor={X(main.t[at]!) > W / 2 ? "end" : "start"} className="l24-pt l25-read">{`${(main.t[at]! / 60).toFixed(0)} min · ${runs.filter((r) => r.data).map((r) => `${r.short} ${fmtRate(r.data!.rateDeg[at]!)} °/s`).join(" · ")}`}</text>
        </g>}
        <rect x={L} y={T} width={W - L - R} height={s0 + S - T} className="l24-hit" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setCur(null)} />
      </svg>
    </div>
  );
}
