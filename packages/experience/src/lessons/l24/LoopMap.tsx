"use client";
// The three loops of lesson 24 as a causal-loop diagram: boxes are quantities (thermal or electrical),
// arrows are influences with their sign (+: more gives more; −: more gives less). A loop whose signs
// multiply to + reinforces (R), to − balances (B). Each loop has one switch, the arrow from a
// temperature to an electrical quantity; with the loop open that arrow is drawn faint and dashed (the
// engine alone: fixed cells, the thermostat on its one node, a fixed battery loss). Every value
// printed is from the coupled run on the page.
import { useId, type ReactElement } from "react";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";
import type { Loops } from "./coupled";

export type BoxId = "sun" | "faces" | "cells" | "soc" | "inside" | "batT" | "heater" | "res";
type LoopId = keyof Loops;
export interface BoxText { title: string; value: string; ink?: string; /** Phone: a shorter title and value. */ short?: [string, string] }
export interface LoopText { name: string; detail: string }

interface R { x: number; y: number; w: number; h: number }
interface G { W: number; H: number; box: Record<BoxId, R>; legend: { x: number; y: number }; legendRow: number }
const grid = (xs: readonly number[], ys: readonly number[], w: number, h: number, at: Record<Exclude<BoxId, "sun">, [number, number]>, sun: R) =>
  ({ sun, ...Object.fromEntries(Object.entries(at).map(([k, [i, j]]) => [k, { x: xs[i]!, y: ys[j]!, w, h }])) }) as Record<BoxId, R>;
// columns: thermal quantities on the left, electrical on the right, the loops between
const AT: Record<Exclude<BoxId, "sun">, [number, number]> = { faces: [0, 0], cells: [2, 0], inside: [0, 1], heater: [1, 1], soc: [2, 1], batT: [0, 2], res: [1, 2] };
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 640, H: 640, box: grid([12, 234, 456], [62, 212, 362], 172, 62, AT, { x: 28, y: 12, w: 140, h: 26 }), legend: { x: 12, y: 470 }, legendRow: 40 },
  wide: { W: 860, H: 456, box: grid([30, 320, 610], [56, 200, 344], 220, 62, AT, { x: 70, y: 10, w: 140, h: 26 }), legend: { x: 600, y: 340 }, legendRow: 34 },
  phone: { W: 400, H: 350, box: grid([4, 147, 290], [36, 132, 228], 106, 46, AT, { x: 15, y: 6, w: 84, h: 20 }), legend: { x: 6, y: 300 }, legendRow: 0 },
};

const KIND: Record<BoxId, "thermal" | "electrical" | "input"> = { sun: "input", faces: "thermal", inside: "thermal", batT: "thermal", cells: "electrical", soc: "electrical", heater: "electrical", res: "electrical" };
const LOOP_TAG: Record<LoopId, string> = { pvTemperature: "R1", heaterOnBattery: "B1", batteryResistance: "B2" };
const LOOP_BOXES: Record<LoopId, [BoxId, BoxId]> = { pvTemperature: ["faces", "cells"], heaterOnBattery: ["batT", "heater"], batteryResistance: ["batT", "res"] };

/** Where the ray from the centre of r towards p leaves r. */
function exit(r: R, p: [number, number]): [number, number] {
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2, dx = p[0] - cx, dy = p[1] - cy;
  const s = Math.min(Math.abs(dx) > 1e-9 ? r.w / 2 / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-9 ? r.h / 2 / Math.abs(dy) : Infinity);
  return [cx + dx * s, cy + dy * s];
}

interface Edge { from: BoxId; to: BoxId; sign: "+" | "−"; loop?: LoopId; open?: boolean; bend?: number; ctrl?: [number, number] }

export default function LoopMap({ boxes, loops, loopText, label }: {
  boxes: Record<BoxId, BoxText>; loops: Loops; loopText: Record<LoopId, LoopText>; label: string;
}) {
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H } = g;
  const phone = layout === "phone";
  const uid = useId().replace(/:/g, "");
  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";
  const B = g.box;
  const c = (r: R): [number, number] => [r.x + r.w / 2, r.y + r.h / 2];
  const pair = phone ? 14 : 24;

  const edges: Edge[] = [
    { from: "sun", to: "faces", sign: "+" },
    { from: "faces", to: "cells", sign: "−", loop: "pvTemperature", open: !loops.pvTemperature, bend: -pair },
    { from: "cells", to: "faces", sign: "−", loop: "pvTemperature", bend: -pair },
    { from: "cells", to: "soc", sign: "+" },
    { from: "heater", to: "soc", sign: "−" },
    { from: "batT", to: "heater", sign: "−", loop: "heaterOnBattery", open: !loops.heaterOnBattery, bend: -pair },
    { from: "heater", to: "batT", sign: "+", loop: "heaterOnBattery", bend: -pair },
    { from: "batT", to: "res", sign: "−", loop: "batteryResistance", open: !loops.batteryResistance, bend: -pair },
    { from: "res", to: "batT", sign: "+", loop: "batteryResistance", bend: -pair },
    { from: "res", to: "soc", sign: "−" },
    { from: "inside", to: "batT", sign: "+" },
  ];

  const draw = (e: Edge, i: number): ReactElement => {
    const a = B[e.from], b = B[e.to], ca = c(a), cb = c(b);
    const mx = (ca[0] + cb[0]) / 2, my = (ca[1] + cb[1]) / 2, dx = cb[0] - ca[0], dy = cb[1] - ca[1], len = Math.hypot(dx, dy) || 1;
    // bend to the left of the direction of travel: a pair of opposite arrows forms a loop
    const ctrl: [number, number] = e.ctrl ?? [mx + (e.bend ?? 0) * (dy / len) * 2, my - (e.bend ?? 0) * (dx / len) * 2];
    const p0 = exit(a, ctrl), p1 = exit(b, ctrl);
    // the arrowhead stops short of the box
    const ex = p1[0] - ctrl[0], ey = p1[1] - ctrl[1], el = Math.hypot(ex, ey) || 1;
    const p1s: [number, number] = [p1[0] - (ex / el) * 3, p1[1] - (ey / el) * 3];
    const d = `M${p0[0].toFixed(1)},${p0[1].toFixed(1)} Q${ctrl[0].toFixed(1)},${ctrl[1].toFixed(1)} ${p1s[0].toFixed(1)},${p1s[1].toFixed(1)}`;
    // the sign sits near the head, on the outside of the curve
    const t = 0.78, q = (u: number, k: 0 | 1) => (1 - u) ** 2 * p0[k] + 2 * (1 - u) * u * ctrl[k] + u * u * p1s[k];
    const sx = q(t, 0), sy = q(t, 1), tx = 2 * (1 - t) * (ctrl[0] - p0[0]) + 2 * t * (p1s[0] - ctrl[0]), ty = 2 * (1 - t) * (ctrl[1] - p0[1]) + 2 * t * (p1s[1] - ctrl[1]), tl = Math.hypot(tx, ty) || 1;
    const side = e.bend !== undefined ? Math.sign(e.bend) || 1 : 1;
    const off = phone ? 9 : 11;
    const lx = sx + side * (ty / tl) * off, ly = sy - side * (tx / tl) * off;
    return <g key={i} className={`l24-edge${e.loop ? ` loop ${e.loop}` : ""}${e.open ? " open" : ""}`}>
      <path d={d} markerEnd={`url(#${uid}-head${e.open ? "-open" : ""})`} />
      <circle cx={lx} cy={ly} r={phone ? 6.5 : 7.5} className="l24-sign-bg" />
      <text x={lx} y={ly + (phone ? 3.6 : 4.2)} textAnchor="middle" className="l24-sign">{e.sign}</text>
    </g>;
  };

  const rows = (Object.keys(LOOP_TAG) as LoopId[]);
  const desc = `${label}. ${rows.map((k) => `${LOOP_TAG[k]}, ${loopText[k].name} (${loops[k] ? "closed" : "open"}): ${loopText[k].detail}`).join(". ")}. ${(Object.keys(boxes) as BoxId[]).map((k) => `${boxes[k].title}: ${boxes[k].value}`).join("; ")}.`;

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l24-lm ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>Three loops between power and temperature</title>
        <desc id={`${uid}-d`}>{desc}</desc>
        <defs>
          <marker id={`${uid}-head`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" className="l24-head" /></marker>
          <marker id={`${uid}-head-open`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" className="l24-head open" /></marker>
        </defs>
        {!phone && <text x={W - 16} y={24} textAnchor="end" className="l24-dim">{label}</text>}

        {edges.map(draw)}

        {(Object.keys(B) as BoxId[]).map((k) => {
          const r = B[k], kind = KIND[k];
          if (k === "sun") return <g key={k} className="l24-box input"><rect x={r.x} y={r.y} width={r.w} height={r.h} rx={r.h / 2} /><text x={r.x + r.w / 2} y={r.y + r.h / 2 + (phone ? 3.5 : 4)} textAnchor="middle" className="l24-bt sun">{boxes.sun.title}</text></g>;
          const [title, value] = phone && boxes[k].short ? boxes[k].short! : [boxes[k].title, boxes[k].value];
          return <g key={k} className={`l24-box ${kind}`}>
            <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={phone ? 8 : 10} />
            {!phone && <text x={r.x + 12} y={r.y + 18} className="l24-eyebrow">{kind}</text>}
            <text x={r.x + (phone ? 9 : 12)} y={r.y + (phone ? 19 : 37)} className="l24-bt">{title}</text>
            <text x={r.x + (phone ? 9 : 12)} y={r.y + (phone ? 36 : 54)} className="l24-bv" style={boxes[k].ink ? { fill: boxes[k].ink } : undefined}>{value}</text>
          </g>;
        })}

        {rows.map((k) => {
          const [p, q] = LOOP_BOXES[k], a = c(B[p]), b = c(B[q]), x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2;
          return <g key={k} className={`l24-badge${loops[k] ? "" : " open"}`}>
            <circle cx={x} cy={y} r={phone ? 10 : 14} />
            <text x={x} y={y + 4} textAnchor="middle">{LOOP_TAG[k]}</text>
          </g>;
        })}

        {phone ? <g transform={`translate(${g.legend.x} ${g.legend.y})`} className="l24-legend">
          <text x={0} y={12} className="l24-lt">{rows.map((k, i) => <tspan key={k} className={loops[k] ? "" : "open"}>{i ? "  ·  " : ""}<tspan className="l24-tag">{LOOP_TAG[k]}</tspan>{` ${["cells", "heater", "battery"][i]}${loops[k] ? "" : " open"}`}</tspan>)}</text>
          <text x={0} y={32} className="l24-dim">+ more gives more · − more gives less · R reinforces · B balances</text>
        </g> : <g transform={`translate(${g.legend.x} ${g.legend.y})`} className="l24-legend">
          {rows.map((k, i) => <g key={k} transform={`translate(0 ${i * g.legendRow})`} className={loops[k] ? "" : "open"}>
            <text x={0} y={12} className="l24-lt"><tspan className="l24-tag">{LOOP_TAG[k]}</tspan>{` ${loopText[k].name}${loops[k] ? "" : " · open"}`}</text>
            <text x={0} y={29} className="l24-dim">{loopText[k].detail}</text>
          </g>)}
          {layout === "tall" && <text x={0} y={3 * g.legendRow + 14} className="l24-dim">+ more gives more · − more gives less · R reinforces · B balances</text>}
        </g>}
        {layout === "wide" && <text x={30} y={H - 8} className="l24-dim">+ more gives more · − more gives less · R reinforces · B balances</text>}
      </svg>
    </div>
  );
}
