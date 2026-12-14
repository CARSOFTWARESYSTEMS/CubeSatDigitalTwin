// A small workshop for the hardware that is not part of CT-REF-3U: payload examples, the dispenser, test equipment.
// Dimensions are in millimetres; the finished kit is scaled to metres. Geometry is shared where shapes repeat.
import { BoxGeometry, BufferGeometry, CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, Group, InstancedMesh, LatheGeometry, Matrix4, Mesh, Path, Quaternion, Shape, TubeGeometry, Vector2, Vector3, type Material } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { roundedRect } from "../../hardware/geometry";
import type { CraftMaterials } from "../craftMaterials";
import type { V3 } from "../timeline";

export type MatKey = Parameters<CraftMaterials["plain"]>[0];
export type Axis = "x" | "y" | "z";
const X = new Vector3(1, 0, 0), Z = new Vector3(0, 0, 1);

export class Kit {
  readonly group = new Group();
  readonly dim = { value: 1 };
  private readonly geos: BufferGeometry[] = [];
  private readonly extra: Material[] = [];
  private readonly cache = new Map<string, Material>();
  private at: Group = this.group;
  constructor(private readonly mats: CraftMaterials, scale = 0.001) { this.group.scale.setScalar(scale); }
  /** A material of the hardware library under this kit's own brightness, or one made for it. */
  mat(k: MatKey | Material): Material { if (typeof k !== "string") return k; let m = this.cache.get(k); if (!m) { m = this.mats.plain(k, this.dim); this.cache.set(k, m); } return m; }
  own<M extends Material>(m: M): M { this.extra.push(m); return m; }
  keep<G extends BufferGeometry>(g: G): G { this.geos.push(g); return g; }
  /** Following parts are added to this sub-assembly; null: back to the kit itself. */
  into(g: Group | null) { if (g && !g.parent) this.group.add(g); this.at = g ?? this.group; return this.at; }
  add(g: BufferGeometry, m: MatKey | Material, p: V3 = [0, 0, 0], shadow = true) { const o = new Mesh(g, this.mat(m)); o.position.set(p[0], p[1], p[2]); o.castShadow = shadow; o.receiveShadow = true; this.at.add(o); return o; }
  box(m: MatKey | Material, p: V3, s: V3, r = 0.8) { return this.add(this.keep(r > 0 ? new RoundedBoxGeometry(s[0], s[1], s[2], 2, Math.min(r, s[0] / 2.1, s[1] / 2.1, s[2] / 2.1)) : new BoxGeometry(s[0], s[1], s[2])), m, p); }
  /** Cylinder or cone along an axis; r1 is the radius at the positive end. */
  cyl(m: MatKey | Material, p: V3, r: number, len: number, axis: Axis = "z", r1 = r, seg = 40) { const g = new CylinderGeometry(r1, r, len, seg); if (axis === "x") g.rotateZ(-Math.PI / 2); if (axis === "z") g.rotateX(Math.PI / 2); return this.add(this.keep(g), m, p); }
  /** Body of revolution about +Z from (radius, z) points; `from`/`sweep` (radians) leave a section open. */
  lathe(m: MatKey | Material, pts: readonly (readonly [number, number])[], p: V3 = [0, 0, 0], from = 0, sweep = Math.PI * 2, seg = 72) { const g = new LatheGeometry(pts.map(([r, z]) => new Vector2(r, z)), seg, from, sweep); g.rotateX(Math.PI / 2); return this.add(this.keep(g), m, p); }
  /** Flat plate in the XY plane with a rounded outline and holes ([x, y, w, h] rectangles or [x, y, r] circles). */
  plate(m: MatKey | Material, p: V3, w: number, h: number, t: number, r = 2, holes: readonly (readonly number[])[] = []) {
    const s = roundedRect(new Shape(), -w / 2, -h / 2, w / 2, h / 2, r) as Shape;
    for (const q of holes) { if (q.length === 3) { const c = new Path(); c.absarc(q[0]!, q[1]!, q[2]!, 0, Math.PI * 2, true); s.holes.push(c); } else s.holes.push(roundedRect(new Path(), q[0]! - q[2]! / 2, q[1]! - q[3]! / 2, q[0]! + q[2]! / 2, q[1]! + q[3]! / 2, Math.min(4, q[2]! / 4)) as Path); }
    const b = Math.min(0.4, t / 4), g = new ExtrudeGeometry(s, { depth: t - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1, curveSegments: 20 }); g.translate(0, 0, -t / 2 + b);
    return this.add(this.keep(g), m, p);
  }
  tube(m: MatKey | Material, pts: readonly V3[], r: number, seg = 60, closed = false) { return this.add(this.keep(new TubeGeometry(new CatmullRomCurve3(pts.map((q) => new Vector3(...q)), closed, "centripetal"), seg, r, 10, closed)), m); }
  /** The same part many times: position, size and optional turn about Z. */
  many(g: BufferGeometry, m: MatKey | Material, at: readonly { p: V3; s?: V3; q?: Quaternion }[]) {
    const o = new InstancedMesh(this.keep(g), this.mat(m), at.length), x = new Matrix4(), id = new Quaternion();
    at.forEach((a, i) => o.setMatrixAt(i, x.compose(new Vector3(...a.p), a.q ?? id, new Vector3(...(a.s ?? [1, 1, 1])))));
    o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.at.add(o); return o;
  }
  /** Socket-head screws, heads pointing along +`axis` (a minus sign turns them round). */
  screws(at: readonly V3[], d = 3, axis: Axis | "-x" | "-y" | "-z" = "z") {
    const n = new Vector3(axis.endsWith("x") ? 1 : 0, axis.endsWith("y") ? 1 : 0, axis.endsWith("z") ? 1 : 0).multiplyScalar(axis.startsWith("-") ? -1 : 1), q = new Quaternion().setFromUnitVectors(Z, n), head = new CylinderGeometry(0.86 * d, 0.86 * d, d, 20); head.rotateX(Math.PI / 2);
    const sock = new CylinderGeometry(0.46 * d, 0.46 * d, 0.1, 6); sock.rotateX(Math.PI / 2);
    this.many(head, "stainless", at.map((p) => ({ p: [p[0] + n.x * d / 2, p[1] + n.y * d / 2, p[2] + n.z * d / 2] as V3, q })));
    this.many(sock, "socket", at.map((p) => ({ p: [p[0] + n.x * (d + 0.04), p[1] + n.y * (d + 0.04), p[2] + n.z * (d + 0.04)] as V3, q })));
  }
  dispose() { this.geos.forEach((g) => g.dispose()); this.extra.forEach((m) => m.dispose()); }
}
export const turned = (axis: Axis, a: number) => new Quaternion().setFromAxisAngle(axis === "x" ? X : axis === "y" ? new Vector3(0, 1, 0) : Z, a);
