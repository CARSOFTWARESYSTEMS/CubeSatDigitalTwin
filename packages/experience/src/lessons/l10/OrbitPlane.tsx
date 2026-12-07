"use client";
// Lesson 10's orbital-plane view (perifocal frame, to scale): Earth at one focus, the ellipse with
// a, b and c = ae, periapsis and apoapsis, twelve sectors swept in equal times (Kepler's second
// law), the orbit coloured by speed (vis-viva), and the spacecraft at the current instant.
// Every point comes from packages/core/src/kepler.ts.
import { useId } from "react";
import { advance, apsides, elementsToState, keplerPeriod, orbitPath, visViva, type Elements } from "../../../../core/src/kepler";
import { R_EARTH } from "@cubetwin/core";

const PLANE = (el: Elements): Elements => ({ ...el, i: 0, raan: 0, argp: 0 });

export default function OrbitPlane({ el, t, sectors = 12, showAreas = true, compact = false }: { el: Elements; t: number; sectors?: number; showAreas?: boolean; compact?: boolean }) {
  const uid = useId().replace(/:/g, "");
  const pe = PLANE(el);
  const ap = apsides(pe);
  const T = keplerPeriod(pe.a);
  // Scale: the ellipse (and Earth) fit the box with a margin for labels.
  const W = 640, H = compact ? 460 : 520;
  const spanX = ap.raM + ap.rpM, spanY = 2 * pe.a * Math.sqrt(1 - pe.e * pe.e);
  const k = Math.min((W - 120) / spanX, (H - 120) / Math.max(spanY, 2 * R_EARTH));
  const cx = W / 2 + ((ap.raM - ap.rpM) / 2) * k; // focus (Earth) position; centre of ellipse is at W/2
  const cy = H / 2;
  const X = (x: number) => cx + x * k, Y = (y: number) => cy - y * k;
  const path = orbitPath(pe, 240);
  const vMin = ap.vaMs, vMax = ap.vpMs;
  const speedColor = (v: number) => { const f = vMax > vMin ? (v - vMin) / (vMax - vMin) : 0.5; return `hsl(${200 - f * 170}, 90%, ${58 + f * 6}%)`; };
  const segs = path.slice(0, -1).map((p, i) => {
    const q = path[i + 1]!;
    const r = Math.hypot(p[0], p[1]);
    const v = visViva(r, pe.a);
    return <line key={i} x1={X(p[0])} y1={Y(p[1])} x2={X(q[0])} y2={Y(q[1])} stroke={speedColor(v)} strokeWidth={3} strokeLinecap="round" />;
  });
  const sec = showAreas ? Array.from({ length: sectors }, (_, s) => {
    const pts = Array.from({ length: 9 }, (_, j) => elementsToState(advance({ ...pe, nu: 0 }, ((s + j / 8) / sectors) * T)).r);
    return <path key={s} d={`M ${X(0)} ${Y(0)} ${pts.map((p) => `L ${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join(" ")} Z`} className={`l10-sector ${s % 2 ? "b" : "a"}`} />;
  }) : null;
  const sc = elementsToState(advance(pe, t)).r;
  const scR = Math.hypot(sc[0], sc[1]);
  const centreX = X(-(ap.raM - ap.rpM) / 2);
  const b = pe.a * Math.sqrt(1 - pe.e * pe.e);
  return (
    <svg className="l10-plane" viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${uid}-t ${uid}-d`}>
      <title id={`${uid}-t`}>The orbit in its own plane, to scale, with Earth at one focus</title>
      <desc id={`${uid}-d`}>{`Semi-major axis ${(pe.a / 1000).toFixed(0)} km, eccentricity ${pe.e.toFixed(3)}. Perigee altitude ${((ap.rpM - R_EARTH) / 1000).toFixed(0)} km at ${(ap.vpMs / 1000).toFixed(2)} km/s; apogee altitude ${((ap.raM - R_EARTH) / 1000).toFixed(0)} km at ${(ap.vaMs / 1000).toFixed(2)} km/s. Period ${(T / 60).toFixed(1)} min. The ${sectors} shaded sectors are each swept in ${(T / sectors / 60).toFixed(1)} min.`}</desc>
      <defs>
        <radialGradient id={`${uid}-e`} cx="40%" cy="38%"><stop offset="0" stopColor="#5aa7ff" /><stop offset="0.7" stopColor="#1d4f91" /><stop offset="1" stopColor="#0d2547" /></radialGradient>
      </defs>
      {sec}
      <line x1={X(-ap.raM)} y1={cy} x2={X(ap.rpM)} y2={cy} className="l10-axis" />
      <line x1={centreX} y1={Y(b)} x2={centreX} y2={Y(-b)} className="l10-axis" />
      {segs}
      <circle cx={X(0)} cy={Y(0)} r={R_EARTH * k} fill={`url(#${uid}-e)`} />
      <circle cx={centreX} cy={cy} r={3} className="l10-centre" />
      <circle cx={X(ap.rpM)} cy={cy} r={5} className="l10-apsis" />
      <text x={Math.min(W - 8, X(ap.rpM) + 4)} y={cy + 22} textAnchor="end" className="l10-t">perigee</text>
      <text x={Math.min(W - 8, X(ap.rpM) + 4)} y={cy + 37} textAnchor="end" className="l10-t dim">{(ap.vpMs / 1000).toFixed(2)} km/s</text>
      <circle cx={X(-ap.raM)} cy={cy} r={5} className="l10-apsis" />
      <text x={Math.max(8, X(-ap.raM) - 4)} y={cy + 22} className="l10-t">apogee</text>
      <text x={Math.max(8, X(-ap.raM) - 4)} y={cy + 37} className="l10-t dim">{(ap.vaMs / 1000).toFixed(2)} km/s</text>
      {pe.e > 0.02 && <text x={(centreX + X(0)) / 2} y={cy + 16} textAnchor="middle" className="l10-t dim">c = ae = {(pe.a * pe.e / 1000).toFixed(0)} km</text>}
      <text x={centreX + 6} y={Y(b) + 14} className="l10-t dim">b = {(b / 1000).toFixed(0)} km</text>
      <line x1={X(0)} y1={Y(0)} x2={X(sc[0])} y2={Y(sc[1])} className="l10-rvec" />
      <circle cx={X(sc[0])} cy={Y(sc[1])} r={7} className="l10-sc" />
      <text x={X(sc[0]) + 10} y={Y(sc[1]) - 10} className="l10-t">r = {(scR / 1000).toFixed(0)} km</text>
      <g transform={`translate(16 ${H - 18})`} className="l10-key">
        <text x="0" y="0" className="l10-t dim">speed</text>
        {Array.from({ length: 24 }, (_, i) => <rect key={i} x={46 + i * 5} y={-9} width={5} height={10} fill={speedColor(vMin + (i / 23) * (vMax - vMin))} />)}
        <text x={46} y={14} className="l10-t dim">{(vMin / 1000).toFixed(2)}</text>
        <text x={166} y={14} textAnchor="end" className="l10-t dim">{(vMax / 1000).toFixed(2)} km/s</text>
        {showAreas && <text x={190} y={0} className="l10-t dim">each shaded sector: {(T / sectors / 60).toFixed(1)} min, equal area</text>}
      </g>
    </svg>
  );
}
