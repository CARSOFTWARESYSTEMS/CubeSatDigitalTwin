"use client";
// The network's natural modes (lesson 23): eight time constants on a logarithmic axis, slowest at the
// top, each with its shape (how far and which way every node moves in that mode: amber one way, blue
// the other, grey not at all). The slowest mode is the whole body moving together; its time constant
// sits on the one-node model's own (dashed line). The faster modes are the differences between nodes,
// which a one-node model leaves out; they die away in minutes when the joints are good.
import { useId } from "react";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";
import type { BodyNodeId } from "../../../../core/src/thermal-3u";

const FACES = ["+X", "-X", "+Y", "-Y", "+Z", "-Z"] as const;
const NODES: readonly BodyNodeId[] = [...FACES, "frame", "inside"];
const HEAD: Record<BodyNodeId, string> = { "+X": "+X", "-X": "−X", "+Y": "+Y", "-Y": "−Y", "+Z": "+Z", "-Z": "−Z", frame: "R", inside: "In" };

/** Time in words: s, min or h. */
export function tauText(s: number): string {
  if (s < 1) return `${s.toPrecision(2)} s`;
  if (s < 120) return `${s.toFixed(s < 10 ? 1 : 0)} s`;
  if (s < 7200) return `${(s / 60).toFixed(s < 600 ? 1 : 0)} min`;
  return `${(s / 3600).toFixed(1)} h`;
}

/** Which nodes move which way, in words. */
export function modeWords(sh: Record<BodyNodeId, number>): string {
  const pos = NODES.filter((n) => sh[n] > 0.3), neg = NODES.filter((n) => sh[n] < -0.3);
  const name = (set: BodyNodeId[]) => {
    const parts: string[] = [];
    const faces = FACES.filter((f) => set.includes(f));
    if (faces.length === 6) parts.push("all faces");
    else if (["+X", "-X", "+Y", "-Y"].every((f) => set.includes(f as BodyNodeId))) { parts.push("long faces"); for (const f of faces) if (f === "+Z" || f === "-Z") parts.push(HEAD[f]); }
    else if (faces.length) parts.push(faces.map((f) => HEAD[f]).join(" "));
    if (set.includes("frame")) parts.push("rails");
    if (set.includes("inside")) parts.push("inside");
    return parts.join(", ");
  };
  if (!neg.length && pos.length === NODES.length) return "everything together";
  if (!neg.length) return name(pos);
  return `${name(pos)} against ${name(neg)}`;
}

interface G { W: number; H: number; tx: number; ax0: number; ax1: number; sx: number; cell: number; dx: number; y0: number; row: number; two: boolean }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 640, H: 640, tx: 20, ax0: 120, ax1: 370, sx: 400, cell: 27, dx: 0, y0: 116, row: 60, two: true },
  wide: { W: 860, H: 380, tx: 20, ax0: 118, ax1: 420, sx: 446, cell: 25, dx: 660, y0: 96, row: 33, two: false },
  phone: { W: 400, H: 350, tx: 8, ax0: 74, ax1: 222, sx: 234, cell: 20, dx: 0, y0: 72, row: 29, two: false },
};

export default function Modes({ tauS, shapes, oneNodeS, periodS, label }: {
  tauS: readonly number[]; shapes: readonly Record<BodyNodeId, number>[]; oneNodeS: number; periodS: number; label: string;
}) {
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H, ax0, ax1, sx, cell, y0, row } = g;
  const phone = layout === "phone";
  const uid = useId().replace(/:/g, "");
  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";

  const lo = Math.floor(Math.log10(Math.min(...tauS, oneNodeS, periodS) * 0.9));
  const hi = Math.ceil(Math.log10(Math.max(...tauS, oneNodeS, periodS) * 1.1));
  const X = (s: number) => ax0 + ((Math.log10(s) - lo) / (hi - lo || 1)) * (ax1 - ax0);
  const decades = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
  const dec = (e: number) => (e <= 0 ? (10 ** e).toString() : e <= 3 ? String(10 ** e) : `10${"⁰¹²³⁴⁵⁶⁷⁸⁹"[e]!}`);
  const yRow = (i: number) => y0 + i * row;
  const yEnd = yRow(tauS.length - 1) + (g.two ? 34 : 18);
  // a cell's colour: amber one way, blue the other, grey at zero (diverging, neutral midpoint)
  const cellColor = (v: number) => {
    const a = Math.min(1, Math.abs(v)), base = [58, 64, 74], to = v >= 0 ? [255, 197, 61] : [124, 200, 255];
    return `rgb(${base.map((b, k) => Math.round(b + (to[k]! - b) * a)).join(",")})`;
  };
  const repeated = (i: number) => (i > 0 && Math.abs(tauS[i]! - tauS[i - 1]!) < 1e-6 * tauS[i]!) || (i < tauS.length - 1 && Math.abs(tauS[i]! - tauS[i + 1]!) < 1e-6 * tauS[i]!);
  const desc = `${label}. Time constants, slowest first: ${tauS.map((t, i) => `${tauText(t)} (${modeWords(shapes[i]!)})`).join("; ")}. The one-node model's time constant is ${tauText(oneNodeS)}; one orbit is ${tauText(periodS)}.`;

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l23-md ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>The network&apos;s natural modes: time constants and shapes</title>
        <desc id={`${uid}-d`}>{desc}</desc>
        <text x={g.tx} y={phone ? 18 : 24} className="l23-k">{phone ? "Modes, slowest first" : "Natural modes, slowest first"}</text>
        {!phone && <text x={W - 16} y={24} textAnchor="end" className="l23-dim">{label}</text>}

        {/* axis: decades, the one-node time constant, one orbit */}
        {decades.map((e) => <g key={e}>
          <line x1={X(10 ** e)} x2={X(10 ** e)} y1={y0 - 26} y2={yEnd - 8} className="l23-grid" />
          <text x={X(10 ** e)} y={yEnd + 8} textAnchor="middle" className="l23-tk">{dec(e)}</text>
        </g>)}
        <text x={ax1} y={yEnd + (phone ? 26 : 28)} textAnchor="end" className="l23-tk">time constant, s</text>
        <line x1={X(oneNodeS)} x2={X(oneNodeS)} y1={y0 - 30} y2={yEnd - 8} className="l23-ref one" />
        <text x={X(oneNodeS)} y={y0 - 34} textAnchor={X(oneNodeS) > (ax0 + ax1) / 2 ? "end" : "start"} className="l23-tk ref">{phone ? "1 node" : `one node ${tauText(oneNodeS)}`}</text>
        <line x1={X(periodS)} x2={X(periodS)} y1={y0 - 18} y2={yEnd - 8} className="l23-ref orbit" />
        <text x={X(periodS) + (X(periodS) > (ax0 + ax1) / 2 ? -4 : 4)} y={yEnd - 12} textAnchor={X(periodS) > (ax0 + ax1) / 2 ? "end" : "start"} className="l23-tk orbit">{phone ? "orbit" : `one orbit ${tauText(periodS)}`}</text>

        {/* the shape strip's heads */}
        {NODES.map((n, k) => <text key={n} x={sx + k * cell + cell / 2} y={y0 - 20} textAnchor="middle" className="l23-th">{HEAD[n]}</text>)}

        {tauS.map((tau, i) => {
          const y = yRow(i), sh = shapes[i]!;
          return <g key={i}>
            <text x={g.tx} y={y + 4} className="l23-td num">{`${i + 1}`}<tspan dx={phone ? 6 : 10} className="l23-tv">{tauText(tau)}</tspan></text>
            <line x1={ax0} x2={X(tau)} y1={y} y2={y} className="l23-stem" />
            <circle cx={X(tau)} cy={y} r={i === 0 ? 6 : 4.5} className={i === 0 ? "l23-mdot slow" : "l23-mdot"} />
            {NODES.map((n, k) => <rect key={n} x={sx + k * cell + 1} y={y - cell / 2 + 3} width={cell - 2} height={cell - 6} rx={3} fill={cellColor(sh[n])} />)}
            {!phone && <text x={g.two ? ax0 : g.dx} y={g.two ? y + 26 : y + 4} className="l23-dim">{modeWords(sh)}{repeated(i) ? " · repeated τ" : ""}</text>}
          </g>;
        })}

        {/* key */}
        {phone ? <>
          <g transform={`translate(${W - 8} 18)`}>
            <rect x={-178} y={-10} width={11} height={10} rx={2} fill={cellColor(1)} /><text x={-163} y={0} className="l23-dim">one way</text>
            <rect x={-104} y={-10} width={11} height={10} rx={2} fill={cellColor(-1)} /><text x={-89} y={0} className="l23-dim">other</text>
            <rect x={-46} y={-10} width={11} height={10} rx={2} fill={cellColor(0)} /><text x={-31} y={0} className="l23-dim">still</text>
          </g>
          <text x={g.tx} y={H - 6} className="l23-dim">R rails · In inside</text>
        </> : <g transform={`translate(${layout === "wide" ? sx : g.tx} ${H - 18})`}>
          <rect x={0} y={-10} width={12} height={10} rx={2} fill={cellColor(1)} /><text x={17} y={0} className="l23-dim">one way</text>
          <rect x={92} y={-10} width={12} height={10} rx={2} fill={cellColor(-1)} /><text x={109} y={0} className="l23-dim">the other</text>
          <rect x={190} y={-10} width={12} height={10} rx={2} fill={cellColor(0)} /><text x={207} y={0} className="l23-dim">still · R rails, In inside</text>
        </g>}
      </svg>
    </div>
  );
}
