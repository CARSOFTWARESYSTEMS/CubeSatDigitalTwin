// Virtual laboratory bench of the Battery Digital Twin (B2): one to four instances of the CT-REF-3U battery pack
// (carrier board and 2S1P cells, the registry-driven H1 model reused unchanged) side by side. P1 is rendered once;
// P2–P4 are clones of P1's scene graph, so every instance shares P1's geometries, textures and materials (nothing is
// rebuilt per instance or per telemetry update). Meshes keep their registry IDs; the instance a mesh belongs to is
// the nearest ancestor's userData.packInstance. No wiring between the packs is drawn: the bench bus is virtual and
// is shown only in the circuit view. Rendering only; reads state, computes no physics.
import { OrbitControls, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ACESFilmicToneMapping, Box3, Box3Helper, BoxGeometry, Color, Group, MeshStandardMaterial, Vector3, type Object3D, type PerspectiveCamera } from "three";
import { BOARDS } from "@cubetwin/core";
import { useAdaptiveQuality } from "./adaptive";
import { computeTargetBox } from "./CubeSat";
import { BatteryPack } from "./hardware/Assemblies";
import BoardModel from "./hardware/Board";
import { createHardwareMaterials, disposeHardwareMaterials } from "./hardware/materials";
import { Environment } from "./SpacecraftStage";
import { trackRendererListeners } from "./releaseRenderer";

export interface BenchPackState { id: string; connected: boolean }

export interface BatteryBenchProps {
  /** Pack instances, in order ("P1" … "P4"). */
  packs: readonly BenchPackState[];
  /** Selected instance and registry part ID within it. */
  selectedPack: string;
  selectedPart: string | null;
  onSelect: (pack: string, part: string | null) => void;
  label: string;
  className?: string;
  reducedMotion?: boolean;
  quality?: "high" | "low";
}

const PITCH_MM = 125;
/** Bench layout: one row, or two columns on a narrow portrait stage (phones) so each pack stays legible. */
function benchGrid(count: number, width: number, height: number) {
  const cols = count > 2 && width < 640 && width < 0.95 * height ? 2 : Math.max(1, count);
  return { cols, rows: Math.ceil(count / cols) };
}
/** Position (mm) of instance k: rows centred, an incomplete last row centred too. */
function benchPosition(k: number, count: number, cols: number, rows: number): [number, number, number] {
  const row = Math.floor(k / cols), col = k % cols, inRow = Math.min(cols, count - row * cols);
  return [(col - (inRow - 1) / 2) * PITCH_MM, 0, (row - (rows - 1) / 2) * PITCH_MM];
}
const BOARD = BOARDS.find((b) => b.id === "battery")!;
const PAD = new BoxGeometry(112, 3, 106);

/** Registry IDs carried by a hit: the hit instance's ID, or the nearest hwId up the tree. */
function idOf(o: Object3D, instanceId: number | undefined): string | null {
  const inst = o.userData.instanceIds as string[] | undefined;
  if (inst && instanceId !== undefined) return inst[instanceId] ?? null;
  for (let p: Object3D | null = o; p; p = p.parent) if (p.userData.hwId) return p.userData.hwId as string;
  return null;
}
function packOf(o: Object3D): string | null {
  for (let p: Object3D | null = o; p; p = p.parent) if (p.userData.packInstance) return p.userData.packInstance as string;
  return null;
}

type Controls = { target: Vector3; update: () => void } | null;
const VIEW_DIR = new Vector3(0.05, 0.78, 0.62).normalize();
/** Camera distance that fits a half-width × half-depth footprint (m) in a stage of the given size. */
function fitDistance(camera: PerspectiveCamera, width: number, height: number, halfW: number, halfD: number, min: number) {
  const vf = (camera.fov * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * (width / Math.max(1, height)));
  return 1.18 * Math.max(halfW / Math.tan(hf), halfD / Math.tan(vf), min);
}

function Bench({ packs, selectedPack, selectedPart, onSelect, quality, reducedMotion }: Omit<BatteryBenchProps, "label" | "className" | "reducedMotion" | "quality"> & { quality: "high" | "low"; reducedMotion: boolean }) {
  const mats = useMemo(() => createHardwareMaterials(), []);
  useEffect(() => () => disposeHardwareMaterials(mats), [mats]);
  const padMats = useMemo(() => ({
    connected: new MeshStandardMaterial({ color: new Color("#1b2027"), roughness: 0.85, metalness: 0.05 }),
    isolated: new MeshStandardMaterial({ color: new Color("#3a1d24"), emissive: new Color("#ff5468"), emissiveIntensity: 0.18, roughness: 0.8, metalness: 0.05 }),
  }), []);
  useEffect(() => () => Object.values(padMats).forEach((m) => m.dispose()), [padMats]);

  // P1 is the source; the clones share its geometries and materials (Object3D.clone keeps references).
  const source = useRef<Group>(null);
  const [clones, setClones] = useState<Group[]>([]);
  useLayoutEffect(() => {
    if (!source.current) return;
    setClones(Array.from({ length: 3 }, () => source.current!.clone(true)));
  }, [quality]);
  const instances = useRef(new Map<string, Group>());
  const register = (id: string) => (g: Group | null) => { if (g) instances.current.set(id, g); else instances.current.delete(id); };

  const { camera, controls, size } = useThree() as unknown as { camera: PerspectiveCamera; controls: Controls; size: { width: number; height: number } };
  const n = packs.length;
  const { cols, rows } = benchGrid(n, size.width, size.height);

  const helper = useMemo(() => { const h = new Box3Helper(new Box3(), new Color("#7cc8ff")); h.visible = false; return h; }, []);
  useEffect(() => () => { helper.geometry.dispose(); (helper.material as { dispose: () => void }).dispose(); }, [helper]);
  useEffect(() => {
    const g = instances.current.get(selectedPack);
    if (!g) { helper.visible = false; return; }
    const box = computeTargetBox(g, selectedPart ?? "battery", helper.box);
    if (box.isEmpty()) computeTargetBox(g, "battery", helper.box);
    helper.box.expandByScalar(0.0012);
    helper.visible = !helper.box.isEmpty();
  }, [selectedPack, selectedPart, clones, n, cols, helper]);

  // Framing: the whole bench while the pack itself is selected; the selected instance when one of its components is
  // (as the Hardware Explorer focuses its selection). Re-framed on a new selection, bench size or stage size only, so
  // telemetry updates never move the camera. Eased over 0.6 s on a new selection or pack count; immediate with reduced
  // motion, on first view and when only the stage size changed (a window resize or rotation keeps the bench fitted
  // without a zoom on every resize step).
  const fly = useRef<{ p0: Vector3; p1: Vector3; t0: Vector3; t1: Vector3; k: number } | null>(null);
  const framed = useRef(false);
  const framedKey = useRef("");
  const part = selectedPart && selectedPart !== "battery" ? selectedPart : null;
  useEffect(() => {
    const g = part ? instances.current.get(selectedPack) : undefined;
    if (part && !g) return; // the clone is not mounted yet; the effect re-runs when it is
    const key = `${part ?? ""}@${selectedPack}/${n}`;
    const sizeOnly = key === framedKey.current;
    framedKey.current = key;
    camera.near = 0.005; camera.far = 10; camera.updateProjectionMatrix();
    let target: Vector3, d: number;
    if (g) {
      const box = computeTargetBox(g, "battery", new Box3());
      target = box.getCenter(new Vector3());
      const half = box.getSize(new Vector3()).multiplyScalar(0.5);
      d = 1.2 * fitDistance(camera, size.width, size.height, half.x, half.z, 0.12); // with room around the pack
    } else {
      target = new Vector3(0, 0.012, 0);
      d = fitDistance(camera, size.width, size.height, ((cols - 1) * PITCH_MM) / 2000 + 0.065, ((rows - 1) * PITCH_MM) / 2000 + 0.07, 0.16);
    }
    const pos = target.clone().addScaledVector(VIEW_DIR, d);
    if (reducedMotion || !framed.current || !controls || sizeOnly) {
      camera.position.copy(pos);
      if (controls) { controls.target.copy(target); controls.update(); }
      fly.current = null;
    } else fly.current = { p0: camera.position.clone(), p1: pos, t0: controls.target.clone(), t1: target, k: 0 };
    framed.current = !!controls;
  }, [part, selectedPack, clones, n, cols, rows, size.width, size.height, camera, controls, reducedMotion]);
  useEffect(() => { // a drag or zoom by the user ends the camera move
    const c = controls as unknown as { addEventListener?: (t: string, f: () => void) => void; removeEventListener?: (t: string, f: () => void) => void } | null;
    const stop = () => { fly.current = null; };
    c?.addEventListener?.("start", stop);
    return () => c?.removeEventListener?.("start", stop);
  }, [controls]);
  useFrame((_, dt) => {
    const f = fly.current;
    if (!f || !controls) return;
    f.k = Math.min(1, f.k + dt / 0.6);
    const e = f.k * f.k * (3 - 2 * f.k);
    camera.position.lerpVectors(f.p0, f.p1, e);
    controls.target.lerpVectors(f.t0, f.t1, e);
    controls.update();
    if (f.k >= 1) fly.current = null;
  });

  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return; // the end of an orbit drag, not a pick (as in the Hardware Explorer)
    const pack = packOf(e.object);
    if (pack) onSelect(pack, idOf(e.object, e.instanceId));
  };
  return (
    <>
      <group scale={0.001} onClick={click}>
        {packs.map((p, k) => (
          <group key={p.id} position={benchPosition(k, n, cols, rows)} ref={register(p.id)} userData={{ packInstance: p.id }}>
            <mesh geometry={PAD} material={p.connected ? padMats.connected : padMats.isolated} position={[0, -6, 0]} userData={{ hwId: "battery", keepMaterial: true }} />
            {/* Body frame → scene (body +Z up), board brought to the bench surface. */}
            <group rotation={[-Math.PI / 2, 0, 0]}>
              <group position={[0, 0, 56]}>
                {k === 0
                  ? <group ref={source}><BoardModel board={BOARD} mats={mats} quality={quality} /><BatteryPack mats={mats} /></group>
                  : clones[k - 1] ? <primitive object={clones[k - 1]!} /> : null}
              </group>
            </group>
          </group>
        ))}
      </group>
      <primitive object={helper} />
    </>
  );
}

export default function BatteryBench({ label, className, reducedMotion = false, quality = "high", ...rest }: BatteryBenchProps) {
  const maxDpr = Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, quality === "low" ? 1.25 : 1.75);
  const q = useAdaptiveQuality(maxDpr);
  return (
    <div className={className} role="img" aria-label={label} style={{ position: "relative", width: "100%", height: "100%" }}>
      <Canvas dpr={q.dpr} gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }} camera={{ fov: 32, near: 0.005, far: 10 }}
        onCreated={({ gl }) => { trackRendererListeners(gl); gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.0; gl.setClearColor(0x000000, 0); }}>
        <PerformanceMonitor flipflops={3} bounds={(refresh) => [Math.min(55, refresh - 5), refresh + 1]} onDecline={q.onDecline} onIncline={q.onIncline} onFallback={q.onFallback} />
        <Environment intensity={0.55} background={null} />
        <ambientLight intensity={0.06} />
        <directionalLight position={[2.4, 3.2, 2.2]} intensity={2.6} color="#fff6ea" />
        <directionalLight position={[-2.6, 1.2, -1.6]} intensity={0.9} color="#a9c8ff" />
        <directionalLight position={[0.4, -2.4, 1.8]} intensity={0.35} color="#ffffff" />
        <Bench {...rest} quality={quality} reducedMotion={reducedMotion} />
        <OrbitControls makeDefault enableDamping={!reducedMotion} dampingFactor={0.12} minDistance={0.06} maxDistance={1.6} screenSpacePanning />
      </Canvas>
    </div>
  );
}
