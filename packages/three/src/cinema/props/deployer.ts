// A generic 3U deployer (after the CubeSat Design Specification's description of one: rails, a pusher plate with a main
// spring, a door released on command) on a piece of a generic upper stage. No launch provider's hardware is shown.
// Built along +Z, in mm: the spacecraft's feet rest on the pusher plate at z = 34, the door is at the far end.
import { DoubleSide, Group, MeshPhysicalMaterial } from "three";
import type { CraftMaterials } from "../craftMaterials";
import type { V3 } from "../timeline";
import { Kit } from "./kit";

export const DOOR_Z = 392, FEET_Z = 34;
/** Length of the main spring when the pusher is at the door, mm. */
const SPRING = 361;

export function deployer(mats: CraftMaterials) {
  const k = new Kit(mats), coat = k.own(new MeshPhysicalMaterial({ color: "#b9c0c6", metalness: 0.15, roughness: 0.55, clearcoat: 0.15, side: DoubleSide })), foil = k.own(new MeshPhysicalMaterial({ color: "#9a6a24", metalness: 1, roughness: 0.38, clearcoat: 0.3 }));
  const W = 136, t = 5, i = W / 2 - t / 2;
  // Side walls with service windows, the back plate, ribs.
  const wall = (g: Group) => { k.into(g); k.plate("aluminium", [0, 0, 0], W, DOOR_Z - 4, t, 3, [[0, -96, 78, 128], [0, 74, 78, 150]]); k.into(null); };
  for (const [a, x, y] of [[0, 0, i], [Math.PI, 0, -i], [Math.PI / 2, i, 0], [-Math.PI / 2, -i, 0]] as const) { const o = new Group(); o.position.set(x, y, DOOR_Z / 2); o.rotation.order = "ZXY"; if (x === 0) o.rotation.set(Math.PI / 2, 0, 0); else o.rotation.set(Math.PI / 2, Math.PI / 2, 0); void a; wall(o); }
  k.plate("aluminiumDark", [0, 0, 4], W + 18, W + 18, 12, 5); k.plate("aluminiumDark", [0, 0, DOOR_Z - 8], W + 12, W + 12, 9, 5, [[0, 0, W - 14, W - 14]]); k.plate("aluminiumDark", [0, 0, DOOR_Z * 0.5], W + 8, W + 8, 8, 4, [[0, 0, W - 12, W - 12]]);
  for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) { k.box("anodisedBlack", [x * 54.8, y * 60, DOOR_Z / 2], [11, 4, DOOR_Z - 14], 0.6); k.box("anodisedBlack", [x * 60, y * 54.8, DOOR_Z / 2], [4, 11, DOOR_Z - 14], 0.6); }
  k.screws([[66, 66, 10], [-66, 66, 10], [66, -66, 10], [-66, -66, 10]], 5); k.screws([[66, 62, DOOR_Z - 3], [-66, 62, DOOR_Z - 3], [66, -62, DOOR_Z - 3], [-66, -62, DOOR_Z - 3]], 4);
  // Pusher plate and the main spring behind it.
  const pusher = new Group(); k.into(pusher); k.plate("aluminium", [0, 0, 0], 103, 103, 5, 3, [[0, 0, 40, 40]]); k.into(null);
  const coil: V3[] = Array.from({ length: 241 }, (_, j) => { const a = (j / 240) * 9 * 2 * Math.PI; return [24 * Math.cos(a), 24 * Math.sin(a), (j / 240) * SPRING]; });
  const spring = new Group(); spring.position.z = 10; k.into(spring); k.tube("stainless", coil, 1.5, 420); k.into(null);
  // Door on its hinge at the +Y edge, with the release mechanism on the opposite edge.
  const door = new Group(); door.position.set(0, i + 4, DOOR_Z + 1); k.into(door);
  k.plate("aluminium", [0, -i - 4, 3], W - 2, W - 2, 6, 4); k.plate("aluminiumDark", [0, -i - 4, 7], 80, 80, 2, 6); k.cyl("stainless", [0, 0, 1], 3.4, W - 10, "x"); k.box("aluminiumDark", [0, -2 * i - 3, 7], [26, 12, 8], 1); k.screws([[40, -i - 44, 6], [-40, -i - 44, 6], [40, -i + 36, 6], [-40, -i + 36, 6]], 4); k.into(null);
  k.box("anodisedBlack", [0, -W / 2 - 12, DOOR_Z - 34], [44, 20, 46], 2); k.cyl("stainless", [0, -W / 2 - 14, DOOR_Z - 5], 4, 14); k.tube("jacketPwr", [[-10, -W / 2 - 20, DOOR_Z - 58], [-14, -W / 2 - 16, 240], [-14, -W / 2 - 12, 90], [-20, -W / 2 - 20, 20], [-60, -W / 2 - 40, -20]], 2.4, 90);
  // The stage: a payload ring and the top of the tank behind it.
  const stage = new Group(); stage.position.set(120, 210, -10); k.into(stage);
  k.lathe(coat, [[0, -60], [500, -60], [640, -120], [700, -230], [706, -260], [706, -1100], [0, -1100]], [0, 0, 0], 0, Math.PI * 2, 128); k.lathe("aluminium", [[520, -62], [520, -8], [560, -8], [560, -20], [534, -22], [534, -66]], [0, 0, 0], 0, Math.PI * 2, 128); k.lathe("aluminiumDark", [[706, -300], [716, -300], [716, -340], [706, -340]], [0, 0, 0], 0, Math.PI * 2, 128);
  k.screws(Array.from({ length: 36 }, (_, j) => { const a = (j / 36) * 2 * Math.PI; return [548 * Math.cos(a), 548 * Math.sin(a), -8] as V3; }), 9);
  k.lathe(foil, [[0, -58], [60, -56], [120, -40], [150, -10], [150, -60]], [-260, 120, 0]); k.box(foil, [230, -60, -20], [190, 150, 80], 12); k.box("anodisedBlack", [60, 290, -30], [230, 120, 60], 8);
  k.into(null); k.box("aluminiumDark", [0, 0, -34], [170, 170, 66], 4);
  return Object.assign(k, {
    /** z: position of the pusher plate (mm); open: door angle, 0–1. */
    set(z: number, open: number) { pusher.position.z = z - 2.6; spring.scale.set(1, 1, Math.max(0.03, (z - 15) / SPRING)); door.rotation.x = -open * 2.15; },
  });
}
