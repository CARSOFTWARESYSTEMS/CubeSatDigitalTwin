"use client";
// How the two models talk (lesson 24), as a sequence diagram: the engine (power, loads, battery,
// modes) and the thermal network (nine nodes) on two lifelines, time running down. At the start of
// every engine sub-step the engine reads the network's state; it computes the sub-step; it hands the
// sub-step's heat to the network, which steps to the same end time. Numbers: the chosen moment.
import { useId, type ReactElement } from "react";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";

export interface Message { title: string; lines: readonly string[]; /** Phone: fewer, shorter lines. */ short?: readonly string[] }
interface G { W: number; H: number; xe: number; xn: number; top: number; line: number; gap: number; lifeW: number; boxW: number }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 640, H: 600, xe: 140, xn: 500, top: 92, line: 18, gap: 18, lifeW: 220, boxW: 300 },
  wide: { W: 860, H: 500, xe: 190, xn: 670, top: 80, line: 16, gap: 6, lifeW: 220, boxW: 330 },
  phone: { W: 400, H: 350, xe: 64, xn: 336, top: 62, line: 13.5, gap: 6, lifeW: 112, boxW: 236 },
};

export default function Handshake({ read, engine, hand, net, moment, label }: {
  read: Message; engine: Message; hand: Message; net: Message; moment: string; label: string;
}) {
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H, xe, xn, top, line } = g;
  const phone = layout === "phone";
  const uid = useId().replace(/:/g, "");
  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";
  const lines = (m: Message) => (phone && m.short ? m.short : m.lines);
  const desc = `${label}, ${moment}. 1, the engine reads the network: ${read.lines.join(", ")}. 2, the engine's sub-step: ${engine.lines.join(", ")}. 3, it hands over the heat: ${hand.lines.join(", ")}. 4, the network steps: ${net.lines.join(", ")}. Then the next sub-step.`;

  // lay the four steps out one below the other
  let y = top + (phone ? 16 : 26);
  const out: ReactElement[] = [];
  const msg = (from: number, to: number, m: Message, n: number) => {
    const ls = lines(m), cx = (from + to) / 2, y0 = y;
    out.push(<g key={n} className="l24-msg">
      <text x={cx} y={y0 + line} textAnchor="middle" className="l24-mt"><tspan className="l24-step">{n}</tspan>{` ${m.title}`}</text>
      {ls.map((s, k) => <text key={k} x={cx} y={y0 + (k + 2) * line} textAnchor="middle" className="l24-ml">{s}</text>)}
      <line x1={from} x2={to + (to > from ? -8 : 8)} y1={y0 + (ls.length + 1) * line + 10} y2={y0 + (ls.length + 1) * line + 10} markerEnd={`url(#${uid}-h)`} className="l24-marrow" />
    </g>);
    y = y0 + (ls.length + 1) * line + 10 + g.gap + (phone ? 4 : 10);
  };
  const self = (x: number, m: Message, n: number, side: "e" | "n") => {
    const ls = lines(m), bw = g.boxW, bh = (ls.length + 1) * line + (phone ? 10 : 16);
    const bx = side === "e" ? Math.max(4, x - (phone ? 58 : 40)) : Math.min(W - bw - 4, x - bw + (phone ? 58 : 40));
    out.push(<g key={n} className={`l24-act ${side}`}>
      <rect x={bx} y={y} width={bw} height={bh} rx={8} />
      <text x={bx + 10} y={y + line + (phone ? 1 : 3)} className="l24-mt"><tspan className="l24-step">{n}</tspan>{` ${m.title}`}</text>
      {ls.map((s, k) => <text key={k} x={bx + 10} y={y + (k + 2) * line + (phone ? 1 : 3)} className="l24-ml">{s}</text>)}
    </g>);
    y += bh + g.gap + (phone ? 2 : 8);
  };
  msg(xn, xe, read, 1);
  self(xe, engine, 2, "e");
  msg(xe, xn, hand, 3);
  self(xn, net, 4, "n");

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l24-hs ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>One exchange between the engine and the thermal network</title>
        <desc id={`${uid}-d`}>{desc}</desc>
        <defs><marker id={`${uid}-h`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,0 L10,5 L0,10 z" className="l24-head" /></marker></defs>
        <text x={phone ? 6 : 24} y={phone ? 16 : 22} className="l24-k">{phone ? "One exchange per sub-step" : "One exchange, at every engine sub-step"}</text>
        {!phone && <text x={W - 16} y={22} textAnchor="end" className="l24-dim">{`${label} · ${moment}`}</text>}
        {phone && <text x={W - 6} y={16} textAnchor="end" className="l24-dim">{moment}</text>}

        {/* lifelines */}
        {[{ x: xe, t: "Engine", s: phone ? "power, battery" : "power, loads, battery, modes" }, { x: xn, t: "Network", s: phone ? "nine nodes" : "nine thermal nodes, TR-BDF2" }].map((l) => <g key={l.t} className="l24-life">
          <line x1={l.x} x2={l.x} y1={top} y2={H - (phone ? 22 : 30)} />
          <rect x={l.x - g.lifeW / 2} y={top - (phone ? 34 : 44)} width={g.lifeW} height={phone ? 34 : 44} rx={10} />
          <text x={l.x} y={top - (phone ? 20 : 25)} textAnchor="middle" className="l24-bt">{l.t}</text>
          <text x={l.x} y={top - (phone ? 7 : 9)} textAnchor="middle" className="l24-dim">{l.s}</text>
        </g>)}
        {out}
        <text x={W / 2} y={H - (phone ? 6 : 12)} textAnchor="middle" className="l24-dim">{phone ? "then the next sub-step (10 s or less)" : "then the next sub-step: 10 s or less, cut at eclipse edges and switching"}</text>
      </svg>
    </div>
  );
}
