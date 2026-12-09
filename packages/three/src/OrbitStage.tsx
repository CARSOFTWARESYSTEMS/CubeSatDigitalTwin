import { TrackedOrbitControls } from "./TrackedOrbitControls";
// Orbit view: Earth, the engine's orbit path for the current orbit (sunlit and
// eclipse arcs from the engine's shadow flag), the Sun direction, the engine's
// cylindrical shadow, and CT-REF-3U at time t with the engine's attitude.
// Scene unit: 1 = 1000 km. Earth and the orbit are to scale; the spacecraft is
// enlarged (a 34 cm spacecraft would be invisible), and the scene says so.
// Everything comes from the stored trajectory; this file computes no physics.
import { Line, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { ACESFilmicToneMapping, ArrowHelper, CanvasTexture, CylinderGeometry, MeshBasicMaterial, Quaternion, SpriteMaterial, Vector3 } from "three";
import { positionAt, quaternionAt, R_EARTH, sampleIndexAt, type SimulationResult } from "@cubetwin/core";
import CubeSat from "./CubeSat";
import Earth, { type EarthTextures } from "./Earth";
import { bodyQuaternionToScene, eciToScene } from "./frames";
import { Stars, SunGlow } from "./Space";
import { trackRendererListeners } from "./releaseRenderer";

/** Metres to scene units. */
export const ORBIT_SCALE = 1e-6;
/** Enlargement of the spacecraft model in the orbit view (display only). */
export const SPACECRAFT_ENLARGEMENT = 2e6;

export interface OrbitStageProps {
  result: SimulationResult;
  t: number;
  earth: EarthTextures | null;
  label: string;
  quality?: "high" | "low";
  className?: string;
  reducedMotion?: boolean;
  /** Draw the engine's cylindrical Earth shadow (L1 eclipse model). */
  showShadowCylinder?: boolean;
  /** Hide the spacecraft (keynote build: Earth and orbit first). */
  showSpacecraft?: boolean;
  /** Draw the orbit path. */
  showOrbit?: boolean;
  /** Fixed camera position (scene units); otherwise a framing derived from the orbit plane. */
  cameraPosition?: [number, number, number];
  autoRotate?: boolean;
  /**
   * "plane": almost straight down the orbit normal, the whole orbit visible (default).
   * "terminator": an establishing shot across the day-night terminator, 25° above the orbit plane.
   */
  framing?: "plane" | "terminator";
  /** Shift the subject horizontally (fraction of width, positive = right) to leave room for text. */
  subjectOffset?: number;
  /** Hide the scale note (when the page states it elsewhere). */
  hideNote?: boolean;
  /** Render loop: "never" pauses rendering (e.g. the view is scrolled out of sight). Default "always". */
  frameloop?: "always" | "never";
}

interface Arc { points: Vector3[]; shadow: boolean }

/** Splits the samples of one orbit into sunlit and eclipse arcs (scene units). */
function orbitArcs(result: SimulationResult, orbit: number): Arc[] {
  const samples = result.samples;
  const arcs: Arc[] = [];
  let cur: Arc | null = null;
  for (const s of samples) {
    if (s.orbit < orbit) continue;
    if (s.orbit > orbit) break;
    const p = eciToScene(s.r, ORBIT_SCALE);
    if (!cur || cur.shadow !== s.shadow) {
      // Start the new arc at the previous arc's last point so the path has no gaps.
      cur = { points: cur ? [cur.points.at(-1)!.clone(), p] : [p], shadow: s.shadow };
      arcs.push(cur);
    } else cur.points.push(p);
  }
  return arcs.filter((a) => a.points.length > 1);
}

function Framing({ normal, sun, fixed, mode }: { normal: Vector3; sun: Vector3; fixed?: [number, number, number]; mode: "plane" | "terminator" }) {
  const { camera, size, controls } = useThree();
  const aspect = size.width / Math.max(1, size.height);
  const base = fixed ? fixed.join(",") : `${mode}|${normal.toArray().map((x) => x.toFixed(3)).join(",")}`;
  const key = `${base}|${aspect.toFixed(2)}`;
  // Once the user has moved the camera, a change of aspect alone (window resize, entering or leaving
  // full screen) keeps their view instead of snapping back to the default framing.
  const touched = useRef(false), framed = useRef<string | null>(null);
  useEffect(() => {
    const c = controls as unknown as { addEventListener?: (t: string, f: () => void) => void; removeEventListener?: (t: string, f: () => void) => void } | null;
    if (!c?.addEventListener) return;
    const on = () => { touched.current = true; };
    c.addEventListener("start", on);
    return () => c.removeEventListener?.("start", on);
  }, [controls]);
  useEffect(() => {
    if (framed.current === base && touched.current) return;
    framed.current = base; touched.current = false;
    if (fixed) camera.position.set(...fixed);
    else if (mode === "terminator") {
      // Look across the terminator from 25° above the orbit plane: day on one side, night lights on the other.
      const n = normal.y < 0 ? normal.clone().negate() : normal.clone();
      const side = new Vector3().crossVectors(n, sun).normalize();
      const dir = side.multiplyScalar(Math.cos(0.5)).addScaledVector(n, Math.sin(0.5)).addScaledVector(sun, 0.22).normalize();
      camera.position.copy(dir.multiplyScalar(33 / Math.min(1, aspect)));
    } else {
      // At true scale a 500 km orbit is only 8 % wider than Earth, so an oblique view hides
      // the far arc behind the globe. Look almost straight down the orbit normal (4° tilt
      // towards the Sun) and back off on narrow screens so the whole orbit fits.
      const n = normal.y < 0 ? normal.clone().negate() : normal.clone();
      const inPlaneSun = sun.clone().addScaledVector(n, -sun.dot(n));
      if (inPlaneSun.lengthSq() < 1e-6) inPlaneSun.set(1, 0, 0);
      const dir = n.multiplyScalar(Math.cos(0.07)).addScaledVector(inPlaneSun.normalize(), Math.sin(0.07)).normalize();
      // Keep the default up axis (OrbitControls is built around it); nudge an exactly polar view off the pole.
      if (Math.abs(dir.y) > 0.995) dir.add(new Vector3(0.1, 0, 0)).normalize();
      camera.position.copy(dir.multiplyScalar(29 / Math.min(1, aspect * 1.05)));
    }
    camera.lookAt(0, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, key]);
  return null;
}

/** Frames the subject off-centre with a camera view offset (no change to the scene itself). */
function ViewOffset({ fraction }: { fraction: number }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as import("three").PerspectiveCamera;
    if (!cam.isPerspectiveCamera) return;
    if (fraction && size.width >= 900) cam.setViewOffset(size.width, size.height, -fraction * size.width, 0, size.width, size.height);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    return () => { cam.clearViewOffset(); cam.updateProjectionMatrix(); };
  }, [camera, size.width, size.height, fraction]);
  return null;
}

/** A ring that marks the spacecraft's position (the enlarged model is still only a few pixels). */
function Marker({ lit }: { lit: boolean }) {
  const mat = useMemo(() => {
    if (typeof document === "undefined") return new SpriteMaterial({ color: "#ffd166" });
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    g.strokeStyle = "rgba(255,255,255,0.95)";
    g.lineWidth = 7;
    g.beginPath();
    g.arc(64, 64, 52, 0, Math.PI * 2);
    g.stroke();
    return new SpriteMaterial({ map: new CanvasTexture(c), transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  }, []);
  useEffect(() => () => { mat.map?.dispose(); mat.dispose(); }, [mat]);
  mat.color.set(lit ? "#ffd166" : "#cbd5e1");
  return <sprite material={mat} scale={[1.5, 1.5, 1]} renderOrder={20} />;
}

/**
 * The shadow cylinder starts in the terminator plane, where its wall touches the Earth. A 64-sided
 * cylinder drawn with its corners on the Earth's radius has flat faces 0.12 % inside it, which dip in and
 * out of the Earth's mesh near the terminator and cut a scalloped edge into the shadow. The faces are
 * placed on the radius instead (corners at R / cos(π/64)), so the wall never enters the sphere.
 * The engine's shadow test is unchanged; this is the drawing only.
 */
const SHADOW_SIDES = 64;
function ShadowCylinder({ sun }: { sun: Vector3 }) {
  const length = 26;
  const geo = useMemo(() => {
    const r = (R_EARTH * ORBIT_SCALE) / Math.cos(Math.PI / SHADOW_SIDES);
    return new CylinderGeometry(r, r, length, SHADOW_SIDES, 1, true);
  }, []);
  const mat = useMemo(() => new MeshBasicMaterial({ color: "#1e3a5f", transparent: true, opacity: 0.28, depthWrite: false }), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), sun.clone().negate());
  const pos = sun.clone().multiplyScalar(-length / 2);
  return <mesh geometry={geo} material={mat} quaternion={q} position={pos} renderOrder={1} />;
}

function OrbitScene(p: OrbitStageProps) {
  const s = p.result.samples[sampleIndexAt(p.result.samples, p.t)]!;
  const r = eciToScene(positionAt(p.result, p.t), ORBIT_SCALE);
  const orientation = bodyQuaternionToScene(quaternionAt(p.result, p.t));
  const sun = eciToScene(s.sunDir).normalize();
  const orbit = s.orbit;
  const result = p.result;
  const arcs = useMemo(() => orbitArcs(result, orbit), [result, orbit]);
  const normal = useMemo(() => {
    const a = arcs[0]?.points[0], b = arcs[0]?.points[1];
    return a && b ? new Vector3().crossVectors(a, b).normalize() : new Vector3(0, 1, 0);
  }, [arcs]);
  const sunArrow = useMemo(() => new ArrowHelper(new Vector3(1, 0, 0), new Vector3(0, 0, 0), 9.2, 0xffd166, 0.6, 0.3), []);
  useEffect(() => () => { sunArrow.line.geometry.dispose(); sunArrow.cone.geometry.dispose(); }, [sunArrow]);
  sunArrow.setDirection(sun);
  const scModel = SPACECRAFT_ENLARGEMENT * ORBIT_SCALE;
  // The lights reach only the spacecraft model (Earth, orbit, stars and arrows are unlit materials). In the
  // engine's eclipse (its shadow flag) the spacecraft receives no direct sunlight: the Sun light is off and
  // the sky fill is dimmed, as in the close-up stage. The L1 shadow is cylindrical, so the change is immediate.
  const lit = !s.shadow;
  return (
    <>
      <Framing normal={normal} sun={sun} fixed={p.cameraPosition} mode={p.framing ?? "plane"} />
      <ViewOffset fraction={p.subjectOffset ?? 0} />
      <ambientLight intensity={0.08} />
      <hemisphereLight args={["#9cc4ff", "#0b1220", lit ? 0.55 : 0.22]} />
      <directionalLight position={sun.clone().multiplyScalar(100)} intensity={lit ? 2.6 : 0} color="#fff4e0" />
      <Stars radius={900} count={p.quality === "low" ? 1500 : 4000} />
      <SunGlow direction={sun} distance={700} size={60} visible />
      <Earth radius={R_EARTH * ORBIT_SCALE} sunDir={sun} textures={p.earth} segments={p.quality === "low" ? 96 : 160} clouds={p.quality !== "low"} />
      {p.showShadowCylinder !== false && <ShadowCylinder sun={sun} />}
      <primitive object={sunArrow} />
      {p.showOrbit !== false && arcs.map((a, i) => (
        <Line key={i} points={a.points} color={a.shadow ? "#94a3b8" : "#22d3ee"} lineWidth={a.shadow ? 2.4 : 3.2} dashed={a.shadow} dashSize={0.3} gapSize={0.2} />
      ))}
      {p.showSpacecraft !== false && (
        <group position={r}>
          <group quaternion={orientation} scale={scModel}>
            <CubeSat reducedMotion={p.reducedMotion} showHarness={false} quality="low" />
          </group>
          <Marker lit={!s.shadow} />
        </group>
      )}
    </>
  );
}

export default function OrbitStage(p: OrbitStageProps) {
  const maxDpr = Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, p.quality === "low" ? 1.25 : 1.5);
  const [dpr, setDpr] = useState(maxDpr);
  return (
    <div className={p.className} role="img" aria-label={p.label} style={{ position: "relative", width: "100%", height: "100%" }}>
      <Canvas
        frameloop={p.frameloop ?? "always"}
        dpr={dpr}
        gl={{ antialias: true, powerPreference: "high-performance" }}
        // near/far: the nearest geometry is > 1 unit (1000 km) from the camera (zoom limit 9 units, orbit radius
        // ~6.9 units) and the star sphere (radius 900) stays inside 1200 at the 70-unit zoom limit. The ratio
        // fell from 150 000 (near 0.02, far 3000) to 2400: ~60x finer depth steps on the spacecraft.
        camera={{ position: p.cameraPosition ?? [0, 12, 22], fov: 36, near: 0.5, far: 1200 }}
        onCreated={({ gl, scene }) => { trackRendererListeners(gl); gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; scene.background = null; }}
      >
        <PerformanceMonitor flipflops={3} bounds={(refresh) => [Math.min(57, refresh - 3), refresh + 1]} onDecline={() => setDpr((d) => Math.max(1, d - 0.25))} onIncline={() => setDpr((d) => Math.min(maxDpr, d + 0.25))} onFallback={() => setDpr(1)} />
        <OrbitScene {...p} />
        <TrackedOrbitControls modelName="orbit" makeDefault enablePan={false} minDistance={9} maxDistance={70} autoRotate={p.autoRotate && !p.reducedMotion} autoRotateSpeed={0.3} enableDamping />
      </Canvas>
      {!p.hideNote && <div aria-hidden="true" style={{ position: "absolute", right: 10, bottom: 8, pointerEvents: "none", font: "11px/1.3 system-ui, sans-serif", color: "#94a3b8", textAlign: "right" }}>
        Earth and orbit to scale · spacecraft enlarged ≈{(SPACECRAFT_ENLARGEMENT / 1e6).toFixed(1)} million × · dark cylinder: L1 cylindrical shadow
      </div>}
    </div>
  );
}
