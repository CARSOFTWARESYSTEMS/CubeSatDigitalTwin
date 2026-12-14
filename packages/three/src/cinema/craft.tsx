// The presentation's one spacecraft: CT-REF-3U, built from the Hardware Explorer's own parts (structure, boards, panels,
// pack, actuators, harness) and mounted once for the whole deck. Scenes never touch React: they write the rig's state for
// the current moment (offsets, cutaway, translucency, temperatures, antenna) and the rig applies it. State is reset
// before every frame, so nothing leaks from one scene to the next.
import { useEffect, useMemo, useRef } from "react";
import { BufferAttribute, Group, InstancedMesh, Mesh, PlaneGeometry, Quaternion, Vector3, type Vector4, type Material, type MeshStandardMaterial, type Object3D } from "three";
import { ADCS_MODULE, ANTENNA, BOARDS, FACE_AXES, FACE_KEYS, PC104_HOLES, type FaceKey } from "@cubetwin/core";
import { BatteryPack, Magnetorquers, ReactionWheels, SensorHead, SolarPanel, StackExtenders } from "../hardware/Assemblies";
import BoardModel from "../hardware/Board";
import HarnessModel from "../hardware/Harness";
import StructureModel from "../hardware/Structure";
import { unitCylinder, unitRounded } from "../hardware/geometry";
import { CraftMaterials, HARNESS_MATS, NODE_KEYS, patch, type NodeKey } from "./craftMaterials";
import type { V3 } from "./timeline";

export const PARTS = ["structure", "solar-px", "solar-mx", "solar-py", "solar-my", "payload", "sensor", "adcs", "wheels", "wheels-open", "torquers", "obc", "eps", "battery", "pack", "pack-open", "extenders", "radio", "antenna", "elements", "harness"] as const;
export type PartKey = (typeof PARTS)[number];

/** Body z (mm) occupied by each assembly of the stack, for its own light. */
const STACK: readonly [PartKey, number, number][] = [["payload", -171, -147], ["adcs", -140, -99], ["obc", -93, -83], ["eps", -79, -67], ["battery", -60, -33], ["radio", -28, -15], ["antenna", 166.8, 400]];

const SHELL: readonly PartKey[] = ["structure", "solar-px", "solar-mx", "solar-py", "solar-my"];
const INSIDE: readonly PartKey[] = ["adcs", "wheels", "wheels-open", "torquers", "obc", "eps", "battery", "pack", "pack-open", "extenders", "radio", "harness"];

/** Largest size of the instances of a mesh, mm. */
function largest(m: InstancedMesh): number {
  m.geometry.computeBoundingBox(); const s = m.geometry.boundingBox!.getSize(new Vector3()), a = m.instanceMatrix.array; let out = 0;
  for (let i = 0; i < m.count; i++) for (let c = 0; c < 3; c++) out = Math.max(out, Math.hypot(a[i * 16 + c * 4]!, a[i * 16 + c * 4 + 1]!, a[i * 16 + c * 4 + 2]!) * s.getComponent(c));
  return out;
}

const boardOf = (id: string) => BOARDS.find((b) => b.id === id)!;

/** Tape elements with the Hardware Explorer's dimensions, able to unroll from their stowed position. */
class Antenna {
  readonly group = new Group();
  private readonly geo: PlaneGeometry;
  private readonly base: Float32Array;
  private readonly mesh: Mesh[] = [];
  private last = -1;
  constructor(mats: CraftMaterials) {
    const L = ANTENNA.elementLength, W = ANTENNA.elementWidth;
    this.geo = new PlaneGeometry(L, W, 72, 6);
    const p = this.geo.attributes.position as BufferAttribute;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setXYZ(i, p.getX(i) + L / 2, y, -0.09 * y * y); }
    this.base = (p.array as Float32Array).slice();
    const rounded = unitRounded(), cyl = unitCylinder(16);
    for (let k = 0; k < 4; k++) {
      const g = new Group(); g.rotation.z = (k * Math.PI) / 2; g.userData.hwId = `antenna-uhf/element-${k + 1}`;
      const tape = new Mesh(this.geo, mats.base.tape); tape.position.set(ANTENNA.edge, ANTENNA.elementOffset, 168.9);
      const hinge = new Mesh(rounded, mats.base.delrin); hinge.position.set(ANTENNA.edge - 3.5, ANTENNA.elementOffset, 168.9); hinge.scale.set(8, 7, 2.2);
      const line = new Mesh(cyl, mats.base.nylonLine); line.position.set(ANTENNA.edge - 6.5, ANTENNA.elementOffset - 6, 168.4); line.rotation.set(0, Math.PI / 2, 0.6); line.scale.set(0.35, 0.35, 7);
      g.add(tape, hinge, line); this.group.add(g); this.mesh.push(tape);
    }
  }
  /**
   * k = 1: straight (deployed). k = 0: wrapped flat around the end of the body, inside the rail ends (CDS envelope).
   * The tape keeps its length: only its curvature changes. While it is wrapped the tape stands on edge.
   */
  set(k: number) {
    if (Math.abs(k - this.last) < 1e-5) return;
    this.last = k;
    const p = this.geo.attributes.position as BufferAttribute, n = 73, L = ANTENNA.elementLength, ds = L / (n - 1), un = 1 - k;
    const bend = (s: number) => { const t = (a: number, b: number) => { const x = Math.max(0, Math.min(1, (s - a) / (b - a))); return x * x * (3 - 2 * x); }; return (Math.PI / 2) * (t(0.5, 8) + t(21, 33) + t(101, 113)); };
    // Stowed, the tape bends at the corners of the body; as soon as it is free it opens as one smooth curl.
    const free = Math.min(1, k / 0.14), curl = free * free * (3 - 2 * free), angle = (s: number) => un * ((1 - curl) * bend(s) + curl * 1.5 * Math.PI * (s / L) ** 0.8);
    const px = new Float32Array(n), py = new Float32Array(n), th = new Float32Array(n);
    let x = 0, y = 0;
    for (let i = 0; i < n; i++) {
      const s = i * ds; th[i] = angle(s);
      px[i] = x; py[i] = y;
      const m = angle(s + ds / 2); x += Math.cos(m) * ds; y += Math.sin(m) * ds;
    }
    const flat = Math.min(1, un * 4);
    for (let i = 0; i < p.count; i++) {
      const col = i % n, w = this.base[i * 3 + 1]!, cup = this.base[i * 3 + 2]!;
      const nx = -Math.sin(th[col]!), ny = Math.cos(th[col]!);
      // Standing on edge when wrapped: the width turns from the tape's normal direction to the body axis.
      const roll = flat * (Math.PI / 2) * Math.min(1, col / 3), cw = Math.cos(roll), sw = Math.sin(roll), c2 = cup * (1 - flat);
      p.setXYZ(i, px[col]! + nx * w * cw, py[col]! + ny * w * cw, w * sw + c2 + flat * 0.4);
    }
    p.needsUpdate = true;
    this.geo.computeVertexNormals();
    this.geo.computeBoundingSphere();
  }
  dispose() { this.geo.dispose(); }
}

export interface CraftState {
  visible: boolean;
  position: Vector3;
  quaternion: Quaternion;
  scale: number;
  /** Offsets (mm, body frame) of each assembly. */
  offset: Record<PartKey, V3>;
  show: Record<PartKey, boolean>;
  /** Light on each assembly, 0–1: a part that is not needed yet stays in the dark. */
  light: Record<PartKey, number>;
  /** Panel and end-plate fasteners backed out along their own axis, mm; and carried with their panel. */
  screws: number;
  /** Cutaway: the quadrant (sx, sy) of the shell above body z = cutZ (mm) is removed; a zero opens both signs of that axis; null: closed. */
  cutZ: number | null;
  cutSide: [number, number];
  shell: number;
  harness: number;
  antenna: number;
  heat: number;
  bend: number;
  plate: number;
  modeTint: number;
  model: { mix: number; z: number; band: number; side: 1 | -1 };
  spin: V3;
}

const zero: V3 = [0, 0, 0];

export class CraftRig {
  readonly root: Group;
  readonly groups = new Map<PartKey, Group>();
  readonly mats: CraftMaterials;
  readonly state: CraftState;
  private readonly antennaRig: Antenna;
  private readonly home = new Map<Object3D, Vector3>();
  private readonly moved = new Set<Object3D>();
  private readonly byId = new Map<string, Object3D[]>();
  private readonly instBase = new Map<InstancedMesh, Float32Array>();
  private readonly instMoved = new Set<InstancedMesh>();
  private readonly screwMeshes: InstancedMesh[] = [];
  private readonly rotors: { o: Object3D; axis: number }[] = [];
  private screwKey = "";
  private readonly shellMeshes: Mesh[] = [];
  private clear = false;

  constructor(root: Group, groups: Map<PartKey, Group>, mats: CraftMaterials) {
    this.root = root; this.mats = mats;
    groups.forEach((g, k) => this.groups.set(k, g));
    this.antennaRig = new Antenna(mats);
    this.groups.get("elements")!.add(this.antennaRig.group);
    root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true;
      for (const x of (Array.isArray(m.material) ? m.material : [m.material]) as Material[]) if (!x.userData.ctCinema) patch(x, mats.shared, mats.tint.inside); // materials the parts made themselves
      const one = (Array.isArray(m.material) ? m.material[0] : m.material) as Material;
      if (one.transparent && one.opacity < 0.5) m.castShadow = false;
      if ((m as InstancedMesh).isInstancedMesh && largest(m as InstancedMesh) < 1.3) m.castShadow = false; // solder ends and the like: thousands of triangles for shadows no one can see
      const ids = m.userData.instanceIds as string[] | undefined;
      if (ids?.[0] === "structure/fasteners") this.screwMeshes.push(m as InstancedMesh);
    });
    // The two end plates share one shell material in the structure model: give −Z its own thermal node.
    const mz = this.find("structure/end-plate-mz")[0] as Mesh | undefined;
    if (mz) mz.material = mats.shell("-Z")(mats.base.aluminiumDark);
    const pz = this.find("structure/end-plate-pz")[0] as Mesh | undefined;
    if (pz) pz.material = mats.shell("+Z")(mats.base.aluminiumDark);
    // Switches, springs and the RBF port belong to the outside: they are cut and fade with the shell.
    for (const id of ["structure/deploy-switch-1", "structure/deploy-switch-2", "structure/sep-spring-1", "structure/sep-spring-2", "structure/rbf"]) for (const o of this.find(id)) o.traverse((x) => { const m = x as Mesh; if (m.isMesh && !Array.isArray(m.material)) m.material = mats.shell("frame")(m.material); });
    { const shells = new Set(mats.shellList); root.traverse((o) => { const m = o as Mesh; if (m.isMesh && m.castShadow && !Array.isArray(m.material) && shells.has(m.material)) this.shellMeshes.push(m); }); }
    ADCS_MODULE.wheels.forEach((w, axis) => { const f = this.find(`adcs-reaction-wheels/${w.id}#flywheel`)[0]; if (f?.parent) this.rotors.push({ o: f.parent, axis }); });
    this.state = this.fresh();
  }

  private fresh(): CraftState {
    const rec = <T,>(v: (k: PartKey) => T) => Object.fromEntries(PARTS.map((k) => [k, v(k)])) as Record<PartKey, T>;
    return {
      visible: false, position: new Vector3(), quaternion: new Quaternion(), scale: 1, offset: rec(() => zero), show: rec((k) => k !== "wheels-open" && k !== "pack-open"), light: rec(() => 1), screws: 0,
      cutZ: null, cutSide: [1, 1], shell: 1, harness: 1, antenna: 1, heat: 0, bend: 0, plate: 0, modeTint: 0, model: { mix: 0, z: -1e6, band: 6, side: 1 }, spin: zero,
    };
  }

  /** Objects whose registry ID is `id` or inside it (only the outermost ones, so a move is applied once). */
  find(id: string): Object3D[] {
    const hit = this.byId.get(id);
    if (hit) return hit;
    const out: Object3D[] = [];
    const walk = (o: Object3D) => {
      const h = o.userData.hwId as string | undefined;
      if (h && (h === id || h.startsWith(`${id}#`) || h.startsWith(`${id}/`) || h.startsWith(`${id}:`))) { out.push(o); return; }
      o.children.forEach(walk);
    };
    walk(this.root);
    this.byId.set(id, out);
    return out;
  }

  /** Moves a registry part for this frame (mm along the body axes; the part's own parents are not rotated apart from the rails). */
  nudge(id: string, d: V3) {
    for (const o of this.find(id)) {
      let h = this.home.get(o);
      if (!h) { h = o.position.clone(); this.home.set(o, h); }
      o.position.set(h.x + d[0], h.y + d[1], h.z + d[2]);
      this.moved.add(o);
    }
  }

  /** Moves the instances of an instanced part (mm, body axes). */
  nudgeInstances(prefix: string, f: (index: number, id: string) => V3) {
    this.root.traverse((o) => {
      const m = o as InstancedMesh, ids = m.userData.instanceIds as string[] | undefined;
      if (!ids?.[0]?.startsWith(prefix)) return;
      const b = this.base(m), a = m.instanceMatrix.array as Float32Array;
      ids.forEach((id, i) => { const d = f(i, id); a[i * 16 + 12] = b[i * 16 + 12]! + d[0]; a[i * 16 + 13] = b[i * 16 + 13]! + d[1]; a[i * 16 + 14] = b[i * 16 + 14]! + d[2]; });
      m.instanceMatrix.needsUpdate = true;
      this.instMoved.add(m);
    });
  }
  private base(m: InstancedMesh) {
    let b = this.instBase.get(m);
    if (!b) { b = (m.instanceMatrix.array as Float32Array).slice(); this.instBase.set(m, b); m.frustumCulled = false; }
    return b;
  }

  setTemperatures(c: Partial<Record<NodeKey, string>>) { for (const k of NODE_KEYS) if (c[k]) this.mats.tint[k].value.set(c[k]!); }

  reset() {
    Object.assign(this.state, this.fresh());
    this.endOffset = [0, 0];
    for (const o of this.moved) o.position.copy(this.home.get(o)!);
    this.moved.clear();
    for (const m of this.instMoved) { (m.instanceMatrix.array as Float32Array).set(this.instBase.get(m)!); m.instanceMatrix.needsUpdate = true; }
    this.instMoved.clear();
  }

  commit() {
    const s = this.state, r = this.root, M = this.mats, U = M.shared;
    r.visible = s.visible;
    if (!s.visible) return;
    r.position.copy(s.position); r.quaternion.copy(s.quaternion); r.scale.setScalar(0.001 * s.scale);
    r.updateMatrixWorld();
    for (const [k, g] of this.groups) { const o = s.offset[k]; g.position.set(o[0], o[1], o[2]); g.visible = s.show[k]; }
    const harness = this.groups.get("harness")!;
    harness.visible = s.show.harness && s.harness > 0.01;
    for (const k of HARNESS_MATS) { const m = M.base[k] as MeshStandardMaterial; m.transparent = s.harness < 0.999; m.opacity = s.harness; m.depthWrite = s.harness > 0.5; }
    // A closed spacecraft: what the panels hide is not drawn. The end plates have openings, so what stands behind them stays.
    if (this.closed()) for (const k of INSIDE) this.groups.get(k)!.visible = false;
    this.placeScrews();
    this.antennaRig.set(s.antenna);
    M.setShellOpacity(s.shell);
    // A shell that is drawn translucent lets the light in.
    if (s.shell < 0.6 !== this.clear) { this.clear = !this.clear; for (const m of this.shellMeshes) m.castShadow = !this.clear; }
    for (const k of ["frame", "+Z", "-Z"] as const) M.dim[k].value = s.light.structure;
    M.dim["+X"].value = s.light["solar-px"]; M.dim["-X"].value = s.light["solar-mx"]; M.dim["+Y"].value = s.light["solar-py"]; M.dim["-Y"].value = s.light["solar-my"];
    STACK.forEach(([k, a, b], i) => { const z = s.offset[k][2]; U.uBands.value[i]!.set(a + z, b + z, s.light[k], 0); });
    // Section planes: body frame (mm) → world.
    const open = s.cutZ !== null, far = 1e4;
    const [sx, sy] = s.cutSide, side = (v: number) => (open ? (v === 0 ? -far : 0) : far);
    M.clip[0]!.normal.set(-(sx || 1), 0, 0); M.clip[0]!.constant = side(sx);
    M.clip[1]!.normal.set(0, -(sy || 1), 0); M.clip[1]!.constant = side(sy);
    M.clip[2]!.normal.set(0, 0, -1); M.clip[2]!.constant = open ? s.cutZ! : far;
    for (const p of M.clip) p.applyMatrix4(r.matrixWorld);
    U.uBody.value.copy(r.matrixWorld); U.uBodyInv.value.copy(r.matrixWorld).invert();
    U.uHeat.value = s.heat;
    U.uMode.value.set(s.bend, s.plate, s.modeTint, 0);
    U.uModel.value.set(s.model.mix, s.model.z, s.model.band, s.model.side);
    for (const { o, axis } of this.rotors) o.rotation.y = s.spin[axis]!;
  }

  /** Extent of the spacecraft in this frame, body mm: half-width, half-width at the antenna, z from, z to. */
  reach(out: Vector4) {
    let w = 0, a = 0, b = 0;
    for (const [k, g] of this.groups) { if (!g.visible) continue; const o = this.state.offset[k]; w = Math.max(w, Math.abs(o[0]), Math.abs(o[1])); a = Math.min(a, o[2]); b = Math.max(b, o[2]); }
    out.set(60 + Math.min(w, 400), this.state.antenna > 0 ? 240 : 64, -178 + Math.max(a, -900), 178 + Math.min(b, 900));
  }

  private closed(): boolean {
    const s = this.state;
    return s.shell > 0.999 && s.cutZ === null && s.screws === 0 && !s.model.mix && !this.endOffset[0] && !this.endOffset[1] && !this.moved.size && SHELL.every((k) => s.show[k] && !s.offset[k][0] && !s.offset[k][1] && !s.offset[k][2]);
  }

  /** Panel screws travel with their panel and back out along the panel's normal; end-plate screws along the long axis. */
  private placeScrews() {
    const s = this.state, off = FACE_KEYS.map((f) => s.offset[`solar-${f}` as PartKey]);
    const key = `${s.screws}|${off.join(";")}|${this.endOffset.join()}`;
    if (key === this.screwKey) return; // unchanged since the last frame (reset() leaves the screws alone)
    this.screwKey = key;
    for (const m of this.screwMeshes) {
      const b = this.base(m), a = m.instanceMatrix.array as Float32Array, count = m.count;
      for (let i = 0; i < count; i++) {
        let d: V3;
        if (i < 32) {
          const f = FACE_KEYS[Math.floor(i / 8)] as FaceKey, n = FACE_AXES[f].n, o = off[Math.floor(i / 8)]!;
          d = [o[0] + n[0] * s.screws, o[1] + n[1] * s.screws, o[2]];
        } else d = [0, 0, (i < 36 ? -1 : 1) * (s.screws + (i < 36 ? this.endOffset[0]! : this.endOffset[1]!))];
        for (let c = 0; c < 3; c++) a[i * 16 + 12 + c] = b[i * 16 + 12 + c]! + d[c]!;
      }
      m.instanceMatrix.needsUpdate = true;
    }
  }
  /** Axial travel (mm, outward) of the −Z and +Z end plates, so their screws follow them. Set with `openEnds`. */
  endOffset: [number, number] = [0, 0];
  openEnds(mz: number, pz: number) {
    this.endOffset = [mz, pz];
    if (mz || pz) { this.nudge("structure/end-plate-mz", [0, 0, -mz]); this.nudge("structure/end-plate-pz", [0, 0, pz]); }
  }

  /** Body-frame point (mm) → world. */
  toWorld(p: V3, out = new Vector3()) { return out.set(p[0], p[1], p[2]).applyMatrix4(this.root.matrixWorld); }

  dispose() { this.antennaRig.dispose(); }
}

export const ROD_XY = PC104_HOLES;

/** Mounts the spacecraft's parts once and hands the rig over when every part exists. */
export function CraftModel({ onReady }: { onReady: (rig: CraftRig) => void }) {
  const mats = useMemo(() => new CraftMaterials(), []);
  const root = useRef<Group>(null);
  const groups = useRef(new Map<PartKey, Group>());
  const shells = useMemo(() => ({ frame: mats.shell("frame"), px: mats.shell("+X"), mx: mats.shell("-X"), py: mats.shell("+Y"), my: mats.shell("-Y") }), [mats]);
  useEffect(() => {
    const rig = new CraftRig(root.current!, groups.current, mats);
    onReady(rig);
    return () => rig.dispose();
  }, [mats, onReady]);
  useEffect(() => () => mats.dispose(), [mats]);
  const reg = (k: PartKey) => (g: Group | null) => { if (g) groups.current.set(k, g); else groups.current.delete(k); };
  const M = mats.base;
  const board = (id: string) => <BoardModel board={boardOf(id)} mats={M} lift={0} revealShielded={false} quality="high" />;
  return (
    <group ref={root} visible={false}>
      <group ref={reg("structure")}><StructureModel mats={M} shell={shells.frame} /></group>
      {FACE_KEYS.map((f) => <group key={f} ref={reg(`solar-${f}`)}><SolarPanel face={f} mats={M} shell={shells[f]} /></group>)}
      <group ref={reg("payload")}>{board("payload-hm")}</group>
      <group ref={reg("sensor")}><SensorHead mats={M} /></group>
      <group ref={reg("adcs")}>{board("adcs")}</group>
      <group ref={reg("wheels")}><ReactionWheels mats={M} /></group>
      <group ref={reg("wheels-open")}><ReactionWheels mats={M} reveal reducedMotion /></group>
      <group ref={reg("torquers")}><Magnetorquers mats={M} /></group>
      <group ref={reg("obc")}>{board("obc")}</group>
      <group ref={reg("eps")}>{board("eps")}</group>
      <group ref={reg("battery")}>{board("battery")}</group>
      <group ref={reg("pack")}><BatteryPack mats={M} /></group>
      <group ref={reg("pack-open")}><BatteryPack mats={M} reveal /></group>
      <group ref={reg("extenders")}><StackExtenders mats={M} /></group>
      <group ref={reg("radio")}>{board("radio-uhf")}</group>
      <group ref={reg("antenna")}>{board("antenna-uhf")}</group>
      <group ref={reg("elements")} />
      <group ref={reg("harness")}><HarnessModel mats={M} /></group>
    </group>
  );
}
