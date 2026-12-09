import { TrackedOrbitControls } from "./TrackedOrbitControls";
// A general orbit laboratory scene (chapter 4 lessons): Earth (optionally rotated by an Earth
// rotation angle), any number of trajectories, points, arrows, angle arcs, reference-frame triads
// and planes, all given in ECI metres by the caller. Rendering only: every position comes from the
// engine (packages/core); this component computes no physics. ECI → scene through frames.ts.
import { Line, PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type MutableRefObject, type ReactNode } from "react";
import { ACESFilmicToneMapping, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import CubeSat from "./CubeSat";
import Earth, { type EarthTextures } from "./Earth";
import { bodyQuaternionToScene, eciToScene } from "./frames";
import { ORBIT_SCALE, SPACECRAFT_ENLARGEMENT } from "./OrbitStage";
import { Stars, SunGlow } from "./Space";
import { trackRendererListeners } from "./releaseRenderer";

type V = readonly number[];
export interface LabPath { id: string; points: readonly V[]; color: string; width?: number; dashed?: boolean; opacity?: number }
export interface LabPoint { id: string; position: V; color: string; size?: number; label?: string }
export interface LabArrow { id: string; origin: V; dir: V; length: number; color: string; label?: string; width?: number }
export interface LabArc { id: string; center: V; from: V; to: V; normal: V; radius: number; color: string; label?: string }
export interface LabTriad { id: string; origin: V; axes: readonly [V, V, V]; length: number; labels: readonly [string, string, string]; colors?: readonly [string, string, string]; title?: string }
export interface LabPlane { id: string; normal: V; radius: number; color: string; opacity?: number }

export interface OrbitLabProps {
  label: string;
  className?: string;
  earth: EarthTextures | null;
  /** Rotation of Earth about ECI +Z, rad (the Earth rotation angle / GMST); 0 keeps the L1 convention. */
  earthRotation?: number;
  /** Unit vector to the Sun, ECI (lighting and the Sun glow). */
  sunDir: V;
  paths?: LabPath[];
  points?: LabPoint[];
  arrows?: LabArrow[];
  arcs?: LabArc[];
  triads?: LabTriad[];
  planes?: LabPlane[];
  /** Draw the engine's L1 cylindrical Earth shadow (radius R⊕, anti-Sun). */
  shadowCylinder?: boolean;
  /** Enlarged CubeSat at this ECI position (m), oriented by the body→ECI quaternion [x, y, z, w]. */
  spacecraft?: { position: V; quaternion?: V } | null;
  /** Camera direction (ECI, any length) and either a distance in Earth radii or a radius (m) to fit in the frame. */
  view?: { dir: V; distance?: number; fit?: number };
  quality?: "high" | "low";
  reducedMotion?: boolean;
  autoRotate?: boolean;
  children?: ReactNode;
}

const S = ORBIT_SCALE;
const R_SCENE = 6.378137; // Earth radius in scene units
const toScene = (v: V) => eciToScene(v as number[], S);
const dirScene = (v: V) => eciToScene(v as number[], 1).normalize();

/** Places the camera along `dir`; with `fit` (m) the distance is chosen so a sphere of that radius
 *  fills the frame with a margin, whatever the frame's aspect (portrait columns, phones, full screen). */
function Camera({ dir, distance, fit }: { dir: V; distance?: number; fit?: number }) {
  const { camera, size } = useThree();
  const key = `${dir.join(",")}|${distance}|${fit}|${size.width}x${size.height}`;
  useEffect(() => {
    const cam = camera as import("three").PerspectiveCamera;
    let d = (distance ?? 4) * R_SCENE;
    if (fit && cam.isPerspectiveCamera) {
      const tanV = Math.tan((cam.fov * Math.PI) / 360), tanH = tanV * (size.width / Math.max(1, size.height));
      d = ((fit * S) / Math.min(tanV, tanH)) * 1.12;
    }
    camera.position.copy(dirScene(dir).multiplyScalar(Math.max(d, R_SCENE * 1.6)));
    camera.lookAt(0, 0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camera, key]);
  return null;
}

/* Labels: one DOM layer beside the canvas (no React root per label). The scene projects each
   label's position to the screen every frame and hides labels that Earth hides from the camera. */
interface LabLabel { id: string; text: string; color: string; at: Vector3 }

function arcPoints(a: LabArc): Vector3[] {
  const n = dirScene(a.normal), f = dirScene(a.from), t = dirScene(a.to);
  let ang = f.angleTo(t);
  if (new Vector3().crossVectors(f, t).dot(n) < 0) ang = 2 * Math.PI - ang;
  const c = toScene(a.center), r = a.radius * S;
  return Array.from({ length: 49 }, (_, k) => f.clone().applyAxisAngle(n, (k / 48) * ang).multiplyScalar(r).add(c));
}
function arrowTip(a: LabArrow) { return toScene(a.origin).add(dirScene(a.dir).multiplyScalar(a.length * S)); }

/** Labels in priority order (points, angle arcs, frame axes, vectors): when two overlap on screen, the later one hides. */
function collectLabels(p: OrbitLabProps): LabLabel[] {
  const out: LabLabel[] = [];
  for (const x of p.points ?? []) if (x.label) out.push({ id: `p-${x.id}`, text: x.label, color: x.color, at: toScene(x.position).add(new Vector3(0, 0.45, 0)) });
  for (const a of p.arcs ?? []) if (a.label) out.push({ id: `c-${a.id}`, text: a.label, color: a.color, at: arcPoints(a)[24]!.clone().multiplyScalar(1.06) });
  for (const t of p.triads ?? []) t.axes.forEach((ax, k) => out.push({ id: `t-${t.id}-${k}`, text: t.labels[k] ?? "", color: t.colors?.[k] ?? ["#ff6b6b", "#45e0a8", "#7cc8ff"][k]!, at: arrowTip({ id: "", origin: t.origin, dir: ax, length: t.length, color: "" }).add(dirScene(ax).multiplyScalar(0.4)) }));
  for (const t of p.triads ?? []) if (t.title) out.push({ id: `tt-${t.id}`, text: t.title, color: "#8a919c", at: toScene(t.origin).add(new Vector3(0, -0.6, 0)) });
  for (const a of p.arrows ?? []) if (a.label) out.push({ id: `a-${a.id}`, text: a.label, color: a.color, at: arrowTip(a).add(dirScene(a.dir).multiplyScalar(0.45)) });
  return out;
}

function LabelProjector({ labels, els }: { labels: LabLabel[]; els: MutableRefObject<Map<string, HTMLSpanElement>> }) {
  const v = useMemo(() => new Vector3(), []);
  const toCam = useMemo(() => new Vector3(), []);
  useFrame(({ camera, size }) => {
    const placed: [number, number, number, number][] = [];
    for (const l of labels) {
      const el = els.current.get(l.id);
      if (!el) continue;
      v.copy(l.at).project(camera);
      // Hidden behind Earth? Ray from the camera to the label meets the sphere first.
      toCam.copy(l.at).sub(camera.position);
      const dist = toCam.length(); toCam.normalize();
      const b = camera.position.dot(toCam), c = camera.position.lengthSq() - R_SCENE * R_SCENE, disc = b * b - c;
      const hit = disc > 0 && -b - Math.sqrt(disc) > 0 && -b - Math.sqrt(disc) < dist - 0.05;
      const x = ((v.x + 1) / 2) * size.width, y = ((1 - v.y) / 2) * size.height;
      const w = el.offsetWidth / 2 + 2, h = el.offsetHeight / 2 + 2;
      const clash = placed.some(([x0, y0, w0, h0]) => Math.abs(x - x0) < w + w0 && Math.abs(y - y0) < h + h0);
      const visible = v.z < 1 && !hit && !clash;
      if (visible) placed.push([x, y, w, h]);
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      el.style.opacity = visible ? "1" : "0";
    }
  });
  return null;
}

function Arrow({ a }: { a: LabArrow }) {
  const o = toScene(a.origin), d = dirScene(a.dir);
  const tip = o.clone().add(d.clone().multiplyScalar(a.length * S));
  const head = Math.min(0.5, a.length * S * 0.16);
  const cone = useMemo(() => new ConeGeometry(head * 0.38, head, 18), [head]);
  const mat = useMemo(() => new MeshBasicMaterial({ color: a.color, toneMapped: false }), [a.color]);
  useEffect(() => () => { cone.dispose(); mat.dispose(); }, [cone, mat]);
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d);
  return (
    <group>
      <Line points={[o, tip.clone().sub(d.clone().multiplyScalar(head * 0.9))]} color={a.color} lineWidth={a.width ?? 2.6} />
      <mesh geometry={cone} material={mat} position={tip.clone().sub(d.clone().multiplyScalar(head / 2))} quaternion={q} />
    </group>
  );
}

function Arc({ a }: { a: LabArc }) {
  const pts = useMemo(() => arcPoints(a), [a]);
  return <Line points={pts} color={a.color} lineWidth={2.2} />;
}

function Shadow({ sun }: { sun: Vector3 }) {
  const length = 60;
  const geo = useMemo(() => new CylinderGeometry(R_SCENE, R_SCENE, length, 72, 1, true), []);
  const mat = useMemo(() => new MeshBasicMaterial({ color: "#1e3a5f", transparent: true, opacity: 0.26, depthWrite: false, side: DoubleSide }), []);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), sun.clone().negate());
  return <mesh geometry={geo} material={mat} quaternion={q} position={sun.clone().multiplyScalar(-length / 2)} renderOrder={1} />;
}

function Plane({ p }: { p: LabPlane }) {
  const geo = useMemo(() => new CircleGeometry(p.radius * S, 128), [p.radius]);
  const mat = useMemo(() => new MeshBasicMaterial({ color: p.color, transparent: true, opacity: p.opacity ?? 0.08, side: DoubleSide, depthWrite: false }), [p.color, p.opacity]);
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), dirScene(p.normal));
  return <mesh geometry={geo} material={mat} quaternion={q} renderOrder={2} />;
}

function Scene({ labels, els, ...p }: OrbitLabProps & { labels: LabLabel[]; els: MutableRefObject<Map<string, HTMLSpanElement>> }) {
  const sun = dirScene(p.sunDir);
  const scale = SPACECRAFT_ENLARGEMENT * S;
  return (
    <>
      {p.view && <Camera dir={p.view.dir} distance={p.view.distance} fit={p.view.fit} />}
      <ambientLight intensity={0.1} />
      <hemisphereLight args={["#9cc4ff", "#0b1220", 0.5]} />
      <directionalLight position={sun.clone().multiplyScalar(100)} intensity={2.6} color="#fff4e0" />
      <Stars radius={900} count={p.quality === "low" ? 1500 : 3500} />
      <SunGlow direction={sun} distance={700} size={60} visible />
      <group rotation={[0, p.earthRotation ?? 0, 0]}>
        <Earth radius={6.378137} sunDir={sun /* the Earth shader lights with world-space normals, so the Sun stays in the world frame */} textures={p.earth} segments={p.quality === "low" ? 96 : 160} clouds={p.quality !== "low"} />
      </group>
      {p.shadowCylinder && <Shadow sun={sun} />}
      {(p.planes ?? []).map((x) => <Plane key={x.id} p={x} />)}
      {(p.paths ?? []).map((x) => <Line key={x.id} points={x.points.map(toScene)} color={x.color} lineWidth={x.width ?? 2.6} dashed={x.dashed} dashSize={0.35} gapSize={0.25} transparent={x.opacity !== undefined} opacity={x.opacity ?? 1} />)}
      {(p.arcs ?? []).map((x) => <Arc key={x.id} a={x} />)}
      {(p.arrows ?? []).map((x) => <Arrow key={x.id} a={x} />)}
      {(p.triads ?? []).map((t) => (
        <group key={t.id}>
          {t.axes.map((ax, k) => <Arrow key={k} a={{ id: `${t.id}-${k}`, origin: t.origin, dir: ax, length: t.length, color: t.colors?.[k] ?? ["#ff6b6b", "#45e0a8", "#7cc8ff"][k]!, label: t.labels[k], width: 2.2 }} />)}
        </group>
      ))}
      {(p.points ?? []).map((x) => (
        <group key={x.id} position={toScene(x.position)}>
          <mesh><sphereGeometry args={[x.size ?? 0.12, 20, 14]} /><meshBasicMaterial color={x.color} toneMapped={false} /></mesh>
        </group>
      ))}
      {p.spacecraft && (
        <group position={toScene(p.spacecraft.position)}>
          <group quaternion={p.spacecraft.quaternion ? bodyQuaternionToScene(p.spacecraft.quaternion as number[]) : undefined} scale={scale}>
            <CubeSat reducedMotion={p.reducedMotion} showHarness={false} quality="low" />
          </group>
        </group>
      )}
      <LabelProjector labels={labels} els={els} />
      {p.children}
    </>
  );
}

export default function OrbitLab(p: OrbitLabProps) {
  const maxDpr = Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, p.quality === "low" ? 1.25 : 1.5);
  const [dpr, setDpr] = useState(maxDpr);
  const far = Math.max(40, (p.view?.fit ? (p.view.fit * S) / 0.2 : (p.view?.distance ?? 6) * R_SCENE) * 4);
  const labels = collectLabels(p);
  const els = useRef(new Map<string, HTMLSpanElement>());
  return (
    <div className={p.className} role="img" aria-label={p.label} style={{ position: "relative", width: "100%", height: "100%" }}>
      <Canvas dpr={dpr} gl={{ antialias: true, powerPreference: "high-performance" }} camera={{ position: [0, 14, 30], fov: 36, near: 0.05, far: far * 20 }}
        onCreated={({ gl, scene }) => { trackRendererListeners(gl); gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.05; scene.background = null; }}>
        <PerformanceMonitor flipflops={3} bounds={(refresh) => [Math.min(57, refresh - 3), refresh + 1]} onDecline={() => setDpr((d) => Math.max(1, d - 0.25))} onIncline={() => setDpr((d) => Math.min(maxDpr, d + 0.25))} onFallback={() => setDpr(1)} />
        <Scene {...p} labels={labels} els={els} />
        <TrackedOrbitControls modelName="orbit" makeDefault enablePan={false} minDistance={8} maxDistance={far} autoRotate={p.autoRotate && !p.reducedMotion} autoRotateSpeed={0.35} enableDamping />
      </Canvas>
      <div className="ctk-lab-labels" aria-hidden="true">
        {labels.map((l) => <span key={l.id} ref={(e) => { if (e) els.current.set(l.id, e); else els.current.delete(l.id); }} className="ctk-lab-label" style={{ borderColor: l.color, opacity: 0 }}>{l.text}</span>)}
      </div>
    </div>
  );
}
