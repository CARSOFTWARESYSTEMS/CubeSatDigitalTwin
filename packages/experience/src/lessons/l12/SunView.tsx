"use client";
// Lesson 12's Sun's-eye view: looking from the Sun, Earth is a disc and its cylindrical shadow is
// that same disc extended away from you. A circular orbit of radius r, tilted by β against the Sun
// direction, projects to an ellipse with semi-axes r and r·sin β. The spacecraft is eclipsed on the
// far half of the ellipse wherever it is inside the disc: the eclipse fraction of eclipse.ts, drawn.
import { useId } from "react";
import { R_EARTH } from "@cubetwin/core";

export default function SunView({ rM, betaDeg, fraction, periodS }: { rM: number; betaDeg: number; fraction: number; periodS: number }) {
  const uid = useId().replace(/:/g, "");
  const W = 600, H = 460, cx = W / 2, cy = 220;
  const k = (W * 0.4) / rM;
  const R = R_EARTH * k, a = rM * k, b = rM * Math.abs(Math.sin((betaDeg * Math.PI) / 180)) * k;
  // far half: the upper half of the ellipse is drawn as "behind Earth" (orbit seen from the Sun side)
  const eclipseHalfAngle = Math.PI * fraction; // the arc behind Earth, centred on orbit midnight
  const arc = (from: number, to: number) => Array.from({ length: 61 }, (_, i) => { const u = from + ((to - from) * i) / 60; return `${i ? "L" : "M"} ${(cx + a * Math.sin(u)).toFixed(1)} ${(cy - b * Math.cos(u)).toFixed(1)}`; }).join(" ");
  return (
    <svg className="l12-sunview" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
      <title id={`${uid}-t`}>The orbit seen from the Sun</title>
      <desc id={`${uid}-d`}>{`β = ${betaDeg.toFixed(1)}°: the orbit projects to an ellipse ${(rM / 1000).toFixed(0)} km by ${(rM * Math.abs(Math.sin((betaDeg * Math.PI) / 180)) / 1000).toFixed(0)} km. ${fraction > 0 ? `The spacecraft is eclipsed for ${(fraction * 100).toFixed(1)} % of the orbit, ${((fraction * periodS) / 60).toFixed(1)} minutes.` : "The projected orbit clears Earth's disc: no eclipse."}`}</desc>
      <defs><radialGradient id={`${uid}-e`} cx="45%" cy="40%"><stop offset="0" stopColor="#4f9cff" /><stop offset="0.75" stopColor="#1d4f91" /><stop offset="1" stopColor="#0b2342" /></radialGradient></defs>
      {/* far half (behind Earth, away from the Sun): drawn first, so Earth covers it */}
      <path d={arc(-Math.PI / 2, Math.PI / 2)} className="l12-orbit far" />
      <circle cx={cx} cy={cy} r={R} fill={`url(#${uid}-e)`} opacity={0.92} />
      <circle cx={cx} cy={cy} r={R} className="l12-shadowdisc" />
      {/* the eclipsed arc is behind the disc: shown dashed through it */}
      {fraction > 0 && <path d={arc(-eclipseHalfAngle, eclipseHalfAngle)} className="l12-orbit eclipse" />}
      {/* near half (towards the Sun, in front of Earth) */}
      <path d={arc(Math.PI / 2, (3 * Math.PI) / 2)} className="l12-orbit near" />
      <line x1={cx - a - 20} x2={cx + a + 20} y1={cy} y2={cy} className="l12-axis" />
      <text x={cx + a + 4} y={cy - 8} textAnchor="end" className="l12-t dim">orbit plane edge</text>
      <text x={cx} y={cy - b - 12} textAnchor="middle" className="l12-t">r sin β = {(rM * Math.abs(Math.sin((betaDeg * Math.PI) / 180)) / 1000).toFixed(0)} km</text>
      <text x={cx} y={cy + R + 22} textAnchor="middle" className="l12-t dim">Earth's disc = shadow cross-section (cylinder model)</text>
      <g transform={`translate(24 ${H - 46})`}>
        <text x="0" y="0" className="l12-t">β {betaDeg.toFixed(1)}°</text>
        <text x="0" y="22" className={`l12-t ${fraction > 0 ? "warn" : "ok"}`}>{fraction > 0 ? `eclipse ${((fraction * periodS) / 60).toFixed(1)} min of ${(periodS / 60).toFixed(1)}` : "no eclipse: full-Sun orbit"}</text>
        <text x={W - 48} y="0" textAnchor="end" className="l12-t dim">looking from the Sun ☉</text>
        <text x={W - 48} y="22" textAnchor="end" className="l12-t dim">red: inside the shadow</text>
      </g>
    </svg>
  );
}
