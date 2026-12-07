"use client";
// Lesson 11's Earth-fixed view: the engine's ground track (sub-satellite points from ECI positions
// through the Earth Rotation Angle and WGS 84 geodetic conversion, packages/core/src/frames.ts) on an
// equirectangular map. Sunlit and eclipse segments differ in colour and dash; the current
// sub-satellite point is marked; each orbit's equator crossing shows the westward shift.
import { useId } from "react";

export interface TrackPoint { t: number; latDeg: number; lonDeg: number; shadow: boolean }

export default function GroundTrackMap({ track, nowT, dayImage, westStepDeg }: { track: TrackPoint[]; nowT: number; dayImage?: string | null; westStepDeg: number }) {
  const uid = useId().replace(/:/g, "");
  const W = 720, H = 360;
  const X = (lon: number) => ((lon + 180) / 360) * W, Y = (lat: number) => ((90 - lat) / 180) * H;
  // polylines split at the antimeridian and at sunlit/shadow changes
  const segs: { pts: string; shadow: boolean; past: boolean }[] = [];
  let cur: { p: string[]; shadow: boolean; past: boolean } | null = null;
  for (let i = 0; i < track.length; i++) {
    const p = track[i]!, prev = track[i - 1];
    const past = p.t <= nowT;
    const wrap = prev && Math.abs(p.lonDeg - prev.lonDeg) > 180;
    if (!cur || wrap || cur.shadow !== p.shadow || cur.past !== past) {
      if (cur && cur.p.length > 1) segs.push({ pts: cur.p.join(" "), shadow: cur.shadow, past: cur.past });
      cur = { p: wrap || !prev ? [] : [`${X(prev.lonDeg).toFixed(1)},${Y(prev.latDeg).toFixed(1)}`], shadow: p.shadow, past };
    }
    cur.p.push(`${X(p.lonDeg).toFixed(1)},${Y(p.latDeg).toFixed(1)}`);
  }
  if (cur && cur.p.length > 1) segs.push({ pts: cur.p.join(" "), shadow: cur.shadow, past: cur.past });
  const now = track.reduce((b, p) => (Math.abs(p.t - nowT) < Math.abs(b.t - nowT) ? p : b), track[0] ?? { t: 0, latDeg: 0, lonDeg: 0, shadow: false });
  // ascending equator crossings in the past day: the westward step per orbit
  const nodes = track.filter((p, i) => i > 0 && track[i - 1]!.latDeg < 0 && p.latDeg >= 0 && p.t <= nowT).slice(-6);
  return (
    <svg className="l11-map" viewBox={`0 0 ${W} ${H + 40}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
      <title id={`${uid}-t`}>Ground track of CT-REF-3U from the engine, Earth-fixed</title>
      <desc id={`${uid}-d`}>{`Sub-satellite point at ${now.latDeg.toFixed(1)}° latitude, ${now.lonDeg.toFixed(1)}° longitude, ${now.shadow ? "in eclipse" : "in sunlight"}. Each orbit's track is shifted about ${westStepDeg.toFixed(1)}° west of the previous one because Earth turns underneath.`}</desc>
      <defs><clipPath id={`${uid}-c`}><rect width={W} height={H} rx="10" /></clipPath></defs>
      <g clipPath={`url(#${uid}-c)`}>
        {dayImage ? <image href={dayImage} x="0" y="0" width={W} height={H} preserveAspectRatio="none" opacity="0.82" /> : <rect width={W} height={H} fill="#0d2547" />}
        <rect width={W} height={H} fill="rgba(5,8,14,0.25)" />
        {[-60, -30, 0, 30, 60].map((l) => <line key={l} x1={0} x2={W} y1={Y(l)} y2={Y(l)} className={l === 0 ? "l11-eq" : "l11-grat"} />)}
        {[-120, -60, 0, 60, 120].map((l) => <line key={l} y1={0} y2={H} x1={X(l)} x2={X(l)} className={l === 0 ? "l11-eq" : "l11-grat"} />)}
        {segs.map((s, i) => <polyline key={i} points={s.pts} className={`l11-track ${s.shadow ? "shadow" : "sun"} ${s.past ? "past" : "future"}`} />)}
        {nodes.map((n, i) => <circle key={i} cx={X(n.lonDeg)} cy={Y(0)} r={3.5} className="l11-node" />)}
        <circle cx={X(now.lonDeg)} cy={Y(now.latDeg)} r={11} className="l11-now-halo" />
        <circle cx={X(now.lonDeg)} cy={Y(now.latDeg)} r={5} className="l11-now" />
      </g>
      <g transform={`translate(0 ${H + 26})`} className="l11-key">
        <text x="0" y="0">lat {now.latDeg.toFixed(2)}° · lon {now.lonDeg.toFixed(2)}° · {now.shadow ? "eclipse" : "sunlit"}</text>
        <text x={W} y="0" textAnchor="end">● ascending equator crossings · step ≈ {westStepDeg.toFixed(1)}° west per orbit</text>
      </g>
    </svg>
  );
}
