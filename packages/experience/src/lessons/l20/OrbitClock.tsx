"use client";
// Lesson 20's orbit clock and mode strip, drawn from an engine run:
//  · the clock: one orbit as a dial (orbit phase from 0 at the epoch's argument of latitude), the
//    eclipse arc from the run's own shadow flags, the payload window from its duty and phase, and the
//    spacecraft's position now, with this orbit's energy in and out;
//  · the strip: the 24 hours of the run, one colour per mission mode (nominal, payload, downlink,
//    safe), and the battery state of charge on top against the reserve line.
// Three drawings, chosen from the measured box so text stays legible: tall (the desktop column),
// wide (a short band, as on tablets: clock left, legend and strip right) and phone.
import { useId } from "react";
import type { SimulationResult } from "@cubetwin/core";
import { diagramLayout, diagramZoom, useBoxSize, type DiagramLayout } from "../../learn/lab";

export const MODE_COLOR: Record<string, string> = { nominal: "#7cc8ff", payload: "#d28eff", downlink: "#ff8a3d", safe: "#ff5468" };

interface Geom { W: number; H: number; cx: number; cy: number; R: number; SX: number; SW: number; SY: number; SH: number; socH: number; titleY: number; hourY: number }
const GEOM: Record<DiagramLayout, Geom> = {
  tall: { W: 660, H: 556, cx: 170, cy: 180, R: 120, SX: 20, SW: 620, SY: 446, SH: 34, socH: 50, titleY: 372, hourY: 498 },
  wide: { W: 860, H: 306, cx: 150, cy: 153, R: 108, SX: 310, SW: 530, SY: 252, SH: 26, socH: 50, titleY: 186, hourY: 294 },
  phone: { W: 400, H: 284, cx: 80, cy: 86, R: 60, SX: 10, SW: 380, SY: 240, SH: 20, socH: 30, titleY: 196, hourY: 275 },
};

export default function OrbitClock({ run, t, periodS, payloadDuty, payloadPhase, reserveSoc }: { run: SimulationResult; t: number; periodS: number; payloadDuty: number; payloadPhase: number; reserveSoc: number }) {
  const uid = useId().replace(/:/g, "");
  const pid = `l20c${uid.replace(/[^a-zA-Z0-9_-]/g, "")}`; // safe in a URL fragment
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const phone = layout === "phone";
  const { W, H, cx, cy, R, SX, SW, SY, SH, socH, titleY, hourY } = GEOM[layout];
  const payR = R - (phone ? 17 : 22), passR = R + (phone ? 14 : 18);

  const orbitIdx = Math.floor(t / periodS);
  const t0 = orbitIdx * periodS;
  const phaseNow = (t - t0) / periodS;
  const ang = (f: number) => -Math.PI / 2 + f * 2 * Math.PI;
  const pt = (f: number, r: number) => [cx + r * Math.cos(ang(f)), cy + r * Math.sin(ang(f))] as const;
  const arc = (f0: number, f1: number, r: number) => { const [x0, y0] = pt(f0, r), [x1, y1] = pt(f1, r); const large = f1 - f0 > 0.5 ? 1 : 0; return `M ${x0.toFixed(1)} ${y0.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  // this orbit's eclipse intervals and ground passes, from the run
  const inOrbit = run.samples.filter((s) => s.t >= t0 && s.t < t0 + periodS);
  const intervals = (on: (s: (typeof inOrbit)[number]) => boolean) => {
    const out: [number, number][] = [];
    let a: number | null = null;
    for (const s of inOrbit) { const f = (s.t - t0) / periodS; if (on(s) && a === null) a = f; if (!on(s) && a !== null) { out.push([a, f]); a = null; } }
    if (a !== null) out.push([a, 1]);
    return out;
  };
  const ecl = intervals((s) => s.shadow);
  const passes = intervals((s) => s.mode === "downlink");
  const pay0 = payloadPhase % 1, pay1 = pay0 + payloadDuty;
  let gen = 0, use = 0;
  for (const s of inOrbit) { gen += s.busW * s.dt; use += s.loadW * s.dt; }
  const net = (gen - use) / 3600;
  const netTxt = `${net >= 0 ? "+" : ""}${net.toFixed(2)}`;
  const [sx, sy] = pt(phaseNow, R);
  const cur = run.samples.find((s) => s.t >= t) ?? run.samples.at(-1)!;

  // the day's strip
  const end = run.samples.at(-1)!.t;
  const X = (tt: number) => SX + (tt / end) * SW;
  const blocks: { a: number; b: number; m: string }[] = [];
  let bs: { a: number; m: string } | null = null;
  for (const s of run.samples) { if (!bs || bs.m !== s.mode) { if (bs) blocks.push({ a: bs.a, b: s.t, m: bs.m }); bs = { a: s.t, m: s.mode }; } }
  if (bs) blocks.push({ a: bs.a, b: end, m: bs.m });
  const socY = (soc: number) => SY - 8 - soc * socH;
  const socPath = run.samples.filter((_, i) => i % 4 === 0).map((s, i) => `${i ? "L" : "M"} ${X(s.t).toFixed(1)} ${socY(s.soc).toFixed(1)}`).join(" ");

  const keys = (x0: number, y: number, dx: number[]) => Object.entries(MODE_COLOR).map(([m, c], i) => (
    <g key={m} transform={`translate(${x0 + dx[i]!} ${y})`}><rect y={-9} width="14" height="10" fill={c} rx="2" /><text x="20" y="0" className="l20-k">{m}</text></g>
  ));

  return (
    <div ref={ref} className="l20-box">
      <svg className={`l20-clock ${layout}${layout === "tall" ? diagramZoom(box, W, H) : ""}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>One orbit as a clock, and the day&apos;s modes</title>
        <desc id={`${uid}-d`}>{`Orbit ${orbitIdx + 1}: eclipse ${ecl.map(([x, y]) => `${(x * 100).toFixed(0)}–${(y * 100).toFixed(0)} %`).join(", ") || "none"} of the orbit; payload window ${(pay0 * 100).toFixed(0)}–${(pay1 * 100).toFixed(0)} %. This orbit the arrays deliver ${(gen / 3600).toFixed(2)} Wh and the loads use ${(use / 3600).toFixed(2)} Wh. Mode now: ${cur.mode}, state of charge ${(cur.soc * 100).toFixed(0)} %.`}</desc>

        {/* the clock */}
        <circle cx={cx} cy={cy} r={R} className="l20-ring" />
        {ecl.map(([x, y], i) => <path key={i} d={arc(x, y, R)} className="l20-ecl" />)}
        {!phone && ecl.map(([x, y], i) => {
          // the word sits inside the eclipse arc, on a path that runs left to right (reversed on the lower half)
          if ((y - x) * 2 * Math.PI * R < 80) return null;
          const lower = Math.sin(ang((x + y) / 2)) > 0;
          const [ax, ay] = pt(lower ? y : x, R), [bx, by] = pt(lower ? x : y, R);
          const id = `${pid}-e${i}`;
          return (
            <g key={id}>
              <path id={id} d={`M ${ax.toFixed(1)} ${ay.toFixed(1)} A ${R} ${R} 0 ${y - x > 0.5 ? 1 : 0} ${lower ? 0 : 1} ${bx.toFixed(1)} ${by.toFixed(1)}`} fill="none" />
              <text className="l20-ek" dominantBaseline="central"><textPath href={`#${id}`} startOffset="50%" textAnchor="middle">eclipse</textPath></text>
            </g>
          );
        })}
        <path d={arc(pay0, Math.min(pay1, 0.9999), payR)} className="l20-pay" />
        {pay1 > 1 && <path d={arc(0, pay1 - 1, payR)} className="l20-pay" />}
        {passes.map(([x, y], i) => <path key={i} d={arc(x, Math.max(y, x + 0.004), passR)} className="l20-pass" />)}
        <line x1={cx} y1={cy} x2={sx} y2={sy} className="l20-hand" />
        <circle cx={sx} cy={sy} r={phone ? 6 : 8} className="l20-sc" />
        {phone ? (
          <>
            <text x={cx} y={cy + 6} textAnchor="middle" className="l20-big">{netTxt}</text>
            <text x={cx} y={cy + 25} textAnchor="middle" className="l20-k">Wh net</text>
          </>
        ) : (
          <>
            <text x={cx} y={cy - 18} textAnchor="middle" className="l20-k">orbit {orbitIdx + 1}</text>
            <text x={cx} y={cy + 6} textAnchor="middle" className="l20-big">{netTxt} Wh</text>
            <text x={cx} y={cy + 26} textAnchor="middle" className="l20-k">net this orbit</text>
          </>
        )}

        {/* legend */}
        {layout === "tall" && (
          <g transform="translate(340 60)" className="l20-leg">
            <text x="0" y="0" className="l20-k">orbit {orbitIdx + 1} · {(periodS / 60).toFixed(1)} min</text>
            <g transform="translate(0 24)"><rect width="22" height="8" rx="4" className="l20-ecl-k" /><text x="32" y="8">eclipse (outer ring)</text></g>
            <g transform="translate(0 48)"><rect width="22" height="8" rx="4" fill="#d28eff" /><text x="32" y="8">payload window (inner ring)</text></g>
            <g transform="translate(0 72)"><rect width="22" height="8" rx="4" fill="#ff8a3d" /><text x="32" y="8">ground pass, transmitting</text></g>
            <g transform="translate(0 112)"><text x="0" y="0" className="l20-k">energy this orbit</text>
              <text x="0" y="24" className="l20-v">in {(gen / 3600).toFixed(2)} Wh</text><text x="0" y="46" className="l20-v">out {(use / 3600).toFixed(2)} Wh</text></g>
            <g transform="translate(0 196)"><text x="0" y="0" className="l20-k">now</text><text x="0" y="24" className="l20-v" fill={MODE_COLOR[cur.mode]}>{cur.mode} · SOC {(cur.soc * 100).toFixed(0)} %</text></g>
          </g>
        )}
        {layout === "wide" && (
          <g className="l20-leg">
            <text x={310} y={36} className="l20-k">orbit {orbitIdx + 1} · {(periodS / 60).toFixed(1)} min</text>
            <g transform="translate(310 52)"><rect width="22" height="8" rx="4" className="l20-ecl-k" /><text x="32" y="8">eclipse (outer ring)</text></g>
            <g transform="translate(310 76)"><rect width="22" height="8" rx="4" fill="#d28eff" /><text x="32" y="8">payload window (inner ring)</text></g>
            <g transform="translate(310 100)"><rect width="22" height="8" rx="4" fill="#ff8a3d" /><text x="32" y="8">ground pass, transmitting</text></g>
            <text x={610} y={36} className="l20-k">energy this orbit</text>
            <text x={610} y={60} className="l20-v">in {(gen / 3600).toFixed(2)} Wh</text>
            <text x={610} y={84} className="l20-v">out {(use / 3600).toFixed(2)} Wh</text>
            <text x={610} y={108} className="l20-v" fill={MODE_COLOR[cur.mode]}>now: {cur.mode} · SOC {(cur.soc * 100).toFixed(0)} %</text>
            {keys(310, 146, [0, 110, 220, 340])}
          </g>
        )}
        {phone && (
          <g className="l20-leg">
            <text x={168} y={22} className="l20-k">orbit {orbitIdx + 1} · {(periodS / 60).toFixed(1)} min</text>
            <g transform="translate(168 38)"><rect width="18" height="8" rx="4" className="l20-ecl-k" /><text x="26" y="8">eclipse</text></g>
            <g transform="translate(168 60)"><rect width="18" height="8" rx="4" fill="#d28eff" /><text x="26" y="8">payload</text></g>
            <g transform="translate(168 82)"><rect width="18" height="8" rx="4" fill="#ff8a3d" /><text x="26" y="8">ground pass, downlink</text></g>
            <text x={168} y={122} className="l20-v">in {(gen / 3600).toFixed(2)} Wh</text>
            <text x={168} y={144} className="l20-v">out {(use / 3600).toFixed(2)} Wh</text>
            <text x={168} y={172} className="l20-v" fill={MODE_COLOR[cur.mode]}>{cur.mode} · {(cur.soc * 100).toFixed(0)} %</text>
          </g>
        )}

        {/* the day's modes and state of charge */}
        <text x={SX} y={titleY} className="l20-k">{phone ? "24 h · modes and SOC" : "24 hours · modes and state of charge"}</text>
        <line x1={SX} x2={SX + SW} y1={socY(reserveSoc)} y2={socY(reserveSoc)} className="l20-reserve" />
        <path d={socPath} className="l20-soc" />
        {blocks.map((b, i) => <rect key={i} x={X(b.a)} y={SY} width={Math.max(0.6, X(b.b) - X(b.a))} height={SH} fill={MODE_COLOR[b.m]} opacity={0.85} />)}
        <line x1={X(t)} x2={X(t)} y1={socY(1) - 4} y2={SY + SH + 4} className="l20-now" />
        {/* on phones the bottom-right corner belongs to the full-screen button: no 24 h tick there */}
        {(phone ? [0, 6, 12, 18] : [0, 6, 12, 18, 24]).map((h) => <text key={h} x={X(h * 3600)} y={hourY} textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"} className="l20-k">{h} h</text>)}
        {layout === "tall" && keys(SX, H - 14, [0, 120, 240, 360])}
        {/* phones: purple and orange are keyed in the clock legend (payload window, ground pass); key the other two here */}
        {phone && (["nominal", "safe"] as const).map((m, i) => (
          <g key={m} transform={`translate(${246 + i * 92} ${titleY})`}><rect y={-9} width="14" height="10" fill={MODE_COLOR[m]} rx="2" /><text x="20" y="0" className="l20-k">{m}</text></g>
        ))}
      </svg>
    </div>
  );
}
