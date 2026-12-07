"use client";
// The α–ε design map (lesson 22). Every point is a surface finish (solar absorptance α against
// infrared emittance ε); every line is an isotherm of the chosen body: all finishes on it run at that
// temperature. From the radiative balance the isotherms are straight lines; without Earth and
// internal power they are rays from the origin, because then only α/ε matters. The shaded band is an
// illustrative electronics range. Three drawings (phone, wide band, tall column) are chosen from the
// measured box, never one drawing scaled down.
import { useId, useMemo } from "react";
import { balance, isothermAlpha, type Balance, type Finish } from "../../../../core/src/thermal-optics";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";
import { temperatureInk } from "@cubetwin/three";

const K = 273.15;
export const BAND_C: readonly [number, number] = [-20, 50];
const SHORT: Record<string, string> = {
  "solar-cell": "Solar cells", "black-paint": "Black paint", "white-paint": "White paint", "black-anodise": "Black anodise", "clear-anodise": "Clear anodise",
  "polished-al": "Polished Al", gold: "Gold", osr: "OSR mirror", kapton: "Kapton",
};
/** Label side for each finish dot (anchor, dx, dy in px): chosen once so the clusters never collide. */
const LABEL: Record<string, [("start" | "end" | "middle"), number, number]> = {
  "black-paint": ["end", -10, -3], "solar-cell": ["end", -10, 13], "black-anodise": ["end", -10, 4], "clear-anodise": ["end", -10, 4], kapton: ["end", -10, 4],
  "white-paint": ["middle", 0, -11], osr: ["end", -10, 4], "polished-al": ["start", 10, 4], gold: ["start", 10, 4],
};

type Geom = Omit<Balance, "alpha" | "epsilon">;
interface G { W: number; H: number; X0: number; Y0: number; P: number; side: number }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 640, H: 606, X0: 70, Y0: 86, P: 440, side: 0 },
  wide: { W: 860, H: 320, X0: 56, Y0: 30, P: 250, side: 380 },
  phone: { W: 400, H: 290, X0: 34, Y0: 22, P: 208, side: 274 },
};
/** Isotherm label font size (viewBox units) per drawing, for the collision boxes; matches learn.css. */
const LABEL_FS = { tall: 10.5, zoom: 12, wide: 12, phone: 11.5 };
/** Signed °C with a true minus. */
const fmt = (c: number) => (c < 0 ? `\u2212${-c}` : `${c}`);

/** The segment of α = mε − b inside the unit square, or null. */
function clip(m: number, b: number): [number, number, number, number] | null {
  const pts: [number, number][] = [];
  const add = (e: number, a: number) => { if (e >= -1e-9 && e <= 1 + 1e-9 && a >= -1e-9 && a <= 1 + 1e-9) pts.push([Math.min(1, Math.max(0, e)), Math.min(1, Math.max(0, a))]); };
  add(0, -b); add(1, m - b);
  if (m !== 0) { add(b / m, 0); add((1 + b) / m, 1); }
  if (pts.length < 2) return null;
  pts.sort((p, q) => p[0] - q[0]);
  const [p, q] = [pts[0]!, pts.at(-1)!];
  return Math.hypot(q[0] - p[0], q[1] - p[1]) < 1e-6 ? null : [p[0], p[1], q[0], q[1]];
}

export default function AlphaEpsChart({ finishes, selected, geom, attitudeLabel }: {
  finishes: readonly Finish[]; selected: string; geom: Geom; attitudeLabel: string;
}) {
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H, X0, Y0, P } = g;
  const phone = layout === "phone", wide = layout === "wide";
  const uid = useId().replace(/:/g, "");
  const X = (e: number) => X0 + e * P, Y = (a: number) => Y0 + (1 - a) * P;
  const S = geom.solarWm2 ?? 1361;
  const lineOf = (tK: number) => {
    const b = (geom.internalW ?? 0) / (S * geom.sunAreaM2);
    const m = isothermAlpha(1, tK, geom) + b; // slope
    return { m, b };
  };
  const sel = finishes.find((f) => f.id === selected)!;
  const selT = balance({ ...geom, alpha: sel.alpha, epsilon: sel.epsilon }).tK;

  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";
  const fs = LABEL_FS[zoom ? "zoom" : layout];
  const isoText = (c: number) => (phone ? fmt(c) : `${fmt(c)} °C`);

  // isotherms: candidates every 25 °C, labelled where they leave the square (top edge, then right
  // edge). A label is kept only if its box clears every label already kept and the side panel;
  // multiples of 100 first, then of 50, then the rest.
  const iso = useMemo(() => {
    type Box = [number, number, number, number];
    const hit = (a: Box, b: Box) => a[0] < b[2] + 6 && b[0] < a[2] + 6 && a[1] < b[3] + 3 && b[1] < a[3] + 3;
    const cand: { c: number; seg: [number, number, number, number]; top: boolean; box: Box; pri: number }[] = [];
    for (let c = -175; c <= 400; c += 25) {
      const { m, b } = lineOf(c + K);
      const seg = clip(m, b);
      if (!seg) continue;
      const [, , e2, a2] = seg;
      const top = a2 >= 1 - 1e-9;
      const w = isoText(c).length * 0.62 * fs;
      const box: Box = top ? [X(e2) - w / 2, Y(1) - 6 - fs, X(e2) + w / 2, Y(1) - 4] : [X(1) + 5, Y(a2) + 4 - fs, X(1) + 5 + w, Y(a2) + 6];
      if (box[0] < 0 || box[2] > W) continue;
      cand.push({ c, seg, top, box, pri: c % 100 === 0 ? 0 : c % 50 === 0 ? 1 : 2 });
    }
    // the side panel's text block (wide and phone) is an obstacle for right-edge labels
    const kept: typeof cand = [];
    const walls: Box[] = layout === "tall" ? [] : [[g.side - 3, 0, W, phone ? 128 : 150]];
    const inWall = (a: Box, b: Box) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    for (const pri of [0, 1, 2]) for (const x of cand.filter((y) => y.pri === pri)) {
      if (walls.some((b) => inWall(x.box, b))) continue;
      if (kept.every((k) => !hit(k.box, x.box))) kept.push(x);
    }
    return kept.sort((p, q) => p.c - q.c);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geom.sunAreaM2, geom.radiatingAreaM2, geom.internalW, geom.earthIrWm2, geom.earthViewFactor, S, P, X0, Y0, W, fs, layout]);

  // the illustrative band between two isotherms, sampled and clamped to the square
  const band = useMemo(() => {
    const lo = lineOf(BAND_C[0] + K), hi = lineOf(BAND_C[1] + K);
    const up: string[] = [], dn: string[] = [];
    for (let i = 0; i <= 60; i++) {
      const e = i / 60;
      up.push(`${X(e).toFixed(1)},${Y(Math.min(1, Math.max(0, hi.m * e - hi.b))).toFixed(1)}`);
      dn.push(`${X(e).toFixed(1)},${Y(Math.min(1, Math.max(0, lo.m * e - lo.b))).toFixed(1)}`);
    }
    return `M${up.join("L")}L${dn.reverse().join("L")}Z`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geom.sunAreaM2, geom.radiatingAreaM2, geom.internalW, geom.earthIrWm2, geom.earthViewFactor, S, X0, Y0, P]);

  const selLine = (() => { const { m, b } = lineOf(selT); return clip(m, b); })();
  const tC = (k: number) => `${fmt(Math.round(k - K))} °C`;
  const ratio = sel.alpha / sel.epsilon;

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l22-ae ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>Solar absorptance against infrared emittance, with isotherms</title>
        <desc id={`${uid}-d`}>{`${sel.label}: α ${sel.alpha}, ε ${sel.epsilon}, α/ε ${ratio.toFixed(2)}, equilibrium ${tC(selT)} for ${attitudeLabel}. Isotherms shown: ${iso.map((x) => `${x.c} °C`).join(", ")}. Shaded: ${BAND_C[0]} to ${BAND_C[1]} °C.`}</desc>

        {layout === "tall" && <>
          <text x={X0} y={26} className="l22-k">Solar absorptance <tspan className="ct-nc">α</tspan> against infrared emittance <tspan className="ct-nc">ε</tspan> · {attitudeLabel}</text>
          <text x={X0} y={52} className="l22-head" fill={temperatureInk(selT - K)}>{sel.label}: {tC(selT)}</text>
        </>}

        <path d={band} className="l22-band" />
        {/* frame and grid */}
        {[0, 0.25, 0.5, 0.75, 1].map((v) => <g key={v}>
          <line x1={X(v)} x2={X(v)} y1={Y(0)} y2={Y(1)} className="l22-grid" />
          <line x1={X(0)} x2={X(1)} y1={Y(v)} y2={Y(v)} className="l22-grid" />
          {(!phone || v === 0 || v === 0.5 || v === 1) && <>
            <text x={X(v)} y={Y(0) + (phone ? 13 : 17)} textAnchor="middle" className="l22-tk">{v}</text>
            <text x={X(0) - 6} y={Y(v) + 4} textAnchor="end" className="l22-tk">{v}</text>
          </>}
        </g>)}
        <rect x={X(0)} y={Y(1)} width={P} height={P} className="l22-frame" />
        <text x={X(0.5)} y={Y(0) + (phone ? 26 : 36)} textAnchor="middle" className="l22-ax">infrared emittance ε</text>
        <text transform={`translate(${X(0) - (phone ? 24 : 40)} ${Y(0.5)}) rotate(-90)`} textAnchor="middle" className="l22-ax">solar absorptance α</text>

        {/* isotherms */}
        {iso.map((x) => {
          const [e1, a1, e2, a2] = x.seg;
          return <g key={x.c}>
            <line x1={X(e1)} y1={Y(a1)} x2={X(e2)} y2={Y(a2)} className="l22-iso" stroke={temperatureInk(x.c, 0.12)} />
            <text x={x.top ? X(e2) : X(1) + 5} y={x.top ? Y(1) - 6 : Y(a2) + 4} textAnchor={x.top ? "middle" : "start"} className="l22-isol" fill={temperatureInk(x.c)}>{isoText(x.c)}</text>
          </g>;
        })}
        {/* the selected finish: its own isotherm and the range of its class */}
        {selLine && <line x1={X(selLine[0])} y1={Y(selLine[1])} x2={X(selLine[2])} y2={Y(selLine[3])} className="l22-iso sel" />}
        <rect x={X(sel.epsilonRange[0])} y={Y(sel.alphaRange[1])} width={X(sel.epsilonRange[1]) - X(sel.epsilonRange[0])} height={Y(sel.alphaRange[0]) - Y(sel.alphaRange[1])} className="l22-range" />

        {/* finishes */}
        {finishes.map((f) => {
          const on = f.id === selected;
          const [anchor, dx, dy] = LABEL[f.id] ?? ["start", 10, 4];
          return <g key={f.id} className={`l22-dot${on ? " on" : ""}`}>
            <circle cx={X(f.epsilon)} cy={Y(f.alpha)} r={on ? (phone ? 6 : 8) : phone ? 3.5 : 5} fill={temperatureInk(balance({ ...geom, alpha: f.alpha, epsilon: f.epsilon }).tK - K, 0.12)} />
            {(!phone || on) && <text x={X(f.epsilon) + dx} y={Y(f.alpha) + dy} textAnchor={anchor} className="l22-dl">{SHORT[f.id] ?? f.label}</text>}
          </g>;
        })}

        {/* side panel (wide and phone): the selected finish */}
        {layout !== "tall" && (() => {
          const x = g.side, y0 = phone ? 40 : 54, dy = phone ? 21 : 28;
          return <g>
            <text x={x} y={y0 - (phone ? 18 : 24)} className="l22-k">{phone ? "this finish" : `This finish · ${attitudeLabel}`}</text>
            <text x={x} y={y0 + 4} className="l22-head" fill={temperatureInk(selT - K)}>{tC(selT)}</text>
            <text x={x} y={y0 + dy} className="l22-v">{phone ? SHORT[sel.id] : sel.label}</text>
            <text x={x} y={y0 + 2 * dy} className="l22-v">α {sel.alpha.toFixed(2)} · ε {sel.epsilon.toFixed(2)}</text>
            <text x={x} y={y0 + 3 * dy} className="l22-v">α/ε {ratio.toFixed(2)}</text>
            {wide && <>
              <text x={x} y={y0 + 4.4 * dy} className="l22-k">Band</text>
              <rect x={x} y={y0 + 4.4 * dy + 10} width={18} height={10} className="l22-band" />
              <text x={x + 26} y={y0 + 4.4 * dy + 19} className="l22-v small">{fmt(BAND_C[0])} to {BAND_C[1]} °C, illustrative</text>
              <text x={x} y={y0 + 6.2 * dy} className="l22-v small">Boxes: the range of the class.</text>
              <text x={x} y={y0 + 6.9 * dy} className="l22-v small">Lines: isotherms; every finish</text>
              <text x={x} y={y0 + 7.6 * dy} className="l22-v small">on one runs at that temperature.</text>
            </>}
            {phone && <text x={x} y={y0 + 4 * dy} className="l22-v small">band {fmt(BAND_C[0])}…{BAND_C[1]} °C</text>}
          </g>;
        })()}
        {layout === "tall" && <g transform={`translate(${X0} ${Y0 + P + 62})`}>
          <rect y={-10} width={18} height={10} className="l22-band" />
          <text x={26} y={0} className="l22-v small">{fmt(BAND_C[0])} to {BAND_C[1]} °C (illustrative electronics range)</text>
          <rect x={P - 150} y={-10} width={18} height={10} className="l22-range" />
          <text x={P - 124} y={0} className="l22-v small">range of the class</text>
        </g>}
      </svg>
    </div>
  );
}
