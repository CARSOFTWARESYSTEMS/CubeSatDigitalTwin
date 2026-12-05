// CT-REF-3U, procedural and parametric. Authored in BODY coordinates (metres):
// +Z is the long axis (antenna end), +X/+Y the long-face normals. Every part
// carries userData.componentId (a stable engineering ID from core/components).
// The model holds no physics: power-flow intensity, attitude and temperature
// tint arrive as props from the engine's trajectory.
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  BoxGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion,
  RepeatWrapping, TorusGeometry, TubeGeometry, Vector3, type Material, type Object3D,
} from "three";
import { COMPONENTS } from "@cubetwin/core";
import { createMaterials, disposeMaterials, xrayVariant } from "./materials";
import { applyUniformMaterial, setOpacity, setTextureOffsetX, setVisible } from "./mutate";

export type FaceKey = "px" | "mx" | "py" | "my";

export interface PowerFlows {
  /** Bus power from each long face, W (engine sample). */
  faceW: Record<FaceKey, number>;
  chargeW: number;
  dischargeW: number;
  servedW: number;
}

export interface CubeSatProps {
  dimensions?: readonly [number, number, number];
  explode?: number;
  xray?: boolean;
  selected?: string | null;
  hovered?: string | null;
  onSelect?: (id: string | null) => void;
  onHover?: (id: string | null) => void;
  /** Guided assembly: show components with assemblyStep <= this. null shows everything. */
  assemblyStep?: number | null;
  showHarness?: boolean;
  flows?: PowerFlows | null;
  reducedMotion?: boolean;
  /** Called once with a map from component ID to its anchor object, for label projection. */
  onAnchors?: (anchors: Map<string, Object3D>) => void;
  /**
   * One colour for every part: the one-node thermal view (the engine's node
   * temperature on the thermal scale) or a plain "digital model" render. null shows the normal materials.
   */
  uniformColor?: string | null;
}

const FACES: { key: FaceKey; id: string; n: Vector3; w: Vector3 }[] = [
  { key: "px", id: "solar-px", n: new Vector3(1, 0, 0), w: new Vector3(0, 1, 0) },
  { key: "mx", id: "solar-mx", n: new Vector3(-1, 0, 0), w: new Vector3(0, -1, 0) },
  { key: "py", id: "solar-py", n: new Vector3(0, 1, 0), w: new Vector3(-1, 0, 0) },
  { key: "my", id: "solar-my", n: new Vector3(0, -1, 0), w: new Vector3(1, 0, 0) },
];

/** Exploded offsets (body frame, metres at explode = 1). */
const EXPLODE: Record<string, [number, number, number]> = {
  "solar-px": [0.1, 0, 0], "solar-mx": [-0.1, 0, 0], "solar-py": [0, 0.1, 0], "solar-my": [0, -0.1, 0],
  "adcs-sun-sensors": [0, 0, 0],
  "payload-hm": [0, 0, -0.17], "adcs-reaction-wheels": [0, 0, -0.105], "adcs-magnetorquers": [0, 0, -0.105],
  obc: [0, 0, -0.05], eps: [0, 0, 0.004], battery: [0, 0, 0.06], bms: [0, 0, 0.06], "thermal-heater-battery": [0, 0, 0.06],
  "thermal-sensors": [0, 0, 0.06], "radio-uhf": [0, 0, 0.125], "antenna-uhf": [0, 0, 0.2], structure: [0, 0, 0], harness: [0, 0, 0],
};

const STEP = Object.fromEntries(COMPONENTS.map((c) => [c.id, c.assemblyStep]));

function Part({ id, children, position }: { id: string; children: ReactNode; position?: [number, number, number] }) {
  return (
    <group name={id} userData={{ componentId: id }} position={position}>
      {children}
    </group>
  );
}

function basisQuaternion(w: Vector3, n: Vector3) {
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(w, new Vector3(0, 0, 1), n));
}

function dashTexture() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 128; c.height = 8;
  const g = c.getContext("2d");
  if (!g) return null;
  g.clearRect(0, 0, 128, 8);
  const grad = g.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, "rgba(255,255,255,0)");
  grad.addColorStop(0.55, "rgba(255,255,255,0.15)");
  grad.addColorStop(0.85, "rgba(255,255,255,1)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 8);
  const t = new CanvasTexture(c);
  t.wrapS = t.wrapT = RepeatWrapping;
  return t;
}

interface Route { id: string; points: [number, number, number][]; kind: "array" | "charge" | "discharge" | "load" | "rf"; face?: FaceKey; radius: number; cable: "white" | "orange" }

const ROUTES: Route[] = [
  { id: "array-px", kind: "array", face: "px", radius: 0.0016, cable: "white", points: [[0.044, 0.028, 0.13], [0.04, 0.034, 0.07], [0.034, 0.034, 0.01], [0.026, 0.028, -0.003]] },
  { id: "array-mx", kind: "array", face: "mx", radius: 0.0016, cable: "white", points: [[-0.044, -0.028, 0.13], [-0.04, -0.034, 0.07], [-0.034, -0.034, 0.01], [-0.026, -0.028, -0.003]] },
  { id: "array-py", kind: "array", face: "py", radius: 0.0016, cable: "white", points: [[-0.028, 0.044, -0.13], [-0.034, 0.04, -0.07], [-0.034, 0.034, -0.02], [-0.028, 0.026, -0.006]] },
  { id: "array-my", kind: "array", face: "my", radius: 0.0016, cable: "white", points: [[0.028, -0.044, -0.13], [0.034, -0.04, -0.07], [0.034, -0.034, -0.02], [0.028, -0.026, -0.006]] },
  { id: "battery-link", kind: "charge", radius: 0.0022, cable: "orange", points: [[-0.03, 0.03, -0.003], [-0.036, 0.036, 0.015], [-0.03, 0.03, 0.034]] },
  { id: "load-bus", kind: "load", radius: 0.002, cable: "white", points: [[0.036, -0.036, 0.09], [0.038, -0.038, 0.03], [0.038, -0.038, -0.05], [0.036, -0.036, -0.135]] },
  { id: "coax", kind: "rf", radius: 0.0012, cable: "white", points: [[0.018, 0.012, 0.1], [0.024, 0.02, 0.135], [0.03, 0.026, 0.167]] },
];

/** Body-frame anchor points for labels and camera focus. */
export const COMPONENT_ANCHORS: Record<string, [number, number, number]> = {
  structure: [0.05, 0.05, 0.17], "solar-px": [0.05, 0, 0.06], "solar-mx": [-0.05, 0, -0.06], "solar-py": [0, 0.05, 0.02], "solar-my": [0, -0.05, -0.02],
  "payload-hm": [0, 0, -0.135], "adcs-reaction-wheels": [0.02, 0.018, -0.078], "adcs-magnetorquers": [0, -0.035, -0.09], obc: [0, 0, -0.045],
  eps: [0, 0, -0.005], battery: [0, 0, 0.045], bms: [0.03, -0.03, 0.037], "thermal-heater-battery": [0, 0.01, 0.055], "thermal-sensors": [0.03, 0.01, 0.054],
  "radio-uhf": [0, 0, 0.095], "antenna-uhf": [0.12, 0.02, 0.17], "adcs-sun-sensors": [0.05, 0, 0.152], harness: [0.036, -0.036, 0.03],
};

export default function CubeSat({
  dimensions = [0.1, 0.1, 0.3405], explode = 0, xray = false, selected = null, hovered = null, onSelect, onHover,
  assemblyStep = null, showHarness = true, flows = null, reducedMotion = false, onAnchors, uniformColor = null,
}: CubeSatProps) {
  const mats = useMemo(() => createMaterials(), []);
  const xrayMats = useMemo(() => {
    const m = new Map<Material, Material>();
    for (const k of ["aluminium", "rail", "cell", "panelSubstrate", "glass"] as const) m.set(mats[k], xrayVariant(mats[k]));
    return m;
  }, [mats]);
  useEffect(() => () => {
    disposeMaterials(mats);
    xrayMats.forEach((m) => m.dispose());
  }, [mats, xrayMats]);

  const [X, Y, Z] = dimensions;
  const hx = X / 2, hy = Y / 2, hz = Z / 2;
  const rail = 0.0085;
  const groups = useRef(new Map<string, Group>());
  const animated = useRef(new Map<string, { offset: number; vis: number }>());
  const root = useRef<Group>(null);
  const flowMats = useRef(new Map<string, MeshBasicMaterial>());
  const dash = useMemo(() => dashTexture(), []);
  const uniformMat = useMemo(() => new MeshStandardMaterial({ color: "#888888", roughness: 0.7, metalness: 0, emissiveIntensity: 0.18 }), []);
  useEffect(() => () => uniformMat.dispose(), [uniformMat]);
  // Runs after every render so parts that mount later (assembly steps) are covered too.
  useEffect(() => {
    if (root.current) applyUniformMaterial(root.current, uniformColor ? uniformMat : null, uniformColor);
  });

  useEffect(() => {
    if (!root.current || !onAnchors) return;
    const anchors = new Map<string, Object3D>();
    for (const [id, p] of Object.entries(COMPONENT_ANCHORS)) {
      const g = groups.current.get(id);
      const o = new Group();
      o.position.set(...p);
      (g ?? root.current).add(o);
      if (g) o.position.sub(new Vector3(0, 0, 0));
      anchors.set(id, o);
    }
    onAnchors(anchors);
    return () => anchors.forEach((o) => o.removeFromParent());
  }, [onAnchors]);

  // Animated explode / assembly, frame-rate independent damping.
  useFrame((_, dt) => {
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 6);
    for (const [id, g] of groups.current) {
      const off = EXPLODE[id] ?? [0, 0, 0];
      const step = STEP[id] ?? 1;
      const visibleTarget = assemblyStep === null || step <= assemblyStep ? 1 : 0;
      const enteringBoost = assemblyStep !== null && step === assemblyStep ? 1.6 : 0;
      const st = animated.current.get(id) ?? { offset: explode + enteringBoost, vis: visibleTarget };
      st.offset += (explode + (assemblyStep !== null && step > assemblyStep ? 1.6 : 0) - st.offset) * k;
      st.vis += (visibleTarget - st.vis) * k;
      animated.current.set(id, st);
      g.position.set(off[0] * st.offset, off[1] * st.offset, off[2] * st.offset);
      setVisible(g, id === "harness" ? showHarness && st.vis > 0.02 && explode < 0.35 : st.vis > 0.02);
    }
    // Power-flow dashes: speed and opacity from engine power (no physics here).
    const t = performance.now() / 1000;
    for (const r of ROUTES) {
      const m = flowMats.current.get(r.id);
      if (!m || !m.map) continue;
      let p = 0;
      if (flows) {
        if (r.kind === "array" && r.face) p = flows.faceW[r.face];
        else if (r.kind === "charge") p = flows.chargeW > 0 ? flows.chargeW : flows.dischargeW;
        else if (r.kind === "load") p = flows.servedW;
        else if (r.kind === "rf") p = 0;
      }
      const reverse = r.kind === "charge" && flows !== null && flows.chargeW <= 0 && flows.dischargeW > 0;
      setOpacity(m, flows ? Math.min(0.95, 0.15 + p / 6) * (p > 1e-6 ? 1 : 0) : 0);
      m.color.set(r.kind === "array" ? "#5eead4" : r.kind === "charge" ? (reverse ? "#fbbf24" : "#4ade80") : "#93c5fd");
      if (!reducedMotion) setTextureOffsetX(m.map, (reverse ? 1 : -1) * t * (0.3 + p * 0.25));
    }
  });

  const reg = (id: string) => (g: Group | null) => {
    if (g) groups.current.set(id, g);
    else groups.current.delete(id);
  };
  const M = (m: Material) => (xray ? xrayMats.get(m) ?? m : m);
  const pick = (e: { stopPropagation: () => void; object: Object3D }) => {
    e.stopPropagation();
    let o: Object3D | null = e.object;
    while (o && !o.userData.componentId) o = o.parent;
    onSelect?.(o ? (o.userData.componentId as string) : null);
  };
  const hover = (e: { stopPropagation: () => void; object: Object3D }) => {
    e.stopPropagation();
    let o: Object3D | null = e.object;
    while (o && !o.userData.componentId) o = o.parent;
    onHover?.(o ? (o.userData.componentId as string) : null);
  };

  const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);
  const geo = useMemo(() => ({
    rail: box(rail, rail, Z),
    frameX: box(X - 2 * rail, 0.004, 0.006),
    frameY: box(0.004, Y - 2 * rail, 0.006),
    panel: box(X - 2 * rail - 0.001, Z - 0.014, 0.0016),
    cell: new PlaneGeometry(0.039, 0.0565),
    board: box(0.086, 0.086, 0.0016),
    chip: box(0.014, 0.014, 0.0018),
    chipS: box(0.007, 0.005, 0.0014),
    conn: box(0.05, 0.006, 0.006),
    rod: new CylinderGeometry(0.0015, 0.0015, Z - 0.01, 12),
    cell18650: new CylinderGeometry(0.009, 0.009, 0.065, 40),
    cap18650: new CylinderGeometry(0.0062, 0.0062, 0.0012, 24),
    heater: new CylinderGeometry(0.0096, 0.0096, 0.05, 40, 1, true, 0, Math.PI),
    wheel: new CylinderGeometry(0.0135, 0.0135, 0.011, 40),
    wheelRim: new TorusGeometry(0.0128, 0.0012, 10, 40),
    torquer: new CylinderGeometry(0.0042, 0.0042, 0.062, 24),
    torquerCore: new CylinderGeometry(0.0025, 0.0025, 0.068, 16),
    coil: new TorusGeometry(0.034, 0.0028, 12, 64),
    can: box(0.05, 0.04, 0.008),
    tape: box(0.17, 0.0045, 0.0003),
    endPlate: box(X - 2 * rail, Y - 2 * rail, 0.002),
    window: new CylinderGeometry(0.009, 0.009, 0.0016, 32),
    sensorHead: new CylinderGeometry(0.008, 0.01, 0.018, 32),
    sun: box(0.011, 0.011, 0.0018),
    dot: box(0.004, 0.004, 0.0006),
    inductor: new CylinderGeometry(0.0045, 0.0045, 0.005, 20),
    burn: box(0.012, 0.006, 0.004),
  }), [X, Y, Z]);
  useEffect(() => () => Object.values(geo).forEach((g) => g.dispose()), [geo]);

  const tubes = useMemo(() => ROUTES.map((r) => ({
    r,
    geo: new TubeGeometry(new CatmullRomCurve3(r.points.map((p) => new Vector3(...p))), 40, r.radius, 10, false),
    flowGeo: new TubeGeometry(new CatmullRomCurve3(r.points.map((p) => new Vector3(...p))), 40, r.radius * 1.35, 10, false),
  })), []);
  useEffect(() => () => tubes.forEach((t) => { t.geo.dispose(); t.flowGeo.dispose(); }), [tubes]);

  const cellPos: [number, number][] = [];
  for (const cx of [-0.0205, 0.0205]) for (const cy of [-0.117, -0.039, 0.039, 0.117]) cellPos.push([cx, cy]);
  const railPos: [number, number][] = [[hx - rail / 2, hy - rail / 2], [-hx + rail / 2, hy - rail / 2], [hx - rail / 2, -hy + rail / 2], [-hx + rail / 2, -hy + rail / 2]];
  const frameZs = [hz - 0.003, -hz + 0.003, 0.0567, -0.0567];

  const board = (id: string, z: number, mat: Material, extra?: ReactNode) => (
    <group position={[0, 0, z]}>
      <mesh geometry={geo.board} material={M(mat)} />
      {extra}
    </group>
  );

  const parts: { id: string; node: ReactNode }[] = [
    {
      id: "structure",
      node: (
        <>
          {railPos.map(([x, y], i) => <mesh key={i} geometry={geo.rail} material={M(mats.rail)} position={[x, y, 0]} />)}
          {frameZs.map((z, i) => (
            <group key={i} position={[0, 0, z]}>
              <mesh geometry={geo.frameX} material={M(mats.aluminium)} position={[0, hy - 0.002 - 0.0005, 0]} />
              <mesh geometry={geo.frameX} material={M(mats.aluminium)} position={[0, -hy + 0.002 + 0.0005, 0]} />
              <mesh geometry={geo.frameY} material={M(mats.aluminium)} position={[hx - 0.002 - 0.0005, 0, 0]} />
              <mesh geometry={geo.frameY} material={M(mats.aluminium)} position={[-hx + 0.002 + 0.0005, 0, 0]} />
            </group>
          ))}
          {[[0.04, 0.04], [-0.04, 0.04], [0.04, -0.04], [-0.04, -0.04]].map(([x, y], i) => (
            <mesh key={`rod${i}`} geometry={geo.rod} material={M(mats.aluminium)} position={[x!, y!, 0]} rotation={[Math.PI / 2, 0, 0]} />
          ))}
          <mesh geometry={geo.endPlate} material={M(mats.aluminium)} position={[0, 0, -hz + 0.001]} />
        </>
      ),
    },
    ...FACES.map((f) => ({
      id: f.id,
      node: (
        <group position={f.n.clone().multiplyScalar(hx - 0.0012).toArray() as [number, number, number]} quaternion={basisQuaternion(f.w, f.n)}>
          <mesh geometry={geo.panel} material={M(mats.panelSubstrate)} />
          {cellPos.map(([cx, cy], i) => <mesh key={i} geometry={geo.cell} material={M(mats.cell)} position={[cx, cy, 0.00085]} />)}
        </group>
      ),
    })),
    {
      id: "adcs-sun-sensors",
      node: FACES.map((f) => (
        <group key={f.key} position={f.n.clone().multiplyScalar(hx).toArray() as [number, number, number]} quaternion={basisQuaternion(f.w, f.n)}>
          <mesh geometry={geo.sun} material={mats.glass} position={[0, 0.152, 0.0005]} />
        </group>
      )),
    },
    {
      id: "payload-hm",
      node: board("payload-hm", -0.135, mats.pcbBlue, <>
        <mesh geometry={geo.chip} material={mats.chip} position={[0.012, 0.01, 0.0017]} />
        <mesh geometry={geo.chipS} material={mats.chip} position={[-0.02, 0.02, 0.0016]} />
        <mesh geometry={geo.conn} material={mats.connector} position={[0, -0.036, 0.004]} />
        <mesh geometry={geo.sensorHead} material={mats.wheel} position={[0, 0, -0.012]} rotation={[Math.PI / 2, 0, 0]} />
        <mesh geometry={geo.window} material={mats.glass} position={[0, 0, -0.0315]} rotation={[Math.PI / 2, 0, 0]} />
      </>),
    },
    {
      id: "adcs-reaction-wheels",
      node: (
        <group position={[0, 0, -0.095]}>
          <mesh geometry={geo.board} material={mats.pcbBlack} />
          {([[-0.02, 0.018, 0.012, [0, 0, Math.PI / 2]], [0.022, 0.018, 0.012, [0, 0, 0]], [0, -0.016, 0.009, [Math.PI / 2, 0, 0]]] as const).map(([x, y, z, rot], i) => (
            <group key={i} position={[x, y, z]} rotation={rot as unknown as [number, number, number]}>
              <mesh geometry={geo.wheel} material={mats.wheel} />
              <mesh geometry={geo.wheelRim} material={mats.shieldCan} rotation={[Math.PI / 2, 0, 0]} position={[0, 0.0056, 0]} />
            </group>
          ))}
        </group>
      ),
    },
    {
      id: "adcs-magnetorquers",
      node: (
        <group position={[0, 0, -0.095]}>
          <group position={[0, -0.036, 0.006]} rotation={[0, 0, Math.PI / 2]}>
            <mesh geometry={geo.torquer} material={mats.copper} />
            <mesh geometry={geo.torquerCore} material={mats.ferrite} />
          </group>
          <group position={[0.036, -0.004, 0.006]}>
            <mesh geometry={geo.torquer} material={mats.copper} />
            <mesh geometry={geo.torquerCore} material={mats.ferrite} />
          </group>
          <mesh geometry={geo.coil} material={mats.copper} position={[0, 0, -0.008]} />
        </group>
      ),
    },
    {
      id: "obc",
      node: board("obc", -0.045, mats.pcbGreen, <>
        <mesh geometry={geo.chip} material={mats.chip} position={[0, 0, 0.0017]} />
        <mesh geometry={geo.chipS} material={mats.chip} position={[0.022, 0.012, 0.0016]} />
        <mesh geometry={geo.chipS} material={mats.chip} position={[0.022, -0.006, 0.0016]} />
        <mesh geometry={geo.chipS} material={mats.chip} position={[-0.022, 0.016, 0.0016]} />
        <mesh geometry={geo.conn} material={mats.connector} position={[0, 0.036, 0.004]} />
      </>),
    },
    {
      id: "eps",
      node: board("eps", -0.005, mats.pcbBlack, <>
        {[[-0.02, 0.02], [0, 0.02], [0.02, 0.02], [-0.02, -0.004]].map(([x, y], i) => (
          <mesh key={i} geometry={geo.inductor} material={mats.ferrite} position={[x!, y!, 0.0033]} rotation={[Math.PI / 2, 0, 0]} />
        ))}
        <mesh geometry={geo.chip} material={mats.chip} position={[0.018, -0.012, 0.0017]} />
        <mesh geometry={geo.conn} material={mats.connector} position={[0, -0.036, 0.004]} />
      </>),
    },
    {
      id: "battery",
      node: board("battery", 0.035, mats.pcbGreen, <>
        {[-0.0105, 0.0105].map((y, i) => (
          <group key={i} position={[0, y, 0.0098]} rotation={[0, 0, Math.PI / 2]}>
            <mesh geometry={geo.cell18650} material={mats.batteryWrap} />
            <mesh geometry={geo.cap18650} material={mats.nickel} position={[0, 0.0326, 0]} />
            <mesh geometry={geo.cap18650} material={mats.nickel} position={[0, -0.0326, 0]} />
          </group>
        ))}
      </>),
    },
    { id: "bms", node: <group position={[0.03, -0.03, 0.0368]}><mesh geometry={geo.chip} material={mats.chip} /></group> },
    {
      id: "thermal-heater-battery",
      node: [-0.0105, 0.0105].map((y, i) => (
        <mesh key={i} geometry={geo.heater} material={mats.kapton} position={[0, y, 0.0448]} rotation={[0, 0, Math.PI / 2]} />
      )),
    },
    {
      id: "thermal-sensors",
      node: <>
        <mesh geometry={geo.dot} material={mats.sensorWhite} position={[0.012, 0.0105, 0.0542]} />
        <mesh geometry={geo.dot} material={mats.sensorWhite} position={[-0.012, -0.0105, 0.0542]} />
      </>,
    },
    {
      id: "radio-uhf",
      node: board("radio-uhf", 0.095, mats.pcbBlue, <>
        <mesh geometry={geo.can} material={mats.shieldCan} position={[-0.008, -0.01, 0.0048]} />
        <mesh geometry={geo.conn} material={mats.connector} position={[0, 0.036, 0.004]} />
      </>),
    },
    {
      id: "antenna-uhf",
      node: (
        <group position={[0, 0, hz - 0.0015]}>
          <mesh geometry={geo.board} material={mats.pcbBlack} />
          {([[0, 0], [Math.PI / 2, 1], [Math.PI, 2], [-Math.PI / 2, 3]] as const).map(([a, i]) => (
            <group key={i} rotation={[0, 0, a]}>
              <mesh geometry={geo.tape} material={mats.tape} position={[0.043 + 0.085, 0.018, 0.0012]} />
              <mesh geometry={geo.burn} material={mats.chip} position={[0.036, 0.018, 0.0022]} />
            </group>
          ))}
        </group>
      ),
    },
    {
      id: "harness",
      node: tubes.map(({ r, geo: g, flowGeo }) => (
        <group key={r.id}>
          <mesh geometry={g} material={r.cable === "orange" ? mats.cableOrange : mats.cableWhite} />
          {dash && r.kind !== "rf" && (
            <mesh geometry={flowGeo} renderOrder={5} userData={{ keepMaterial: true }}>
              <meshBasicMaterial
                ref={(m: MeshBasicMaterial | null) => { if (m) { if (!m.map) { m.map = dash.clone(); m.map.needsUpdate = true; m.map.repeat.set(4, 1); } flowMats.current.set(r.id, m); } }}
                transparent opacity={0} depthWrite={false} toneMapped={false}
              />
            </mesh>
          )}
        </group>
      )),
    },
  ];

  return (
    <group ref={root} onPointerDown={pick} onPointerOver={hover} onPointerOut={() => onHover?.(null)}>
      {parts.map(({ id, node }) => (
        <group key={id} ref={reg(id)}>
          <Part id={id}>{node}</Part>
          {(selected === id || hovered === id) && <SelectionBox target={id} groups={groups} strong={selected === id} />}
        </group>
      ))}
    </group>
  );
}

/** Animated cyan bounding-box border around the selected component (no filled highlight). */
function SelectionBox({ target, groups, strong }: { target: string; groups: React.MutableRefObject<Map<string, Group>>; strong: boolean }) {
  const ref = useRef<Mesh>(null);
  const mat = useMemo(() => new MeshBasicMaterial({ color: "#22d3ee", wireframe: true, transparent: true, opacity: strong ? 0.9 : 0.4, depthTest: false }), [strong]);
  useEffect(() => () => mat.dispose(), [mat]);
  useFrame(({ clock }) => {
    const g = groups.current.get(target);
    const m = ref.current;
    if (!g || !m) return;
    const inner = g.children[0];
    if (!inner) return;
    const b = new Vector3(), c = new Vector3();
    const box3 = new (class { min = new Vector3(Infinity, Infinity, Infinity); max = new Vector3(-Infinity, -Infinity, -Infinity); })();
    inner.updateWorldMatrix(true, true);
    const inv = new Matrix4().copy(g.matrixWorld).invert();
    inner.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      mesh.geometry.computeBoundingBox();
      const bb = mesh.geometry.boundingBox!;
      for (const x of [bb.min.x, bb.max.x]) for (const y of [bb.min.y, bb.max.y]) for (const z of [bb.min.z, bb.max.z]) {
        const p = new Vector3(x, y, z).applyMatrix4(mesh.matrixWorld).applyMatrix4(inv);
        box3.min.min(p); box3.max.max(p);
      }
    });
    if (!Number.isFinite(box3.min.x)) return;
    b.subVectors(box3.max, box3.min).addScalar(0.004);
    c.addVectors(box3.max, box3.min).multiplyScalar(0.5);
    m.position.copy(c);
    m.scale.copy(b);
    mat.opacity = (strong ? 0.65 : 0.3) + 0.25 * Math.sin(clock.elapsedTime * 3);
  });
  return <mesh ref={ref} geometry={UNIT_BOX} material={mat} renderOrder={10} raycast={() => null} userData={{ keepMaterial: true }} />;
}

const UNIT_BOX = new BoxGeometry(1, 1, 1);
