"use client";
// Lesson 21's survival ribbon: fifty orbits of one engine run, drawn from its own samples.
//  · state of charge against the mode thresholds (recovery, payload reserve, safe entry, floor) and
//    the safe-mode survival bound derived from the parameters alone (survival.ts);
//  · the same plan without the fault, as a faint line, so the fault's cost is visible;
//  · the mission mode along the run, and one bar per eclipse for its depth of discharge.
// Three drawings, chosen from the measured box so text stays legible (tall, wide, phone).
import { useId, type ReactNode } from "react";
import type { SimulationResult } from "@cubetwin/core";
import type { EclipseRecord, Verdict } from "../../../../core/src/survival";
import { VERDICT_LABEL } from "../../../../core/src/survival";
import { diagramLayout, diagramZoom, useBoxSize, type DiagramLayout } from "../../learn/lab";
import { MODE_COLOR } from "../l20/OrbitClock";

interface Geom { W: number; H: number; X0: number; PW: number; PT: number; PB: number; MY: number; MH: number; DL: number; DB: number; DH: number; TY: number }
const GEOM: Record<DiagramLayout, Geom> = {
  tall: { W: 660, H: 560, X0: 54, PW: 500, PT: 66, PB: 330, MY: 342, MH: 16, DL: 384, DB: 452, DH: 58, TY: 474 },
  wide: { W: 860, H: 320, X0: 50, PW: 470, PT: 34, PB: 180, MY: 188, MH: 12, DL: 222, DB: 268, DH: 38, TY: 288 },
  phone: { W: 400, H: 290, X0: 34, PW: 294, PT: 28, PB: 160, MY: 166, MH: 10, DL: 192, DB: 232, DH: 32, TY: 250 },
};

export const VERDICT_COLOR: Record<Verdict, string> = { survives: "#45e0a8", "safe-recovers": "#ffc53d", "safe-holds": "#ff8a3d", brownout: "#ff5468" };

function sampleAt(run: SimulationResult, t: number) {
  const s = run.samples;
  let lo = 0, hi = s.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (s[mid]!.t <= t) lo = mid; else hi = mid; }
  return s[lo]!;
}

export default function SurvivalRibbon({ run, ghost, eclipses, t, bound, verdict, firstSafeS, firstUnmetS, worstDod }: {
  run: SimulationResult; ghost: SimulationResult | null; eclipses: EclipseRecord[]; t: number; bound: number; verdict: Verdict; firstSafeS: number | null; firstUnmetS: number | null; worstDod: number;
}) {
  const uid = useId().replace(/:/g, "");
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const phone = layout === "phone", wide = layout === "wide";
  const { W, H, X0, PW, PT, PB, MY, MH, DL, DB, DH, TY } = GEOM[layout];
  const p = run.params, op = p.operations;
  const T = run.metrics.periodS;
  const last = run.samples.at(-1)!;
  const end = last.t + last.dt;
  const nOrb = Math.round(end / T);
  const X = (tt: number) => X0 + (tt / end) * PW;
  const Y = (soc: number) => PB - soc * (PB - PT);
  const path = (r: SimulationResult) => {
    const stride = Math.max(1, Math.ceil(r.samples.length / 1600));
    return r.samples.filter((_, i) => i % stride === 0).map((s, i) => `${i ? "L" : "M"} ${X(s.t).toFixed(1)} ${Y(s.soc).toFixed(1)}`).join(" ") + ` L ${X(end).toFixed(1)} ${Y(r.metrics.finalSoc).toFixed(1)}`;
  };
  const blocks: { a: number; b: number; m: string }[] = [];
  let bs: { a: number; m: string } | null = null;
  for (const s of run.samples) { if (!bs || bs.m !== s.mode) { if (bs) blocks.push({ a: bs.a, b: s.t, m: bs.m }); bs = { a: s.t, m: s.mode }; } }
  if (bs) blocks.push({ a: bs.a, b: end, m: bs.m });

  // threshold lines; their labels sit in the right margin, pushed apart so they never overlap
  const num = (v: number) => (phone ? "" : ` ${Math.round(v * 1000) / 10} %`);
  const lines = [
    { v: op.recoverySoc, label: `recovery${num(op.recoverySoc)}`, cls: "rec" },
    { v: op.reserveSoc, label: `reserve${num(op.reserveSoc)}`, cls: "res" },
    { v: op.safeEntrySoc, label: `safe${num(op.safeEntrySoc)}`, cls: "safe" },
    { v: bound, label: `bound${num(bound)}`, cls: "bound" },
    { v: p.battery.socMin, label: `floor${num(p.battery.socMin)}`, cls: "floor" },
  ];
  const gap = phone ? 14 : 13;
  const labelY: number[] = [];
  lines.forEach((l, i) => { const y = Y(l.v) + 4; labelY.push(i && y - labelY[i - 1]! < gap ? labelY[i - 1]! + gap : y); });

  const now = sampleAt(run, Math.min(t, last.t));
  const orbitNow = Math.floor(t / T) + 1;
  const dodScale = Math.max(0.1, Math.ceil(worstDod * 1.1 * 20) / 20);
  const barW = Math.max(2, (PW / nOrb) * 0.42);
  const ticks = [0, 10, 20, 30, 40];
  const verdictTxt = VERDICT_LABEL[verdict];
  const status = `orbit ${Math.min(orbitNow, nOrb)} · ${(now.soc * 100).toFixed(0)} % · ${now.mode}`;

  const key = (x: number, y: number, label: string, el: ReactNode) => <g transform={`translate(${x} ${y})`}>{el}<text x={phone ? 22 : 24} y={0} className="l21-k">{label}</text></g>;
  const lineKey = (cls: string) => <line x1={0} x2={phone ? 16 : 18} y1={-4} y2={-4} className={cls} />;
  const boxKey = (c: string) => <rect y={-9} width={14} height={10} rx={2} fill={c} />;

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l21-rib ${layout}${layout === "tall" ? diagramZoom(box, W, H) : ""}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>Fifty orbits: state of charge, modes and each eclipse</title>
        <desc id={`${uid}-d`}>{`${verdictTxt}. Over ${nOrb} orbits the state of charge ranges from ${(run.metrics.minSoc * 100).toFixed(1)} % to ${(run.metrics.maxSoc * 100).toFixed(1)} %; ${run.metrics.safeEntries} safe-mode entries; worst eclipse depth of discharge ${(worstDod * 100).toFixed(1)} %; unmet energy ${run.metrics.unmetWh.toFixed(2)} Wh. Safe entry at ${Math.round(op.safeEntrySoc * 100)} %, recovery at ${Math.round(op.recoverySoc * 100)} %, the safe-mode bound at ${(bound * 100).toFixed(1)} %. Now: ${status}.`}</desc>

        {/* header */}
        <text x={X0} y={phone ? 16 : wide ? 20 : 24} className="l21-k">{phone ? "50 orbits · SOC" : `${nOrb} orbits · state of charge`}</text>
        {!wide && <text x={X0 + PW} y={phone ? 16 : 24} textAnchor="end" className="l21-k" fill={MODE_COLOR[now.mode]}>{phone ? `orbit ${Math.min(orbitNow, nOrb)} · ${(now.soc * 100).toFixed(0)} %` : status}</text>}
        {layout === "tall" && <text x={X0} y={48} className="l21-verdict" fill={VERDICT_COLOR[verdict]}>{verdictTxt}</text>}

        {/* eclipses as faint bands */}
        {eclipses.map((e) => <rect key={e.k} x={X(e.startS)} y={PT} width={Math.max(0.5, X(e.endS) - X(e.startS))} height={PB - PT} className="l21-ecl" />)}
        {/* grid */}
        {(phone ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1]).map((v) => <g key={v}><line x1={X0} x2={X0 + PW} y1={Y(v)} y2={Y(v)} className="l21-grid" /><text x={X0 - 6} y={Y(v) + 4} textAnchor="end" className="l21-tk">{Math.round(v * 100)}</text></g>)}
        {/* thresholds and the bound */}
        {lines.map((l) => <line key={l.cls} x1={X0} x2={X0 + PW} y1={Y(l.v)} y2={Y(l.v)} className={`l21-th ${l.cls}`} />)}
        {lines.map((l, i) => <g key={l.cls}>{Math.abs(labelY[i]! - 4 - Y(l.v)) > 2 && <line x1={X0 + PW} x2={X0 + PW + 4} y1={Y(l.v)} y2={labelY[i]! - 4} className={`l21-th ${l.cls} lead`} />}<text x={X0 + PW + 6} y={labelY[i]} className={`l21-thl ${l.cls}`}>{l.label}</text></g>)}

        {/* SOC: the same plan without the fault, then with it */}
        {ghost && <path d={path(ghost)} className="l21-ghost" />}
        <path d={path(run)} className="l21-soc" />
        {firstSafeS !== null && (() => { const s = sampleAt(run, firstSafeS); const x = X(firstSafeS), y = Y(s.soc); const right = x < X0 + PW * 0.75; return <g><line x1={x} x2={x} y1={PT + 4} y2={y} className="l21-lead" /><path d={`M ${x} ${y + 3} l -5 8 h 10 z`} className="l21-mk safe" /><text x={right ? x + 6 : x - 6} y={PT + 12} textAnchor={right ? "start" : "end"} className="l21-mkl safe">first safe entry</text></g>; })()}
        {firstUnmetS !== null && (() => { const x = X(firstUnmetS), y = Y(p.battery.socMin); const right = x < X0 + PW * 0.75; return <g><line x1={x} x2={x} y1={PT + 18} y2={y} className="l21-lead" /><path d={`M ${x - 5} ${y - 5} l 10 10 m 0 -10 l -10 10`} className="l21-mk out" /><text x={right ? x + 6 : x - 6} y={PT + 26} textAnchor={right ? "start" : "end"} className="l21-mkl out">brownout</text></g>; })()}

        {/* modes */}
        {blocks.map((b, i) => <rect key={i} x={X(b.a)} y={MY} width={Math.max(0.5, X(b.b) - X(b.a))} height={MH} fill={MODE_COLOR[b.m]} opacity={0.85} />)}

        {/* one bar per eclipse: its depth of discharge */}
        <text x={X0} y={DL} className="l21-k">{phone ? `eclipse DoD (0–${Math.round(dodScale * 100)} %)` : `depth of discharge, each eclipse (scale 0–${Math.round(dodScale * 100)} %)`}</text>
        <line x1={X0} x2={X0 + PW} y1={DB} y2={DB} className="l21-grid" />
        {eclipses.map((e) => { const h = Math.min(DH, (e.dod / dodScale) * DH); const x = X((e.startS + e.endS) / 2) - barW / 2; return <rect key={e.k} x={x} y={DB - h} width={barW} height={h} rx={1} className={`l21-dod${e.unmetWh > 1e-9 ? " out" : e.safe ? " safe" : ""}${e.complete ? "" : " part"}`} />; })}

        {/* orbit axis */}
        {ticks.map((k) => <text key={k} x={X(k * T)} y={TY} textAnchor={k === 0 ? "start" : "middle"} className="l21-tk">{k}</text>)}
        <text x={X0 + PW} y={TY} textAnchor="end" className="l21-tk">{phone ? nOrb : `${nOrb} orbits`}</text>

        {/* now */}
        <line x1={X(Math.min(t, end))} x2={X(Math.min(t, end))} y1={PT - 4} y2={DB + 2} className="l21-now" />

        {/* legend and, on wide screens, the status column */}
        {layout === "tall" && (
          <g>
            {key(X0, H - 34, "this fault", lineKey("l21-soc"))}
            {key(X0 + 130, H - 34, "no fault, same plan", lineKey("l21-ghost"))}
            {key(X0 + 330, H - 34, "safe-mode bound", lineKey("l21-th bound"))}
            {(["nominal", "payload", "downlink", "safe"] as const).map((m, i) => <g key={m}>{key(X0 + i * 120, H - 10, m, boxKey(MODE_COLOR[m]!))}</g>)}
          </g>
        )}
        {wide && (
          <g>
            <text x={630} y={34} className="l21-k">now</text>
            <text x={630} y={56} className="l21-v" fill={MODE_COLOR[now.mode]}>{`orbit ${Math.min(orbitNow, nOrb)} · ${(now.soc * 100).toFixed(0)} %`}</text>
            <text x={630} y={76} className="l21-l">{now.mode}{now.shadow ? ", in eclipse" : ", sunlit"}</text>
            <text x={630} y={108} className="l21-k">verdict</text>
            <text x={630} y={130} className="l21-verdict" fill={VERDICT_COLOR[verdict]}>{verdictTxt}</text>
            <text x={630} y={160} className="l21-k">safe-mode bound</text>
            <text x={630} y={182} className="l21-v">{(bound * 100).toFixed(1)} %</text>
            {key(630, 226, "this fault", lineKey("l21-soc"))}
            {key(630, 248, "no fault, same plan", lineKey("l21-ghost"))}
            {(["nominal", "payload", "downlink", "safe"] as const).map((m, i) => <g key={m}>{key(630 + (i % 2) * 110, 276 + Math.floor(i / 2) * 22, m, boxKey(MODE_COLOR[m]!))}</g>)}
          </g>
        )}
        {phone && (
          <g>
            {key(X0, H - 12, "fault", lineKey("l21-soc"))}
            {key(X0 + 84, H - 12, "no fault", lineKey("l21-ghost"))}
            {key(X0 + 190, H - 12, "safe", boxKey(MODE_COLOR.safe!))}
          </g>
        )}
      </svg>
    </div>
  );
}
