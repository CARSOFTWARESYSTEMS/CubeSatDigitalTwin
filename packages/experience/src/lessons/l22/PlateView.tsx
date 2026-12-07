"use client";
// A panel in sunlight (lesson 22): a cross-section of a plate, sunlit on its front, both faces
// radiating to deep space, joined by conduction through the thickness. Heat paths are bands whose
// widths are proportional to their watts (steady state, from the network's Newton solution). Below:
// the two face temperatures through orbits with eclipse (TR-BDF2 run of the same network).
import { useId } from "react";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";
import { temperatureInk } from "@cubetwin/three";

const K = 273.15;
export interface PlateFlows { absorbedW: number; frontW: number; conductedW: number; backW: number; frontK: number; backK: number }
export interface PlateTrace { t: number; front: number; back: number }

interface G { W: number; H: number; cx: number; top: number; bot: number; slab: number; wMax: number; CX: number; CY: number; CW: number; CH: number; maxSteps: number }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 660, H: 580, cx: 330, top: 70, bot: 290, slab: 26, wMax: 54, CX: 64, CY: 384, CW: 560, CH: 140, maxSteps: 4 },
  wide: { W: 860, H: 320, cx: 210, top: 44, bot: 240, slab: 22, wMax: 46, CX: 470, CY: 60, CW: 360, CH: 190, maxSteps: 5 },
  phone: { W: 400, H: 306, cx: 200, top: 26, bot: 146, slab: 16, wMax: 28, CX: 38, CY: 206, CW: 348, CH: 64, maxSteps: 2 },
};

/** °C with a true minus sign. */
const sgn = (v: string) => (Number(v) === 0 ? v.replace(/^-/, "") : v.replace(/^-/, "−"));

/** Round tick values covering [min, max] in at most `maxSteps` intervals. */
function niceTicks(min: number, max: number, maxSteps: number): number[] {
  for (const step of [5, 10, 20, 25, 50, 100, 200, 250, 500]) {
    const lo = Math.floor(min / step) * step, hi = Math.max(Math.ceil(max / step) * step, lo + step);
    if ((hi - lo) / step <= maxSteps) return Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  }
  return [Math.floor(min), Math.ceil(max)];
}

export default function PlateView({ flows, trace, periodS, sunlitS, incidenceDeg, label, thicknessLabel }: {
  flows: PlateFlows; trace: PlateTrace[]; periodS: number; sunlitS: number; incidenceDeg: number; label: string; thicknessLabel: string;
}) {
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H, cx, top, bot, slab, wMax } = g;
  const phone = layout === "phone";
  const uid = useId().replace(/:/g, "");
  const big = Math.max(flows.absorbedW, 1e-9);
  const w = (v: number) => Math.max(v > 1e-6 ? 1.5 : 0, (v / big) * wMax);
  const tC = (k: number) => `${sgn((k - K).toFixed(phone ? 0 : 1))} °C`;
  const xl = cx - slab / 2, xr = cx + slab / 2, mid = (top + bot) / 2;
  const span = phone ? 120 : 190;

  // sunlight: a band arriving at the incidence angle onto the front face, kept inside the drawing
  const th = (incidenceDeg * Math.PI) / 180;
  const sunW = w(flows.absorbedW);
  const sunY = mid - (phone ? 26 : 30);
  // the band's upper edge stays below the plate's top (and so clear of the caption)
  const sunLen = Math.min(phone ? 90 : 150, (sunY - (top - 6) - (sunW / 2) * Math.cos(th)) / Math.max(Math.sin(th), 1e-3));
  const sx = xl - Math.cos(th) * sunLen, sy = sunY - Math.sin(th) * sunLen;
  // its label: above a shallow band, left of a steep one (never over the band or the title)
  const steep = incidenceDeg > 30;
  const sunLabel = steep
    ? { x: sx - sunW / 2 - 6, y: sy + 4, anchor: "end" as const }
    : { x: sx, y: Math.max(phone ? 13 : 48, sy - sunW / (2 * Math.cos(th)) - 7), anchor: "start" as const };

  // the temperature trace
  const { CX, CY, CW, CH } = g;
  const tEnd = trace.at(-1)?.t ?? 1;
  const all = trace.flatMap((p) => [p.front - K, p.back - K]);
  const ticks = niceTicks(Math.min(...all), Math.max(...all), g.maxSteps);
  const lo = ticks[0]!, hi = ticks.at(-1)!;
  const TX = (t: number) => CX + (t / tEnd) * CW, TY = (k: number) => CY + CH - ((k - K - lo) / (hi - lo || 1)) * CH;
  const path = (key: "front" | "back") => trace.map((p, i) => `${i ? "L" : "M"}${TX(p.t).toFixed(1)},${TY(p[key]).toFixed(1)}`).join("");
  const eclipses: [number, number][] = [];
  for (let t0 = 0; t0 < tEnd; t0 += periodS) eclipses.push([t0 + sunlitS, Math.min(tEnd, t0 + periodS)]);
  const same = trace.every((p) => Math.abs(p.front - p.back) < 0.05);
  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";
  const legY = CY + CH + (phone ? 17 : 22);

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l22-pl ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>A panel in sunlight: heat paths and face temperatures</title>
        <desc id={`${uid}-d`}>{`${label}. Absorbed ${flows.absorbedW.toFixed(2)} W; the front radiates ${flows.frontW.toFixed(2)} W, ${flows.conductedW.toFixed(2)} W crosses the plate and the back radiates ${flows.backW.toFixed(2)} W. Front ${tC(flows.frontK)}, back ${tC(flows.backK)} in steady sunlight. Through two orbits the front swings between ${tC(Math.min(...trace.map((p) => p.front)))} and ${tC(Math.max(...trace.map((p) => p.front)))}.`}</desc>

        {!phone && <text x={layout === "wide" ? 20 : 40} y={layout === "wide" ? 22 : 28} className="l22-cap">{label}</text>}

        {/* sunlight in */}
        {flows.absorbedW > 1e-6 && <>
          <line x1={sx} y1={sy} x2={xl} y2={sunY} className="l22-ray" strokeWidth={sunW} />
          <text x={sunLabel.x} y={sunLabel.y} textAnchor={sunLabel.anchor} className="l22-fl sun">{phone ? `${flows.absorbedW.toFixed(1)} W` : `absorbed ${flows.absorbedW.toFixed(2)} W`}</text>
        </>}
        {/* front emission, out to the left */}
        <line x1={xl} y1={mid + 30} x2={xl - span} y2={mid + 30 + (phone ? 20 : 40)} className="l22-rad" strokeWidth={w(flows.frontW)} />
        <text x={xl - span} y={mid + 30 + (phone ? 20 : 40) + (phone ? 16 : 22)} className="l22-fl">{phone ? `${flows.frontW.toFixed(1)} W` : `front radiates ${flows.frontW.toFixed(2)} W`}</text>
        {/* conduction across */}
        <line x1={xl + 2} y1={mid} x2={xr - 2} y2={mid} className="l22-cond" strokeWidth={Math.min(w(flows.conductedW), bot - top - 20)} />
        {/* back emission, out to the right */}
        <line x1={xr} y1={mid} x2={xr + span} y2={mid} className="l22-rad" strokeWidth={w(flows.backW)} />
        <text x={xr + span} y={mid - w(flows.backW) / 2 - 8} textAnchor="end" className="l22-fl">{phone ? `${flows.backW.toFixed(1)} W` : `back radiates ${flows.backW.toFixed(2)} W`}</text>

        {/* the plate, faces coloured by temperature; temperatures under each face */}
        <rect x={xl} y={top} width={slab} height={bot - top} rx={3} className="l22-slab" />
        <rect x={xl - 3} y={top} width={6} height={bot - top} rx={2} fill={temperatureInk(flows.frontK - K, 0.12)} />
        <rect x={xr - 3} y={top} width={6} height={bot - top} rx={2} fill={temperatureInk(flows.backK - K, 0.12)} />
        <text x={xl - 6} y={bot + (phone ? 15 : 22)} textAnchor="end" className="l22-tl" fill={temperatureInk(flows.frontK - K)}>{phone ? tC(flows.frontK) : `front ${tC(flows.frontK)}`}</text>
        <text x={xr + 6} y={bot + (phone ? 15 : 22)} className="l22-tl" fill={temperatureInk(flows.backK - K)}>{phone ? tC(flows.backK) : `back ${tC(flows.backK)}`}</text>
        <text x={cx} y={bot + (phone ? 33 : 46)} textAnchor="middle" className="l22-fl">{phone ? `${flows.conductedW.toFixed(1)} W across` : `${flows.conductedW.toFixed(2)} W conducted across · ${thicknessLabel} (not to scale)`}</text>

        {/* two orbits */}
        <g>
          <text x={CX} y={CY - (phone ? 7 : 10)} className="l22-k">{phone ? "°C · two orbits" : layout === "wide" ? "Face temperatures, °C · two orbits" : "Face temperatures, °C · two orbits from sunrise"}</text>
          {eclipses.map(([a, b]) => <rect key={a} x={TX(a)} y={CY} width={Math.max(0, TX(b) - TX(a))} height={CH} className="l22-ecl" />)}
          {ticks.map((v) => <g key={v}><line x1={CX} x2={CX + CW} y1={TY(v + K)} y2={TY(v + K)} className={v === 0 ? "l22-grid zero" : "l22-grid"} /><text x={CX - 6} y={TY(v + K) + 4} textAnchor="end" className="l22-tk">{sgn(String(v))}</text></g>)}
          <path d={path("front")} className="l22-trace front" />
          <path d={path("back")} className="l22-trace back" />
          <g transform={`translate(${CX} ${legY})`} className="l22-leg">
            <line x1={0} x2={16} y1={-4} y2={-4} className="l22-trace front" /><text x={22} y={0} className="l22-tk">front</text>
            <line x1={phone ? 66 : 76} x2={phone ? 82 : 92} y1={-4} y2={-4} className="l22-trace back" /><text x={phone ? 88 : 98} y={0} className="l22-tk">{same ? "back (= front)" : "back"}</text>
            <rect x={phone ? 202 : 222} y={-10} width={14} height={10} className="l22-ecl key" /><text x={phone ? 222 : 242} y={0} className="l22-tk">eclipse</text>
          </g>
        </g>
      </svg>
    </div>
  );
}
