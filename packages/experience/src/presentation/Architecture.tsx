"use client";
// The names over slide 38's picture. They are page text, so they stay crisp at any size; every drawn frame of the canvas
// places them (onFrame in Cinema.tsx) and points each one at its part or at its place on the ring of tools.
import { useEffect, useRef, type MutableRefObject } from "react";
import { Vector3, type Vector2 } from "three";
import { clockAt, ringPoint, STEPS, TOOLS_R } from "../../../three/src/cinema/scenes/cubetwin";
import type { Stage } from "../../../three/src/cinema/stage";
import { seg } from "../../../three/src/cinema/timeline";
import { ARCHITECTURE, STATUS_TEXT, type ArchNode, type Status } from "./architecture-data";

export type ArchitectureFrame = (t: number, stage: Stage, size: Vector2) => void;

const ALL = ARCHITECTURE.flatMap((l, layer) => l.nodes.map((n) => ({ n, layer, row: l.nodes.filter((x) => x.side === n.side).indexOf(n), rows: l.nodes.filter((x) => x.side === n.side).length, i: l.nodes.indexOf(n) })));
/** The statuses that the ring of tools uses. */
const LEGEND = (Object.keys(STATUS_TEXT) as Status[]).filter((s) => ARCHITECTURE[2].nodes.some((n) => n.status === s));
const hhmm = (s: number) => `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}`;

/** Full, half, outlined, dashed: the status can be read without colour. */
function Mark({ status }: { status: Status }) {
  return (
    <>
      <circle r="5.5" fill="#04080f" stroke="#cfe6fb" strokeWidth="1.5" strokeDasharray={status === "proposed" ? "2.4 2.4" : undefined} />
      {status === "implemented" && <circle r="5.5" fill="#cfe6fb" />}
      {status === "simulation" && <path d="M0-5.5a5.5 5.5 0 0 1 0 11z" fill="#cfe6fb" />}
      {status === "experimental" && <circle r="1.9" fill="#cfe6fb" />}
    </>
  );
}

export default function Architecture({ frame }: { frame: MutableRefObject<ArchitectureFrame | null> }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current!, q = <T extends Element>(s: string) => [...el.querySelectorAll<T & (HTMLElement | SVGElement)>(s)] as (T & HTMLElement)[];
    const heads = q("[data-head]"), names = q("[data-name]"), lines = q<SVGPathElement>("[data-line]"), ends = q<SVGGElement>("[data-end]"), read = q("[data-read]")[0]!, legend = q("[data-legend]")[0]!;
    const p = new Vector3();
    const put = (e: HTMLElement, a: number) => { e.style.opacity = a.toFixed(3); e.style.visibility = a < 0.004 ? "hidden" : "visible"; };
    frame.current = (t, stage, size) => {
      const W = size.x, H = size.y, tall = stage.tall > 0.5, u = tall ? Math.min(W / 430, H / 800) : Math.min(W / 1440, H / 810);
      const on = (layer: number, i = 0) => { const [a, b] = STEPS[layer]!; return seg(t, a + 0.09 * i, a + 0.09 * i + 0.8) * (1 - seg(t, b - 0.5, b)); };
      const px = (v: Vector3): [number, number] => { v.project(stage.camera); return [(v.x * 0.5 + 0.5) * W, (0.5 - v.y * 0.5) * H]; };
      heads.forEach((h, i) => put(h, on(i)));
      ALL.forEach(({ n, layer, row, rows, i }, k) => {
        const a = on(layer, i), e = names[k]!, line = lines[k]!, end = ends[k]!, dir = n.side === "left" ? -1 : 1, ring = typeof n.at === "number";
        put(e, a);
        if (a < 0.004) { line.style.opacity = end.style.opacity = "0"; return; }
        const [ax, ay] = px(ring ? ringPoint(stage, n.at as number, layer === 2 ? TOOLS_R : 0.262, p) : stage.craft.toWorld(n.at as ArchNode["at"] & readonly [number, number, number], p));
        let x: number, y: number;
        if (tall) { // two columns under the picture
          x = dir < 0 ? 30 * u : W / 2 + 12 * u; y = H - Math.max(132 * u, 128) - (178 - 31 * (row + (layer === 2 ? 0 : 1))) * u;
          e.style.transform = `translate(${(x + (layer === 2 ? 20 * u : 0)).toFixed(1)}px, ${y.toFixed(1)}px) translateY(-50%)`;
          line.style.opacity = "0"; end.style.opacity = layer === 2 ? String(a) : "0"; end.setAttribute("transform", `translate(${(x + 6 * u).toFixed(1)} ${y.toFixed(1)}) scale(${(0.9 * u).toFixed(3)})`);
          return;
        }
        if (layer === 2) { x = ax + dir * 24 * u; y = ay; line.style.opacity = "0"; end.setAttribute("transform", `translate(${ax.toFixed(1)} ${ay.toFixed(1)}) scale(${(1.15 * u).toFixed(3)})`); } else {
          x = W / 2 + dir * (layer === 1 ? 392 : 330) * u; y = H * 0.5 + (row - (rows - 1) / 2) * 108 * u + 8 * u;
          const sx = x - dir * 14 * u, bend = sx - dir * 46 * u;
          line.setAttribute("d", `M${sx.toFixed(1)} ${y.toFixed(1)}L${bend.toFixed(1)} ${y.toFixed(1)}L${ax.toFixed(1)} ${ay.toFixed(1)}`);
          line.style.opacity = (0.62 * a).toFixed(3); end.setAttribute("transform", `translate(${ax.toFixed(1)} ${ay.toFixed(1)}) scale(${u.toFixed(3)})`);
        }
        end.style.opacity = a.toFixed(3);
        e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(${dir < 0 ? "-100%" : "0"}, -50%)`;
      });
      const r = on(1, 3);
      put(read, r); put(legend, on(2, 9));
      if (r > 0.004) { const c = clockAt(stage.data.nominal, t), s = c.sample; [`${hhmm(c.orbit * c.periodS)} of ${hhmm(c.periodS)}`, s.shadow ? "Eclipse" : "Sunlight", `Solar ${s.pvW.toFixed(1)} W`, `Battery ${Math.round(s.soc * 100)}%`].forEach((x, i) => { read.children[i]!.textContent = x; }); }
    };
    return () => { frame.current = null; };
  }, [frame]);
  return (
    <div className="ps-arch" ref={root} aria-hidden="true">
      <svg>
        {ALL.map(({ n, layer }) => (
          <g key={`${layer}${n.label}`}>
            <path data-line="" fill="none" stroke="#a9cdec" strokeWidth="1.25" style={{ opacity: 0 }} />
            <g data-end="" style={{ opacity: 0 }}>{layer === 2 ? <Mark status={n.status} /> : <circle r="3.4" fill="#eaf5ff" stroke="#04080f" strokeWidth="1.2" />}</g>
          </g>
        ))}
      </svg>
      {ARCHITECTURE.map((l) => <div key={l.title} className="ps-arch-head" data-head=""><b>{l.title}</b><span>{l.note}</span></div>)}
      {ALL.map(({ n, layer }) => <span key={`${layer}${n.label}`} className="ps-arch-name" data-name="">{n.label}</span>)}
      <p className="ps-arch-foot" data-read=""><span /><span /><span /><span /></p>
      <p className="ps-arch-foot" data-legend="">{LEGEND.map((s) => <span key={s}><svg viewBox="-7 -7 14 14"><Mark status={s} /></svg>{STATUS_TEXT[s]}</span>)}</p>
    </div>
  );
}
