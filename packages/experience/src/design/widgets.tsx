"use client";
// Engineering widgets of the design system. They draw engine values; they compute no physics.
import type { SimulationResult } from "@cubetwin/core";

/**
 * Arc gauge for a fraction in [0, 1] (state of charge). Markers show thresholds (reserve, safe-mode
 * entry); the state word next to the value says whether the battery is charging or discharging, so
 * the meaning never depends on colour alone.
 */
export function Gauge({ value, markers = [], tone, label, state }: {
  value: number; markers?: { at: number; label: string }[]; tone: "charge" | "discharge" | "idle"; label: string; state: string;
}) {
  const W = 220, H = 128, cx = 110, cy = 112, r = 92, sw = 12;
  const a = (f: number) => Math.PI * (1 - Math.min(1, Math.max(0, f)));
  const pt = (f: number, rr = r) => [cx + rr * Math.cos(a(f)), cy - rr * Math.sin(a(f))] as const;
  const arc = (f0: number, f1: number) => { const [x0, y0] = pt(f0), [x1, y1] = pt(f1); return `M${x0.toFixed(2)},${y0.toFixed(2)} A${r},${r} 0 0 1 ${x1.toFixed(2)},${y1.toFixed(2)}`; };
  const color = tone === "charge" ? "var(--ct-charge)" : tone === "discharge" ? "var(--ct-discharge)" : "var(--ct-ink-2)";
  return (
    <figure className="ct-gauge-fig" aria-label={`${label}: ${(value * 100).toFixed(1)} percent, ${state}`} role="img">
      <svg className="ct-gauge" viewBox={`0 0 ${W} ${H}`}>
        <path d={arc(0, 1)} className="ct-gauge-track" strokeWidth={sw} strokeLinecap="round" fill="none" />
        <path d={arc(0, Math.max(0.001, value))} stroke={color} strokeWidth={sw} strokeLinecap="round" fill="none" style={{ filter: "drop-shadow(0 0 8px rgba(255,255,255,0.08))" }} />
        {markers.map((m) => { const [x0, y0] = pt(m.at, r - 14), [x1, y1] = pt(m.at, r + 14); return <line key={m.label} x1={x0} y1={y0} x2={x1} y2={y1} stroke="var(--ct-warning)" strokeWidth={2} strokeLinecap="round"><title>{m.label}</title></line>; })}
      </svg>
      <figcaption>
        <span className="ct-gauge-value">{(value * 100).toFixed(1)}<small>%</small></span>
        <span className={`ct-gauge-state ${tone}`}>{tone === "charge" ? "▲" : tone === "discharge" ? "▼" : "■"} {state}</span>
      </figcaption>
    </figure>
  );
}

/**
 * The orbit seen from above its plane: the engine's eclipse arc (from the samples' shadow flags),
 * the spacecraft at the engine's argument of latitude, and the direction to the Sun.
 */
export function OrbitTracker({ result, t, size = 180 }: { result: SimulationResult; t: number; size?: number }) {
  const c = size / 2, r = size * 0.36, re = size * 0.17;
  const T = result.metrics.periodS;
  const orbitNo = Math.floor(Math.min(t, result.samples.at(-1)!.t) / T) + 1;
  const ss = result.samples.filter((s) => s.orbit === orbitNo);
  const cur = result.samples.reduce((b, s) => (Math.abs(s.t - t) < Math.abs(b.t - t) ? s : b), result.samples[0]!);
  const at = (u: number, rr = r) => [c + rr * Math.cos(u), c - rr * Math.sin(u)] as const;
  // Eclipse arc: consecutive shadowed samples of this orbit.
  const shadowU = ss.filter((s) => s.shadow).map((s) => s.u);
  let arc = "";
  if (shadowU.length > 1) {
    const u0 = shadowU[0]!, u1 = shadowU.at(-1)!;
    const span = ((u1 - u0) + 2 * Math.PI) % (2 * Math.PI);
    const [x0, y0] = at(u0), [x1, y1] = at(u1);
    arc = `M${x0},${y0} A${r},${r} 0 ${span > Math.PI ? 1 : 0} 0 ${x1},${y1}`;
  }
  const mid = shadowU.length ? shadowU[Math.floor(shadowU.length / 2)]! : null;
  const [sx, sy] = at(cur.u);
  return (
    <svg className="ct-orbit-tracker" viewBox={`0 0 ${size} ${size}`} role="img"
      aria-label={`Orbit ${orbitNo}: spacecraft at argument of latitude ${((cur.u * 180) / Math.PI).toFixed(0)} degrees, ${cur.shadow ? "in eclipse" : "in sunlight"}.`}>
      <defs>
        <radialGradient id="ct-earth-g" cx="40%" cy="38%" r="70%"><stop offset="0%" stopColor="#2a5a8c" /><stop offset="70%" stopColor="#0d2238" /><stop offset="100%" stopColor="#081521" /></radialGradient>
      </defs>
      <circle cx={c} cy={c} r={r + 14} fill="none" stroke="rgba(255,255,255,0.05)" />
      <circle cx={c} cy={c} r={r} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={1.2} />
      {arc && <path d={arc} fill="none" stroke="#6b7486" strokeWidth={5} strokeLinecap="round" strokeDasharray="2 3" />}
      <circle cx={c} cy={c} r={re} fill="url(#ct-earth-g)" stroke="rgba(124,200,255,0.35)" />
      {mid !== null && (() => { const [ax, ay] = at(mid + Math.PI, r + 10); const [bx, by] = at(mid + Math.PI, r + 26); return <g><line x1={ax} y1={ay} x2={bx} y2={by} stroke="var(--ct-solar)" strokeWidth={1.6} /><circle cx={bx} cy={by} r={4} fill="var(--ct-solar)" /></g>; })()}
      <circle cx={sx} cy={sy} r={9} fill={cur.shadow ? "rgba(107,116,134,0.3)" : "rgba(255,138,61,0.25)"} />
      <circle cx={sx} cy={sy} r={4.5} fill={cur.shadow ? "#9aa6b8" : "#fff"} stroke="#0b0d10" strokeWidth={1.5} />
    </svg>
  );
}
