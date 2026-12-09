import { TrackedOrbitControls } from "./TrackedOrbitControls";
// Studio stage for the Hardware Explorer: the CT-REF-3U hardware model standing on its
// long axis, studio lighting from a room environment, orbit controls, and an animated
// camera that frames the selected assembly or part. Rendering only; no physics.
import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { ACESFilmicToneMapping, Box3, Group, Vector3, type PerspectiveCamera } from "three";
import { FACE_AXES, hardwareById, type FaceKey } from "@cubetwin/core";
import { useAdaptiveQuality } from "./adaptive";
import CubeSat, { computeTargetBox, type CubeSatProps } from "./CubeSat";
import { Environment } from "./SpacecraftStage";
import { trackRendererListeners } from "./releaseRenderer";

export interface HardwareStageProps extends CubeSatProps {
  /** Registry or R1 ID to frame; null frames the whole spacecraft. */
  focus?: string | null;
  /** Changing this number re-frames the current focus (e.g. a "Focus" button). */
  focusNonce?: number;
  label: string;
  className?: string;
  autoRotate?: boolean;
  /** CSS px of the stage covered by overlays (HUD at the top, toolbar at the bottom): the
   *  model is framed in the visible band between them. */
  insets?: { top: number; bottom: number };
  /** studio (default): even product lighting · cinematic: a warm Sun-like key, a cool rim and a deeper
   *  shadow side, for the long-axis exploded presentation. Rendering only. */
  look?: "studio" | "cinematic";
  /** Home framing (no focus): camera distance (m) and viewing direction (scene frame). Defaults unchanged. */
  homeDistance?: number;
  homeDirection?: [number, number, number];
}

interface ControlsLike { target: Vector3; update: () => void; enabled: boolean }

const HOME_TARGET = new Vector3(0, 0, 0);
const HOME_DIR = new Vector3(0.62, 0.36, 0.73).normalize();
const HOME_DISTANCE = 1.0;

const bodyToScene = (x: number, y: number, z: number) => new Vector3(x, z, -y);

/**
 * Viewing direction (scene frame, unit) that shows a part unobstructed, or null to keep the user's.
 * Scene +Y is body +Z. Board parts are seen onto their board face, panel parts along the panel
 * normal, the wheels and torquers (between the ADCS board and the bracket) from the side.
 */
function preferredDirection(id: string, dir: Vector3): Vector3 | null {
  const rec = hardwareById(id);
  if (!rec) return null;
  const h = Math.hypot(dir.x, dir.z) || 1;
  const withElevation = (y: number) => new Vector3((dir.x / h) * Math.sqrt(1 - y * y), y, (dir.z / h) * Math.sqrt(1 - y * y));
  const face = /^solar-(px|mx|py|my)/.exec(id)?.[1] as FaceKey | undefined;
  if (face) { const n = FACE_AXES[face].n; return bodyToScene(n[0], n[1], 0.38).normalize(); }
  if (rec.group === "adcs-reaction-wheels" || rec.group === "adcs-magnetorquers") return rec.kind === "board" || rec.kind === "bracket" ? null : (Math.abs(dir.y) > 0.22 ? withElevation(0.12) : null);
  if (id.startsWith("payload-hm/sensor-head") || rec.geometry.side === "bottom") return dir.y > -0.55 ? withElevation(-0.62) : null;
  if (rec.geometry.side === "top" || rec.kind === "board") return dir.y < 0.55 ? withElevation(0.62) : null;
  return null;
}

/** Eases the orbit target and distance onto the focus box (keeps the user's viewing direction where it shows the part). */
/** Shift the projection so the frame's centre sits in the band the overlays leave visible.
 *  A taller virtual frustum is rendered through a window at its bottom; the aspect is
 *  matched to the virtual frame so nothing is stretched. Picking stays exact (the raycaster
 *  uses the same projection). */
function ViewInset({ top, bottom }: { top: number; bottom: number }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const size = useThree((s) => s.size);
  useFrame(() => {
    const w = size.width, h = size.height, shift = Math.max(0, Math.round(bottom - top));
    if (!w || !h) return;
    if (!shift) {
      if (camera.view?.enabled) { camera.clearViewOffset(); camera.aspect = w / h; camera.updateProjectionMatrix(); }
      return;
    }
    const fullH = h + shift, aspect = w / fullH, v = camera.view;
    if (!v?.enabled || v.fullWidth !== w || v.fullHeight !== fullH || v.offsetY !== shift || v.height !== h || camera.aspect !== aspect) {
      camera.aspect = aspect;
      camera.setViewOffset(w, fullH, 0, shift, w, h);
    }
  });
  return null;
}

function FocusRig({ model, focus, nonce, reducedMotion, homeDistance = HOME_DISTANCE, homeDirection }: { model: RefObject<Group | null>; focus: string | null; nonce: number; reducedMotion: boolean; homeDistance?: number; homeDirection?: Vector3 | null }) {
  const { camera, controls } = useThree() as unknown as { camera: PerspectiveCamera; controls: ControlsLike | null };
  const anim = useRef({ t: 0, active: false });
  const box = useMemo(() => new Box3(), []);
  const goal = useMemo(() => ({ target: new Vector3(), distance: HOME_DISTANCE }), []);
  useEffect(() => { anim.current = { t: 0, active: true }; }, [focus, nonce, homeDistance, homeDirection]);
  useFrame((_, dt) => {
    const a = anim.current;
    if (!a.active || !controls || !model.current) return;
    a.t += dt;
    // Re-measure while animating: the exploded view and assembly steps move parts.
    if (focus) {
      computeTargetBox(model.current, focus, box);
      if (box.isEmpty()) { a.active = false; return; }
      box.getCenter(goal.target);
      const r = box.getSize(new Vector3()).length() / 2;
      const fov = (camera.fov * Math.PI) / 180;
      goal.distance = Math.min(1.4, Math.max(0.035, (r / Math.sin(fov / 2)) * 1.15));
    } else {
      goal.target.copy(HOME_TARGET);
      goal.distance = homeDistance;
    }
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 5);
    const dir = camera.position.clone().sub(controls.target);
    if (dir.lengthSq() < 1e-12) dir.copy(HOME_DIR);
    dir.normalize();
    const pref = focus ? preferredDirection(focus, dir) : homeDirection ?? null;
    if (pref) dir.lerp(pref, k).normalize();
    controls.target.lerp(goal.target, k);
    const d = camera.position.distanceTo(controls.target);
    const nd = d + (goal.distance - d) * k;
    camera.position.copy(controls.target).addScaledVector(dir, nd);
    controls.update();
    if (a.t > 1.6 || reducedMotion) a.active = false;
  });
  return null;
}

/**
 * Depth precision follows the camera. A fixed near plane of 2 mm with a 40 m far plane (ratio 20 000)
 * left ~0.03 mm of depth resolution at the 1 m overview distance, too coarse for millimetre hardware.
 * The planes now scale with the orbit distance d: near = d/20 (1 mm to 50 mm), far = d + 4 m (the
 * largest exploded layout and the zoom limit fit inside). That keeps the near/far ratio below ~100 and
 * the depth step near 0.001 mm per metre of distance. Rendering only; the model's coordinates are unchanged.
 */
function ClipPlanes() {
  const { camera, controls } = useThree() as unknown as { camera: PerspectiveCamera; controls: ControlsLike | null };
  useFrame(() => {
    const d = controls ? camera.position.distanceTo(controls.target) : camera.position.length();
    const near = Math.min(0.05, Math.max(0.001, d / 20)), far = d + 4;
    // Only touch the projection when the planes move by more than 2 % (no per-frame matrix churn).
    if (Math.abs(camera.near - near) > near * 0.02 || Math.abs(camera.far - far) > far * 0.02) {
      camera.near = near; camera.far = far;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

function Lights({ look = "studio" }: { look?: "studio" | "cinematic" }) {
  if (look === "cinematic") {
    return (
      <>
        <ambientLight intensity={0.03} />
        <directionalLight position={[-3.2, 2.6, 1.8]} intensity={3.4} color="#ffe2b8" />
        <directionalLight position={[2.8, 0.8, -2.4]} intensity={1.4} color="#8fb6ff" />
        <directionalLight position={[0.6, -2.2, 2.4]} intensity={0.22} color="#ffffff" />
      </>
    );
  }
  return (
    <>
      <ambientLight intensity={0.06} />
      <directionalLight position={[2.4, 3.2, 2.2]} intensity={2.6} color="#fff6ea" />
      <directionalLight position={[-2.6, 1.2, -1.6]} intensity={0.9} color="#a9c8ff" />
      <directionalLight position={[0.4, -2.4, 1.8]} intensity={0.35} color="#ffffff" />
    </>
  );
}

export default function HardwareStage({ focus = null, focusNonce = 0, label, className, autoRotate = false, insets, look = "studio", homeDistance, homeDirection, ...model }: HardwareStageProps) {
  const maxDpr = Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, model.quality === "low" ? 1.25 : 1.75);
  const q = useAdaptiveQuality(maxDpr);
  const group = useRef<Group>(null);
  const reduced = !!model.reducedMotion;
  const homeDir = useMemo(() => (homeDirection ? new Vector3(...homeDirection).normalize() : null), [homeDirection?.[0], homeDirection?.[1], homeDirection?.[2]]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={className} role="img" aria-label={label} style={{ position: "relative", width: "100%", height: "100%" }}>
      <Canvas
        dpr={q.dpr}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        camera={{ position: HOME_DIR.clone().multiplyScalar(HOME_DISTANCE).toArray() as [number, number, number], fov: 32, near: 0.002, far: 40 }}
        onCreated={({ gl }) => { trackRendererListeners(gl); gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.0; gl.setClearColor(0x000000, 0); }}
        onPointerMissed={() => { model.onSelect?.(null); model.onSelectPart?.(null); }}
      >
        <PerformanceMonitor flipflops={3} bounds={(refresh) => [Math.min(55, refresh - 5), refresh + 1]} onDecline={q.onDecline} onIncline={q.onIncline} onFallback={q.onFallback} />
        <Environment intensity={look === "cinematic" ? 0.38 : 0.55} background={null} />
        <Lights look={look} />
        {/* Body +Z (antenna end) up: rotate the body frame so +Z_body = +Y_scene. */}
        <group ref={group} rotation={[-Math.PI / 2, 0, 0]}>
          <CubeSat {...model} shading={model.shading ?? q.shading} />
        </group>
        <TrackedOrbitControls makeDefault enableDamping dampingFactor={0.12} minDistance={0.03} maxDistance={look === "cinematic" ? 3.2 : 2.2} screenSpacePanning autoRotate={autoRotate && !reduced} autoRotateSpeed={0.4} />
        <FocusRig model={group} focus={focus} nonce={focusNonce} reducedMotion={reduced} homeDistance={homeDistance} homeDirection={homeDir} />
        <ClipPlanes />
        {insets && <ViewInset top={insets.top} bottom={insets.bottom} />}
      </Canvas>
    </div>
  );
}
