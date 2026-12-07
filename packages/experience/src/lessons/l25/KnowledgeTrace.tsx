"use client";
// Knowing which way it faces (Study 25). One orbit, nadir held; the estimator works from the
// sensors alone. In sunlight, TRIAD from the coarse sun sensors and the magnetometer gives a fresh
// fix every second; in eclipse there is no Sun, so the last fix is carried forward on the gyro's
// rates, and the gyro's bias turns into a growing error. Three gyros, the same sun sensors and
// magnetometer. Below: the angle between the Sun and the field, which TRIAD needs well away from
// 0° and 180°.
import { useId, useState, type PointerEvent } from "react";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";
import type { KnowSummary } from "./attitude";

export interface GradeRun { id: "a" | "b" | "eng"; label: string; short: string; data: KnowSummary | null }
interface G { W: number; H: number; L: number; R: number; T: number; A: number; S: number; B: number }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 640, H: 600, L: 58, R: 96, T: 116, A: 290, S: 80, B: 56 },
  wide: { W: 860, H: 440, L: 60, R: 128, T: 90, A: 200, S: 62, B: 50 },
  phone: { W: 400, H: 340, L: 40, R: 50, T: 64, A: 170, S: 40, B: 44 },
};
const LO = -1, HI = Math.log10(180);
const fmt = (v: number) => (v >= 10 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(2));

export default function KnowledgeTrace({ runs, label }: { runs: readonly GradeRun[]; label: string }) {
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
  const s0 = T + A + 28, Ys = (deg: number) => s0 + (1 - deg / 180) * S;
  const mins: number[] = []; for (let m = 0; m <= tEnd / 60 + 1e-9; m += phone ? 30 : 15) mins.push(m);
  const path = (d: KnowSummary, y: (v: number) => number, v: readonly number[]) => d.t.map((t, i) => `${i ? "L" : "M"}${X(t).toFixed(1)},${y(v[i]!).toFixed(1)}`).join("");
  const at = cur !== null && main ? Math.max(0, Math.min(main.t.length - 1, Math.round((cur / tEnd) * (main.t.length - 1)))) : null;
  const onMove = (e: PointerEvent<SVGRectElement>) => {
    const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
    setCur(Math.max(0, Math.min(tEnd, ((((e.clientX - r.left) / r.width) * W - L) / (W - L - R)) * tEnd)));
  };
  const ecl = main?.shadow[0];
  const desc = `${label}. In sunlight TRIAD gives ${main ? `${main.rmsSunlitDeg.toFixed(1)}° RMS (largest ${main.maxSunlitDeg.toFixed(1)}°)` : "…"}. At the end of the ${main ? (main.eclipseS / 60).toFixed(0) : "…"}-minute eclipse: ${runs.filter((r) => r.data).map((r) => `${r.label} ${fmt(r.data!.eclipseEndDeg)}°`).join(", ")}.`;

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l24-dt ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>How well the spacecraft knows its attitude, through one orbit</title>
        <desc id={`${uid}-d`}>{desc}</desc>
        <text x={phone ? 6 : L} y={phone ? 16 : 24} className="l24-k">{phone ? "Attitude knowledge · one orbit" : "How well it knows which way it faces"}</text>
        {!phone && <text x={W - 16} y={24} textAnchor="end" className="l24-dim">{label}</text>}
        <g className="l24-legend-row" transform={`translate(${phone ? 6 : L} ${phone ? 36 : 50})`}>
          {runs.map((r, i) => <g key={r.id} transform={`translate(${i * (phone ? 118 : 200)} 0)`} className={`l24-s ${r.id}`}><line x1={0} x2={20} y1={-4} y2={-4} /><text x={26} y={0}>{phone ? r.short : r.label}</text></g>)}
        </g>
        {main?.shadow.map(([a, b], j) => <rect key={j} x={X(a)} y={T} width={Math.max(1, X(b) - X(a))} height={A} className="l24-ecl" />)}
        {ecl && <>
          <text x={(X(ecl[0]) + X(ecl[1])) / 2} y={T + A - 10} textAnchor="middle" className="l24-tk">{phone ? "eclipse: gyro" : "eclipse: the gyro alone"}</text>
          {!phone && <text x={X(ecl[0]) / 2 + L / 2} y={T + A - 10} textAnchor="middle" className="l24-tk">sunlit: TRIAD</text>}
        </>}
        {[0.1, 1, 10, 100].map((v) => <g key={v}><line x1={L} x2={W - R} y1={Ya(v)} y2={Ya(v)} className="l24-grid" /><text x={L - 6} y={Ya(v) + 4} textAnchor="end" className="l24-tk">{v}</text></g>)}
        <text x={L} y={T - 10} className="l24-tk">{phone ? "error, ° (log)" : "attitude error, degrees (log scale)"}</text>
        {runs.map((r) => r.data && <path key={r.id} d={path(r.data, Ya, r.data.errDeg)} className={`l24-line ${r.id}`} />)}
        {!phone && runs.map((r) => {
          const d = r.data; if (!d || !d.shadow[0]) return null;
          const k = d.t.findIndex((t) => t >= d.shadow[0]![1]) - 1;
          const kk = Math.max(0, k);
          return <text key={r.id} x={X(d.t[kk]!) + 6} y={Ya(d.errDeg[kk]!) + 4} className="l24-pt">{`${fmt(d.errDeg[kk]!)}°`}</text>;
        })}
        <text x={L} y={s0 - 8} className="l24-tk">{phone ? "Sun–field angle, °" : "angle between the Sun and the field, degrees"}</text>
        <rect x={L} y={s0} width={W - L - R} height={S} className="l24-strip-bg" />
        {[0, 90, 180].map((v) => <text key={v} x={W - R + 6} y={Ys(v) + 4} className="l24-tk">{v}</text>)}
        {main && <path d={main.t.map((t, i) => (main.source[i] === "gyro" ? null : `${i && main.source[i - 1] !== "gyro" ? "L" : "M"}${X(t).toFixed(1)},${Ys(main.sunFieldDeg[i]!).toFixed(1)}`)).filter(Boolean).join("")} className="l25-angle" />}
        {mins.map((m) => <text key={m} x={X(m * 60)} y={H - B + 18} textAnchor="middle" className="l24-tk">{m}</text>)}
        <text x={W - R} y={H - B + (phone ? 34 : 38)} textAnchor="end" className="l24-tk">minutes</text>
        {at !== null && main && <g>
          <line x1={X(main.t[at]!)} x2={X(main.t[at]!)} y1={T} y2={s0 + S} className="l24-cursor" />
          {runs.map((r) => r.data && <circle key={r.id} cx={X(r.data.t[at]!)} cy={Ya(r.data.errDeg[at]!)} r={4} className={`l24-dot ${r.id}`} />)}
          <text x={X(main.t[at]!) + (X(main.t[at]!) > W / 2 ? -8 : 8)} y={T + 32} textAnchor={X(main.t[at]!) > W / 2 ? "end" : "start"} className="l24-pt l25-read">{`${(main.t[at]! / 60).toFixed(0)} min · ${main.source[at] === "gyro" ? "gyro" : "TRIAD"} · ${runs.filter((r) => r.data).map((r) => `${r.short} ${fmt(r.data!.errDeg[at]!)}°`).join(" · ")}`}</text>
        </g>}
        <rect x={L} y={T} width={W - L - R} height={s0 + S - T} className="l24-hit" onPointerMove={onMove} onPointerDown={onMove} onPointerLeave={() => setCur(null)} />
      </svg>
    </div>
  );
}
