import { TrackedOrbitControls } from "./TrackedOrbitControls";
// A close-up attitude scene (lesson 25): CT-REF-3U at the centre of an inertial frame, turning as an
// engine run says (its quaternions at the record times, interpolated), with vectors from the same run:
// the angular momentum H (fixed in inertial space while no torque acts), the rate ω, and the trail of
// the long axis's tip. The stars are fixed in the same frame. Rendering only: every orientation and
// vector comes from the engine (packages/core); this component computes no physics.
import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { ACESFilmicToneMapping, BufferAttribute, BufferGeometry, ConeGeometry, CylinderGeometry, Group, Line as ThreeLine, LineBasicMaterial, MeshBasicMaterial, Quaternion, Vector3 } from "three";
import { useAdaptiveQuality } from "./adaptive";
import CubeSat from "./CubeSat";
import { bodyQuaternionToScene, eciToScene } from "./frames";
import { Stars } from "./Space";
import { Environment } from "./SpacecraftStage";
import { trackRendererListeners } from "./releaseRenderer";

type V = readonly number[];
export interface AttitudeVector {
  id: string;
  label: string;
  color: string;
  /** Length in metres (the spacecraft is 0.34 m long). */
  length: number;
  /** A fixed inertial direction, or one per record (interpolated). */
  dir?: V;
  dirs?: readonly V[];
}

export interface AttitudeStageProps {
  label: string;
  className?: string;
  /** Record times (s) and body → inertial quaternions [x, y, z, w] at them. */
  t: readonly number[];
  q: readonly V[];
  vectors?: readonly AttitudeVector[];
  /** Draw the body axes on the spacecraft (X, Y, Z). */
  bodyAxes?: boolean;
  /** Trail of the long axis's tip over the last this-many seconds (0: none). */
  trailS?: number;
  /** Play the run in a loop at `speed` × real time; when not playing, show the moment `at`. */
  playing: boolean;
  speed?: number;
  at?: number;
  /** Reports the moment on screen, about four times a second. */
  onTime?: (t: number) => void;
  reducedMotion?: boolean;
  quality?: "high" | "low";
  /** Camera direction (inertial frame, any length) and distance (m). */
  view?: { dir: V; distance: number };
  /** Shift the subject across the frame (fractions of width and height; positive = right, down) to leave room for text. Ignored below 900 px wide. */
  subjectOffset?: number;
  subjectOffsetY?: number;
  /** The floating labels at the vectors' and axes' tips; default true. */
  labels?: boolean;
}

const AXIS_COLORS = ["#ff8a80", "#5fe3b0", "#7cc8ff"] as const;
const AXIS_LEN = 0.27;
const TIP = 0.25; // the long axis's tip, m from the centre (the end cap is at 0.17)

const sceneDir = (v: V, out = new Vector3()) => eciToScene(v as number[], 1, out).normalize();
const UP = new Vector3(0, 1, 0);

/** One arrow along +Y of its group, length 1 (the group is scaled and turned). */
function ArrowMesh({ color, radius = 0.006 }: { color: string; radius?: number }) {
  const shaft = useMemo(() => new CylinderGeometry(radius, radius, 0.86, 10), [radius]);
  const head = useMemo(() => new ConeGeometry(radius * 3.2, 0.14, 16), [radius]);
  const mat = useMemo(() => new MeshBasicMaterial({ color, toneMapped: false }), [color]);
  useEffect(() => () => { shaft.dispose(); head.dispose(); mat.dispose(); }, [shaft, head, mat]);
  return <>
    <mesh geometry={shaft} material={mat} position={[0, 0.43, 0]} />
    <mesh geometry={head} material={mat} position={[0, 0.93, 0]} />
  </>;
}

/** Index of the last record at or before t, and the fraction to the next. */
function locate(t: readonly number[], x: number): [number, number] {
  let lo = 0, hi = t.length - 1;
  if (x <= t[0]!) return [0, 0];
  if (x >= t[hi]!) return [hi, 0];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m]! <= x) lo = m; else hi = m; }
  return [lo, (x - t[lo]!) / (t[lo + 1]! - t[lo]!)];
}

interface Labels { els: MutableRefObject<Map<string, HTMLSpanElement>>; root: MutableRefObject<HTMLDivElement | null> }

function Scene({ p, els, root }: { p: AttitudeStageProps } & Labels) {
  const body = useRef<Group>(null);
  const vecRefs = useRef(new Map<string, Group>());
  const clock = useRef(p.at ?? 0);
  const lastReport = useRef(0);
  const qa = useMemo(() => new Quaternion(), []), qb = useMemo(() => new Quaternion(), []), qs = useMemo(() => new Quaternion(), []);
  const tmp = useMemo(() => new Vector3(), []), tmp2 = useMemo(() => new Vector3(), []);
  const scaled = useMemo(() => p.q.map((q) => bodyQuaternionToScene(q as number[])), [p.q]);
  const t0 = p.t[0] ?? 0, span = (p.t.at(-1) ?? 0) - t0;

  // the long axis's tip at every record, scene frame
  const trail = useMemo(() => {
    const pos = new Float32Array(p.q.length * 3);
    const v = new Vector3();
    scaled.forEach((q, i) => { v.set(0, 0, TIP).applyQuaternion(q); pos.set([v.x, v.y, v.z], i * 3); });
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setDrawRange(0, 0);
    return g;
  }, [scaled, p.q.length]);
  const trailLine = useMemo(() => new ThreeLine(trail, new LineBasicMaterial({ color: AXIS_COLORS[2], transparent: true, opacity: 0.55, toneMapped: false })), [trail]);
  useEffect(() => () => { trail.dispose(); (trailLine.material as LineBasicMaterial).dispose(); }, [trail, trailLine]);

  useFrame(({ camera, size }, dt) => {
    if (!p.t.length) return;
    if (p.playing && !p.reducedMotion) { clock.current += Math.min(dt, 0.1) * (p.speed ?? 1); if (clock.current > t0 + span) clock.current = t0 + ((clock.current - t0) % Math.max(span, 1e-9)); }
    else clock.current = p.at ?? t0;
    const [i, f] = locate(p.t, clock.current);
    qa.copy(scaled[i]!); qb.copy(scaled[Math.min(i + 1, scaled.length - 1)]!);
    qs.slerpQuaternions(qa, qb, f);
    body.current?.quaternion.copy(qs);
    // vectors
    for (const v of p.vectors ?? []) {
      const g = vecRefs.current.get(v.id);
      if (!g) continue;
      if (v.dirs) { sceneDir(v.dirs[i]!, tmp); sceneDir(v.dirs[Math.min(i + 1, v.dirs.length - 1)]!, tmp2); tmp.lerp(tmp2, f).normalize(); }
      else if (v.dir) sceneDir(v.dir, tmp);
      g.quaternion.setFromUnitVectors(UP, tmp);
      g.scale.setScalar(v.length);
    }
    // trail: the records over the last trailS seconds
    if (p.trailS) { const [j] = locate(p.t, clock.current - p.trailS); trail.setDrawRange(j, Math.max(0, i - j + 1)); }
    // labels at the vectors' and axes' tips
    // overlays beside the canvas that labels must not cover (e.g. a HUD), as centre and half-size boxes
    const placed: [number, number, number, number][] = [];
    const host = root.current, frame = host?.getBoundingClientRect();
    if (host && frame && els.current.size) host.parentElement?.querySelectorAll<HTMLElement>("[data-label-avoid]").forEach((o) => {
      const r = o.getBoundingClientRect();
      if (r.width && r.height) placed.push([r.left - frame.left + r.width / 2, r.top - frame.top + r.height / 2, r.width / 2 + 4, r.height / 2 + 4]);
    });
    const put = (id: string, world: Vector3) => {
      const el = els.current.get(id);
      if (!el) return;
      world.project(camera);
      const w = el.offsetWidth / 2 + 2, h = el.offsetHeight / 2 + 2;
      // the tip's position, kept inside the frame so a label is never cut by its edge
      const x = Math.min(size.width - w - 4, Math.max(w + 4, ((world.x + 1) / 2) * size.width)), y = Math.min(size.height - h - 4, Math.max(h + 4, ((1 - world.y) / 2) * size.height));
      const clash = placed.some(([x0, y0, w0, h0]) => Math.abs(x - x0) < w + w0 && Math.abs(y - y0) < h + h0);
      const visible = world.z < 1 && !clash;
      if (visible) placed.push([x, y, w, h]);
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      el.style.opacity = visible ? "1" : "0";
    };
    for (const v of p.vectors ?? []) { const g = vecRefs.current.get(v.id); if (g) put(`v-${v.id}`, tmp.set(0, 1.12, 0).applyMatrix4(g.matrixWorld)); }
    if (p.bodyAxes && body.current) for (let k = 0; k < 3; k++) put(`a-${k}`, tmp.set(k === 0 ? AXIS_LEN * 1.14 : 0, k === 1 ? AXIS_LEN * 1.14 : 0, k === 2 ? AXIS_LEN * 1.14 : 0).applyMatrix4(body.current.matrixWorld));
    if (p.onTime && performance.now() - lastReport.current > 240) { lastReport.current = performance.now(); p.onTime(clock.current); }
  });

  const camDir = p.view ? sceneDir(p.view.dir) : new Vector3(0.62, 0.42, 0.66).normalize();
  const dist = p.view?.distance ?? 1.2;
  return (
    <>
      <CameraAt dir={camDir} distance={dist} />
      <ViewOffset fraction={p.subjectOffset ?? 0} fractionY={p.subjectOffsetY ?? 0} />
      <Environment intensity={0.38} background={null} />
      <ambientLight intensity={0.05} />
      <directionalLight position={[-3.2, 2.6, 1.8]} intensity={3.2} color="#ffe2b8" />
      <directionalLight position={[2.8, 0.8, -2.4]} intensity={1.3} color="#8fb6ff" />
      <directionalLight position={[0.6, -2.2, 2.4]} intensity={0.25} color="#ffffff" />
      <Stars radius={30} count={p.quality === "low" ? 900 : 2000} />
      <group ref={body}>
        <CubeSat reducedMotion={p.reducedMotion} showHarness={false} quality={p.quality ?? "low"} />
        {p.bodyAxes && [0, 1, 2].map((k) => {
          const d = new Vector3(k === 0 ? 1 : 0, k === 1 ? 1 : 0, k === 2 ? 1 : 0);
          return <group key={k} quaternion={new Quaternion().setFromUnitVectors(UP, d)} scale={AXIS_LEN}><ArrowMesh color={AXIS_COLORS[k as 0 | 1 | 2]} radius={0.012} /></group>;
        })}
      </group>
      {(p.vectors ?? []).map((v) => <group key={v.id} ref={(g) => { if (g) vecRefs.current.set(v.id, g); else vecRefs.current.delete(v.id); }}><ArrowMesh color={v.color} radius={0.007} /></group>)}
      {p.trailS ? <primitive object={trailLine} /> : null}
    </>
  );
}

/** Frames the subject off-centre with a camera view offset (the scene itself is unchanged). */
function ViewOffset({ fraction, fractionY }: { fraction: number; fractionY: number }) {
  const { camera, size } = useThree();
  useEffect(() => {
    const cam = camera as import("three").PerspectiveCamera;
    if (!cam.isPerspectiveCamera) return;
    if ((fraction || fractionY) && size.width >= 900) cam.setViewOffset(size.width, size.height, -fraction * size.width, -fractionY * size.height, size.width, size.height);
    else cam.clearViewOffset();
    cam.updateProjectionMatrix();
    return () => { cam.clearViewOffset(); cam.updateProjectionMatrix(); };
  }, [camera, size.width, size.height, fraction, fractionY]);
  return null;
}

function CameraAt({ dir, distance }: { dir: Vector3; distance: number }) {
  const key = `${dir.x.toFixed(3)},${dir.y.toFixed(3)},${dir.z.toFixed(3)}|${distance}`;
  return <CameraSetter k={key} dir={dir} distance={distance} />;
}
function CameraSetter({ k, dir, distance }: { k: string; dir: Vector3; distance: number }) {
  const done = useRef("");
  useFrame(({ camera, controls }) => {
    if (done.current === k) return;
    done.current = k;
    camera.position.copy(dir).multiplyScalar(distance);
    camera.lookAt(0, 0, 0);
    (controls as unknown as { update?: () => void } | null)?.update?.();
  });
  return null;
}

export default function AttitudeStage(p: AttitudeStageProps) {
  const maxDpr = Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio || 1, p.quality === "high" ? 1.75 : 1.5);
  const q = useAdaptiveQuality(maxDpr);
  const els = useRef(new Map<string, HTMLSpanElement>());
  const root = useRef<HTMLDivElement | null>(null);
  const labels = p.labels === false ? [] : [
    ...(p.vectors ?? []).map((v) => ({ id: `v-${v.id}`, text: v.label, color: v.color })),
    ...(p.bodyAxes ? (["X", "Y", "Z"] as const).map((a, k) => ({ id: `a-${k}`, text: `body ${a}`, color: AXIS_COLORS[k] })) : []),
  ];
  return (
    <div ref={root} className={p.className} role="img" aria-label={p.label} style={{ position: "relative", width: "100%", height: "100%" }}>
      <Canvas dpr={q.dpr} gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }} camera={{ position: [0.7, 0.5, 0.8], fov: 32, near: 0.01, far: 80 }}
        onCreated={({ gl }) => { trackRendererListeners(gl); gl.toneMapping = ACESFilmicToneMapping; gl.toneMappingExposure = 1.0; gl.setClearColor(0x000000, 0); }}>
        <PerformanceMonitor flipflops={3} bounds={(refresh) => [Math.min(55, refresh - 5), refresh + 1]} onDecline={q.onDecline} onIncline={q.onIncline} onFallback={q.onFallback} />
        <Scene p={p} els={els} root={root} />
        <TrackedOrbitControls modelName="attitude" makeDefault enablePan={false} enableDamping dampingFactor={0.12} minDistance={0.45} maxDistance={3} />
      </Canvas>
      <div className="ctk-lab-labels" aria-hidden="true">
        {labels.map((l) => <span key={l.id} ref={(e) => { if (e) els.current.set(l.id, e); else els.current.delete(l.id); }} className="ctk-lab-label" style={{ borderColor: l.color, opacity: 0 }}>{l.text}</span>)}
      </div>
    </div>
  );
}
