// Representative payload modules, for explanation: what may ride in the payload volume of a CubeSat. They are generic
// designs, not products, and none of them is fitted to CT-REF-3U, whose payload is its health-monitoring board.
import { BoxGeometry, DoubleSide, Group, MeshPhysicalMaterial, Vector3 } from "three";
import type { CraftMaterials } from "../craftMaterials";
import type { V3 } from "../timeline";
import { Flows } from "./flow";
import { Kit } from "./kit";

const R4 = (a: number, b = a): V3[] => [[a, b, 0], [-a, b, 0], [-a, -b, 0], [a, -b, 0]];
const lift = (p: readonly V3[], z: number): V3[] => p.map((q) => [q[0], q[1], z]);

/** A refracting imager with its barrel opened: baffle, lens groups, focal plane and read-out electronics. Axis +Z. */
export function imager(mats: CraftMaterials) {
  const k = new Kit(mats), open = Math.PI * 1.42, from = Math.PI * 0.79, g = k.group;
  const barrel = k.own(new MeshPhysicalMaterial({ color: "#1b1d21", metalness: 0.55, roughness: 0.42, clearcoat: 0.2, side: DoubleSide })), inside = k.own(new MeshPhysicalMaterial({ color: "#0a0b0d", metalness: 0.1, roughness: 0.85, side: DoubleSide }));
  const glass = k.own(new MeshPhysicalMaterial({ color: "#cfe2ff", metalness: 0, roughness: 0.02, transparent: true, opacity: 0.24, clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.9, iridescenceIOR: 1.4, iridescenceThicknessRange: [120, 260], envMapIntensity: 1.8, depthWrite: false, side: DoubleSide }));
  const chip = k.own(new MeshPhysicalMaterial({ color: "#1c2745", metalness: 0.7, roughness: 0.12, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [250, 520], clearcoat: 1 }));
  // Barrel and baffle, open towards the viewer.
  k.lathe(barrel, [[30, 4], [33, 4], [33, 10], [31, 11], [31, 66], [33.5, 67], [33.5, 72], [31, 73], [31, 122], [32.4, 123], [32.4, 127], [29, 127], [29, 4], [30, 4]], [0, 0, 0], from, open);
  for (const [z, r] of [[82, 25.6], [92, 25.2], [102, 25], [112, 25]] as const) k.lathe(inside, [[29.2, z], [r, z + 2.2], [r, z + 2.7], [29.2, z + 0.9]], [0, 0, 0], from, open);
  for (const [z, ri, w] of [[60, 24.6, 5], [44, 20.2, 5], [26, 16.4, 5]] as const) k.lathe("aluminiumDark", [[ri, z - w / 2], [29, z - w / 2], [29, z + w / 2], [ri, z + w / 2], [ri, z - w / 2]], [0, 0, 0], from, open);
  // Lenses (biconvex, biconcave, biconvex), bodies of revolution with spherical-looking faces.
  const lens = (r: number, z: number, t: number, a: number, b: number) => { const n = 14, p: [number, number][] = []; for (let i = 0; i <= n; i++) { const u = (i / n) * r; p.push([u, z + t / 2 - a * (u / r) ** 2]); } for (let i = n; i >= 0; i--) { const u = (i / n) * r; p.push([u, z - t / 2 + b * (u / r) ** 2]); } const o = k.lathe(glass, p); o.castShadow = false; o.renderOrder = 2; };
  lens(24.4, 60, 10, 4.2, 3.6); lens(20, 44, 3.4, -2.6, -2.4); lens(16.2, 26, 7, 2.6, 2.8);
  // Focal plane, its board and the electronics housing.
  k.plate("fr4Edge", [0, 0, 1.2], 48, 48, 1.6, 2); k.plate(k.own(new MeshPhysicalMaterial({ color: "#0d3d2a", roughness: 0.45, clearcoat: 0.5 })), [0, 0, 2.1], 47.4, 47.4, 0.3, 2);
  k.box("ceramic", [0, 0, 3.3], [22, 18, 2], 0.4); k.box(chip, [0, 0, 4.4], [15, 11.5, 0.4], 0.1);
  k.plate("aluminium", [0, 0, -3], 86, 86, 4, 4, [[0, 0, 46, 46], ...R4(37).map((p) => [p[0], p[1], 2.2])]);
  k.plate("anodisedBlack", [0, 0, -12], 70, 70, 14, 5); k.plate("anodisedBlack", [0, 0, -27], 70, 70, 14, 5); k.plate("aluminiumDark", [0, 0, -19.5], 72, 72, 1.2, 5);
  k.many(new BoxGeometry(2, 62, 5), "anodisedBlack", Array.from({ length: 9 }, (_, i) => ({ p: [-28 + i * 7, 0, -36] as V3 })));
  k.box("connectorBlack", [36, 0, -20], [5, 26, 8], 0.6); k.box("gold", [38.7, 0, -20], [0.5, 22, 4], 0);
  k.screws(lift(R4(37), -1), 3); k.screws(lift(R4(30.5), -4.9), 2.4);
  k.lathe("aluminium", [[30, -1], [40, -1], [40, 3], [33.4, 5], [30, 5], [30, -1]], [0, 0, 0], from, open);
  // Light from one distant point: parallel rays that the lenses bring to one point on the sensor.
  const rays = new Flows(); for (const h of [-21, -10.5, 0, 10.5, 21]) rays.add(`r${h}`, [new Vector3(0, h, 215), new Vector3(0, h, 62), new Vector3(0, h * 0.80, 44), new Vector3(0, h * 0.72, 27), new Vector3(0, 0, 4.8)], { colour: "#fff1d6", radius: 0.22, gap: 60, width: 22, speed: 90, base: 0.5, straight: true });
  g.add(rays.group); return { group: g, dim: k.dim, rays, dispose: () => { k.dispose(); rays.dispose(); } };
}

/** A radio payload: a milled receiver housing with two antenna ports under a patch antenna. */
export function receiver(mats: CraftMaterials) {
  const k = new Kit(mats), white = k.own(new MeshPhysicalMaterial({ color: "#d9dcd6", roughness: 0.6, clearcoat: 0.2 }));
  k.plate("aluminium", [0, 0, 0], 88, 88, 4, 4, R4(38).map((p) => [p[0], p[1], 2])); k.plate("aluminiumDark", [0, 0, 11], 74, 74, 18, 4); k.plate("aluminium", [0, 0, 21], 76, 76, 2.4, 4);
  for (const x of [-18, 18]) { k.box("gold", [x, -38.4, 11], [9, 3, 9], 0.4); k.cyl("gold", [x, -43, 11], 2.9, 8, "y"); k.cyl("gold", [x, -41, 11], 3.8, 2, "y", 3.8, 6); }
  k.box("connectorBlack", [0, 38, 11], [26, 5, 8], 0.5);
  k.screws(lift(R4(34), 22.2), 2.4); k.screws(lift([[0, 34, 0], [0, -34, 0], [34, 0, 0], [-34, 0, 0]], 22.2), 2.4); k.screws(lift(R4(38), 2), 3);
  for (const p of R4(30)) k.cyl("stainless", [p[0], p[1], 31], 2, 18);
  k.plate(white, [0, 0, 41.5], 72, 72, 3, 2); k.plate("copperWinding", [0, 0, 43.3], 41, 43, 0.4, 0.6); k.plate("aluminium", [0, 0, 39.6], 74, 74, 0.8, 2); k.cyl("gold", [9, 0, 43.7], 1.1, 0.8); k.screws(lift(R4(30), 43), 2.4);
  return { group: k.group, dim: k.dim, dispose: () => k.dispose() };
}

/** A generic cold-gas propulsion module: tank, fill port, regulator, valves and four canted nozzles. */
export function propulsion(mats: CraftMaterials) {
  const k = new Kit(mats), titanium = k.own(new MeshPhysicalMaterial({ color: "#a9a49c", metalness: 1, roughness: 0.36 }));
  k.plate("aluminium", [0, 0, 0], 90, 90, 5, 4, R4(39).map((p) => [p[0], p[1], 2]));
  k.lathe(titanium, [[0, 14], [9, 14.6], [19, 18], [26, 24], [29.5, 33], [30, 40], [30, 62], [29.5, 69], [26, 78], [19, 84], [9, 87.4], [0, 88]]);
  for (const z of [38, 64]) k.lathe("aluminiumDark", [[30.1, z], [31.6, z], [31.6, z + 5], [30.1, z + 5], [30.1, z]]);
  k.cyl("stainless", [0, 0, 91], 4, 8); k.cyl("stainless", [0, 0, 95.5], 5.4, 4, "z", 5.4, 6);
  k.lathe("aluminiumDark", [[10, 2.5], [14, 2.5], [14, 6], [11, 15], [9, 15], [10, 2.5]]);
  // Valves and nozzles at the corners, fed from a common line.
  const corner = R4(31);
  for (const [x, y] of corner) {
    const s: V3 = [Math.sign(x), Math.sign(y), 0];
    k.box("stainless", [x, y, 9], [12, 12, 13], 1.2); k.cyl("aluminiumDark", [x, y, 19], 5, 9); k.cyl("epoxy", [x, y, 24.4], 4, 2);
    const n = new Group(); k.into(n); n.position.set(x + s[0] * 3, y + s[1] * 3, -2.5); n.rotation.set(s[1] * 0.30, -s[0] * 0.30, 0);
    k.lathe(titanium, [[1.0, 0], [1.2, -2], [2.6, -6], [4.6, -11], [5.2, -11], [3.6, -5.4], [2.8, -2], [2.8, 0]]);
    k.into(null);
    k.tube("stainless", [[x * 0.83, y * 0.83, 7], [x * 0.6, y * 0.62, 6], [x * 0.42, y * 0.42, 7]], 1.1, 24);
  }
  k.tube("stainless", [[13, 13, 7], [0, 18.4, 7], [-13, 13, 7], [-18.4, 0, 7], [-13, -13, 7], [0, -18.4, 7], [13, -13, 7], [18.4, 0, 7]], 1.1, 80, true);
  k.tube("stainless", [[0, 0, 98], [10, 3, 101], [26, 8, 97], [35, 12, 80], [36, 14, 50], [33, 16, 20], [18.4, 2, 8]], 1.2, 80);
  k.box("anodisedBlack", [36.5, 14, 52], [12, 16, 22], 1.4); k.cyl("stainless", [36.5, 14, 66], 4.2, 7, "z", 4.2, 6);
  k.screws(lift(R4(39), 2.5), 3);
  return { group: k.group, dim: k.dim, dispose: () => k.dispose() };
}
