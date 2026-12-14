// Generic environmental-test equipment for slide 44: representative shapes at a believable size, not any real facility.
// Millimetres inside each kit; the spacecraft is placed by the scene at the point each rig names in `seat` (metres).
import { BoxGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, DoubleSide, Group, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, Quaternion, ShaderMaterial, SRGBColorSpace, Vector3 } from "three";
import type { CraftMaterials } from "../craftMaterials";
import type { V3 } from "../timeline";
import { Kit } from "./kit";

const R4 = (a: number, b: number, z: number): V3[] => [[a, b, z], [-a, b, z], [-a, -b, z], [a, -b, z]];
/** Kits are built with Z up and then stood up (Z → scene Y). */
const stand = (k: Kit) => { k.group.rotation.x = -Math.PI / 2; return k; };

/** The workplace of slides 41 and 44: a bench top with an edge strip and a conductive mat; the mat's surface is at z = -1. */
function worktop(k: Kit) {
  const top = k.own(new MeshStandardMaterial({ color: "#48515b", roughness: 0.66 })), edge = k.own(new MeshStandardMaterial({ color: "#23282e", roughness: 0.6 })), mat = k.own(new MeshStandardMaterial({ color: "#24384b", roughness: 0.82 })), line = k.own(new MeshStandardMaterial({ color: "#4d6880", roughness: 0.8 }));
  k.box(top, [0, 60, -22], [1500, 760, 36], 3); for (const y of [-321, 441]) k.box(edge, [0, y, -22], [1502, 4, 37], 1);
  k.box(mat, [0, -10, -2.6], [760, 430, 3], 1.4);
  for (const q of [-1, 1]) { k.box(line, [0, -10 + q * 203, -1.06], [734, 1.2, 0.2], 0); k.box(line, [q * 367, -10, -1.06], [1.2, 406, 0.2], 0); }
  // The mat's grounding stud, in the corner.
  k.cyl("stainless", [-350, -196, 0.4], 7, 3); k.cyl("nickel", [-350, -196, 2.6], 3.6, 3);
}

/** Assembly on the bench: a round turntable with four posts under the lower end plate, and a hex driver.
 *  `turn` carries what rotates with the spacecraft; the posts' tops are at z = `seatMm`. */
export function assemblyBench(mats: CraftMaterials) {
  const k = stand(new Kit(mats)), ring = k.own(new MeshStandardMaterial({ color: "#15191e", roughness: 0.55 })), grip = k.own(new MeshPhysicalMaterial({ color: "#16283a", roughness: 0.45, clearcoat: 0.4 }));
  worktop(k);
  const turn = new Group(), seatMm = 28; k.into(turn);
  k.lathe(ring, [[0, -1], [88, -1], [92, 1], [92, 5], [0, 5]], [0, 0, 0], 0, Math.PI * 2, 128);
  k.lathe("aluminiumDark", [[0, 5], [96, 5], [98, 6], [98, 16], [97, 17], [0, 17]], [0, 0, 0], 0, Math.PI * 2, 128);
  k.many(new BoxGeometry(4.2, 0.5, 0.12), ring, Array.from({ length: 72 }, (_, i) => { const a = (i / 72) * 2 * Math.PI, long = i % 6 === 0; return { p: [(long ? 91 : 93) * Math.cos(a), (long ? 91 : 93) * Math.sin(a), 17.03] as V3, s: [long ? 2 : 1, 1, 1] as V3, q: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), a) }; }));
  for (const x of [-31, 31]) for (const y of [-31, 31]) { k.cyl("delrin", [x, y, (17 + seatMm) / 2], 5, seatMm - 17); k.cyl("stainless", [x, y, 17.8], 8, 1.6); }
  k.into(null);
  // A hex driver beside it.
  const driver = new Group(); driver.position.set(222, 18, 8.5); driver.rotation.z = 0.62; k.into(driver);
  k.cyl(grip, [0, 0, 0], 9.5, 78, "x", 8.4, 10); k.cyl("aluminiumDark", [43, 0, 0], 6.4, 9, "x"); k.cyl("stainless", [88, 0, 0], 1.6, 84, "x"); k.cyl("aluminiumDark", [-42, 0, 0], 7.6, 7, "x");
  k.into(null);
  return Object.assign(k, { turn, seatMm });
}

/** The supply's display: output voltage and current. */
function readout(volts: number, amps: number) {
  const c = document.createElement("canvas"); c.width = 592; c.height = 176; const g = c.getContext("2d")!;
  g.fillStyle = "#050d15"; g.fillRect(0, 0, 592, 176);
  g.fillStyle = "#a6e0ff"; g.font = "600 80px ui-monospace, Menlo, Consolas, monospace"; g.textBaseline = "middle"; g.textAlign = "right"; g.fillText(volts.toFixed(2), 228, 92); g.fillText(amps.toFixed(2), 506, 92);
  g.fillStyle = "#6f9ab8"; g.font = "500 40px ui-monospace, Menlo, Consolas, monospace"; g.textAlign = "left"; g.fillText("V", 238, 102); g.fillText("A", 516, 102);
  const t = new CanvasTexture(c); t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Bench with a conductive mat, a supply and an instrument with a live trace, and an umbilical to the spacecraft.
 *  `volts` and `amps`: what the supply shows. */
export function bench(mats: CraftMaterials, volts: number, amps: number) {
  const k = stand(new Kit(mats)), body = k.own(new MeshPhysicalMaterial({ color: "#343b44", roughness: 0.5, clearcoat: 0.2 })), face = k.own(new MeshPhysicalMaterial({ color: "#565f6a", roughness: 0.42 })), slot = k.own(new MeshStandardMaterial({ color: "#0d1014", roughness: 0.9 })), digits = readout(volts, amps);
  worktop(k);
  const screen = k.own(new ShaderMaterial({ uniforms: { t: { value: 0 }, fault: { value: 0 } }, toneMapped: false,
    vertexShader: "varying vec2 p; void main() { p = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `varying vec2 p; uniform float t, fault;
      float tr(float x, float f) { float s = sin(x * 40.0 - t * 5.0 * f); return 0.10 * smoothstep(-0.25, 0.25, s); }
      void main() { vec2 g = abs(fract(p * vec2(10.0, 6.0)) - 0.5); float grid = smoothstep(0.47, 0.5, max(g.x, g.y)) * 0.05;
        float a = abs(p.y - 0.66 - tr(p.x, 1.0) * (1.0 - fault)) , b = abs(p.y - 0.28 - 0.05 * sin(p.x * 12.0 - t * 2.0) * (1.0 - fault));
        vec3 c = vec3(0.010, 0.022, 0.036) + grid * vec3(0.4, 0.6, 0.8) + vec3(0.49, 0.78, 0.96) * exp(-a * a * 9000.0) * 1.3 + vec3(1.0, 0.70, 0.36) * exp(-b * b * 9000.0) * mix(0.9, 1.8, fault); gl_FragColor = vec4(c, 1.0); }` }));
  const box = (x: number, w: number, h: number, yaw: number, scope: boolean) => {
    const g = new Group(); g.position.set(x, 190, 0); g.rotation.z = yaw; k.into(g);
    k.box(body, [0, 60, h / 2 + 6], [w, 240, h], 8); k.box(face, [0, -62, h / 2 + 6], [w - 10, 6, h - 10], 2);
    for (const q of [-1, 1]) k.box("epoxy", [q * (w / 2 - 24), -20, 3], [22, 22, 8], 2);
    if (scope) { const s = k.box(screen, [-w * 0.14, -66, h / 2 + 8], [w * 0.60, 1, h * 0.72], 0); s.geometry = k.keep(new BoxGeometry(w * 0.60, 0.6, h * 0.72)); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) k.cyl(j === 0 ? "aluminium" : "socket", [w * 0.24 + i * 24, -69, h * 0.74 - j * 34], j === 0 ? 9 : 6, 10, "y"); }
    else {
      k.box("epoxy", [0, -65, h * 0.70], [w * 0.72, 2, h * 0.34], 1); k.box(k.own(new MeshBasicMaterial({ map: digits, toneMapped: false })), [0, -66.4, h * 0.70], [w * 0.66, 0.6, h * 0.29], 0);
      for (const i of [-1, 0, 1]) { k.cyl("aluminium", [i * 44, -70, h * 0.34], 12, 12, "y", 13); k.box(slot, [i * 44, -76.2, h * 0.34 + 7], [1.6, 0.6, 8], 0); }
    }
    // Air slots on both sides and on top, a frame around the front, and the carrying handle.
    for (const q of [-1, 1]) for (let i = 0; i < 7; i++) k.box(slot, [q * (w / 2 + 0.1), 30 + i * 16, h * 0.55], [0.6, 5, h * 0.45], 0);
    for (let i = 0; i < 9; i++) k.box(slot, [(i - 4) * 15, 90, h + 6.1], [5, 90, 0.6], 0);
    for (const q of [-1, 1]) { k.box("epoxy", [q * (w / 2 - 3), -63, h / 2 + 6], [7, 12, h - 2], 2.5); k.box("epoxy", [0, -63, h / 2 + 6 + q * (h / 2 - 3)], [w - 4, 12, 7], 2.5); }
    for (const i of [-1, 0, 1, 2]) k.cyl(i % 2 ? "rbfRed" : "socket", [w * -0.3 + i * 22 + 20, -70, 22], 4.5, 12, "y");
    k.into(null);
  };
  box(-330, 250, 170, 0.22, false); box(305, 330, 220, -0.20, true);
  k.tube("jacketData", [[250, 120, 26], [190, 70, 8], [150, 50, 5], [110, 70, 8], [74, 62, 60], [52, 40, 118]], 3.4, 120); k.tube("jacketPwr", [[-285, 130, 24], [-220, 60, 7], [-150, 60, 5], [-110, 80, 8], [-76, 66, 60], [-52, 40, 118]], 3.0, 120);
  const free = k.dispose.bind(k); return Object.assign(k, { seat: [0, 0.1715, 0.012] as V3, screen, dispose: () => { digits.dispose(); free(); } });
}

/** Electrodynamic shaker with a head plate and an open test pod; `table` is the moving part. */
export function shaker(mats: CraftMaterials) {
  const k = stand(new Kit(mats)), paint = k.own(new MeshPhysicalMaterial({ color: "#1d2f45", roughness: 0.5, metalness: 0.2, clearcoat: 0.3 })), mag = k.own(new MeshPhysicalMaterial({ color: "#a7a29a", metalness: 0.9, roughness: 0.45 }));
  k.lathe(paint, [[0, -470], [250, -470], [262, -455], [262, -120], [250, -100], [190, -92], [168, -92], [168, -60], [0, -60]]);
  for (const z of [-410, -290, -170]) k.lathe("anodisedBlack", [[262, z], [268, z], [268, z + 46], [262, z + 46]]);
  for (const s of [-1, 1]) { k.box(paint, [s * 322, 0, -330], [70, 240, 330], 12); k.cyl("aluminiumDark", [s * 280, 0, -280], 62, 26, "x"); k.box("epoxy", [s * 322, 0, -508], [130, 330, 34], 6); }
  k.box(paint, [0, 0, -535], [820, 420, 40], 8);
  k.many(new CylinderGeometry(5, 5, 8, 12).rotateX(Math.PI / 2), "stainless", Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * 2 * Math.PI; return { p: [222 * Math.cos(a), 222 * Math.sin(a), -93] as V3 }; }));
  const table = new Group(); k.into(table);
  k.lathe(mag, [[0, -58], [150, -58], [150, -40], [128, -30], [0, -30]]);
  k.plate(mag, [0, 0, -14], 330, 330, 30, 14); const bolts: V3[] = []; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (Math.abs(i) === 2 || Math.abs(j) === 2) bolts.push([i * 68, j * 68, 1]); k.screws(bolts, 8);
  // Test pod: base, four corner guides, a cap. The sides stay open here so that the spacecraft can be seen.
  k.plate("aluminium", [0, 0, 8], 150, 150, 14, 6); k.plate("aluminium", [0, 0, 372], 136, 136, 12, 6, [[0, 0, 70, 70]]);
  for (const [x, y] of [[1, 1], [-1, 1], [-1, -1], [1, -1]] as const) { k.box("aluminiumDark", [x * 55.6, y * 60, 190], [20, 9, 354], 1.2); k.box("aluminiumDark", [x * 60, y * 55.6, 190], [9, 20, 354], 1.2); }
  k.screws(R4(58, 58, 378), 5); k.screws([...R4(66, 66, 15), [66, 0, 15], [-66, 0, 15], [0, 66, 15], [0, -66, 15]], 5);
  // Accelerometers and their cables.
  for (const p of [[58, -120, 1], [-112, -112, 1]] as const) { k.box("stainless", [p[0], p[1], 8], [13, 13, 13], 1); k.tube("nylonLine", [[p[0], p[1], 15], [p[0] + 8, p[1] - 10, 24], [p[0] + 40, p[1] - 60, 10], [p[0] + 60, p[1] - 130, -60]], 1.1, 60); }
  k.into(null);
  return Object.assign(k, { seat: [0, 0.1865, 0] as V3, table });
}

/** Thermal-vacuum chamber, opened towards the viewer: shell, black shroud, platen, lamps. Axis horizontal. */
export function vacuum(mats: CraftMaterials) {
  const k = new Kit(mats), shell = k.own(new MeshPhysicalMaterial({ color: "#8d949c", metalness: 1, roughness: 0.4, side: DoubleSide })), black = k.own(new MeshStandardMaterial({ color: "#3a424c", roughness: 0.62, metalness: 0.25, side: DoubleSide, emissive: "#000000" })), feed = k.own(new MeshStandardMaterial({ color: "#aab4be", metalness: 0.9, roughness: 0.4 })), lamp = k.own(new MeshBasicMaterial({ color: "#000000", toneMapped: false }));
  // Built along +Z (towards the viewer).
  k.lathe(shell, [[0, -620], [200, -600], [330, -540], [400, -450], [420, -380], [420, 380], [452, 382], [452, 424], [420, 426], [404, 424], [404, -370], [0, -590]], [0, 0, 0], 0, Math.PI * 2, 120);
  k.lathe(black, [[0, -420], [352, -420], [362, -410], [362, 360], [356, 364], [352, 360], [352, -408], [0, -410]], [0, 0, 0], 0, Math.PI * 2, 120);
  for (let i = 0; i < 9; i++) k.lathe(black, [[352, -380 + i * 88], [344, -378 + i * 88], [344, -362 + i * 88], [352, -360 + i * 88]], [0, 0, 0], 0, Math.PI * 2, 96);
  k.many(new CylinderGeometry(9, 9, 16, 16).rotateX(Math.PI / 2), shell, Array.from({ length: 32 }, (_, i) => { const a = (i / 32) * 2 * Math.PI; return { p: [436 * Math.cos(a), 436 * Math.sin(a), 430] as V3 }; }));
  // Platen with its hole pattern, on rails, and four insulating posts under the spacecraft.
  k.box("aluminium", [0, -190, -20], [470, 22, 700], 3);
  k.many(new CylinderGeometry(4, 4, 0.6, 14), "socket", Array.from({ length: 9 * 13 }, (_, i) => ({ p: [(i % 9 - 4) * 50, -178.8, (Math.floor(i / 9) - 6) * 50 - 20] as V3 })));
  for (const s of [-1, 1]) k.box("aluminiumDark", [s * 190, -214, -20], [24, 26, 720], 2);
  for (const x of [-120, 120]) for (const z of [-34, 34]) { k.cyl("delrin", [x, -149, z], 7, 60, "y"); }
  // Quartz lamps in polished reflectors above the spacecraft, three on each side.
  for (const s of [-1, 1]) for (const i of [-1, 0, 1]) { const a = Math.PI / 2 + s * 0.60, r = 262, g = new Group(); k.into(g); g.position.set(r * Math.cos(a), r * Math.sin(a), i * 150 - 20); g.rotation.z = a - Math.PI / 2;
    k.box("aluminium", [0, 13, 0], [46, 2, 128], 0.8); for (const q of [-1, 1]) { const w = k.box("aluminium", [q * 26, 5, 0], [2, 20, 128], 0.8); w.rotation.z = q * 0.6; k.box("delrin", [0, 3, q * 60], [14, 14, 8], 1); } k.cyl(lamp, [0, 0, 0], 4.4, 112, "z"); k.into(null); }
  // Nitrogen lines along the shroud.
  for (const a of [0.12, Math.PI - 0.12]) k.cyl(feed, [338 * Math.cos(a), 338 * Math.sin(a), -20], 8, 730, "z");
  k.tube("coax", [[148, -96, 20], [190, -120, 60], [230, -176, 120], [240, -180, 260]], 1.6, 60); k.tube("nylonLine", [[130, -50, 40], [180, -90, 90], [220, -176, 150], [226, -180, 280]], 1.3, 60);
  return Object.assign(k, { seat: [0, -0.067, 0] as V3, shell, black, lamp });
}

/** A corner of an anechoic chamber with absorbers, a horn on its mast, and a foam column for the spacecraft. */
export function anechoic(mats: CraftMaterials) {
  const k = stand(new Kit(mats)), foam = k.own(new MeshStandardMaterial({ color: "#16273d", roughness: 1 })), white = k.own(new MeshStandardMaterial({ color: "#c8ced4", roughness: 0.95 }));
  const pyr = () => new ConeGeometry(0.7071, 1, 4, 1).rotateY(Math.PI / 4), at: { p: V3; s: V3 }[] = [], P = 130, H = 210, N = 22;
  // Floor, back wall (faces the viewer) and left wall. A cone points along +Y; each wall is its own turned group.
  for (let i = 0; i < N; i++) for (let j = 0; j < 13; j++) { const x = (i - (N - 1) / 2) * P, z = (j - 6) * P; if (Math.abs(x - 420) < 150 && Math.abs(z - 60) < 150) continue; if (Math.abs(x + 480) < 120 && Math.abs(z - 60) < 120) continue; at.push({ p: [x, H / 2, z], s: [P, H, P] }); }
  const floor = new Group(); floor.rotation.x = Math.PI / 2; floor.position.z = -640; k.into(floor); k.many(pyr(), foam, at); k.into(null);
  const back = new Group(); back.rotation.x = Math.PI; back.position.set(0, 900, 260); k.into(back); const wall: { p: V3; s: V3 }[] = []; for (let i = 0; i < N; i++) for (let j = 0; j < 14; j++) wall.push({ p: [(i - (N - 1) / 2) * P, H / 2, (j - 6.5) * P], s: [P, H, P] }); k.many(pyr(), foam, wall); k.into(null);
  for (const g of [floor, back]) g.children.forEach((o) => { o.castShadow = false; });
  // Horn on a mast at the left.
  k.cyl(white, [-480, 0, -360], 26, 560); k.box(white, [-480, 0, -70], [90, 90, 30], 6);
  const brass = k.own(new MeshPhysicalMaterial({ color: "#b98d46", metalness: 1, roughness: 0.34, side: DoubleSide })); const horn = new ConeGeometry(1, 1, 4, 1, true).rotateY(Math.PI / 4).rotateZ(Math.PI / 2); const h = k.add(k.keep(horn), brass, [-372, 0, 0]); h.scale.set(190, 128, 96); h.rotation.z = 0;
  k.box(brass, [-490, 0, 0], [66, 46, 30], 1); k.cyl("gold", [-500, 0, 22], 5, 18); k.box("epoxy", [-480, 0, -40], [60, 70, 34], 4); k.tube("coax", [[-500, 0, 31], [-520, 0, 50], [-548, 4, 20], [-540, 4, -200], [-500, 10, -620]], 3, 80);
  // Foam column.
  k.cyl(white, [420, 0, -355], 92, 600, "z", 74); k.cyl("delrin", [420, 0, -660], 130, 24);
  return Object.assign(k, { seat: [0.42, -0.004, 0] as V3 });
}

/** Transport case: shell, foam with the spacecraft's cut-out, open lid. */
export function transportCase(mats: CraftMaterials) {
  const k = stand(new Kit(mats)), shell = k.own(new MeshPhysicalMaterial({ color: "#2c343e", roughness: 0.5, clearcoat: 0.25 })), foam = k.own(new MeshStandardMaterial({ color: "#5d6772", roughness: 1 })), W = 520, D = 280, H = 150;
  for (const s of [-1, 1]) { k.box(shell, [0, s * (D / 2), H / 2], [W, 12, H], 5); k.box(shell, [s * (W / 2), 0, H / 2], [12, D + 12, H], 5); }
  k.box(shell, [0, 0, 6], [W, D, 12], 3);
  const cut = k.plate(foam, [0, 0, 78], W - 14, D - 14, 118, 6, [[0, 0, 354, 112]]); cut.castShadow = true; k.box(foam, [0, 0, 20], [W - 16, D - 16, 12], 2);
  for (const s of [-1, 1]) { k.box("stainless", [s * 150, -D / 2 - 8, H - 26], [42, 6, 34], 2); k.box("epoxy", [s * 150, D / 2 + 8, H - 6], [60, 10, 20], 2); }
  k.tube("epoxy", [[-60, -D / 2 - 8, H * 0.5], [-54, -D / 2 - 30, H * 0.5], [54, -D / 2 - 30, H * 0.5], [60, -D / 2 - 8, H * 0.5]], 7, 40);
  const lid = new Group(); lid.position.set(0, D / 2 + 6, H); lid.rotation.x = -1.92; k.into(lid);
  k.box(shell, [0, -D / 2 - 6, 60], [W, D + 12, 12], 5); for (const s of [-1, 1]) k.box(shell, [s * (W / 2), -D / 2 - 6, 30], [12, D + 12, 60], 5); k.box(shell, [0, -D - 6, 30], [W, 12, 60], 5); k.box(shell, [0, -6, 30], [W, 12, 60], 5);
  k.box(foam, [0, -D / 2 - 6, 36], [W - 16, D - 8, 38], 4); k.into(null);
  return Object.assign(k, { seat: [0, 0.082, 0] as V3 });
}
