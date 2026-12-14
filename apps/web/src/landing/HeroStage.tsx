// Landing hero: the same CT-REF-3U model and Earth as the platform, posed by the
// engine's own trajectory (reference mission, Sun-pointing). Motion is the slow
// camera orbit plus a replay of the sunlit part of the computed orbit; nothing
// here computes or invents attitude. Loaded lazily so three.js never blocks the
// first paint.
import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Vector3 } from "three";
import { applyOverrides, orbitalPeriod, scenarioParameters, semiMajorAxis, type SimulationResult } from "@cubetwin/core";
import { SpacecraftStage, type EarthTextures } from "@cubetwin/three";
import { runSimulation } from "../../../../packages/experience/src/useSimulation";

/** Replay speed of the trajectory: simulated seconds per wall-clock second. */
const REPLAY = 5;
/** Length of the replayed stretch (s): Earth's limb stays in frame for this part of the sunlit arc. */
const WINDOW_S = 500;

/** Start of the replay (s after epoch): a sunlit stretch of the reference orbit with Earth's limb behind the spacecraft. Override with ?t0= for framing reviews. */
const START_S = 850;

function sunlitWindow(r: SimulationResult) {
  const s = r.samples;
  const q = typeof window !== "undefined" ? Number(new URLSearchParams(window.location.search).get("t0")) : NaN;
  const start = s[Math.min(s.length - 1, Math.round((Number.isFinite(q) && q > 0 ? q : START_S) / r.params.simulation.step))]!.t;
  const firstShadow = s.find((x) => x.t > start && x.shadow);
  return { start, end: Math.min(start + WINDOW_S, (firstShadow?.t ?? s.at(-1)!.t) - 120) };
}

/**
 * A slow camera drift around the framing the stage chose (±7° in azimuth, a little in height,
 * 48 s period). A camera move only: the spacecraft's attitude stays the engine's.
 */
function CameraDrift({ enabled }: { enabled: boolean }) {
  const { camera } = useThree();
  const base = useRef<Vector3 | null>(null);
  const up = useRef(new Vector3(0, 1, 0));
  const frames = useRef(0);
  useFrame(({ clock }) => {
    if (!enabled) return;
    // Wait a few frames so the stage's own framing has been applied before taking it as the base.
    if (frames.current++ < 4) return;
    if (!base.current) { base.current = camera.position.clone(); return; }
    const t = clock.elapsedTime;
    const a = 0.12 * Math.sin((2 * Math.PI * t) / 48);
    const p = base.current.clone().applyAxisAngle(up.current, a);
    p.y += 0.025 * Math.sin((2 * Math.PI * t) / 37);
    camera.position.copy(p);
    camera.lookAt(0, 0, 0);
  });
  return null;
}

/** Where the spacecraft stands in the picture (fractions of the stage, right and down positive) and how close it is. */
export interface Framing { x: number; y: number; distance: number }
const LANDING: Record<"wide" | "compact", Framing> = { wide: { x: 0.25, y: -0.04, distance: 1.12 }, compact: { x: 0, y: -0.12, distance: 1.22 } };

export default function HeroStage({ earth, reducedMotion, visible, compact, onReady, framing = LANDING }: {
  earth: EarthTextures; reducedMotion: boolean; visible: boolean; compact: boolean; onReady: () => void; framing?: Record<"wide" | "compact", Framing>;
}) {
  const view = compact ? framing.compact : framing.wide;
  const [result, setResult] = useState<SimulationResult | null>(null);
  const [t, setT] = useState<number | null>(null);
  const [fading, setFading] = useState(false);
  const win = useRef<{ start: number; end: number } | null>(null);
  const tRef = useRef(0);

  useEffect(() => {
    let alive = true;
    const base = scenarioParameters("nominal");
    const period = orbitalPeriod(semiMajorAxis(base.orbit.altitude));
    runSimulation(applyOverrides(base, { simulation: { duration: period } })).then((r) => {
      if (!alive) return;
      win.current = sunlitWindow(r);
      tRef.current = win.current.start;
      setResult(r);
      setT(win.current.start);
      onReady();
    });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Replay the sunlit arc; at its end fade out, restart at the beginning, fade in.
  // The replay is slow (Earth turns about 0.3°/s relative to the spacecraft), so the
  // trajectory time is pushed to React at 15 Hz; the camera drift stays per-frame.
  // Measured: per-frame updates cost about 2.7 ms of script per frame at 1440 × 900.
  useEffect(() => {
    if (!result || reducedMotion || !visible) return;
    let raf = 0, last = performance.now(), lastPush = 0, restartAt = 0;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const w = win.current!;
      if (restartAt) {
        if (now >= restartAt) { restartAt = 0; tRef.current = w.start; lastPush = now; setT(w.start); setFading(false); }
      } else {
        let next = tRef.current + dt * REPLAY;
        if (next >= w.end) { next = w.end; restartAt = now + 700; setFading(true); }
        tRef.current = next;
        if (now - lastPush >= 1000 / 15 || restartAt) { lastPush = now; setT(next); }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [result, reducedMotion, visible]);

  if (!result || t === null) return null;
  return (
    <div className={`lp-stage-canvas${fading ? " fading" : ""}`}>
      <SpacecraftStage
        result={result} t={t} earth={earth} quality={compact ? "low" : "high"}
        subjectOffset={view.x} subjectOffsetY={view.y} heroDistance={view.distance}
        autoRotate={false} reducedMotion={reducedMotion}
        frameloop={visible ? "always" : "never"} showPowerFlow={false} interactive={false}
        label="The CT-REF-3U reference CubeSat in orbit above Earth, lit by the Sun, rendered live from the CubeTwin engine's trajectory."
      >
        <CameraDrift enabled={!reducedMotion && visible} />
      </SpacecraftStage>
    </div>
  );
}
