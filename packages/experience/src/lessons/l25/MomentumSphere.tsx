"use client";
// Where a torque-free spin can go (Study 25). Seen from the body, the angular momentum H keeps its
// length (no torque) and the energy keeps its value (no loss), so H's tip stays on a sphere AND on an
// ellipsoid: on their intersection, a closed curve (a polhode). The curves here are those
// intersections for CT-REF-3U's principal moments (from the registry); the two dashed great circles,
// through the middle axis, separate the motions that circle the long axis from those that circle the
// greatest axis. The bright path is the engine's run (unit H in the principal frame), the dot its
// moment on screen.
import { useId, type ReactElement } from "react";
import { diagramLayout, diagramZoom, useBoxSize } from "../../learn/lab";

type P3 = readonly [number, number, number];
interface G { W: number; H: number; cx: number; cy: number; R: number; tx: number; ty: number }
const GEOM: Record<"tall" | "wide" | "phone", G> = {
  tall: { W: 640, H: 620, cx: 320, cy: 346, R: 232, tx: 24, ty: 26 },
  wide: { W: 860, H: 470, cx: 290, cy: 252, R: 198, tx: 24, ty: 26 },
  phone: { W: 400, H: 350, cx: 200, cy: 196, R: 138, tx: 6, ty: 16 },
};
// display frame: X = greatest, Y = intermediate, Z = least (the long axis, drawn up)
const EL = 16 * (Math.PI / 180), AZ = 38 * (Math.PI / 180);
const D: P3 = [Math.cos(EL) * Math.cos(AZ), Math.cos(EL) * Math.sin(AZ), Math.sin(EL)];
const E1: P3 = [-Math.sin(AZ), Math.cos(AZ), 0];
const E2: P3 = [-Math.sin(EL) * Math.cos(AZ), -Math.sin(EL) * Math.sin(AZ), Math.cos(EL)];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** principal (least, intermediate, greatest) → display (greatest, intermediate, least) */
const disp = (p: readonly number[]): P3 => [p[2]!, p[1]!, p[0]!];

export default function MomentumSphere({ path, at, principal, label, spinLabel, trail = 1 }: {
  path: readonly (readonly number[])[]; at: number; principal: readonly number[]; label: string; spinLabel: string; trail?: number;
}) {
  const [ref, box] = useBoxSize<HTMLDivElement>();
  const layout = diagramLayout(box.w, box.h);
  const g = GEOM[layout];
  const { W, H, cx, cy, R } = g;
  const phone = layout === "phone";
  const uid = useId().replace(/:/g, "");
  const zoom = layout === "tall" ? diagramZoom(box, W, H) : "";
  const S = (p: P3) => [cx + R * dot(p, E1), cy - R * dot(p, E2)] as const;
  const front = (p: P3) => dot(p, D) >= 0;
  /** A 3D curve split into front (solid) and back (faint) SVG paths. */
  const curve = (pts: readonly P3[], closed: boolean) => {
    const f: string[] = [], b: string[] = [];
    let cur: string[] = [], side: boolean | null = null;
    const flush = () => { if (cur.length > 1) (side ? f : b).push(cur.join("")); cur = []; };
    const all = closed ? [...pts, pts[0]!] : pts;
    all.forEach((p, i) => {
      const s = front(p), [x, y] = S(p);
      if (side !== null && s !== side) { cur.push(`L${x.toFixed(1)},${y.toFixed(1)}`); flush(); }
      if (side !== s) cur.push(`M${x.toFixed(1)},${y.toFixed(1)}`); else cur.push(`L${x.toFixed(1)},${y.toFixed(1)}`);
      side = s;
      if (i === all.length - 1) flush();
    });
    return { f: f.join(""), b: b.join("") };
  };
  const [Il, Ii, Ig] = principal as [number, number, number];
  const n = 160, TAU = 2 * Math.PI;
  const families: { pts: P3[]; kind: "least" | "greatest" }[] = [];
  // circles about the long (least) axis: c = 1/Ii + f (1/Il − 1/Ii)
  for (const f of [0.04, 0.14, 0.32, 0.56, 0.82]) {
    const c = 1 / Ii + f * (1 / Il - 1 / Ii);
    for (const sgn of [1, -1]) {
      const pts: P3[] = [];
      for (let k = 0; k < n; k++) {
        const ph = (k / n) * TAU, den = 1 / Il - (Math.cos(ph) ** 2) / Ig - (Math.sin(ph) ** 2) / Ii, s2 = (1 / Il - c) / den;
        const st = Math.sqrt(Math.min(1, Math.max(0, s2)));
        pts.push([st * Math.cos(ph), st * Math.sin(ph), sgn * Math.sqrt(1 - st * st)]);
      }
      families.push({ pts, kind: "least" });
    }
  }
  // loops about the greatest axis: c = 1/Ig + f (1/Ii − 1/Ig)
  for (const f of [0.35, 0.75]) {
    const c = 1 / Ig + f * (1 / Ii - 1 / Ig);
    for (const sgn of [1, -1]) {
      const pts: P3[] = [];
      for (let k = 0; k < n; k++) {
        const ps = (k / n) * TAU, den = (Math.cos(ps) ** 2) / Ii + (Math.sin(ps) ** 2) / Il - 1 / Ig, s2 = (c - 1 / Ig) / den;
        const st = Math.sqrt(Math.min(1, Math.max(0, s2)));
        pts.push([sgn * Math.sqrt(1 - st * st), st * Math.cos(ps), st * Math.sin(ps)]);
      }
      families.push({ pts, kind: "greatest" });
    }
  }
  // the separatrices: great circles through the middle axis, in the planes z = ±k x
  const k = Math.sqrt((1 / Ii - 1 / Ig) / (1 / Il - 1 / Ii));
  const seps = [1, -1].map((sg) => { const nb = Math.hypot(1, k); return Array.from({ length: 2 * n }, (_, j) => { const th = (j / (2 * n)) * TAU; return [Math.sin(th) / nb, Math.cos(th), (sg * k * Math.sin(th)) / nb] as P3; }); });
  const runPts = path.map(disp);
  const i = Math.max(0, Math.min(runPts.length - 1, at));
  const shown = runPts.slice(Math.max(0, Math.floor(i - trail * runPts.length)), i + 1);
  const now = runPts[i];
  const ax: { p: P3; t: string; s: string }[] = [
    { p: [0, 0, 1], t: phone ? "Z · least" : "Z · least (long axis)", s: "" },
    { p: [1, 0, 0], t: phone ? "X · most" : "X · greatest", s: "" },
    { p: [0, 1, 0], t: phone ? "Y · middle" : "Y · intermediate", s: "" },
  ];
  const lines: ReactElement[] = [];
  families.forEach((fm, j) => { const c = curve(fm.pts, true); lines.push(<g key={`f${j}`} className={`l25-pol ${fm.kind}`}><path d={c.b} className="back" /><path d={c.f} /></g>); });
  seps.forEach((sp, j) => { const c = curve(sp, true); lines.push(<g key={`s${j}`} className="l25-sep"><path d={c.b} className="back" /><path d={c.f} /></g>); });
  const run = curve(shown, false);
  const desc = `${label}. Polhodes for principal moments ${principal.map((x) => x.toExponential(3)).join(", ")} kg·m². Separatrix planes through the intermediate axis at a slope of ${k.toFixed(3)}: spins about the greatest axis stay within about ${(Math.atan(k) * 180 / Math.PI).toFixed(1)}° of it in H. This run: ${spinLabel}.`;
  const [nx, ny] = now ? S(now) : [0, 0];

  return (
    <div ref={ref} className="l19-box">
      <svg className={`l25-ms ${layout}${zoom}`} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
        <title id={`${uid}-t`}>The momentum sphere: where the spin can go, seen from the body</title>
        <desc id={`${uid}-d`}>{desc}</desc>
        <defs>
          <radialGradient id={`${uid}-g`} cx="38%" cy="32%" r="75%"><stop offset="0%" stopColor="rgba(255,255,255,0.09)" /><stop offset="100%" stopColor="rgba(255,255,255,0.015)" /></radialGradient>
        </defs>
        <text x={g.tx} y={g.ty} className="l24-k">{phone ? "Momentum sphere · body frame" : "Where the spin can go: H seen from the body"}</text>
        {!phone && <text x={W - 16} y={g.ty} textAnchor="end" className="l24-dim">{spinLabel}</text>}
        <circle cx={cx} cy={cy} r={R} fill={`url(#${uid}-g)`} className="l25-ball" />
        {ax.map((a) => { const [x1, y1] = S(a.p), [x2, y2] = S([-a.p[0], -a.p[1], -a.p[2]]); return <line key={a.t} x1={x2} y1={y2} x2={x1} y2={y1} className="l25-axis" />; })}
        {lines}
        <g className="l25-run"><path d={run.b} className="back" /><path d={run.f} /></g>
        {now && <circle cx={nx} cy={ny} r={7} className={`l25-now${front(now) ? "" : " back"}`} />}
        {ax.map((a) => { const [x, y] = S(a.p); const right = x >= cx - 4; return <g key={`l${a.t}`}><circle cx={x} cy={y} r={3.5} className="l25-axdot" /><text x={x + (right ? 9 : -9)} y={y + (a.p[2] ? -8 : -10)} textAnchor={right ? "start" : "end"} className="l25-axl">{a.t}</text></g>; })}
        {layout === "wide" ? (
          <g transform={`translate(${cx + R + 48} 96)`} className="l25-key">
            <line x1={0} x2={26} y1={-4} y2={-4} className="l25-key-pol" /><text x={34} y={0}>each curve: one torque-free motion</text>
            <line x1={0} x2={26} y1={22} y2={22} className="l25-key-sep" /><text x={34} y={26}>separatrix, through the middle axis</text>
            <line x1={0} x2={26} y1={48} y2={48} className="l25-key-run" /><text x={34} y={52}>this run, as the engine stepped it</text>
            <text x={0} y={92} className="l24-dim">Circles about Z: the long axis cones</text>
            <text x={0} y={110} className="l24-dim">about H. Loops about X: a thin band,</text>
            <text x={0} y={128} className="l24-dim">{`within ${(Math.atan(k) * 180 / Math.PI).toFixed(1)}° of X (Ix ≈ Iy). Across the`}</text>
            <text x={0} y={146} className="l24-dim">separatrix: the spin flips over.</text>
          </g>
        ) : (
          <g transform={`translate(${phone ? 6 : 24} ${H - (phone ? 26 : 40)})`} className="l25-key">
            <line x1={0} x2={22} y1={-4} y2={-4} className="l25-key-pol" /><text x={28} y={0}>{phone ? "motions" : "torque-free motions"}</text>
            <line x1={phone ? 104 : 190} x2={phone ? 126 : 212} y1={-4} y2={-4} className="l25-key-sep" /><text x={phone ? 132 : 218} y={0}>separatrix</text>
            <line x1={phone ? 222 : 330} x2={phone ? 244 : 352} y1={-4} y2={-4} className="l25-key-run" /><text x={phone ? 250 : 358} y={0}>this run</text>
          </g>
        )}
      </svg>
    </div>
  );
}
