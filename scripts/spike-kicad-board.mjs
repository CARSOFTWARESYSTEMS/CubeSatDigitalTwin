// H1 spike: the KiCad route for one board, built from the published hardware registry.
// Writes <board>.kicad_pcb with KiCad's own library footprints at the registry positions,
// exports a GLB with kicad-cli, and prints the GLB's size, nodes, meshes, primitives,
// materials and triangles. Compared with the procedural route in documentation/H1-PCB-ROUTE-SPIKE.md.
//
// Usage: node scripts/spike-kicad-board.mjs [boardId=eps] [outDir=.tools/spike] [kicadApp=.tools/KiCad.app]
// Output stays in the git-ignored .tools folder: the footprints and 3D models are KiCad
// library content (CC BY-SA 4.0 with the design exception), so nothing derived is committed.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const boardId = process.argv[2] ?? "eps";
const out = resolve(process.argv[3] ?? join(root, ".tools/spike"));
const app = resolve(process.argv[4] ?? join(root, ".tools/KiCad.app"));
const support = join(app, "Contents/SharedSupport");
const cli = join(app, "Contents/MacOS/kicad-cli");
mkdirSync(out, { recursive: true });

const doc = JSON.parse(readFileSync(join(root, "spec/hardware/ct-ref-3u.hardware.json"), "utf8"));
const board = doc.records.find((r) => r.id === boardId);
if (!board) throw new Error(`no board ${boardId}`);
const parts = doc.records.filter((r) => r.parent === boardId && r.geometry.source === "layout-generated" && r.geometry.package);

// Registry package → KiCad library footprint. `rot` turns KiCad's orientation into the
// registry's (body length along board x at 0°); `c` is the body centre in footprint
// coordinates when the footprint origin is not the centre (pin 1 on headers).
const FP = {
  C0402: ["Capacitor_SMD", "C_0402_1005Metric"], R0402: ["Resistor_SMD", "R_0402_1005Metric"],
  C0603: ["Capacitor_SMD", "C_0603_1608Metric"], R0603: ["Resistor_SMD", "R_0603_1608Metric"], NTC0603: ["Resistor_SMD", "R_0603_1608Metric"],
  C1206: ["Capacitor_SMD", "C_1206_3216Metric"], R1206: ["Resistor_SMD", "R_1206_3216Metric"], F1206: ["Fuse", "Fuse_1206_3216Metric"],
  C1210: ["Capacitor_SMD", "C_1210_3225Metric"], R2512: ["Resistor_SMD", "R_2512_6332Metric"], CT7343: ["Capacitor_Tantalum_SMD", "CP_EIA-7343-31_Kemet-D"],
  SOD123F: ["Diode_SMD", "D_SOD-123F"], SOT23: ["Package_TO_SOT_SMD", "SOT-23", 90], "SOT23-6": ["Package_TO_SOT_SMD", "SOT-23-6", 90],
  SOIC8: ["Package_SO", "SOIC-8_3.9x4.9mm_P1.27mm", 90], TSSOP16: ["Package_SO", "TSSOP-16_4.4x5mm_P0.65mm", 90], TSSOP20: ["Package_SO", "TSSOP-20_4.4x6.5mm_P0.65mm", 90],
  "DFN8-3.3": ["Package_DFN_QFN", "DFN-8-1EP_3x3mm_P0.65mm_EP1.2x2.15mm"], "DFN6-2": ["Package_DFN_QFN", "DFN-6-1EP_2x2mm_P0.5mm_EP0.61x1.42mm"],
  "QFN16-3": ["Package_DFN_QFN", "QFN-16-1EP_3x3mm_P0.5mm_EP1.45x1.45mm"], LQFP48: ["Package_QFP", "LQFP-48_7x7mm_P0.5mm"],
  IND6: ["Inductor_SMD", "L_Bourns_SRN6045TA"], IND4: ["Inductor_SMD", "L_Bourns-SRN4018"], XTAL3225: ["Crystal", "Crystal_SMD_3225-4Pin_3.2x2.5mm"],
  WTB4: ["Connector_JST", "JST_GH_SM04B-GHS-TB_1x04-1MP_P1.25mm_Horizontal"], WTB6: ["Connector_JST", "JST_GH_SM06B-GHS-TB_1x06-1MP_P1.25mm_Horizontal"],
  HDR2x26: ["Connector_PinSocket_2.54mm", "PinSocket_2x26_P2.54mm_Vertical", 90, [-1.27, 31.75]],
};

const CX = 100, CY = 100; // board centre on the KiCad sheet (y down)
const f3 = (v) => Number(v.toFixed(4));
// KiCad rotates counter-clockwise as seen from the top with y pointing down.
const rot = (x, y, deg) => { const a = (deg * Math.PI) / 180; return [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a)]; };

function footprint(r) {
  const spec = FP[r.geometry.package];
  if (!spec) throw new Error(`${r.id}: no footprint for ${r.geometry.package}`);
  const [lib, name, offset = 0, c = [0, 0]] = spec;
  const ref = r.id.split(":")[1];
  const theta = (r.geometry.rotationDeg + offset) % 360;
  const [dx, dy] = rot(c[0], c[1], theta);
  const [x, y] = [f3(CX + r.geometry.positionMm[0] - dx), f3(CY - r.geometry.positionMm[1] - dy)];
  let s = readFileSync(join(support, "footprints", `${lib}.pretty`, `${name}.kicad_mod`), "utf8");
  s = s.replace(/^\t\((version|generator|generator_version) [^\n]*\n/gm, "");
  // Child positions in a board file carry the absolute angle.
  if (theta) s = s.replace(/\(at (-?[\d.]+) (-?[\d.]+)(?: (-?[\d.]+))?\)/g, (_, a, b, t) => `(at ${a} ${b} ${f3((Number(t ?? 0) + theta) % 360)})`);
  s = s.replace(`(footprint "${name}"`, `(footprint "${lib}:${name}"`).replace('"REF**"', `"${ref}"`);
  s = s.replace('\n\t(layer "F.Cu")\n', `\n\t(layer "F.Cu")\n\t(uuid "${randomUUID()}")\n\t(at ${x} ${y}${theta ? ` ${theta}` : ""})\n`);
  return s.replace(/\n/g, "\n\t");
}

const holes = [[5.08, 5.08], [5.08, 85.09], [90.81, 8.89], [90.81, 82.55]].map(([a, b]) => [a - 95.89 / 2, b - 90.17 / 2]);
const hole = ([hx, hy], i) => footprint({ id: `${boardId}:MH${i + 1}`, geometry: { package: "MH", positionMm: [hx, hy], rotationDeg: 0 } });
FP.MH = ["MountingHole", "MountingHole_3.2mm_M3_Pad"];

const mask = board.id === "eps" || board.id === "adcs" || board.id === "antenna-uhf" ? "Black" : board.id.includes("radio") || board.id.includes("payload") ? "Blue" : "Green";
const pcb = `(kicad_pcb
\t(version 20260206)
\t(generator "cubetwin-spike")
\t(general (thickness 1.57))
\t(paper "A4")
\t(layers
\t\t(0 "F.Cu" signal) (2 "B.Cu" signal) (13 "F.Paste" user) (15 "B.Paste" user) (5 "F.SilkS" user "F.Silkscreen") (7 "B.SilkS" user "B.Silkscreen")
\t\t(1 "F.Mask" user) (3 "B.Mask" user) (25 "Edge.Cuts" user) (31 "F.CrtYd" user "F.Courtyard") (29 "B.CrtYd" user "B.Courtyard") (35 "F.Fab" user) (33 "B.Fab" user)
\t)
\t(setup
\t\t(stackup
\t\t\t(layer "F.SilkS" (type "Top Silk Screen") (color "White"))
\t\t\t(layer "F.Mask" (type "Top Solder Mask") (color "${mask}") (thickness 0.01))
\t\t\t(layer "F.Cu" (type "copper") (thickness 0.035))
\t\t\t(layer "dielectric 1" (type "core") (thickness 1.49) (material "FR4") (epsilon_r 4.5) (loss_tangent 0.02))
\t\t\t(layer "B.Cu" (type "copper") (thickness 0.035))
\t\t\t(layer "B.Mask" (type "Bottom Solder Mask") (color "${mask}") (thickness 0.01))
\t\t\t(layer "B.SilkS" (type "Bottom Silk Screen") (color "White"))
\t\t\t(copper_finish "ENIG")
\t\t)
\t)
\t(net 0 "")
\t${[...parts.map(footprint), ...holes.map(hole)].join("\n\t")}
\t(gr_rect (start ${f3(CX - 95.89 / 2)} ${f3(CY - 90.17 / 2)}) (end ${f3(CX + 95.89 / 2)} ${f3(CY + 90.17 / 2)}) (stroke (width 0.05) (type default)) (fill no) (layer "Edge.Cuts") (uuid "${randomUUID()}"))
\t(gr_text "${board.name.toUpperCase()} · HW-A · KiCad route" (at ${CX} ${f3(CY + 40)} 0) (layer "F.SilkS") (uuid "${randomUUID()}") (effects (font (size 1.2 1.2) (thickness 0.18))))
)
`;
const pcbPath = join(out, `${boardId}.kicad_pcb`);
writeFileSync(pcbPath, pcb);

const glbPath = join(out, `${boardId}.glb`);
const env = { ...process.env, KICAD10_3DMODEL_DIR: join(support, "3dmodels"), KICAD9_3DMODEL_DIR: join(support, "3dmodels") };
const t0 = Date.now();
execFileSync(cli, ["pcb", "export", "glb", "--force", "--subst-models", "--include-pads", "--include-silkscreen", "--include-soldermask", "-o", glbPath, pcbPath], { env, stdio: ["ignore", "pipe", "pipe"] });
const exportSeconds = (Date.now() - t0) / 1000;

// GLB statistics from the JSON chunk.
const buf = readFileSync(glbPath);
const jsonLen = buf.readUInt32LE(12);
const gltf = JSON.parse(buf.subarray(20, 20 + jsonLen).toString("utf8"));
const prims = (gltf.meshes ?? []).flatMap((m) => m.primitives);
const tris = prims.reduce((n, p) => n + (p.indices !== undefined ? gltf.accessors[p.indices].count : gltf.accessors[p.attributes.POSITION].count) / 3, 0);
const names = (gltf.nodes ?? []).map((n) => n.name).filter(Boolean);
const refs = parts.map((r) => r.id.split(":")[1]);
const named = refs.filter((ref) => names.some((n) => n === ref || n.startsWith(`${ref}`) || n.includes(`${ref} `) || n.includes(`_${ref}`) || n.includes(`${ref}_`)));
const stats = {
  board: boardId, parts: parts.length, kicad: execFileSync(cli, ["version"]).toString().trim(), exportSeconds,
  glbBytes: statSync(glbPath).size, nodes: gltf.nodes?.length ?? 0, meshes: gltf.meshes?.length ?? 0, primitives: prims.length,
  materials: gltf.materials?.length ?? 0, triangles: Math.round(tris), textures: gltf.textures?.length ?? 0,
  partsFoundByName: named.length, sampleNodeNames: names.slice(0, 12), materialNames: (gltf.materials ?? []).map((m) => m.name).slice(0, 20),
};
writeFileSync(join(out, `${boardId}.glb.json`), JSON.stringify(stats, null, 1));
console.log(JSON.stringify(stats, null, 1));
