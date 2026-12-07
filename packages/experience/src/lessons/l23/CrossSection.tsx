"use client";
// The 3U body in cross-section (lesson 23): the four long faces as the sides of the square, the four
// rails at its corners (the frame node), the board stack in the middle (the inside node), the two
// ends as tiles. Every part is coloured by its node's temperature at the chosen moment of the orbit;
// the Sun and Earth sit where the engine's attitude puts them (projected on the cross-section), and
// arrows carry the heat each face radiates to space, conducts into the rails and exchanges with the
// inside, their widths proportional to watts. Three drawings (phone, wide band, tall column).
import { useId, type ReactElement } from "react";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";
import { temperatureColor, temperatureInk } from "@cubetwin/three";
import type { BodyNodeId, FaceFlux } from "../../../../core/src/thermal-3u";

const K = 273.15;
type Face = "+X" | "-X" | "+Y" | "-Y" | "+Z" | "-Z";
const LONG: readonly Face[] = ["+X", "-X", "+Y", "-Y"];
export interface SectionFlows { toSpace: Record<Face, number>; joint: Record<Face, number>; toInside: Record<Face, number>; stack: number }
const fmt = (k: number) => { const v = Math.round(k - K); return `${v < 0 ? "−" : ""}${Math.abs(v)} °C`; };
const W1 = (w: number) => `${w < 0 ? "−" : ""}${Math.abs(w).toFixed(1)}`;

interface G { W: number; H: number; cx: number; cy: number; s: number; b: number; r: number; tx: number; ty: number }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 640, H: 760, cx: 320, cy: 262, s: 108, b: 14, r: 18, tx: 40, ty: 500 },
  wide: { W: 860, H: 370, cx: 250, cy: 190, s: 92, b: 12, r: 16, tx: 480, ty: 40 },
  phone: { W: 400, H: 330, cx: 200, cy: 160, s: 74, b: 10, r: 13, tx: 0, ty: 0 },
};

export default function CrossSection({ T, faces, insideW, flows, sun, nadir, shadow, statistical, dayBelow, moment, label }: {
  T: Record<BodyNodeId, number>; faces: Record<Face, FaceFlux>; insideW: number; flows: SectionFlows;
  sun: readonly number[]; nadir: readonly number[]; shadow: boolean; statistical: boolean; dayBelow: boolean; moment: string; label: string;
}) {
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H, cx, cy, s, b, r } = g;
  const phone = layout === "phone";
  const uid = useId().replace(/:/g, "");
  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";

  // where each long face sits: outward normal on screen (body +Y is up)
  const N: Record<Face, [number, number]> = { "+X": [1, 0], "-X": [-1, 0], "+Y": [0, -1], "-Y": [0, 1], "+Z": [0, 0], "-Z": [0, 0] };
  const all = [...LONG.flatMap((f) => [flows.joint[f] / 2, flows.toInside[f]])].map(Math.abs);
  const big = Math.max(1e-9, ...all);
  const wOf = (w: number) => 1.4 + (phone ? 5 : 8) * Math.min(1, Math.abs(w) / big);
  const inC = (k: number) => temperatureColor(k - K);

  // Sun and Earth, projected on the cross-section (screen y down)
  const sp = [sun[0]!, -sun[1]!], sm = Math.hypot(sp[0]!, sp[1]!);
  const np = [nadir[0]!, -nadir[1]!], nm = Math.hypot(np[0]!, np[1]!);
  const ed = nm > 0.2 ? [np[0]! / nm, np[1]! / nm] : [0, 1];
  const RE = 900, gap = phone ? 44 : 58;
  const ex = cx + ed[0]! * (s + gap + RE), ey = cy + ed[1]! * (s + gap + RE);
  const showSun = !shadow && !statistical && sm > 0.15;
  const sd = showSun ? [sp[0]! / sm, sp[1]! / sm] : [0, 0];
  const perp = [-sd[1]!, sd[0]!];

  const xMax = layout === "wide" ? g.tx - 40 : W - 44;
  const clampX = (x: number) => Math.min(xMax, Math.max(44, x)), clampY = (y: number) => Math.min(H - (phone ? 26 : 10), Math.max(16, y));
  const hot = LONG.concat(["+Z", "-Z"]).reduce((a, f) => (T[f] > T[a] ? f : a), "+X" as Face);
  const cold = LONG.concat(["+Z", "-Z"]).reduce((a, f) => (T[f] < T[a] ? f : a), "+X" as Face);
  const desc = `${label}, ${moment}. ${shadow ? "In eclipse." : statistical ? "Tumbling: every face averages a quarter of the sunlight." : "Sunlit."} ` +
    `${LONG.concat(["+Z", "-Z"]).map((f) => `${f} ${fmt(T[f])}`).join(", ")}; rails ${fmt(T.frame)}; inside ${fmt(T.inside)}. Hottest ${hot}, coldest ${cold}.`;

  const bar = (f: Face) => {
    const [nx, ny] = N[f];
    const x = nx > 0 ? cx + s - b : nx < 0 ? cx - s : cx - s + r;
    const y = ny > 0 ? cy + s - b : ny < 0 ? cy - s : cy - s + r;
    const w = nx !== 0 ? b : 2 * s - 2 * r, h = nx !== 0 ? 2 * s - 2 * r : b;
    return <rect key={f} x={x} y={y} width={w} height={h} rx={2} fill={inC(T[f])} className="l23-face" />;
  };
  // arrow from (x1, y1) to (x2, y2) with a head, width w
  const arrow = (key: string, x1: number, y1: number, x2: number, y2: number, w: number, cls: string) => {
    const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, hl = Math.min(L * 0.5, 5 + w * 0.9), hw = w / 2 + 3.5;
    const bx = x2 - ux * hl, by = y2 - uy * hl;
    return <g key={key} className={cls}>
      <line x1={x1} y1={y1} x2={bx} y2={by} strokeWidth={w} />
      <path d={`M${x2},${y2}L${bx - uy * hw},${by + ux * hw}L${bx + uy * hw},${by - ux * hw}Z`} />
    </g>;
  };

  const faceLabel = (f: Face) => {
    const [nx, ny] = N[f];
    const lx = nx > 0 ? cx + s + 10 : nx < 0 ? cx - s - 10 : cx;
    const y = ny === 0 ? cy + 4 : ny > 0 ? cy + s + (phone ? 18 : 22) : cy - s - (phone ? 9 : 11);
    const anchor = nx > 0 ? "start" : nx < 0 ? "end" : "middle";
    return <text key={`l${f}`} x={lx} y={y} textAnchor={anchor} className="l23-fl"><tspan className="l23-fid">{f.replace("-", "−")}</tspan><tspan dx={5} fill={temperatureInk(T[f] - K)}>{fmt(T[f])}</tspan></text>;
  };

  // heat arrows for the four long faces
  const arrows = LONG.flatMap((f) => {
    const [nx, ny] = N[f], out: ReactElement[] = [];
    const ix = cx + nx * (s - b), iy = cy + ny * (s - b), inner = s * 0.5;
    const tI = flows.toInside[f];
    if (Math.abs(tI) > 0.05) {
      const a = [ix - nx * 4, iy - ny * 4], z = [cx + nx * (inner + 4), cy + ny * (inner + 4)];
      out.push(tI > 0 ? arrow(`i${f}`, a[0]!, a[1]!, z[0]!, z[1]!, wOf(tI), "l23-ar inside") : arrow(`i${f}`, z[0]!, z[1]!, a[0]!, a[1]!, wOf(tI), "l23-ar inside"));
    }
    const j = flows.joint[f];
    if (Math.abs(j) > 0.05) {
      // half to each rail at the ends of the face, along the face, just inside it
      const tx = ny !== 0 ? 1 : 0, ty = nx !== 0 ? 1 : 0, along = s - r - 2, from = s * 0.42;
      const px = cx + nx * (s - b / 2), py = cy + ny * (s - b / 2);
      for (const sg of [1, -1]) {
        const p1 = [px + tx * sg * from, py + ty * sg * from], p2 = [px + tx * sg * along, py + ty * sg * along];
        out.push(j > 0 ? arrow(`j${f}${sg}`, p1[0]!, p1[1]!, p2[0]!, p2[1]!, wOf(j / 2), "l23-ar joint") : arrow(`j${f}${sg}`, p2[0]!, p2[1]!, p1[0]!, p1[1]!, wOf(j / 2), "l23-ar joint"));
      }
    }
    return out;
  });

  const rows: [string, BodyNodeId, number | null, number | null][] = [
    ...(["+X", "-X", "+Y", "-Y", "+Z", "-Z"] as Face[]).map((f) => [f.replace("-", "−"), f, faces[f].solarW + faces[f].albedoW + faces[f].infraredW - faces[f].electricalW, flows.toSpace[f]] as [string, BodyNodeId, number, number]),
    ["rails", "frame", null, null],
    ["inside", "inside", insideW, null],
  ];

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l23-xs ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>The 3U body in cross-section, every node at its temperature</title>
        <desc id={`${uid}-d`}>{desc}</desc>
        <defs><clipPath id={`${uid}-c`}><rect x={0} y={0} width={layout === "wide" ? g.tx - 24 : W} height={layout === "tall" ? g.ty - 66 : phone ? H - 26 : H} rx={14} /></clipPath></defs>

        <g clipPath={`url(#${uid}-c)`}>
          <circle cx={ex} cy={ey} r={RE} className={`l23-earth${dayBelow ? " day" : ""}`} />
          {showSun && [-0.85, -0.42, 0.42, 0.85].map((k) => {
            const ox = cx + perp[0]! * k * s, oy = cy + perp[1]! * k * s;
            const far = s + (phone ? 70 : 110), near = s + 12;
            return arrow(`sun${k}`, ox + sd[0]! * far, oy + sd[1]! * far, ox + sd[0]! * near, oy + sd[1]! * near, 2.2, "l23-ar sun");
          })}
        </g>
        {showSun && (() => {
          // above the tail of the highest ray, clear of the face labels
          const far = s + (phone ? 70 : 110);
          const tails = [-0.85, 0.85].map((k) => [cx + perp[0]! * k * s + sd[0]! * far, cy + perp[1]! * k * s + sd[1]! * far] as const);
          const top = tails[0]![1] <= tails[1]![1] ? tails[0]! : tails[1]!;
          return <text x={clampX(top[0])} y={clampY(top[1] - 10)} textAnchor="middle" className="l23-tag sun">Sun</text>;
        })()}
        <text x={clampX(cx + ed[0]! * (s + gap + 16) + (Math.abs(ed[0]!) < 0.5 ? (phone ? 70 : 110) : 0))} y={clampY(cy + ed[1]! * (s + gap + 16) + 4)} textAnchor="middle" className="l23-tag earth">{nm > 0.2 ? (dayBelow ? "Earth · day side" : "Earth · night side") : "Earth: off the end"}</text>

        {/* the inside, the rails, the faces */}
        <rect x={cx - s * 0.5} y={cy - s * 0.5} width={s} height={s} rx={10} fill={inC(T.inside)} className="l23-inside" />
        <text x={cx} y={cy - 4} textAnchor="middle" className="l23-in-l">inside</text>
        <text x={cx} y={cy + 14} textAnchor="middle" className="l23-in-v">{fmt(T.inside)}</text>
        {LONG.map(bar)}
        {[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => <rect key={`${sx}${sy}`} x={cx + sx! * s - (sx! > 0 ? r : 0)} y={cy + sy! * s - (sy! > 0 ? r : 0)} width={r} height={r} rx={2} fill={inC(T.frame)} className="l23-rail" />)}
        {arrows}
        {LONG.map(faceLabel)}

        {/* the ends, along the long axis */}
        {(() => {
          const x0 = phone ? 12 : layout === "wide" ? 18 : 40, y0 = phone ? 14 : 24, t = phone ? 18 : 22;
          return <g>
            {(["+Z", "-Z"] as Face[]).map((f, k) => <g key={f}>
              <rect x={x0} y={y0 + k * (t + 8)} width={t} height={t} rx={3} fill={inC(T[f])} className="l23-face" />
              <text x={x0 + t + 8} y={y0 + k * (t + 8) + t / 2 + 4} className="l23-fl"><tspan className="l23-fid">{f.replace("-", "−")}</tspan><tspan dx={5} fill={temperatureInk(T[f] - K)}>{fmt(T[f])}</tspan>{layout === "tall" && <tspan dx={6} className="l23-dim">{f === "+Z" ? "antenna end" : "payload end"}</tspan>}</text>
            </g>)}
            <text x={x0} y={y0 + 2 * (t + 8) + 8} className="l23-dim">{phone ? "rails" : "rails (corners)"} <tspan fill={temperatureInk(T.frame - K)}>{fmt(T.frame)}</tspan></text>
          </g>;
        })()}
        <text x={phone ? W - 10 : layout === "wide" ? g.tx - 30 : W - 40} y={phone ? 22 : 30} textAnchor="end" className="l23-k">{moment}</text>
        {(shadow || statistical) && <text x={phone ? W - 10 : layout === "wide" ? g.tx - 30 : W - 40} y={phone ? 40 : 50} textAnchor="end" className="l23-dim">{shadow ? "eclipse: no sunlight" : "tumbling: ¼ of the sunlight per face"}</text>}

        {/* legend */}
        {!phone && <g transform={`translate(${layout === "wide" ? g.tx : 40} ${layout === "wide" ? H - 14 : g.ty - 40})`} className="l23-leg">
          <g className="l23-ar joint"><line x1={0} x2={18} y1={-4} y2={-4} strokeWidth={4} /></g><text x={24} y={0} className="l23-dim">conducted into the rails</text>
          <g className="l23-ar inside"><line x1={182} x2={200} y1={-4} y2={-4} strokeWidth={4} /></g><text x={206} y={0} className="l23-dim">radiated to / from the inside</text>
        </g>}

        {/* the numbers (wide: beside; tall: below) */}
        {!phone && <g transform={`translate(${g.tx} ${g.ty})`}>
          <text x={0} y={0} className="l23-k">This moment</text>
          {(["node", "°C", "heat in, W", "to space, W"] as const).map((h, i) => <text key={h} x={[0, 150, 250, 360][i]} y={24} className="l23-th" textAnchor={i ? "end" : "start"}>{h}</text>)}
          {rows.map(([name, id, qin, out], i) => <g key={id} transform={`translate(0 ${46 + i * 23})`}>
            <rect x={0} y={-10} width={10} height={10} rx={2} fill={inC(T[id])} />
            <text x={16} y={0} className="l23-td">{name}</text>
            <text x={150} y={0} textAnchor="end" className="l23-td num" fill={temperatureInk(T[id] - K)}>{fmt(T[id]).replace(" °C", "")}</text>
            <text x={250} y={0} textAnchor="end" className="l23-td num">{qin === null ? "—" : W1(qin)}</text>
            <text x={360} y={0} textAnchor="end" className="l23-td num">{out === null ? "—" : W1(out)}</text>
          </g>)}
          <text x={0} y={46 + rows.length * 23 + 2} className="l23-dim">{`rails → inside ${W1(flows.stack)} W`}</text>
          <text x={0} y={46 + rows.length * 23 + 20} className="l23-dim">heat in = sunlight + albedo + Earth IR − the cells&apos; output</text>
        </g>}
        {phone && <text x={W / 2} y={H - 10} textAnchor="middle" className="l23-dim">{`hottest ${hot.replace("-", "−")} ${fmt(T[hot])} · coldest ${cold.replace("-", "−")} ${fmt(T[cold])}`}</text>}
      </svg>
    </div>
  );
}
