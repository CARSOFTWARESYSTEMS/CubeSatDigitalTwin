"use client";
// Renders the 3D stage when WebGL is available; otherwise a labelled schematic,
// so every slide stays understandable without 3D.
import type { ReactNode } from "react";
import type { SlideCtx } from "./types";

export function StageOrFallback({ ctx, label, children }: { ctx: SlideCtx; label: string; children: ReactNode }) {
  if (ctx.webgl) return <div className="ctk-stage">{children}</div>;
  return (
    <div className="ctk-stage ctk-fallback" role="img" aria-label={`${label} (3D unavailable: schematic shown)`}>
      <svg viewBox="0 0 400 260" aria-hidden="true">
        <circle cx="200" cy="560" r="380" fill="#0b2545" stroke="#38bdf8" strokeOpacity="0.4" />
        <g transform="translate(170 60) rotate(-18)">
          <rect x="0" y="0" width="60" height="150" fill="#1d3a7a" stroke="#cbd5e1" />
          {[0, 1, 2, 3].map((r) => [0, 1].map((c) => <rect key={`${r}${c}`} x={6 + c * 26} y={8 + r * 35} width="22" height="30" fill="#0f2557" stroke="#94a3b8" strokeWidth="0.5" />))}
        </g>
      </svg>
      <p>3D is unavailable in this browser. The numbers and charts on this slide come from the same engine.</p>
    </div>
  );
}
