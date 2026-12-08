// CT-REF-3U hardware model (workstream H1). Every part is generated from the hardware
// registry and layout tables in @cubetwin/core: structure (CDS Rev 14.1 envelope),
// PC/104 boards with their parts, panels, battery pack, ADCS actuators, antenna and a
// harness routed from the interface table. Authored in millimetres in the BODY frame
// (+Z antenna end, +X/+Y long-face normals); the root group scales to metres.
// Meshes carry their registry IDs (userData.hwId, or userData.instanceIds per instance).
// The model holds no physics: power flow, attitude and temperature tint arrive as props.
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { memo, useCallback, useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import {
  Box3, BoxGeometry, CanvasTexture, DoubleSide, EdgesGeometry, Group, LineBasicMaterial, LineSegments, Matrix4, MeshBasicMaterial, MeshStandardMaterial, Plane, RepeatWrapping, Vector3,
  type InstancedMesh, type Intersection, type Material, type Mesh, type MeshPhysicalMaterial, type Object3D,
} from "three";
import { BOARDS, COMPONENTS, FACE_AXES, FACE_KEYS, HARDWARE, PANEL_PARTS, hardwareById, type FaceKey } from "@cubetwin/core";
import { AntennaElements, BatteryPack, Magnetorquers, ReactionWheels, SensorHead, SolarPanel, StackExtenders } from "./hardware/Assemblies";
import BoardModel from "./hardware/Board";
import HarnessModel from "./hardware/Harness";
import type { Shading } from "./adaptive";
import { CELL_IRIDESCENCE, createHardwareMaterials, disposeHardwareMaterials, ghostVariant } from "./hardware/materials";
import StructureModel from "./hardware/Structure";
import { applyMaterialOverrides, setLocalClipping, setOpacity, setPlane, setTextureOffsetX, setVisible, updateClipPlanes } from "./mutate";

export type { FaceKey };

export interface PowerFlows {
  /** Bus power from each long face, W (engine sample). */
  faceW: Record<FaceKey, number>;
  chargeW: number;
  dischargeW: number;
  servedW: number;
}

export interface CubeSatProps {
  /** Kept for compatibility; the hardware model is the fixed CT-REF-3U envelope. */
  dimensions?: readonly [number, number, number];
  explode?: number;
  xray?: boolean;
  /** Selected R1 assembly ID (core/components). */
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
  /**
   * Multi-node thermal view (lesson 23): one colour per node of the body's thermal network: the four
   * long-face panels (+X −X +Y −Y), the end plates (+Z −Z), the frame (rails, side frames, ribs) and
   * everything inside. Takes precedence over uniformColor. null shows the normal materials.
   */
  nodeColors?: Readonly<Record<ThermalNodeKey, string> & { battery?: string }> | null;
  /** With nodeColors and a battery colour (lesson 24): everything but the battery pack translucent, so the pack shows inside. */
  nodeXray?: boolean;
  /** Selected part: any hardware registry ID (L2–L4); drawn with its own border. */
  selectedPart?: string | null;
  hoveredPart?: string | null;
  /** Called with the registry ID of the picked part (exact to the instance). */
  onSelectPart?: (id: string | null) => void;
  onHoverPart?: (id: string | null) => void;
  /** Lift parts off their boards, 0–1: the selected assembly's boards, or every board. */
  localExplode?: number;
  /** Cut the shell (structure and panels) away over the quadrant facing the camera. */
  cutaway?: boolean;
  /** Show internals: wheel rotors, cells under the heater film, parts under the RF shield. */
  revealInternals?: boolean;
  /** Ghost every assembly that does not contain this R1 or registry ID. */
  isolate?: string | null;
  /** How `isolate` treats the other assemblies: "ghost" (default, translucent) or "hide" (not drawn). Opt-in;
   *  "hide" leaves no overlapping translucent layers, which shimmer while the camera moves (B1 flicker probe). */
  isolateMode?: "ghost" | "hide";
  /** Ground configuration: RBF pin and streamer fitted, antenna elements stowed. */
  groundConfig?: boolean;
  quality?: "high" | "low";
  /**
   * Explode offsets (mm at explode = 1) per scene group, replacing the default ones for the listed
   * groups (e.g. a long-axis "product render" layout). Presentation only; omitted groups keep theirs.
   */
  explodeLayout?: Partial<Record<string, [number, number, number]>>;
  /** Economy shading drops the cells' thin-film iridescence (set by the stages' adaptive quality). */
  shading?: Shading;
}

const R1_IDS = new Set(COMPONENTS.map((c) => c.id));
/** Registry groups that have no R1 component: reported as the nearest R1 assembly. */
const R1_FALLBACK: Record<string, string> = { adcs: "adcs-reaction-wheels", "stack-bus": "harness" };
const STEP: Record<string, number> = Object.fromEntries(COMPONENTS.map((c) => [c.id, c.assemblyStep]));

const recordCache = new Map<string, string | null>();
/** R1 assembly ID for any registry ID (L4 construction features resolve through their parents). */
export function assemblyOf(id: string): string | null {
  const hit = recordCache.get(id);
  if (hit !== undefined) return hit;
  let k = id, r = hardwareById(k);
  while (!r && /[#:/]/.test(k)) { k = k.replace(/[#:/][^#:/]*$/, ""); r = hardwareById(k); }
  const g = r?.group ?? (r && R1_IDS.has(r.id) ? r.id : null);
  const out = g ? (R1_IDS.has(g) ? g : R1_FALLBACK[g] ?? null) : null;
  recordCache.set(id, out);
  return out;
}

/** True when `id` is `target` or one of its descendants (by registry ID convention). */
export function withinPart(id: string, target: string) {
  return id === target || id.startsWith(`${target}#`) || id.startsWith(`${target}/`) || id.startsWith(`${target}:`);
}

const matchesTarget = (id: string, target: string) => assemblyOf(id) === target || withinPart(id, target);

interface SceneGroup { key: string; explodeMm: [number, number, number]; hosts: string[] }

/** Physical assemblies that move as one in the exploded view (offsets in mm at explode = 1). */
const SCENE: SceneGroup[] = [
  { key: "structure", explodeMm: [0, 0, 0], hosts: ["structure"] },
  ...FACE_KEYS.map((f): SceneGroup => ({ key: `solar-${f}`, explodeMm: FACE_AXES[f].n.map((v) => v * 95) as [number, number, number], hosts: f === "px" ? [`solar-${f}`, "adcs-sun-sensors"] : [`solar-${f}`] })),
  { key: "payload-hm", explodeMm: [0, 0, -120], hosts: ["payload-hm"] },
  { key: "adcs-reaction-wheels", explodeMm: [0, 0, -80], hosts: ["adcs-reaction-wheels"] },
  { key: "adcs-magnetorquers", explodeMm: [0, 0, -80], hosts: ["adcs-magnetorquers"] },
  { key: "obc", explodeMm: [0, 0, -40], hosts: ["obc"] },
  { key: "eps", explodeMm: [0, 0, 0], hosts: ["eps"] },
  { key: "battery", explodeMm: [0, 0, 40], hosts: ["battery", "bms", "thermal-heater-battery", "thermal-sensors"] },
  { key: "radio-uhf", explodeMm: [0, 0, 90], hosts: ["radio-uhf"] },
  { key: "antenna-uhf", explodeMm: [0, 0, 120], hosts: ["antenna-uhf"] },
  { key: "harness", explodeMm: [0, 0, 0], hosts: ["harness"] },
];
const SCENE_OF: Record<string, string> = Object.fromEntries(SCENE.flatMap((g) => g.hosts.map((h) => [h, g.key])));

/** Label anchors (body frame, mm): mean position of each assembly's parts, with readable overrides. */
function anchorsMm(): Record<string, [number, number, number]> {
  const sum = new Map<string, [number, number, number, number]>();
  for (const r of HARDWARE.records) {
    const p = r.geometry.positionMm;
    if (!p || r.level < 3) continue;
    const a = assemblyOf(r.id);
    if (!a) continue;
    const s = sum.get(a) ?? [0, 0, 0, 0];
    sum.set(a, [s[0] + p[0], s[1] + p[1], s[2] + p[2], s[3] + 1]);
  }
  const out: Record<string, [number, number, number]> = {};
  for (const [k, [x, y, z, n]] of sum) out[k] = [x / n, y / n, z / n];
  const o = PANEL_PARTS.outerMm;
  return {
    ...out,
    structure: [50, 50, 170], harness: [39.5, 46.8, -40],
    "solar-px": [o, 0, 60], "solar-mx": [-o, 0, -60], "solar-py": [0, o, 20], "solar-my": [0, -o, -20],
    "adcs-sun-sensors": [o + 1.2, PANEL_PARTS.PD1.u, PANEL_PARTS.PD1.z],
    "antenna-uhf": [130, 18, 169], "payload-hm": [0, 0, -155], obc: [0, 0, -86], eps: [0, 0, -70], "radio-uhf": [0, 0, -22],
  };
}
const ANCHORS_MM = anchorsMm();

/** Body-frame anchor points (metres) for labels and camera focus. */
export const COMPONENT_ANCHORS: Record<string, [number, number, number]> = Object.fromEntries(
  COMPONENTS.map((c) => [c.id, (ANCHORS_MM[c.id] ?? [0, 0, 0]).map((v) => v / 1000) as [number, number, number]]),
);

function dashTexture() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 128; c.height = 8;
  const g = c.getContext("2d");
  if (!g) return null;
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

const FLOW_KIND: Record<string, "array" | "charge" | "load" | "rf"> = {
  "array-px": "array", "array-mx": "array", "array-py": "array", "array-my": "array", "battery-link": "charge", "load-bus": "load", coax: "rf",
};

/** Nodes of the lesson-23 body network, and the node a registry ID belongs to. */
export type ThermalNodeKey = "+X" | "-X" | "+Y" | "-Y" | "+Z" | "-Z" | "frame" | "inside";
export const THERMAL_NODE_KEYS: readonly ThermalNodeKey[] = ["+X", "-X", "+Y", "-Y", "+Z", "-Z", "frame", "inside"];
const PANEL_NODE: Record<string, ThermalNodeKey> = { "solar-px": "+X", "solar-mx": "-X", "solar-py": "+Y", "solar-my": "-Y" };
export function thermalNodeOf(id: string): ThermalNodeKey {
  const face = PANEL_NODE[id.split(/[/:#]/)[0]!];
  if (face) return face;
  if (id.startsWith("structure/end-plate-pz")) return "+Z";
  if (id.startsWith("structure/end-plate-mz")) return "-Z";
  if (/^structure\/(rail|side-frame|rib)-/.test(id)) return "frame";
  return "inside";
}
/** The battery pack's own parts (lesson 24's battery node): the cells, their cradles and strips, the heater film and the thermistors. */
export const isBatteryPackPart = (id: string) => /^battery:(B\d|HTR|RT)/.test(id) || id.startsWith("battery/");

/** IDs carried by a mesh: one per instance, or the nearest hwId up the tree. */
function meshIds(m: Object3D): string[] {
  const inst = m.userData.instanceIds as string[] | undefined;
  if (inst) return inst;
  let o: Object3D | null = m;
  while (o && !o.userData.hwId) o = o.parent;
  return o ? [o.userData.hwId as string] : [];
}

function shownWithin(o: Object3D, root: Object3D) {
  for (let p: Object3D | null = o; p && p !== root; p = p.parent) if (!p.visible) return false;
  return true;
}

const Board = memo(BoardModel);
const Structure = memo(StructureModel);
const Harness = memo(HarnessModel);
const Panel = memo(SolarPanel);

export default function CubeSat({
  dimensions, explode = 0, xray = false, selected = null, hovered = null, onSelect, onHover,
  assemblyStep = null, showHarness = true, flows = null, reducedMotion = false, onAnchors, uniformColor = null,
  selectedPart = null, hoveredPart = null, onSelectPart, onHoverPart, localExplode = 0, cutaway = false, revealInternals = false,
  isolate = null, isolateMode = "ghost", groundConfig = false, quality = "high", shading = "full", explodeLayout, nodeColors = null, nodeXray = false,
}: CubeSatProps) {
  void dimensions;
  const mats = useMemo(() => createHardwareMaterials(), []);
  useEffect(() => () => disposeHardwareMaterials(mats), [mats]);
  const gl = useThree((s) => s.gl);
  useEffect(() => { setLocalClipping(gl, true); }, [gl]);

  const root = useRef<Group>(null);
  const groups = useRef(new Map<string, Group>());
  const animated = useRef(new Map<string, { offset: number; vis: number }>());
  const cutSide = useRef<[number, number]>([1, 1]);

  // Shell variants (x-ray ghost, cutaway clip) are cached clones; the originals stay untouched.
  const clip = useMemo(() => ({ local: [new Plane(new Vector3(-1, 0, 0), 0), new Plane(new Vector3(0, -1, 0), 0)], world: [new Plane(), new Plane()] }), []);
  const variants = useMemo(() => new Map<string, Material>(), []);
  const ghosts = useMemo(() => new Map<Material, Material>(), []);
  useEffect(() => () => { variants.forEach((m) => m.dispose()); ghosts.forEach((m) => m.dispose()); }, [variants, ghosts]);
  // Economy shading: the cells (and their cached x-ray/cutaway clones) drop the thin film.
  useEffect(() => {
    const film = shading === "full" && quality === "high" ? CELL_IRIDESCENCE : 0;
    const set = (m: Material | undefined) => { const p = m as MeshPhysicalMaterial | undefined; if (p && "iridescence" in p && p.iridescence !== film) { p.iridescence = film; p.needsUpdate = true; } };
    set(mats.cell); set(ghosts.get(mats.cell));
    variants.forEach((v, key) => { if (key.startsWith(`${mats.cell.uuid}|`)) set(v); });
  }, [mats, shading, quality, variants, ghosts]);
  const shell = useCallback((m: Material): Material => {
    if (!xray && !cutaway) return m;
    const key = `${m.uuid}|${xray ? "x" : ""}${cutaway ? "c" : ""}`;
    let v = variants.get(key);
    if (!v) {
      v = xray ? ghostVariant(m, 0.12) : m.clone();
      if (cutaway) { v.clippingPlanes = clip.world; v.clipIntersection = true; v.clipShadows = true; v.side = DoubleSide; }
      variants.set(key, v);
    }
    return v;
  }, [xray, cutaway, variants, clip]);
  const ghostOf = useCallback((m: Material) => {
    let g = ghosts.get(m);
    if (!g) { g = ghostVariant(m, 0.1); g.clippingPlanes = m.clippingPlanes; g.clipIntersection = m.clipIntersection; ghosts.set(m, g); }
    return g;
  }, [ghosts]);

  const uniformMat = useMemo(() => new MeshStandardMaterial({ color: "#888888", roughness: 0.7, metalness: 0, emissiveIntensity: 0.18 }), []);
  useEffect(() => () => uniformMat.dispose(), [uniformMat]);
  const nodeMats = useMemo(() => Object.fromEntries(THERMAL_NODE_KEYS.map((k) => [k, new MeshStandardMaterial({ color: "#888888", roughness: 0.7, metalness: 0, emissiveIntensity: 0.18 })])) as Record<ThermalNodeKey, MeshStandardMaterial>, []);
  useEffect(() => () => Object.values(nodeMats).forEach((m) => m.dispose()), [nodeMats]);
  const batteryMat = useMemo(() => new MeshStandardMaterial({ color: "#888888", roughness: 0.55, metalness: 0, emissiveIntensity: 0.32 }), []);
  useEffect(() => () => batteryMat.dispose(), [batteryMat]);
  const xrayMats = useMemo(() => Object.fromEntries(THERMAL_NODE_KEYS.map((k) => [k, new MeshStandardMaterial({ color: "#888888", roughness: 0.7, metalness: 0, emissiveIntensity: 0.18, transparent: true, opacity: 0.13, depthWrite: false })])) as Record<ThermalNodeKey, MeshStandardMaterial>, []);
  useEffect(() => () => Object.values(xrayMats).forEach((m) => m.dispose()), [xrayMats]);

  // Material overrides and per-part assembly visibility after every render (parts can mount later).
  useEffect(() => {
    const r = root.current;
    if (!r) return;
    if (uniformColor) { uniformMat.color.set(uniformColor); uniformMat.emissive.set(uniformColor); }
    if (nodeColors) for (const k of THERMAL_NODE_KEYS) { nodeMats[k].color.set(nodeColors[k]); nodeMats[k].emissive.set(nodeColors[k]); }
    if (nodeColors?.battery) { batteryMat.color.set(nodeColors.battery); batteryMat.emissive.set(nodeColors.battery); }
    if (nodeColors && nodeXray) for (const k of THERMAL_NODE_KEYS) { xrayMats[k].color.set(nodeColors[k]); xrayMats[k].emissive.set(nodeColors[k]); }
    applyMaterialOverrides(
      r,
      (m, own) => {
        if (nodeColors) {
          const id = meshIds(m)[0] ?? "";
          if (nodeColors.battery && isBatteryPackPart(id)) return batteryMat;
          return (nodeXray && nodeColors.battery ? xrayMats : nodeMats)[thermalNodeOf(id)];
        }
        if (uniformColor) return uniformMat;
        if (!isolate || isolateMode === "hide") return null;
        if (meshIds(m).some((id) => matchesTarget(id, isolate))) return null;
        return Array.isArray(own) ? own.map(ghostOf) : ghostOf(own);
      },
      (m) => {
        if (isolate && isolateMode === "hide" && !meshIds(m).some((id) => matchesTarget(id, isolate))) return false;
        if (assemblyStep === null) return true;
        const ids = meshIds(m);
        if (ids.length !== 1) return true;
        const a = assemblyOf(ids[0]!);
        return !a || (STEP[a] ?? 1) <= assemblyStep;
      },
    );
  });

  useEffect(() => {
    if (!root.current || !onAnchors) return;
    const anchors = new Map<string, Object3D>();
    for (const [id, p] of Object.entries(ANCHORS_MM)) {
      if (!R1_IDS.has(id)) continue;
      const g = groups.current.get(SCENE_OF[id] ?? "") ?? root.current;
      const o = new Group();
      o.position.set(...p);
      g.add(o);
      anchors.set(id, o);
    }
    onAnchors(anchors);
    return () => anchors.forEach((o) => o.removeFromParent());
  }, [onAnchors]);

  // Power-flow dash materials (one per overlay), animated from engine power below.
  const dash = useMemo(() => dashTexture(), []);
  useEffect(() => () => dash?.dispose(), [dash]);
  const flowMats = useRef(new Map<string, MeshBasicMaterial>());
  const flowRefs = useMemo(() => {
    const refs = new Map<string, (m: MeshBasicMaterial | null) => void>();
    for (const id of Object.keys(FLOW_KIND)) refs.set(id, (m) => {
      if (!m) { flowMats.current.delete(id); return; }
      if (!m.map && dash) { m.map = dash.clone(); m.map.needsUpdate = true; m.map.repeat.set(6, 1); }
      flowMats.current.set(id, m);
    });
    return refs;
  }, [dash]);
  const flowMaterial = useCallback((id: string) => (FLOW_KIND[id] === "rf" ? null : flowRefs.get(id) ?? null), [flowRefs]);

  useFrame(({ camera }, dt) => {
    const r = root.current;
    if (r && cutaway) {
      // The cut opens the shell quadrant that faces the camera. Hysteresis: a side changes only once the
      // camera is clearly past the plane (about 5° of azimuth, at least 5 mm), so the cut does not jump
      // back and forth while the user orbits across a face normal.
      const c = tmpCam.copy(camera.position).applyMatrix4(tmpInvRoot.copy(r.matrixWorld).invert());
      const band = Math.max(5, 0.09 * Math.hypot(c.x, c.y));
      if (Math.abs(c.x) > band) cutSide.current[0] = Math.sign(c.x);
      if (Math.abs(c.y) > band) cutSide.current[1] = Math.sign(c.y);
      setPlane(clip.local[0]!, -cutSide.current[0], 0);
      setPlane(clip.local[1]!, 0, -cutSide.current[1]);
      updateClipPlanes(clip.world, clip.local, r.matrixWorld);
    }
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 6);
    for (const [key, g] of groups.current) {
      const sg = SCENE.find((s) => s.key === key);
      const off = explodeLayout?.[key] ?? sg?.explodeMm ?? [0, 0, 0];
      const step = STEP[key] ?? 1;
      const visibleTarget = assemblyStep === null || step <= assemblyStep ? 1 : 0;
      const pending = assemblyStep !== null && step > assemblyStep ? 1.6 : 0;
      const st = animated.current.get(key) ?? { offset: explode + (assemblyStep !== null && step === assemblyStep ? 1.6 : 0), vis: visibleTarget };
      st.offset += (explode + pending - st.offset) * k;
      st.vis += (visibleTarget - st.vis) * k;
      animated.current.set(key, st);
      // Fly-in distance for assembly steps: at least 60 mm even where the explode offset is zero.
      const dir = tmpDir.set(off[0], off[1], off[2]);
      if (dir.lengthSq() === 0 && st.offset > explode + 1e-3) dir.set(0, 0, key === "harness" ? 0 : 60);
      g.position.set(dir.x * st.offset, dir.y * st.offset, dir.z * st.offset);
      setVisible(g, key === "harness" ? showHarness && st.vis > 0.02 && explode < 0.35 : st.vis > 0.02);
    }
    const t = performance.now() / 1000;
    for (const [id, m] of flowMats.current) {
      if (!m.map) continue;
      const kind = FLOW_KIND[id];
      let p = 0;
      if (flows) {
        if (kind === "array") p = flows.faceW[id.slice(6) as FaceKey] ?? 0;
        else if (kind === "charge") p = flows.chargeW > 0 ? flows.chargeW : flows.dischargeW;
        else if (kind === "load") p = flows.servedW;
      }
      const reverse = kind === "charge" && flows !== null && flows.chargeW <= 0 && flows.dischargeW > 0;
      setOpacity(m, flows ? Math.min(0.95, 0.15 + p / 6) * (p > 1e-6 ? 1 : 0) : 0);
      m.color.set(kind === "array" ? "#5eead4" : kind === "charge" ? (reverse ? "#fbbf24" : "#4ade80") : "#93c5fd");
      if (!reducedMotion) setTextureOffsetX(m.map, (reverse ? 1 : -1) * t * (0.3 + p * 0.25));
    }
  });

  const reg = (key: string) => (g: Group | null) => {
    if (g) groups.current.set(key, g);
    else groups.current.delete(key);
  };

  /** First pickable part under the pointer: skips ghosts, x-ray shells, cut-away regions and hidden parts. */
  const resolve = (hits: Intersection[]): string | null => {
    const r = root.current;
    for (const it of hits) {
      const o = it.object as Mesh;
      if (!o.isMesh || o.userData.keepMaterial || (r && !shownWithin(o, r))) continue;
      const mat = (Array.isArray(o.material) ? o.material[0] : o.material) as Material | undefined;
      if (mat?.transparent && mat.opacity < 0.3) continue;
      if (mat?.clippingPlanes?.length && mat.clipIntersection && mat.clippingPlanes.every((p) => p.distanceToPoint(it.point) < 0)) continue;
      const inst = o.userData.instanceIds as string[] | undefined;
      const id = inst && it.instanceId !== undefined ? inst[it.instanceId] : meshIds(o)[0];
      if (id) return id;
    }
    return null;
  };
  const lastHover = useRef<string | null>(null);
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 4) return;
    const id = resolve(e.intersections);
    onSelect?.(id ? assemblyOf(id) : null);
    onSelectPart?.(id);
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    if (!onHover && !onHoverPart) return;
    const id = resolve(e.intersections);
    if (id === lastHover.current) return;
    lastHover.current = id;
    onHover?.(id ? assemblyOf(id) : null);
    onHoverPart?.(id);
  };
  const leave = () => {
    if (lastHover.current === null) return;
    lastHover.current = null;
    onHover?.(null);
    onHoverPart?.(null);
  };

  const reveal = cutaway || revealInternals;
  const liftFor = (boardId: string) => (localExplode > 0 && (!selected || assemblyOf(boardId) === selected) ? localExplode * 8 : 0);
  const board = (id: string) => {
    const b = BOARDS.find((x) => x.id === id);
    return b ? <Board board={b} mats={mats} lift={liftFor(b.id)} revealShielded={reveal} quality={quality} /> : null;
  };

  const content: Record<string, ReactNode> = {
    structure: <Structure mats={mats} shell={shell} groundConfig={groundConfig} />,
    ...Object.fromEntries(FACE_KEYS.map((f) => [`solar-${f}`, <Panel face={f} mats={mats} shell={shell} />])),
    "payload-hm": <>{board("payload-hm")}<SensorHead mats={mats} /></>,
    "adcs-reaction-wheels": <>{board("adcs")}<ReactionWheels mats={mats} reveal={reveal} reducedMotion={reducedMotion} /></>,
    "adcs-magnetorquers": <Magnetorquers mats={mats} />,
    obc: board("obc"),
    eps: board("eps"),
    battery: <>{board("battery")}<BatteryPack mats={mats} reveal={reveal} /><StackExtenders mats={mats} /></>,
    "radio-uhf": board("radio-uhf"),
    "antenna-uhf": <>{board("antenna-uhf")}{!groundConfig && <AntennaElements mats={mats} />}</>,
    harness: <Harness mats={mats} flowMaterial={flowMaterial} dash={dash !== null} />,
  };

  const borders: { target: string; mode: "assembly" | "part"; strong: boolean }[] = [];
  if (selectedPart) borders.push({ target: selectedPart, mode: "part", strong: true });
  else if (selected) borders.push({ target: selected, mode: "assembly", strong: true });
  const hov = hoveredPart ?? hovered;
  if (hov && hov !== selectedPart && hov !== selected) borders.push({ target: hov, mode: hoveredPart ? "part" : "assembly", strong: false });

  return (
    <group ref={root} scale={0.001} onClick={click} onPointerMove={move} onPointerLeave={leave}>
      {SCENE.map((g) => (
        <group key={g.key} ref={reg(g.key)} name={g.key} userData={{ componentId: g.key }}>
          {content[g.key]}
        </group>
      ))}
      {borders.map((b) => <SelectionBorder key={`${b.mode}|${b.target}`} root={root} {...b} />)}
    </group>
  );
}

/** World-space bounds of an assembly (R1 ID) or part (registry ID) under `root`; empty if hidden or unknown. */
export function computeTargetBox(root: Object3D, target: string, out = new Box3()): Box3 {
  out.makeEmpty();
  const mode = R1_IDS.has(target) ? "assembly" : "part";
  const test = (id: string) => (mode === "assembly" ? assemblyOf(id) === target : withinPart(id, target));
  const m4 = new Matrix4(), b = new Box3();
  root.updateWorldMatrix(true, true);
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || m.userData.keepMaterial || !shownWithin(m, root)) return;
    const g = m.geometry;
    const inst = m.userData.instanceIds as string[] | undefined;
    if (inst) {
      inst.forEach((id, i) => {
        if (!test(id)) return;
        if (!g.boundingBox) g.computeBoundingBox();
        (m as unknown as InstancedMesh).getMatrixAt(i, m4);
        out.union(b.copy(g.boundingBox!).applyMatrix4(m4.premultiply(m.matrixWorld)));
      });
    } else if (meshIds(m).some(test)) {
      if (!g.boundingBox) g.computeBoundingBox();
      out.union(b.copy(g.boundingBox!).applyMatrix4(m.matrixWorld));
    }
  });
  return out;
}

const tmpCam = new Vector3(), tmpInvRoot = new Matrix4(), tmpDir = new Vector3();

const EDGE_BOX = new EdgesGeometry(new BoxGeometry(1, 1, 1));
const tmpM = new Matrix4(), tmpInv = new Matrix4(), tmpInst = new Matrix4(), tmpB = new Box3(), tmpBox = new Box3(), tmpC = new Vector3(), tmpS = new Vector3();

/** Border (box edges, no fill) around an assembly or a single part; follows it as it moves. */
function SelectionBorder({ root, target, mode, strong }: { root: RefObject<Group | null>; target: string; mode: "assembly" | "part"; strong: boolean }) {
  const ref = useRef<LineSegments>(null);
  // Steady outline: selection is a state, not an event, so it does not pulse.
  const mat = useMemo(() => new LineBasicMaterial({ color: strong ? "#22d3ee" : "#a5f3fc", transparent: true, opacity: strong ? 0.9 : 0.55, depthTest: false, toneMapped: false }), [strong]);
  useEffect(() => () => mat.dispose(), [mat]);
  const entries = useRef<{ mesh: Mesh; index: number }[] | null>(null);
  useEffect(() => { entries.current = null; });
  useFrame(() => {
    const r = root.current, l = ref.current;
    if (!r || !l) return;
    if (!entries.current) {
      const out: { mesh: Mesh; index: number }[] = [];
      const test = (id: string) => (mode === "assembly" ? assemblyOf(id) === target : withinPart(id, target));
      r.traverse((o) => {
        const m = o as Mesh;
        if (!m.isMesh || m.userData.keepMaterial) return;
        const inst = m.userData.instanceIds as string[] | undefined;
        if (inst) inst.forEach((id, i) => { if (test(id)) out.push({ mesh: m, index: i }); });
        else if (meshIds(m).some(test)) out.push({ mesh: m, index: -1 });
      });
      entries.current = out;
    }
    tmpBox.makeEmpty();
    tmpInv.copy(r.matrixWorld).invert();
    for (const { mesh, index } of entries.current) {
      if (!shownWithin(mesh, r)) continue;
      const g = mesh.geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      tmpM.multiplyMatrices(tmpInv, mesh.matrixWorld);
      if (index >= 0) { (mesh as unknown as InstancedMesh).getMatrixAt(index, tmpInst); tmpM.multiply(tmpInst); }
      tmpB.copy(g.boundingBox!).applyMatrix4(tmpM);
      tmpBox.union(tmpB);
    }
    if (tmpBox.isEmpty()) { setVisible(l, false); return; }
    setVisible(l, true);
    const pad = mode === "assembly" ? 3 : 1.2;
    tmpBox.getCenter(tmpC);
    tmpBox.getSize(tmpS).addScalar(pad);
    l.position.copy(tmpC);
    l.scale.copy(tmpS);
  });
  return <lineSegments ref={ref} geometry={EDGE_BOX} material={mat} renderOrder={10} raycast={() => null} userData={{ keepMaterial: true }} />;
}
