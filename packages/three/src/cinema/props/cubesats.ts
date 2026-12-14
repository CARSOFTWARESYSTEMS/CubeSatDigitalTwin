// Generic CubeSat form factors for comparison of size only: outer envelope and rails follow the CubeSat Design
// Specification Rev. 14.1 (1U 100 × 100 × 113.5 mm; 3U 340.5 mm long; 6U 100 × 226.3 mm; 12U 226.3 × 226.3 mm).
// They are drawn with the reference spacecraft's own materials; they are not designs.
import { BoxGeometry, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, Path, Quaternion, Shape, Vector3, type BufferGeometry, type Material } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { cellGeometry, roundedRect, unitBox, unitCylinder } from "../../hardware/geometry";
import type { CraftMaterials } from "../craftMaterials";

export interface Kit { group: Group; dispose: () => void }
export const ENVELOPE = { "1U": [100, 100, 113.5], "3U": [100, 100, 340.5], "6U": [226.3, 100, 340.5], "12U": [226.3, 226.3, 340.5] } as const;

export function cubesat(size: keyof typeof ENVELOPE, mats: CraftMaterials, dim: { value: number }): Kit {
  const [W, D, H] = ENVELOPE[size], group = new Group(), geos: BufferGeometry[] = [];
  const keep = <G extends BufferGeometry>(g: G) => { geos.push(g); return g; };
  const m = (k: Parameters<CraftMaterials["plain"]>[0]) => mats.plain(k, dim);
  const rail = m("railAnodised"), plate = m("aluminiumDark"), substrate = m("anodisedBlack"), cell = m("cell"), tab = m("interconnect"), steel = m("stainless"), dark = m("socket"), gold = m("gold");
  const add = (g: BufferGeometry, mat: Material, x: number, y: number, z: number) => { const o = new Mesh(g, mat); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; group.add(o); return o; };
  const inst = (g: BufferGeometry, mat: Material, ms: Matrix4[]) => { if (!ms.length) return; const o = new InstancedMesh(g, mat, ms.length); ms.forEach((x, i) => o.setMatrixAt(i, x)); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; group.add(o); };
  const R = 8.5, rg = keep(new RoundedBoxGeometry(R, R, H, 3, 0.9));
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) add(rg, rail, sx * (W / 2 - R / 2), sy * (D / 2 - R / 2), 0);
  // End plates with a machined pocket, and a ring of screws.
  const plateGeo = (w: number, d: number, big: boolean) => {
    const s = roundedRect(new Shape(), -w / 2 + R + 0.5, -d / 2 + R + 0.5, w / 2 - R - 0.5, d / 2 - R - 0.5, 2) as Shape;
    if (big) s.holes.push(roundedRect(new Path(), -w * 0.27, -d * 0.27, w * 0.27, d * 0.27, 5) as Path);
    const g = new ExtrudeGeometry(s, { depth: 3, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.3, bevelSegments: 1 }); g.translate(0, 0, -1.5);
    return keep(g);
  };
  add(plateGeo(W, D, true), plate, 0, 0, H / 2 - 5.5); add(plateGeo(W, D, false), plate, 0, 0, -H / 2 + 5.5);
  add(keep(new BoxGeometry(W * 0.56, D * 0.56, 1.6)), substrate, 0, 0, H / 2 - 9);
  const box = keep(unitBox()), cyl = keep(unitCylinder(20)), cg = keep(cellGeometry());
  const cells: Matrix4[] = [], tabs: Matrix4[] = [], screws: Matrix4[] = [], sockets: Matrix4[] = [], pads: Matrix4[] = [];
  const faces: [Vector3, number, number][] = [[new Vector3(0, -1, 0), W, D], [new Vector3(0, 1, 0), W, D], [new Vector3(1, 0, 0), D, W], [new Vector3(-1, 0, 0), D, W]];
  for (const [n, w, d] of faces) {
    const across = new Vector3().crossVectors(new Vector3(0, 0, 1), n), q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(across, new Vector3(0, 0, 1), n));
    const at = (u: number, v: number, o: number, sx = 1, sy = 1, sz = 1, quarter = false) => new Matrix4().compose(n.clone().multiplyScalar(d / 2 + o).addScaledVector(across, u).add(new Vector3(0, 0, v)), quarter ? q.clone().multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2)) : q, new Vector3(sx, sy, sz));
    const pw = w - 17, ph = H - 14.5;
    const p = new Mesh(keep(new BoxGeometry(pw, ph, 1.6)), substrate); p.position.copy(n).multiplyScalar(d / 2 + 0.2); p.quaternion.copy(q); p.castShadow = p.receiveShadow = true; group.add(p);
    const wide = w > 150, cw = wide ? 41.2 : 82, chh = wide ? 81.2 : 41.2, nx = Math.floor((pw + 2) / cw), ny = Math.floor((ph - 4) / chh);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const u = (i - (nx - 1) / 2) * cw, v = (j - (ny - 1) / 2) * chh;
      cells.push(at(u, v, 1.06, 1, 1, 1, wide));
      for (const e of [-1, 0, 1]) tabs.push(wide ? at(u - 20.6, v + e * 24, 1.48, 2.6, 5, 0.1) : at(u + e * 24, v + 20.6, 1.48, 5, 2.6, 0.1));
    }
    for (const su of [-1, 1]) for (const v of [-1, -0.34, 0.34, 1]) { const u = su * (pw / 2 - 2.6), z = v * (ph / 2 - 4); screws.push(at(u, z, 1.5, 4.4, 4.4, 1.6)); sockets.push(at(u, z, 2.28, 2.1, 2.1, 0.1)); }
  }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) screws.push(new Matrix4().compose(new Vector3(sx * (W / 2 - 14), sy * (D / 2 - 14), H / 2 - 3.2), new Quaternion(), new Vector3(4.4, 4.4, 1.8)));
  for (let i = 0; i < 12; i++) pads.push(new Matrix4().compose(new Vector3((i - 5.5) * 3.2, -D * 0.17, H / 2 - 8), new Quaternion(), new Vector3(1.8, 4.2, 0.3)));
  inst(cg, cell, cells); inst(box, tab, tabs); inst(cyl, steel, screws); inst(cyl, dark, sockets); inst(box, gold, pads);
  group.scale.setScalar(0.001);
  return { group, dispose: () => { geos.forEach((g) => g.dispose()); } };
}
