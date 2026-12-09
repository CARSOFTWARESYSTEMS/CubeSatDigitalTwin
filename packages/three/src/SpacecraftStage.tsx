import { TrackedOrbitControls } from "./TrackedOrbitControls";
// Close-up stage at TRUE scale (metres): the spacecraft at the origin, Earth at
// its real distance and size in the nadir direction, the Sun along the engine's
// Sun vector. Everything comes from the stored trajectory at time t; this file
// computes no orbit, attitude or power.
import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { ACESFilmicToneMapping, ArrowHelper, Color, Group, PMREMGenerator, Quaternion, Vector3 } from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { positionAt, quaternionAt, R_EARTH, sampleIndexAt, type SimulationResult } from "@cubetwin/core";
import { useAdaptiveQuality } from "./adaptive";
import CubeSat, { type CubeSatProps, type PowerFlows } from "./CubeSat";
import Earth, { type EarthTextures } from "./Earth";
import { bodyQuaternionToScene, eciToScene } from "./frames";
import { setElementTransform, setSceneEnvironment } from "./mutate";
import { Stars, SunGlow } from "./Space";
import { temperatureColor, THERMAL_GRADIENT_CSS, THERMAL_RANGE_C } from "./thermal";
import { trackRendererListeners } from "./releaseRenderer";

export interface StageProps extends Omit<CubeSatProps, "flows"> {
  result: SimulationResult;
  t: number;
  earth: EarthTextures | null;
  showPowerFlow?: boolean;
  showSunVector?: boolean;
  quality?: "high" | "low";
  cameraPosition?: [number, number, number];
  children?: ReactNode;
  autoRotate?: boolean;
  className?: string;
  /** Accessible description of the scene for screen readers. */
  label: string;
  /** Shift the subject horizontally (fraction of width, positive = right) to leave room for text. */
  subjectOffset?: number;
  /** Shift the subject vertically (fraction of height, positive = down). */
  subjectOffsetY?: number;
  /** Camera distance (m) of the default hero framing; default 0.78. */
  heroDistance?: number;
  /**
   * false: a picture, not a control. No camera controls and no pointer or touch handling, so
   * wheel and swipe gestures scroll the page (e.g. a full-screen hero). Default true.
   */
  interactive?: boolean;
  /** Render loop: "never" pauses rendering (e.g. a hero scrolled out of view). Default "always". */
  frameloop?: "always" | "demand" | "never";
  /** Camera preset relative to the spacecraft body (applied when it changes; the user can still orbit). */
  viewPreset?: ViewPreset;
  /** Outward normals of the four long faces, coloured by the engine's cos θ, with DOM labels. */
  showFaceNormals?: boolean;
  /** One-node thermal view: the whole spacecraft in the colour of the engine's node temperature. */
  thermalView?: boolean;
}

/** Body-frame face centres and outward normals of the four long (cell-carrying) faces, in engine face order. */
const LONG_FACES: { id: string; c: [number, number, number]; n: [number, number, number] }[] = [
  { id: "+X", c: [0.0516, 0, 0], n: [1, 0, 0] },
  { id: "-X", c: [-0.0516, 0, 0], n: [-1, 0, 0] },
  { id: "+Y", c: [0, 0.0516, 0], n: [0, 1, 0] },
  { id: "-Y", c: [0, -0.0516, 0], n: [0, -1, 0] },
];
const NORMAL_LEN = 0.1;

/** Arrows along each long-face normal. Colour: gold when lit (cos θ > 0), slate when facing away. */
function FaceNormals({ cos, shadow }: { cos: number[]; shadow: boolean }) {
  const arrows = useMemo(() => LONG_FACES.map((f) => new ArrowHelper(new Vector3(...f.n), new Vector3(...f.c), NORMAL_LEN, 0x94a3b8, 0.018, 0.009)), []);
  useEffect(() => () => arrows.forEach((a) => { a.line.geometry.dispose(); a.cone.geometry.dispose(); }), [arrows]);
  arrows.forEach((a, i) => a.setColor((cos[i] ?? 0) > 1e-6 && !shadow ? 0xffd166 : 0x64748b));
  return <>{arrows.map((a, i) => <primitive key={LONG_FACES[i]!.id} object={a} />)}</>;
}

/** Projects the label anchors (normal tips, body frame) to the overlay every frame; writes styles directly, no React state. */
function LabelProjector({ group, els }: { group: RefObject<Group | null>; els: RefObject<(HTMLDivElement | null)[]> }) {
  const { camera, size } = useThree();
  const v = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const g = group.current;
    if (!g) return;
    LONG_FACES.forEach((f, i) => {
      const el = els.current?.[i];
      if (!el) return;
      v.set(f.c[0] + f.n[0] * (NORMAL_LEN + 0.025), f.c[1] + f.n[1] * (NORMAL_LEN + 0.025), f.c[2]).applyMatrix4(g.matrixWorld).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width, y = (-v.y * 0.5 + 0.5) * size.height;
      setElementTransform(el, `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`, v.z < 1 && v.z > -1 ? "1" : "0");
    });
  });
  return null;
}

export function Environment({ intensity, background = "#02040a" }: { intensity: number; background?: string | null }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    setSceneEnvironment(scene, env, intensity, background ? new Color(background) : null);
    return () => { env.dispose(); pmrem.dispose(); setSceneEnvironment(scene, null, 1, null); };
  }, [gl, scene, intensity, background]);
  return null;
}

export function flowsAt(result: SimulationResult, t: number): PowerFlows {
  const s = result.samples[sampleIndexAt(result.samples, t)]!;
  const conv = result.params.solar.conversionEfficiency;
  const [px, mx, py, my] = s.pvPerFaceW;
  return { faceW: { px: (px ?? 0) * conv, mx: (mx ?? 0) * conv, py: (py ?? 0) * conv, my: (my ?? 0) * conv }, chargeW: s.chargeW, dischargeW: s.dischargeW, servedW: s.servedW };
}

/** Hero camera: once per mount, place the camera on the sunlit side, 35 degrees off the Sun line (a framing choice). */
function heroPosition(sun: Vector3, distance = 0.78) {
  const up = new Vector3(0, 1, 0);
  const side = new Vector3().crossVectors(sun, up).normalize();
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  return sun.clone().multiplyScalar(Math.cos(0.62)).addScaledVector(side, Math.sin(0.62)).addScaledVector(up, 0.28).normalize().multiplyScalar(distance);
}

function HeroCamera({ sun, enabled, distance }: { sun: Vector3; enabled: boolean; distance?: number }) {
  const { camera } = useThree();
  const done = useRef(false);
  useEffect(() => {
    if (!enabled || done.current) return;
    camera.position.copy(heroPosition(sun, distance));
    camera.lookAt(0, 0, 0);
    done.current = true;
  }, [camera, sun, enabled, distance]); // runs once per mount: `done` stops later runs
  return null;
}

export type ViewPreset = "hero" | "top" | "side" | "front";
/** Body-frame viewing directions: top looks down the long axis (+Z), side along the +X face normal, front along +Y. */
const PRESET_DIR: Record<Exclude<ViewPreset, "hero">, [number, number, number]> = { top: [0.02, 0.02, 1], side: [1, 0.03, 0.08], front: [0.03, 1, 0.08] };

/** Moves the camera when the preset changes, relative to the spacecraft's attitude at that moment. */
function PresetCamera({ preset, orientation, sun }: { preset: ViewPreset; orientation: Quaternion; sun: Vector3 }) {
  const { camera, controls } = useThree();
  const latest = useRef({ orientation, sun });
  useEffect(() => { latest.current = { orientation, sun }; });
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; if (preset === "hero") return; }
    const { orientation: q, sun: s } = latest.current;
    const pos = preset === "hero" ? heroPosition(s) : new Vector3(...PRESET_DIR[preset]).normalize().applyQuaternion(q).multiplyScalar(0.62);
    camera.position.copy(pos);
    camera.lookAt(0, 0, 0);
    (controls as unknown as { update?: () => void } | null)?.update?.();
  }, [preset, camera, controls]);
  return null;
}

/** Frames the subject off-centre with a camera view offset (no change to the scene itself). */
function ViewOffset({ fraction, fractionY = 0 }: { fraction: number; fractionY?: number }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as import("three").PerspectiveCamera;
    if (!cam.isPerspectiveCamera) return;
    const narrow = size.width < 900;
    if ((fraction || fractionY) && !narrow) cam.setViewOffset(size.width, size.height, -fraction * size.width, -fractionY * size.height, size.width, size.height);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    return () => { cam.clearViewOffset(); cam.updateProjectionMatrix(); };
  }, [camera, size.width, size.height, fraction, fractionY]);
  return null;
}

// The refs arrive as separate props (not inside `p`), so reading `p.*` during render is not a ref read.
function SceneContent({ bodyGroup, labelEls, ...p }: StageProps & { bodyGroup: RefObject<Group | null>; labelEls: RefObject<(HTMLDivElement | null)[]> }) {
  const s = p.result.samples[sampleIndexAt(p.result.samples, p.t)]!;
  const r = positionAt(p.result, p.t);
  const q = quaternionAt(p.result, p.t);
  // Cheap per-render conversions of engine state (the renderer only maps frames; it computes no physics).
  const earthCenter = eciToScene([-r[0], -r[1], -r[2]]);
  const sun = eciToScene(s.sunDir).normalize();
  const sunFromEarth = sun;
  const orientation = bodyQuaternionToScene(q);
  const arrow = useMemo(() => new ArrowHelper(new Vector3(1, 0, 0), new Vector3(0, 0, 0), 0.32, 0xffd166, 0.04, 0.02), []);
  arrow.setDirection(sun);
  const lit = !s.shadow;
  return (
    <>
      <HeroCamera sun={sun} enabled={!p.cameraPosition} distance={p.heroDistance} />
      {p.viewPreset && <PresetCamera preset={p.viewPreset} orientation={orientation} sun={sun} />}
      <ViewOffset fraction={p.subjectOffset ?? 0} fractionY={p.subjectOffsetY ?? 0} />
      <Environment intensity={0.42} />
      <ambientLight intensity={0.05} />
      <directionalLight position={sun.clone().multiplyScalar(10)} intensity={lit ? 3.2 : 0} color="#fff4e0" />
      <directionalLight position={earthCenter.clone().normalize().multiplyScalar(10)} intensity={lit ? 0.35 : 0.08} color="#7aa7ff" />
      <Stars radius={4.5e7} count={p.quality === "low" ? 1500 : 4500} />
      <SunGlow direction={sun} distance={4e7} size={2.4e6} visible={lit} />
      <group position={earthCenter}>
        <Earth radius={R_EARTH} sunDir={sunFromEarth} textures={p.earth} segments={p.quality === "low" ? 96 : 192} clouds={p.quality !== "low"} />
      </group>
      <group quaternion={orientation} ref={bodyGroup}>
        <CubeSat {...p} flows={p.showPowerFlow ? flowsAt(p.result, p.t) : null} uniformColor={p.thermalView ? temperatureColor(s.temperatureK - 273.15) : p.uniformColor ?? null} />
        {p.showFaceNormals && <FaceNormals cos={s.faceCos} shadow={s.shadow} />}
      </group>
      {p.showFaceNormals && <LabelProjector group={bodyGroup} els={labelEls} />}
      {p.showSunVector && <primitive object={arrow} />}
      {p.children}
    </>
  );
}

export default function SpacecraftStage(p: StageProps) {
  // Adaptive resolution: start at the tier's maximum pixel ratio and step down (to 1)
  // when the measured frame rate falls below the display's refresh bounds.
  // Never above the device's own pixel ratio (a fixed dpr value is absolute).
  const maxDpr = Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, p.quality === "low" ? 1.25 : 1.5); // 1.5: measured 60 fps at DPR 2 on an M1 (1.75 measured 53–54 fps)
  const q = useAdaptiveQuality(maxDpr);
  const bodyGroup = useRef<Group>(null);
  const labelEls = useRef<(HTMLDivElement | null)[]>([]);
  const s = p.result.samples[sampleIndexAt(p.result.samples, p.t)]!;
  const tempC = s.temperatureK - 273.15;
  return (
    <div className={p.className} role="img" aria-label={p.label} style={{ position: "relative", width: "100%", height: "100%" }}>
      <Canvas
        frameloop={p.frameloop ?? "always"}
        dpr={q.dpr}
        gl={{ antialias: true, logarithmicDepthBuffer: true, powerPreference: "high-performance" }}
        camera={{ position: p.cameraPosition ?? [0.62, 0.22, 0.7], fov: 38, near: 0.01, far: 6e7 }}
        onCreated={({ gl }) => { trackRendererListeners(gl); gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; }}
        onPointerMissed={() => p.onSelect?.(null)}
        style={p.interactive === false ? { pointerEvents: "none", touchAction: "auto" } : undefined}
      >
        <PerformanceMonitor flipflops={3} bounds={(refresh) => [Math.min(57, refresh - 3), refresh + 1]} onDecline={q.onDecline} onIncline={q.onIncline} onFallback={q.onFallback} />
        <SceneContent {...p} shading={p.shading ?? q.shading} bodyGroup={bodyGroup} labelEls={labelEls} />
        {p.interactive !== false && <TrackedOrbitControls makeDefault enablePan={false} minDistance={0.22} maxDistance={4} autoRotate={p.autoRotate && !p.reducedMotion} autoRotateSpeed={0.35} enableDamping />}
      </Canvas>
      {p.showFaceNormals && (
        <div aria-hidden="true" style={{ position: "absolute", inset: 0, pointerEvents: "none", overflow: "hidden" }}>
          {LONG_FACES.map((f, i) => (
            <div key={f.id} ref={(el) => { labelEls.current[i] = el; }} className="ctk-normal-label"
              style={{ position: "absolute", left: 0, top: 0, opacity: 0, font: "600 11px/1.25 ui-monospace, SFMono-Regular, Menlo, monospace", color: (s.faceCos[i] ?? 0) > 1e-6 && !s.shadow ? "#ffd166" : "#94a3b8", background: "rgba(2,6,16,0.72)", border: "1px solid rgba(148,163,184,0.28)", borderRadius: 4, padding: "2px 6px", whiteSpace: "nowrap" }}>
              {f.id} {s.attitudeIsStatistical ? "⟨cos θ⟩" : "cos θ"} = {(s.faceCos[i] ?? 0).toFixed(2)}
            </div>
          ))}
        </div>
      )}
      {p.thermalView && (
        <div className="ctk-thermal-legend" style={{ position: "absolute", left: 12, bottom: 12, maxWidth: 300, pointerEvents: "none", font: "12px/1.4 system-ui, sans-serif", color: "#e2e8f0", background: "rgba(2,6,16,0.78)", border: "1px solid rgba(148,163,184,0.3)", borderRadius: 8, padding: "8px 10px" }}>
          <div style={{ fontWeight: 600 }}>Thermal view · L1 one-node model</div>
          <div>One uniform temperature for the whole spacecraft: <b>{tempC.toFixed(1)} °C</b>. This is not a temperature map; panels and boards are not resolved.</div>
          <div style={{ height: 6, borderRadius: 3, margin: "6px 0 2px", background: THERMAL_GRADIENT_CSS }} />
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 11, color: "#94a3b8" }}><span>{THERMAL_RANGE_C[0]} °C</span><span>{THERMAL_RANGE_C[1]} °C</span></div>
        </div>
      )}
    </div>
  );
}
