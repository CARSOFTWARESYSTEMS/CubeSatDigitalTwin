// CT-REF-3U hardware registry (HW-A): every visible part, its physical parent and
// functional subsystem, geometry, mass, interfaces, models, telemetry, provenance and
// fidelity. Generated deterministically from the layout tables; published as
// spec/hardware/ct-ref-3u.hardware.json (schema: ct-ref-3u.hardware.schema.json).
import { COMPONENTS } from "../components";
import { CLASS_TEMPLATES, PACKAGES, type ValueProvenance } from "./catalog";
import {
  ADCS_MODULE, ANTENNA, BATTERY_CELLS, BOARDS, CDS, FACE_AXES, FACE_KEYS, PANEL_PARTS, PAYLOAD_SENSOR, PC104, PC104_HOLES, RBF, STRUCTURE,
  type BoardDef, type FaceKey, type PlacedPart,
} from "./layout";

export type Visual = "V0" | "V1" | "V2" | "V3" | "V4";
export type Behavioral = "B0" | "B1" | "B2" | "B3" | "B4" | "B5";
export type GeometrySource = "parametric" | "layout-generated" | "conceptual" | "none";

export interface Valued { value: string; provenance: ValueProvenance; ref?: string; note?: string }

export interface HardwareRecord {
  id: string;
  name: string;
  level: 0 | 1 | 2 | 3 | 4 | 5;
  kind: string;
  parent: string | null;
  subsystem: string | null;
  /** R1 component ID this record belongs to (for lessons, picking and telemetry). */
  group: string | null;
  role: string;
  value: string | null;
  referenceSources: { key: string; use: string }[];
  hardwareRevision: "HW-A";
  geometry: {
    source: GeometrySource;
    package: string | null;
    dimensionsMm: [number, number, number] | null;
    /** Centre of the part's envelope in the body frame (mm). */
    positionMm: [number, number, number] | null;
    rotationDeg: number;
    side: "top" | "bottom" | null;
    asset: string;
  };
  mass: { valueG: number; basis: "computed" | "published" | "estimate" | "rollup"; note?: string } | null;
  nets: string[];
  interfaces: string[];
  operatingRanges: Record<string, Valued>;
  parameters: string[];
  models: string[];
  telemetry: { id: string; origin: "ENGINE" | "SYNTHETIC" | "PLANNED" }[];
  principles: string[];
  equations: { label: string; tex: string }[];
  behaviour: string;
  firmware: string | null;
  construction: string | null;
  failureModes: string[];
  limitations: string[];
  verification: string[];
  sourceFiles: string[];
  license: string;
  fidelity: { visual: Visual; behavioral: Behavioral; targetVisual: Visual; targetBehavioral: Behavioral; phase: "H1" | "H2" | "H3" | "H4" };
  conceptual: boolean;
}

export interface Endpoint { component: string; connector: string; pin: string }
export interface InterfaceRecord {
  id: string;
  kind: "PWR" | "GND" | "SIG" | "DATA" | "RF" | "MECH" | "THM";
  name: string;
  from: Endpoint;
  to: Endpoint;
  net: string | null;
  protocol: string | null;
  nominal: string | null;
  route: "harness" | "stack-bus" | "board" | "mechanical" | "thermal";
  stateSource: string;
  inhibit: string | null;
}

export interface HardwareRegistry {
  schemaVersion: "1.0.0";
  spacecraft: "ct-ref-3u";
  hardwareRevision: "HW-A";
  status: string;
  license: string;
  records: HardwareRecord[];
  interfaces: InterfaceRecord[];
}

const LICENSE_HW = "CERN-OHL-P-2.0 (CT-REF-3U hardware design, decision D19/HD5)";
const SRC_LAYOUT = "packages/core/src/hardware/layout.ts";
const SRC_REG = "packages/core/src/hardware/registry.ts";
const SRC_GEO = "packages/three/src/hardware";
const VERIF = ["hardware.registry.test.ts"];

const V = (n: number) => `V${Math.max(0, Math.min(4, n))}` as Visual;
const B = (n: number) => `B${Math.max(0, Math.min(4, n))}` as Behavioral;
const r2 = (x: number) => Math.round(x * 100) / 100;
/** Body-frame extents of a part lying on a long face: `across` the face, `along` body Z, `thick` along the outward normal. */
const faceBox = (f: FaceKey, across: number, along: number, thick: number): [number, number, number] => {
  const a = FACE_AXES[f];
  return [r2(Math.abs(a.n[0]) * thick + Math.abs(a.w[0]) * across), r2(Math.abs(a.n[1]) * thick + Math.abs(a.w[1]) * across), along];
};

function base(p: Partial<HardwareRecord> & Pick<HardwareRecord, "id" | "name" | "level" | "kind" | "parent" | "subsystem" | "role">): HardwareRecord {
  return {
    group: null, value: null, referenceSources: [], hardwareRevision: "HW-A",
    geometry: { source: "none", package: null, dimensionsMm: null, positionMm: null, rotationDeg: 0, side: null, asset: "" },
    mass: null, nets: [], interfaces: [], operatingRanges: {}, parameters: [], models: [], telemetry: [], principles: [], equations: [],
    behaviour: "", firmware: null, construction: null, failureModes: [], limitations: [], verification: VERIF, sourceFiles: [SRC_REG],
    license: LICENSE_HW, fidelity: { visual: "V0", behavioral: "B0", targetVisual: "V0", targetBehavioral: "B0", phase: "H1" }, conceptual: false,
    ...p,
  };
}

function fromTemplate(cls: string, visualNow: number) {
  const t = CLASS_TEMPLATES[cls] ?? CLASS_TEMPLATES.generic!;
  return {
    principles: t.principles, equations: t.equations, failureModes: t.failureModes, behaviour: t.behaviour, firmware: t.firmware ?? null,
    construction: t.construction ?? null,
    operatingRanges: Object.fromEntries(Object.entries(t.operating).map(([k, v]) => [k, { value: v.value, provenance: v.provenance, ...(v.note ? { note: v.note } : {}) }])),
    fidelity: { visual: V(visualNow), behavioral: B(t.b[0]), targetVisual: V(Math.max(visualNow, t.v[1])), targetBehavioral: B(t.b[1]), phase: t.phase },
  };
}

/** Board-part centre in the body frame (mm). */
export function partBodyPosition(b: BoardDef, p: PlacedPart): [number, number, number] {
  const pkg = PACKAGES[p.pkg]!;
  const h = pkg.body[2];
  const z = p.side === "bottom" ? b.z - PC104.thicknessMm - h / 2 : b.z + h / 2;
  return [p.x, p.y, z];
}

/** Rotated footprint (x, y) of a placed part, mm. */
export function partFootprint(p: PlacedPart): [number, number] {
  const pkg = PACKAGES[p.pkg]!;
  const span = pkg.leads.kind === "gull" && pkg.leads.span ? pkg.leads.span : 0;
  let lx = pkg.body[0], ly = pkg.body[1];
  if (span && pkg.leads.sides === 4) { lx = Math.max(lx, span); ly = Math.max(ly, span); } else if (span) ly = Math.max(ly, span);
  return (p.rot ?? 0) % 180 === 90 ? [ly, lx] : [lx, ly];
}

const ENGINE_TELEMETRY = new Set(COMPONENTS.flatMap((c) => c.telemetry));
const r1 = (id: string) => COMPONENTS.find((c) => c.id === id)!;

const R1_VB: Record<string, [string, string, string, string, "H1" | "H2" | "H3" | "H4"]> = {
  structure: ["V2", "B0", "V2", "B2", "H1"], "solar-px": ["V2", "B2", "V3", "B4", "H2"], "solar-mx": ["V2", "B2", "V3", "B4", "H2"], "solar-py": ["V2", "B2", "V3", "B4", "H2"], "solar-my": ["V2", "B2", "V3", "B4", "H2"],
  eps: ["V3", "B2", "V3", "B4", "H2"], battery: ["V2", "B3", "V2", "B4", "H2"], bms: ["V3", "B2", "V3", "B2", "H2"], obc: ["V3", "B2", "V3", "B3", "H3"],
  "radio-uhf": ["V3", "B2", "V3", "B3", "H4"], "antenna-uhf": ["V2", "B0", "V2", "B2", "H4"], "adcs-reaction-wheels": ["V2", "B0", "V2", "B4", "H3"],
  "adcs-magnetorquers": ["V2", "B0", "V2", "B3", "H3"], "adcs-sun-sensors": ["V2", "B0", "V2", "B2", "H3"], "payload-hm": ["V3", "B2", "V3", "B2", "H4"],
  "thermal-heater-battery": ["V2", "B2", "V2", "B3", "H4"], "thermal-sensors": ["V2", "B1", "V2", "B2", "H4"], harness: ["V2", "B1", "V2", "B2", "H2"],
  adcs: ["V3", "B0", "V3", "B2", "H3"], "stack-bus": ["V2", "B0", "V3", "B2", "H2"],
};

function assembly(id: string, name: string, parent: string, subsystem: string, role: string, extra: Partial<HardwareRecord> = {}): HardwareRecord {
  const c = COMPONENTS.find((x) => x.id === id);
  const [v, b, tv, tb, ph] = R1_VB[id] ?? ["V2", "B0", "V2", "B0", "H1"];
  return base({
    id, name: c?.name ?? name, level: 2, kind: "assembly", parent, subsystem, group: id, role: c?.purpose ?? role,
    principles: c?.principles ?? [], models: c?.models ?? [], parameters: c?.parameters ?? [],
    telemetry: (c?.telemetry ?? []).map((t) => ({ id: t, origin: "ENGINE" as const })),
    failureModes: c?.failureModes ?? [], limitations: c ? [c.representation] : [],
    fidelity: { visual: v as Visual, behavioral: b as Behavioral, targetVisual: tv as Visual, targetBehavioral: tb as Behavioral, phase: ph },
    sourceFiles: [SRC_REG, SRC_LAYOUT, "packages/core/src/components.ts"], ...extra,
  });
}

function buildRegistry(): HardwareRegistry {
  const recs: HardwareRecord[] = [];
  const add = (r: HardwareRecord) => { recs.push(r); return r; };

  // L0, L1 ---------------------------------------------------------------------------------
  add(base({
    id: "ct-ref-3u", name: "CT-REF-3U reference CubeSat", level: 0, kind: "spacecraft", parent: null, subsystem: null,
    role: "Complete 3U spacecraft: educational reference design, hardware revision HW-A. Not flight hardware, not manufacturing-ready.",
    geometry: { source: "parametric", package: null, dimensionsMm: [100, 100, 340.5], positionMm: [0, 0, 0], rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
    models: ["orbit.circular.l1", "environment.eclipse.cylindrical.l1", "attitude.kinematic.l1", "solar.body-mounted.l1", "battery.energy.l1", "eps.balance-modes.l1", "thermal.one-node.l1"],
    referenceSources: [{ key: "CDS14.1", use: "Envelope, rails, mass and centre-of-mass limits, inhibits" }],
    fidelity: { visual: "V2", behavioral: "B4", targetVisual: "V3", targetBehavioral: "B4", phase: "H1" },
    principles: ["Coupled orbit, attitude, power and thermal behaviour (L1 engine)"],
  }));
  const SUBS: [string, string][] = [
    ["sys:structure", "Structure"], ["sys:power", "Power"], ["sys:avionics", "Avionics"], ["sys:adcs", "Attitude determination and control"],
    ["sys:comms", "Communications"], ["sys:thermal", "Thermal control"], ["sys:payload", "Payload"], ["sys:interconnect", "Interconnect"],
  ];
  for (const [id, name] of SUBS) add(base({ id, name, level: 1, kind: "subsystem", parent: "ct-ref-3u", subsystem: id, role: `Functional grouping: ${name.toLowerCase()}. No geometry of its own.` }));

  // L2 assemblies ---------------------------------------------------------------------------
  const H = STRUCTURE.halfOuter;
  add(assembly("structure", "Primary structure", "ct-ref-3u", "sys:structure", "", {
    geometry: { source: "parametric", package: null, dimensionsMm: [100, 100, 340.5], positionMm: [0, 0, 0], rotationDeg: 0, side: null, asset: `${SRC_GEO}/Structure.tsx` },
    referenceSources: [{ key: "CDS14.1", use: "Rails ≥ 8.5 mm, edge radius ≥ 1 mm, rail-end contact ≥ 6.5 × 6.5 mm, hard-anodised aluminium" }],
    limitations: ["Two machined side frames (±Y), U-boundary ribs on ±X, four L-section rails with solid end feet; aluminium 6061-T6 (assumption).", "Free volume between the bus stack and the antenna end (about 1.6U) is reserved for mission payload growth; HW-A leaves it empty."],
    principles: ["Carries launch loads and provides the dispenser rail interface", "Conducts heat between assemblies"],
  }));
  for (const f of FACE_KEYS) {
    const a = FACE_AXES[f];
    add(assembly(`solar-${f}`, `Solar panel ${a.label}`, "ct-ref-3u", "sys:power", "", {
      geometry: { source: "parametric", package: null, dimensionsMm: faceBox(f, STRUCTURE.panel.width, STRUCTURE.panel.length, 2.0), positionMm: a.n.map((v) => v * (PANEL_PARTS.outerMm - 0.8)) as [number, number, number], rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
      referenceSources: [{ key: "AZUR-3G30-4x8", use: "Cell format 40 × 80 mm class, 30.18 cm², cell-assembly build-up and mass; facts cited, files not redistributed" }],
      limitations: ["Six 40 × 80 mm-class triple-junction cells in one series string (6S1P). L1 uses 0.018 m² per face; 6 × 30.18 cm² = 0.018108 m² (HD2: updated in H2).", "Chamfer size chosen so the cell area equals the published 30.18 cm²; chamfer placement representative."],
    }));
  }
  for (const b of BOARDS) {
    const outline: [number, number, number] = b.outline === "pc104" ? [PC104.lengthMm, PC104.widthMm, PC104.thicknessMm] : [83, 83, PC104.thicknessMm];
    const extraLim = b.outline === "pc104" ? [`PC/104 outline ${PC104.lengthMm} × ${PC104.widthMm} × ${PC104.thicknessMm} mm with the published hole pattern; LibreCube 16 mm pitch (HD1).`] : [];
    add(assembly(b.id, b.name, "ct-ref-3u", b.subsystem, `${b.name}.`, {
      kind: "board",
      geometry: { source: "layout-generated", package: null, dimensionsMm: outline, positionMm: [0, 0, r2(b.z - PC104.thicknessMm / 2)], rotationDeg: 0, side: null, asset: `${SRC_GEO}/Board.tsx#${b.id}` },
      referenceSources: b.outline === "pc104" ? [{ key: "PC104", use: "Board outline, thickness and hole pattern (dimensions cited)" }, { key: "LIBRECUBE-BOARD", use: "Two 52-pin stack headers, 16 mm pitch, component height envelope (CC BY 4.0, cited)" }] : [],
      limitations: [...(COMPONENTS.find((c) => c.id === b.id) ? [r1(b.id).representation] : []), ...extraLim, "Copper artwork drawn from the CT-REF-3U layout table: representative routing, not a manufacturing layout. Generic parts; no manufacturer part numbers."],
      ...(b.id === "adcs" ? { name: "ADCS board", role: "Wheel and torquer drivers, magnetometer, IMU and Sun-sensor ADC on the stack bus.", principles: ["Closed-loop attitude control electronics"] } : {}),
    }));
  }
  add(assembly("adcs-reaction-wheels", "Reaction wheels", "ct-ref-3u", "sys:adcs", "", {
    geometry: { source: "parametric", package: null, dimensionsMm: [70, 70, 27], positionMm: [0, 0, -123.5], rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
    limitations: ["Three representative wheels (Ø25 × 15 mm housings) on an aluminium bracket below the ADCS board. Dynamics planned in H3."],
  }));
  add(assembly("adcs-magnetorquers", "Magnetorquers", "ct-ref-3u", "sys:adcs", "", {
    geometry: { source: "parametric", package: null, dimensionsMm: [76, 76, 8], positionMm: [0, 0, -130], rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
    limitations: ["Two ferrite-core rods (X, Y) and one air coil (Z), representative sizes."],
  }));
  // antenna-uhf is the deployer board above (BOARDS); its elements are added as L3 parts below.
  add(assembly("harness", "Wiring harness", "ct-ref-3u", "sys:interconnect", "", {
    limitations: ["Routes generated from the interface table (one tube per harness interface, IF-*); paths follow the ±Y cable channels between the boards and the side frames."],
  }));
  add(assembly("stack-bus", "Stack bus", "ct-ref-3u", "sys:interconnect", "Board-to-board power and data bus through the two 52-pin stack headers on every bus board, with long-pin extenders across the battery's double slot.", {
    principles: ["Shared power rails and data buses through stacked connectors"],
    limitations: ["CT-REF-3U pin map (architecture §5.6); LibreCube pin positions reused only where the function matches."],
    referenceSources: [{ key: "LIBRECUBE-BOARD", use: "Two 52-pin headers, 16 mm pitch" }],
  }));
  // Functional groups that keep their R1 IDs (members are L3 parts in physical assemblies).
  add(assembly("bms", "Battery management electronics", "battery", "sys:power", ""));
  add(assembly("thermal-heater-battery", "Battery heater", "battery", "sys:thermal", ""));
  add(assembly("thermal-sensors", "Temperature sensors", "ct-ref-3u", "sys:thermal", "", { kind: "functional-group" }));
  add(assembly("adcs-sun-sensors", "Sun sensors", "ct-ref-3u", "sys:adcs", "", { kind: "functional-group" }));

  // L3: structure --------------------------------------------------------------------------
  const AL = 2.70e-3, SS = 7.9e-3, FR4 = 1.85e-3, CU = 8.96e-3, FERR = 4.8e-3; // g/mm³
  const st = (id: string, name: string, kind: string, cls: string, role: string, dims: [number, number, number], pos: [number, number, number], massG: number, basis: "computed" | "estimate" | "published", note: string, extra: Partial<HardwareRecord> = {}) =>
    add(base({
      id, name, level: 3, kind, parent: "structure", subsystem: "sys:structure", group: "structure", role, ...fromTemplate(cls, 2),
      geometry: { source: "parametric", package: null, dimensionsMm: dims, positionMm: pos, rotationDeg: 0, side: null, asset: `${SRC_GEO}/Structure.tsx` },
      mass: { valueG: r2(massG), basis, note }, sourceFiles: [SRC_REG, SRC_LAYOUT, `${SRC_GEO}/Structure.tsx`],
      referenceSources: [{ key: "CDS14.1", use: "Structure requirements" }], ...extra,
    }));
  const legArea = 2 * STRUCTURE.railLeg * STRUCTURE.railWall - STRUCTURE.railWall ** 2;
  const railMass = (legArea * (STRUCTURE.railLength - 2 * STRUCTURE.railFootLength) + 2 * STRUCTURE.railLeg ** 2 * STRUCTURE.railFootLength) * AL;
  const railXY: [number, number][] = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  railXY.forEach(([sx, sy], i) => st(`structure/rail-${i + 1}`, `Rail ${i + 1} (${sx > 0 ? "+" : "−"}X${sy > 0 ? "+" : "−"}Y)`, "rail", "structural",
    "Hard-anodised L-section rail, 8.5 mm faces, 1 mm edge radius, solid 8.5 × 8.5 mm end feet (rail-end contact).",
    [8.5, 8.5, 340.5], [sx * (H - 4.25), sy * (H - 4.25), 0], railMass, "computed", `L-section ${legArea.toFixed(1)} mm² × length + feet, aluminium 2.70 g/cm³`,
    { operatingRanges: { width: { value: "8.5 mm (CDS ≥ 8.5 mm)", provenance: "cited", ref: "CDS14.1 2.2.5" }, edgeRadius: { value: "1.0 mm (CDS ≥ 1 mm)", provenance: "cited", ref: "CDS14.1" } } }));
  const sfArea = 83 * 330.5 - 3 * 63 * 90;
  for (const [s, k] of [[1, "py"], [-1, "my"]] as const) st(`structure/side-frame-${k}`, `Side frame ${s > 0 ? "+" : "−"}Y`, "side-frame", "structural", "Machined side frame with three lightening windows, joins the rails.", [83, 1.5, 330.5], [0, s * (H - 0.75), 0], sfArea * 1.5 * AL, "computed", "Plate minus windows × 1.5 mm, aluminium");
  let rib = 0;
  for (const z of STRUCTURE.ribZ) for (const s of [1, -1]) { rib += 1; st(`structure/rib-${rib}`, `Rib ${rib} (${s > 0 ? "+" : "−"}X, z ${z > 0 ? "+" : "−"}${Math.abs(z)} mm)`, "rib", "structural", "U-boundary rib on the ±X face; panel fastening and stiffness.", [1.5, 83, 8], [s * (H - 0.75), 0, z], 1.5 * 83 * 8 * AL, "computed", "Bar volume × aluminium density"); }
  const epZ = STRUCTURE.endPlateInnerZ + STRUCTURE.endPlateThickness / 2;
  const rodHoles = 4 * Math.PI * 1.7 * 1.7;
  st("structure/end-plate-mz", "End plate −Z", "end-plate", "structural", "Machined −Z end plate (95 × 83 mm, carries the four stack rods) with the payload sensor aperture (Ø18 mm) and four lightening pockets.", [95, 83, 3], [0, 0, -epZ], (95 * 83 - Math.PI * 81 - 4 * 18 * 18 - rodHoles) * 3 * AL, "computed", "Plate minus aperture, pockets and rod holes");
  st("structure/end-plate-pz", "End plate +Z", "end-plate", "structural", "+Z frame (95 × 83 mm) carrying the stack rods and the antenna deployer board (63 × 63 mm window); set 2 mm below the −Z plate's mirror position so the deployer board sits inside the rail ends.", [95, 83, 3], [0, 0, epZ - 2], (95 * 83 - 63 * 63 - rodHoles) * 3 * AL, "computed", "Frame volume × aluminium density");
  const rodLen = 2 * STRUCTURE.endPlateInnerZ;
  PC104_HOLES.forEach(([x, y], i) => {
    st(`structure/stack-rod-${i + 1}`, `Stack rod ${i + 1}`, "stack-rod", "fastener", "Stainless threaded rod through the PC/104 mounting hole; carries every board.", [3, 3, rodLen], [x, y, 0], Math.PI * 1.5 ** 2 * rodLen * SS, "computed", "Ø3 mm × length, stainless 7.9 g/cm³");
    st(`structure/spacer-${i + 1}`, `Spacer column ${i + 1}`, "spacer", "fastener", "Aluminium spacers between boards on this rod (16 mm stack pitch).", [5, 5, 160], [x, y, -85], Math.PI * (2.5 ** 2 - 1.6 ** 2) * 150 * AL, "computed", "Tube Ø5/Ø3.2 mm, total length ≈150 mm");
    st(`structure/nut-${i + 1}`, `Stack nut ${i + 1}`, "nut", "fastener", "Locking nut at the top of the stack.", [5.5, 5.5, 2.4], [x, y, -21.6 + 1.2], 0.4, "estimate", "M3 nut, typical");
  });
  st("structure/fasteners", "Panel and frame fasteners (40)", "fastener-set", "fastener", "M2.5 socket-head screws: 8 per panel (outside the cell area), 4 per end (instanced in 3D).", [4.5, 4.5, 2.5], [0, 0, 0], 40 * 0.3, "estimate", "≈0.3 g per M2.5 × 5 screw");
  st("structure/deploy-switch-1", "Deployment switch 1 (INH-1)", "deploy-switch", "switch", "Plunger switch in the −Z foot of rail 1; open while depressed in the dispenser (CDS 2.3.2). Placement: design choice.", [3, 3, 6], [H - 4.25, H - 4.25, -170.25], 1.2, "estimate", "Representative miniature plunger switch");
  st("structure/deploy-switch-2", "Deployment switch 2 (INH-2)", "deploy-switch", "switch", "Plunger switch in the −Z foot of rail 3; second independent inhibit.", [3, 3, 6], [-(H - 4.25), -(H - 4.25), -170.25], 1.2, "estimate", "Representative miniature plunger switch");
  st("structure/sep-spring-1", "Separation spring 1", "sep-spring", "spring", "Spring plunger in the −Z foot of rail 2 (CDS 2.2.14: < 6.7 N guideline, > 2.5 mm stroke).", [4, 4, 8], [-(H - 4.25), H - 4.25, -170.25], 1.0, "estimate", "Representative spring plunger");
  st("structure/sep-spring-2", "Separation spring 2", "sep-spring", "spring", "Spring plunger in the −Z foot of rail 4.", [4, 4, 8], [H - 4.25, -(H - 4.25), -170.25], 1.0, "estimate", "Representative spring plunger");
  st("structure/rbf", "Remove-before-flight pin and switch (INH-3)", "rbf", "switch", "RBF pin through the −Y panel access port; cuts all power when inserted (CDS 2.3.4–2.3.5). The pin is removed before flight; the 3D model shows it only in the ground configuration.", [6, 6.5, 6], [RBF.x, -PANEL_PARTS.outerMm, RBF.z], 2.5, "estimate", "Switch and pin");

  // L3: solar panels ------------------------------------------------------------------------
  const P = STRUCTURE.panel;
  const cellArea = P.cellLength * P.cellWidth - P.cellChamferMm ** 2; // two chamfers of c²/2
  for (const f of FACE_KEYS) {
    const a = FACE_AXES[f];
    const at = (u: number, z: number, out: number): [number, number, number] => [r2(a.n[0] * out + a.w[0] * u), r2(a.n[1] * out + a.w[1] * u), z];
    const pid = `solar-${f}`;
    add(base({
      id: `${pid}/substrate`, name: `Panel ${a.label} substrate`, level: 3, kind: "panel-pcb", parent: pid, subsystem: "sys:power", group: pid,
      role: "FR-4 panel PCB carrying the string traces, connector and sensors (assumption).", ...fromTemplate("board", 3),
      geometry: { source: "layout-generated", package: null, dimensionsMm: faceBox(f, P.width, P.length, P.thickness), positionMm: at(0, 0, PANEL_PARTS.outerMm - P.thickness / 2), rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
      mass: { valueG: r2(P.width * P.length * P.thickness * FR4), basis: "computed", note: "FR-4 1.85 g/cm³" },
    }));
    PANEL_PARTS.cellZ.forEach((z, i) => {
      const id = `${pid}/cell-${i + 1}`;
      add(base({
        id, name: `Cell ${i + 1}, panel ${a.label}`, level: 3, kind: "solar-cell", parent: pid, subsystem: "sys:power", group: pid,
        role: `Triple-junction cell assembly ${i + 1} of the 6S1P string (40 × 80 mm class, ${cellArea.toFixed(0)} mm²).`, ...fromTemplate("solar-cell", 2),
        geometry: { source: "parametric", package: null, dimensionsMm: faceBox(f, P.cellLength, P.cellWidth, 0.5), positionMm: at(0, z, PANEL_PARTS.outerMm + 0.25), rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
        mass: { valueG: 3.6, basis: "published", note: "Cell assembly mass [AZUR-3G30-4x8]" },
        referenceSources: [{ key: "AZUR-3G30-4x8", use: "Area 30.18 cm², Voc 2700 mV, Isc 520 mA, Vmp 2411 mV, Imp 504 mA (28 °C, AM0 1367 W/m²), assembly mass 3.6 g; cited, not redistributed" }],
        models: ["solar.body-mounted.l1"], parameters: ["solar.cellEfficiency", "solar.cellAreaPerLongFace", "solar.solarConstant"],
        telemetry: [{ id: `solar.${f}.power`, origin: "ENGINE" }, { id: `solar.${f}.incidence`, origin: "ENGINE" }],
        operatingRanges: { temperature: { value: "−100 to +100 °C (typical qualification range of the class)", provenance: "assumption" }, Vmp: { value: "2.411 V at 28 °C BOL", provenance: "cited", ref: "AZUR-3G30-4x8" }, Imp: { value: "504 mA at 28 °C BOL", provenance: "cited", ref: "AZUR-3G30-4x8" } },
        sourceFiles: [SRC_REG, SRC_LAYOUT, `${SRC_GEO}/Assemblies.tsx`, "packages/core/src/solar.ts"],
      }));
      for (const [feat, name, conceptual, cls] of [["coverglass", "Coverglass (100 µm, AR coated)", false, "solar-cell"], ["interconnect", "Welded interconnects (3)", false, "solar-cell"], ["bypass-diode", "Bypass diode (corner-mounted)", false, "diode-bypass"], ["junction-stack", "Junction stack InGaP/GaAs/Ge", true, "solar-cell"]] as const) {
        add(base({
          id: `${id}#${feat}`, name, level: 4, kind: `cell-${feat}`, parent: id, subsystem: "sys:power", group: pid, conceptual,
          role: feat === "junction-stack" ? "Three junctions in series on a germanium substrate; published materials, layer thicknesses conceptual." : `Part of the published cell-assembly build-up: ${name.toLowerCase()}.`,
          ...fromTemplate(cls, 2), fidelity: { visual: "V2", behavioral: cls === "diode-bypass" ? "B0" : "B1", targetVisual: "V2", targetBehavioral: cls === "diode-bypass" ? "B3" : "B1", phase: "H2" },
          referenceSources: [{ key: "AZUR-3G30-4x8", use: "Cell assembly build-up (cited)" }],
          geometry: { source: conceptual ? "conceptual" : "parametric", package: null, dimensionsMm: null, positionMm: null, rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
        }));
      }
    });
    const pj = (ref: string, cls: string, name: string, role: string, u: number, z: number, out: number, dims: [number, number, number], massG: number, group: string, subsystem: string, extra: Partial<HardwareRecord> = {}) =>
      add(base({
        id: `${pid}:${ref}`, name, level: 3, kind: cls, parent: pid, subsystem, group, role, ...fromTemplate(cls, 3),
        geometry: { source: "parametric", package: null, dimensionsMm: faceBox(f, dims[0], dims[1], dims[2]), positionMm: at(u, z, out), rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
        mass: { valueG: massG, basis: "estimate" }, ...extra,
      }));
    pj("J1", "connector", `Panel ${a.label} connector J1`, "Back-side connector: string +, string −, thermistor, photodiode.", PANEL_PARTS.J1.u, PANEL_PARTS.J1.z, PANEL_PARTS.outerMm - P.thickness - 2.1, [6.75, 4.25, 4.25], 0.1, pid, "sys:power",
      { nets: [`SA_${f.toUpperCase()}_P`, "GND", `RT_${f.toUpperCase()}`, `SUN_${f.toUpperCase()}`] });
    pj("RT1", "thermistor", `Panel ${a.label} thermistor RT1`, "Panel temperature sensor near the +Z end.", PANEL_PARTS.RT1.u, PANEL_PARTS.RT1.z, PANEL_PARTS.outerMm + 0.4, [1.6, 0.8, 0.8], 0.004, "thermal-sensors", "sys:thermal",
      { nets: [`RT_${f.toUpperCase()}`], telemetry: [{ id: "thermal.node_temperature", origin: "ENGINE" }], limitations: ["L1 provides one node temperature for the whole spacecraft; per-panel temperatures arrive with the multi-node model (H4)."] });
    pj("PD1", "photodiode", `Sun-sensor photodiode ${a.label}`, "Coarse Sun sensor: photocurrent ∝ cos θ of this face.", PANEL_PARTS.PD1.u, PANEL_PARTS.PD1.z, PANEL_PARTS.outerMm + 0.6, [5, 4, 1.2], 0.1, "adcs-sun-sensors", "sys:adcs",
      { nets: [`SUN_${f.toUpperCase()}`], telemetry: [{ id: `solar.${f}.incidence`, origin: "ENGINE" }] });
  }

  // L3: board parts -------------------------------------------------------------------------
  for (const b of BOARDS) {
    for (const p of b.parts) {
      const pkg = PACKAGES[p.pkg]!;
      const fp = partFootprint(p);
      const t = fromTemplate(p.cls, 3);
      const group = p.group ?? b.id;
      add(base({
        id: `${b.id}:${p.ref}`, name: `${p.ref} · ${pkg.label}`, level: 3, kind: p.cls, parent: p.group ?? b.id, subsystem: p.group === "bms" ? "sys:power" : b.subsystem, group,
        role: p.role, value: p.value ?? null, ...t,
        geometry: { source: "layout-generated", package: p.pkg, dimensionsMm: [r2(fp[0]), r2(fp[1]), pkg.body[2]], positionMm: partBodyPosition(b, p), rotationDeg: p.rot ?? 0, side: p.side ?? "top", asset: `${SRC_GEO}/Board.tsx#${b.id}` },
        mass: { valueG: pkg.massG, basis: "estimate", note: `Typical for the ${pkg.label} package` },
        nets: p.nets, sourceFiles: [SRC_REG, SRC_LAYOUT, `${SRC_GEO}/Board.tsx`],
        limitations: ["Generic part named by function and package; no manufacturer part number.", ...(p.shielded ? ["Under the RF shield can SH1."] : [])],
      }));
    }
  }

  // L3: battery cells, holders, heater, thermistors ----------------------------------------
  const bc = BATTERY_CELLS;
  bc.ys.forEach((y, i) => {
    const id = `battery:B${i + 1}`;
    add(base({
      id, name: `B${i + 1} · 18650 Li-ion cell`, level: 3, kind: "li-ion-cell", parent: "battery", subsystem: "sys:power", group: "battery",
      role: `Cell ${i + 1} of the 2S1P pack: 18 × 65 mm format, 2.8 Ah rated, 3.6 V nominal (assumption, no part number).`, value: "2.8 Ah, 3.6 V", ...fromTemplate("li-ion-cell", 2),
      geometry: { source: "parametric", package: "18650", dimensionsMm: [bc.length, bc.diameter, bc.diameter], positionMm: [0, y, bc.axisZ], rotationDeg: 0, side: "top", asset: `${SRC_GEO}/Assemblies.tsx` },
      mass: { valueG: 46, basis: "estimate", note: "≈10.1 Wh at ≈220 Wh/kg (SOA-POWER range 150–270 Wh/kg)" },
      models: ["battery.energy.l1", "battery.thevenin.l2"], parameters: ["battery.nominalEnergy", "battery.nominalVoltage", "battery.socMin", "battery.socMax"],
      telemetry: [{ id: "battery.soc", origin: "ENGINE" }, { id: "battery.energy", origin: "ENGINE" }],
      referenceSources: [{ key: "SOA-POWER", use: "18650 format and specific-energy range" }], nets: i === 0 ? ["CELL1", "CELL1_N"] : ["CELL2", "CELL2_N"],
      sourceFiles: [SRC_REG, SRC_LAYOUT, `${SRC_GEO}/Assemblies.tsx`, "packages/core/src/battery.ts"],
    }));
    for (const [feat, name] of [["jelly-roll", "Jelly roll (cathode, separator, anode, current collectors)"], ["can", "Nickel-plated steel can"], ["cap", "Positive cap with safety vent"]] as const) {
      add(base({
        id: `${id}#${feat}`, name, level: 4, kind: `cell-${feat}`, parent: id, subsystem: "sys:power", group: "battery", conceptual: feat === "jelly-roll",
        role: feat === "jelly-roll" ? "Generic cylindrical Li-ion construction; quantitative electrochemistry only through the optional PyBaMM lab (H2)." : `Generic 18650 construction: ${name.toLowerCase()}.`,
        ...fromTemplate("li-ion-cell", 2), fidelity: { visual: "V2", behavioral: "B1", targetVisual: "V2", targetBehavioral: feat === "jelly-roll" ? "B3" : "B1", phase: "H2" },
        geometry: { source: "conceptual", package: null, dimensionsMm: null, positionMm: null, rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
      }));
    }
  });
  bc.holderX.forEach((x, i) => add(base({
    id: `battery/holder-${i + 1}`, name: `Cell cradle ${i + 1}`, level: 3, kind: "holder", parent: "battery", subsystem: "sys:power", group: "battery",
    role: "Black polyamide cradle holding both cells (representative).", ...fromTemplate("structural", 2),
    geometry: { source: "parametric", package: null, dimensionsMm: [8, 44, 14], positionMm: [x, 0, -56 + 7], rotationDeg: 0, side: "top", asset: `${SRC_GEO}/Assemblies.tsx` },
    mass: { valueG: 3, basis: "estimate" },
  })));
  for (const [k, name, x] of [[1, "Series link B1+ → B2− (nickel strip)", 33.6], [2, "Pack negative strip (B1−)", -33.6], [3, "Pack positive strip (B2+)", -33.6]] as const) add(base({
    id: `battery/strip-${k}`, name, level: 3, kind: "strip", parent: "battery", subsystem: "sys:power", group: "battery",
    // Nets (B0.1 correction C-01): strip 1 joins B1+ (CELL1) and B2− (CELL2_N), as its name documents; the board
    // ends of strips 2 and 3 (BMS_SNS, CELL2_P) are inferred from the reference design (battery circuit v1).
    role: k === 1 ? "Spot-welded nickel strip 0.15 × 8 mm." : "Spot-welded nickel strip 0.15 × 8 mm. Its board-end connection is inferred from the reference design (battery circuit v1).",
    ...fromTemplate("cable", 2),
    nets: k === 1 ? ["CELL1", "CELL2_N"] : k === 2 ? ["CELL1_N", "BMS_SNS"] : ["CELL2", "CELL2_P"],
    geometry: { source: "parametric", package: null, dimensionsMm: [0.15, k === 1 ? 30 : 12, 8], positionMm: [x, k === 1 ? 0 : k === 2 ? 11 : -11, bc.axisZ], rotationDeg: 0, side: "top", asset: `${SRC_GEO}/Assemblies.tsx` },
    mass: { valueG: 0.4, basis: "estimate" },
  }));
  add(base({
    id: "battery:HTR1", name: "HTR1 · polyimide film heater", level: 3, kind: "heater", parent: "thermal-heater-battery", subsystem: "sys:thermal", group: "thermal-heater-battery",
    role: "Polyimide film heater bonded over both cells, on LSW5 (VBAT).", ...fromTemplate("heater", 2), value: "1.0 W at 7.2 V (thermal.heaterPower)",
    geometry: { source: "parametric", package: null, dimensionsMm: [50, 44, 0.2], positionMm: [0, 0, bc.axisZ + bc.diameter / 2], rotationDeg: 0, side: "top", asset: `${SRC_GEO}/Assemblies.tsx` },
    mass: { valueG: 1.5, basis: "estimate" }, models: ["thermal.one-node.l1", "eps.balance-modes.l1"], parameters: ["thermal.heaterEnabled", "thermal.heaterPower", "thermal.heaterOnBelow", "thermal.heaterOffAbove"],
    telemetry: [{ id: "thermal.node_temperature", origin: "ENGINE" }], nets: ["LSW5", "GND"],
    limitations: [r1("thermal-heater-battery").representation],
  }));
  bc.ys.forEach((y, i) => add(base({
    id: `battery:RT${i + 1}`, name: `RT${i + 1} · cell thermistor`, level: 3, kind: "thermistor", parent: "battery", subsystem: "sys:thermal", group: "thermal-sensors",
    role: `NTC thermistor bonded to cell B${i + 1}.`, ...fromTemplate("thermistor", 2),
    geometry: { source: "parametric", package: "NTC0603", dimensionsMm: [1.6, 0.8, 0.8], positionMm: [i === 0 ? 12 : -12, y, bc.axisZ + bc.diameter / 2 + 0.6], rotationDeg: 0, side: "top", asset: `${SRC_GEO}/Assemblies.tsx` },
    mass: { valueG: 0.004, basis: "estimate" }, telemetry: [{ id: "thermal.node_temperature", origin: "ENGINE" }], nets: [`RT${i + 1}`],
  })));

  // L3: stack bus extenders ----------------------------------------------------------------
  [-39.0, -32.4].forEach((y, i) => add(base({
    id: `stack-bus/extender-${i + 1}`, name: `Stack extender ${i + 1} (H${i + 1})`, level: 3, kind: "header", parent: "stack-bus", subsystem: "sys:interconnect", group: "stack-bus",
    role: "Long-pin 2 × 26 extender carrying the bus across the battery's double slot (32 mm) to the UHF board.", ...fromTemplate("header", 2),
    geometry: { source: "parametric", package: "HDR2x26", dimensionsMm: [66.04, 5.08, 23.5], positionMm: [0, y, -56 + 8.5 + 11.75], rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
    mass: { valueG: 7, basis: "estimate" }, nets: i === 0 ? ["VBAT", "5V", "3V3", "LSW1", "LSW4", "GND"] : ["I2C_HK", "UART_RADIO", "NRST", "GND"],
  })));

  // L3: ADCS actuators ------------------------------------------------------------------------
  const m = ADCS_MODULE;
  add(base({
    id: "adcs-reaction-wheels/bracket", name: "Wheel bracket", level: 3, kind: "bracket", parent: "adcs-reaction-wheels", subsystem: "sys:adcs", group: "adcs-reaction-wheels",
    role: "Aluminium plate on the stack rods carrying the three wheels and the torquers.", ...fromTemplate("structural", 2),
    geometry: { source: "parametric", package: null, dimensionsMm: [PC104.lengthMm, PC104.widthMm, m.bracketThickness], positionMm: [0, 0, m.bracketTopZ - m.bracketThickness / 2], rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
    mass: { valueG: r2((PC104.lengthMm * PC104.widthMm * 0.55) * m.bracketThickness * AL), basis: "computed", note: "PC/104 outline, 45 % lightened, aluminium" },
  }));
  for (const w of m.wheels) {
    const id = `adcs-reaction-wheels/${w.id}`;
    const ax = w.axis[0] ? "X" : w.axis[1] ? "Y" : "Z";
    add(base({
      id, name: `Reaction wheel ${ax}`, level: 3, kind: "reaction-wheel", parent: "adcs-reaction-wheels", subsystem: "sys:adcs", group: "adcs-reaction-wheels",
      role: `Momentum wheel on the body ${ax} axis (representative Ø25 × 15 mm housing).`, ...fromTemplate("reaction-wheel", 2),
      geometry: { source: "parametric", package: null, dimensionsMm: w.axis[0] ? [m.wheelHeight, m.wheelDiameter, m.wheelDiameter] : w.axis[1] ? [m.wheelDiameter, m.wheelHeight, m.wheelDiameter] : [m.wheelDiameter, m.wheelDiameter, m.wheelHeight], positionMm: [...w.c] as [number, number, number], rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
      mass: { valueG: 40, basis: "estimate", note: "Representative small CubeSat wheel" }, models: ["attitude.kinematic.l1"], parameters: ["loads.adcsPointing"],
      nets: [`RW${ax}`, "5V", "GND"],
    }));
    for (const [feat, name] of [["housing", "Housing (anodised aluminium)"], ["flywheel", "Flywheel (stainless steel rim)"], ["motor", "Brushless outer-rotor motor with Hall sensors"], ["bearings", "Ball bearings and shaft"]] as const) add(base({
      id: `${id}#${feat}`, name, level: 4, kind: `wheel-${feat}`, parent: id, subsystem: "sys:adcs", group: "adcs-reaction-wheels", conceptual: feat !== "housing",
      role: `Representative wheel construction: ${name.toLowerCase()}.`, ...fromTemplate("reaction-wheel", 2),
      fidelity: { visual: "V2", behavioral: feat === "flywheel" || feat === "motor" ? "B0" : "B0", targetVisual: "V2", targetBehavioral: feat === "flywheel" || feat === "motor" ? "B3" : "B1", phase: "H3" },
      geometry: { source: feat === "housing" ? "parametric" : "conceptual", package: null, dimensionsMm: null, positionMm: null, rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
    }));
  }
  for (const rd of m.rods) {
    const ax = rd.axis[0] ? "X" : "Y";
    const core = Math.PI * (m.coreDiameter / 2) ** 2 * m.rodLength * FERR;
    const wind = Math.PI * ((m.rodDiameter / 2) ** 2 - (m.coreDiameter / 2) ** 2) * (m.rodLength - 4) * 0.7 * CU;
    add(base({
      id: `adcs-magnetorquers/${rd.id}`, name: `Magnetorquer rod ${ax}`, level: 3, kind: "torquer-rod", parent: "adcs-magnetorquers", subsystem: "sys:adcs", group: "adcs-magnetorquers",
      role: `Ferrite-core torque rod on the body ${ax} axis (Ø8 × 60 mm, representative).`, ...fromTemplate("torquer-rod", 2),
      geometry: { source: "parametric", package: null, dimensionsMm: rd.axis[0] ? [60, 8, 8] : [8, 60, 8], positionMm: [...rd.c] as [number, number, number], rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
      mass: { valueG: r2(core + wind), basis: "computed", note: "Ferrite core 4.8 g/cm³ + copper winding (70 % fill)" }, nets: [`MTQ${ax}`, "GND"],
    }));
  }
  const coilLen = 2 * (2 * m.coil.halfX + 2 * m.coil.halfY);
  add(base({
    id: "adcs-magnetorquers/mtq-z", name: "Magnetorquer air coil Z", level: 3, kind: "air-coil", parent: "adcs-magnetorquers", subsystem: "sys:adcs", group: "adcs-magnetorquers",
    role: "Rectangular air-core coil around the wheel bracket, dipole along body Z (representative).", ...fromTemplate("air-coil", 2),
    geometry: { source: "parametric", package: null, dimensionsMm: [2 * m.coil.halfX, 2 * m.coil.halfY, m.coil.height], positionMm: [0, 0, m.coil.z], rotationDeg: 0, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
    mass: { valueG: r2((coilLen / 2) * m.coil.band * m.coil.height * 0.6 * CU), basis: "computed", note: "Winding cross-section 3 × 3 mm, 60 % copper fill" }, nets: ["MTQZ", "GND"],
  }));

  // L3: antenna elements, payload sensor head ------------------------------------------------
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
    const mid = ANTENNA.edge + ANTENNA.elementLength / 2;
    add(base({
      id: `antenna-uhf/element-${k + 1}`, name: `Antenna element ${k + 1}`, level: 3, kind: "antenna-element", parent: "antenna-uhf", subsystem: "sys:comms", group: "antenna-uhf",
      role: "Deployed steel tape-spring monopole (quarter wave at 437 MHz ≈ 170 mm), fed through the phasing network.", ...fromTemplate("antenna", 2),
      geometry: { source: "parametric", package: null, dimensionsMm: k % 2 ? [ANTENNA.elementWidth, ANTENNA.elementLength, 0.1] : [ANTENNA.elementLength, ANTENNA.elementWidth, 0.1], positionMm: [r2(mid * c - ANTENNA.elementOffset * s), r2(mid * s + ANTENNA.elementOffset * c), 168.6], rotationDeg: k * 90, side: null, asset: `${SRC_GEO}/Assemblies.tsx` },
      mass: { valueG: r2(ANTENNA.elementLength * ANTENNA.elementWidth * 0.1 * SS + 1.5), basis: "computed", note: "Tape 0.1 mm steel + hinge block (estimate 1.5 g)" },
      parameters: [], nets: [`EL${k + 1}`],
    }));
  }
  add(base({
    id: "payload-hm/sensor-head", name: "Sensor head and window", level: 3, kind: "sensor-head", parent: "payload-hm", subsystem: "sys:payload", group: "payload-hm",
    role: "Black-anodised tube with a window in the −Z aperture (R1 representation). Its measurement is not defined in HW-A (to be defined in H4).", ...fromTemplate("sensor", 2),
    geometry: { source: "parametric", package: null, dimensionsMm: [16, 16, 18.2], positionMm: [PAYLOAD_SENSOR.x, PAYLOAD_SENSOR.y, -160.66], rotationDeg: 0, side: "bottom", asset: `${SRC_GEO}/Board.tsx` },
    mass: { valueG: 7, basis: "estimate" },
  }));

  // Harness routes (one record per harness interface) ------------------------------------
  const ifs = buildInterfaces();
  for (const i of ifs.filter((x) => x.route === "harness")) {
    add(base({
      id: `harness/${i.id}`, name: `${i.id} · ${i.name}`, level: 3, kind: i.kind === "RF" ? "coax" : "cable", parent: "harness", subsystem: "sys:interconnect", group: "harness",
      role: `Cable for ${i.id}: ${i.from.component}.${i.from.connector} → ${i.to.component}.${i.to.connector}.`, ...fromTemplate(i.kind === "RF" ? "coax" : "cable", 2),
      geometry: { source: "layout-generated", package: null, dimensionsMm: null, positionMm: null, rotationDeg: 0, side: null, asset: `${SRC_GEO}/Harness.tsx#${i.id}` },
      mass: { valueG: 2, basis: "estimate", note: "≈0.2 m of multi-conductor cable" }, interfaces: [i.id], nets: i.net ? [i.net] : [],
    }));
  }

  // L5 phenomena -------------------------------------------------------------------------
  const PHEN: [string, string, string[], string][] = [
    ["phen:photovoltaic", "Photovoltaic conversion", ["solar-cell"], "Single-diode model with temperature dependence (H2)"],
    ["phen:faraday-induction", "Faraday induction", ["inductor"], "v = L di/dt, ½LI², ripple and saturation"],
    ["phen:capacitive-storage", "Capacitive storage", ["mlcc"], "i = C dv/dt, ESR loss"],
    ["phen:mosfet-switching", "MOSFET switching", ["mosfet"], "Conduction and switching loss"],
    ["phen:li-ion-ecm", "Li-ion equivalent circuit", ["li-ion-cell"], "OCV(SOC, T) − I R0 − V_RC (H2)"],
    ["phen:coulomb-counting", "Coulomb counting", ["li-ion-cell", "bms-ic"], "SOC from integrated current"],
    ["phen:joule-heating", "Joule heating", ["heater", "resistor", "shunt", "burn-resistor", "cable"], "P = I²R"],
    ["phen:angular-momentum", "Angular momentum exchange", ["reaction-wheel"], "h = Iω; body reaction"],
    ["phen:lorentz-torque", "Motor torque (Lorentz force)", ["reaction-wheel", "motor-driver"], "τ = k_t i"],
    ["phen:magnetic-dipole-torque", "Magnetic dipole torque", ["torquer-rod", "air-coil"], "τ = m × B"],
    ["phen:free-space-path-loss", "Free-space path loss", ["rf-transceiver", "antenna"], "Friis transmission (H4)"],
    ["phen:dipole-pattern", "Monopole/turnstile radiation pattern", ["antenna"], "Analytical pattern (H4)"],
    ["phen:photocurrent-cosine", "Photocurrent cosine response", ["photodiode"], "I ∝ cos θ"],
    ["phen:ntc-resistance", "NTC resistance–temperature", ["thermistor"], "Beta model"],
  ];
  for (const [id, name, classes, note] of PHEN) {
    const t = CLASS_TEMPLATES[classes[0]!]!;
    add(base({
      id, name, level: 5, kind: "phenomenon", parent: null, subsystem: null, role: `${name}: ${note}. Linked from every ${classes.join(", ")} part.`,
      principles: t.principles, equations: t.equations, behaviour: t.behaviour,
      fidelity: { visual: "V0", behavioral: B(t.b[0]), targetVisual: "V0", targetBehavioral: B(t.b[1]), phase: t.phase },
    }));
  }
  // Link parts to phenomena (models list holds phenomenon IDs alongside model cards).
  const phenOf = new Map<string, string[]>();
  for (const [id, , classes] of PHEN) for (const c of classes) phenOf.set(c, [...(phenOf.get(c) ?? []), id]);
  for (const r of recs) if (r.level >= 3) for (const ph of phenOf.get(r.kind) ?? []) if (!r.models.includes(ph)) r.models = [...r.models, ph];

  // Interfaces on records.
  for (const i of ifs) for (const e of [i.from, i.to]) {
    const r = recs.find((x) => x.id === e.component);
    if (r && !r.interfaces.includes(i.id)) r.interfaces = [...r.interfaces, i.id];
  }

  // Mass roll-up for assemblies and the spacecraft.
  const children = new Map<string, HardwareRecord[]>();
  for (const r of recs) if (r.parent) children.set(r.parent, [...(children.get(r.parent) ?? []), r]);
  const own = new Map<string, number>(BOARDS.map((b) => [b.id, boardLaminateG(b)]));
  const rollup = (id: string): number => {
    const r = recs.find((x) => x.id === id)!;
    const kids = (children.get(id) ?? []).filter((k) => k.level <= 3);
    const sum = kids.reduce((s, k) => s + (k.level === 3 ? k.mass?.valueG ?? 0 : rollup(k.id)), 0) + (own.get(id) ?? 0);
    if (r.level <= 2 && r.kind !== "subsystem") r.mass = { valueG: r2(sum), basis: "rollup", ...(own.has(id) ? { note: `Includes the bare board, ${own.get(id)!.toFixed(1)} g (FR-4 + 8 % copper, computed)` } : {}) };
    return sum;
  };
  rollup("ct-ref-3u");

  return {
    schemaVersion: "1.0.0", spacecraft: "ct-ref-3u", hardwareRevision: "HW-A",
    status: "Educational reference design. Not flight hardware, not manufacturing-ready. Generic parts; no manufacturer part numbers.",
    license: LICENSE_HW, records: recs, interfaces: ifs,
  };
}

/** Bare board mass: FR-4 laminate plus 8 % for copper and finish (estimate). */
export function boardLaminateG(b: BoardDef) {
  const area = b.outline === "pc104" ? PC104.lengthMm * PC104.widthMm - 4 * Math.PI * (PC104.holeDiameterMm / 2) ** 2 : 83 * 83;
  return area * PC104.thicknessMm * 1.85e-3 * 1.08;
}

function buildInterfaces(): InterfaceRecord[] {
  const L: InterfaceRecord[] = [];
  const I = (id: string, kind: InterfaceRecord["kind"], name: string, from: [string, string, string], to: [string, string, string], route: InterfaceRecord["route"], o: Partial<InterfaceRecord> = {}) =>
    L.push({ id, kind, name, from: { component: from[0], connector: from[1], pin: from[2] }, to: { component: to[0], connector: to[1], pin: to[2] }, net: null, protocol: null, nominal: null, route, stateSource: "none: geometry only", inhibit: null, ...o });
  FACE_KEYS.forEach((f, k) => {
    const F = f.toUpperCase(), n = k + 1;
    I(`IF-PWR-00${n}`, "PWR", `Panel ${FACE_AXES[f].label} string power`, [`solar-${f}:J1`, "J1", "1"], [`eps:J${n}01`, `J${n}01`, "1"], "harness", { net: `SA_${F}_P`, nominal: "≈14.5 V, ≈0.5 A at 28 °C BOL (6 × Vmp, Imp)", stateSource: `engine: s.pvPerFaceW[${k}] (solar.body-mounted.l1)` });
    I(`IF-SIG-00${n}`, "SIG", `Panel ${FACE_AXES[f].label} thermistor`, [`solar-${f}:RT1`, "RT1", "1"], [`eps:J${n}01`, `J${n}01`, "3"], "harness", { net: `RT_${F}`, protocol: "analog" });
    I(`IF-SIG-00${n + 4}`, "SIG", `Sun sensor ${FACE_AXES[f].label}`, [`solar-${f}:PD1`, "PD1", "1"], [`eps:J${n}01`, `J${n}01`, "4"], "harness", { net: `SUN_${F}`, protocol: "analog (continues on the stack bus to ADCS U9)" });
  });
  I("IF-PWR-005", "PWR", "VBAT battery bus", ["battery:J901", "J901", "VBAT"], ["eps:J901", "J901", "VBAT"], "stack-bus", { net: "VBAT", nominal: "6.0–8.4 V", stateSource: "engine: chargeW / dischargeW (battery.energy.l1)" });
  const lsw: [string, string, string, string][] = [["LSW1", "obc:J901", "3.3 V to the OBC", "0.12 A"], ["LSW2", "adcs:J901", "5 V to the ADCS", "0.16 / 0.10 A"], ["LSW3", "payload-hm:J1", "5 V to the payload", "0.30 A"], ["LSW4", "radio-uhf:J901", "VBAT to the UHF transceiver", "0.04 / 0.56 A"], ["LSW5", "battery:HTR1", "VBAT to the battery heater", "0.14 A"], ["LSW6", "eps:J901", "3.3 V sensor bias", "—"]];
  lsw.forEach(([ch, to, name, cur], k) => I(`IF-PWR-0${String(6 + k).padStart(2, "0")}`, "PWR", `${ch}: ${name}`, [`eps:U60${k + 1}`, `U60${k + 1}`, "OUT"], [to, to.split(":")[1] ?? "", ch], ch === "LSW3" ? "harness" : "stack-bus", { net: ch, nominal: cur, stateSource: "engine: servedW split by mode (eps.balance-modes.l1)", ...(ch === "LSW4" ? { inhibit: "INH-4 (RF transmit path switched by the OBC)" } : {}) }));
  I("IF-DATA-001", "DATA", "I²C housekeeping", ["obc:U1", "U1", "I2C1"], ["eps:U801", "U801", "I2C"], "stack-bus", { net: "I2C_HK", protocol: "I²C" });
  I("IF-DATA-002", "DATA", "ADCS bus", ["obc:U1", "U1", "SPI2"], ["adcs:U8", "U8", "SPI"], "stack-bus", { net: "ADCS_BUS", protocol: "SPI (H3 decision: I²C or SPI)" });
  I("IF-DATA-003", "DATA", "Radio UART", ["obc:U1", "U1", "UART1"], ["radio-uhf:U1", "U1", "UART"], "stack-bus", { net: "UART_RADIO", protocol: "UART" });
  I("IF-DATA-004", "DATA", "Payload SPI", ["obc:J2", "J2", "1-4"], ["payload-hm:J1", "J1", "1-4"], "harness", { net: "SPI_PAY", protocol: "SPI" });
  I("IF-SIG-009", "SIG", "Bus sense harness to the payload", ["eps:J904", "J904", "1-4"], ["payload-hm:J2", "J2", "1-4"], "harness", { net: "RMON_1", protocol: "analog" });
  (["X", "Y", "Z"] as const).forEach((ax, k) => I(`IF-SIG-0${10 + k}`, "SIG", `Reaction wheel ${ax} cable`, [`adcs:J${k + 1}`, `J${k + 1}`, "1-6"], [`adcs-reaction-wheels/rw-${ax.toLowerCase()}`, "P1", "1-6"], "harness", { net: `RW${ax}`, protocol: "3-phase drive + Hall" }));
  I("IF-SIG-013", "SIG", "Magnetorquer cable", ["adcs:J4", "J4", "1-6"], ["adcs-magnetorquers/mtq-x", "P1", "1-2"], "harness", { net: "MTQX", protocol: "PWM H-bridge" });
  I("IF-SIG-014", "SIG", "Deployment switch 1 (INH-1)", ["structure/deploy-switch-1", "S1", "C"], ["eps:J903", "J903", "1"], "harness", { net: "DEPLOY_1", inhibit: "INH-1" });
  I("IF-SIG-015", "SIG", "Deployment switch 2 (INH-2)", ["structure/deploy-switch-2", "S2", "C"], ["eps:J903", "J903", "2"], "harness", { net: "DEPLOY_2", inhibit: "INH-2" });
  I("IF-SIG-016", "SIG", "Remove-before-flight switch (INH-3)", ["structure/rbf", "S3", "C"], ["eps:J903", "J903", "3"], "harness", { net: "RBF", inhibit: "INH-3" });
  I("IF-RF-001", "RF", "Coaxial cable, transceiver → antenna", ["radio-uhf:J1", "J1", "RF"], ["antenna-uhf:J1", "J1", "RF"], "harness", { net: "RF_ANT", protocol: "RF 50 Ω", nominal: "≈1 W RF in transmit (assumption: 4 W DC × RF fraction)" });
  I("IF-PWR-012", "PWR", "Antenna release (burn wire)", ["obc:J3", "J3", "1"], ["antenna-uhf:J2", "J2", "1"], "harness", { net: "BURN", inhibit: "INH-5 (release path switched by obc:Q1)" });
  I("IF-THM-001", "THM", "Heater to cells (bonded film)", ["battery:HTR1", "HTR1", "—"], ["battery:B1", "B1", "—"], "thermal", { stateSource: "engine: thermal.one-node.l1 (one node in L1)" });
  I("IF-MECH-001", "MECH", "Board stack on the four rods", ["structure/stack-rod-1", "—", "—"], ["eps", "—", "—"], "mechanical");
  I("IF-GND-001", "GND", "Ground reference through the stack", ["eps:J901", "J901", "GND"], ["obc:J901", "J901", "GND"], "stack-bus", { net: "GND" });
  return L;
}

export const HARDWARE: HardwareRegistry = buildRegistry();
const BY_ID = new Map(HARDWARE.records.map((r) => [r.id, r]));
export const hardwareById = (id: string) => BY_ID.get(id) ?? null;
export const interfaceById = (id: string) => HARDWARE.interfaces.find((i) => i.id === id) ?? null;
export const childrenOf = (id: string) => HARDWARE.records.filter((r) => r.parent === id);

/** Physical path from the spacecraft to a record (breadcrumbs). */
export function physicalPath(id: string): HardwareRecord[] {
  const out: HardwareRecord[] = [];
  let r = hardwareById(id);
  while (r) { out.unshift(r); r = r.parent ? hardwareById(r.parent) : null; }
  return out;
}

/** Functional path: spacecraft → subsystem → R1 group → record. */
export function functionalPath(id: string): HardwareRecord[] {
  const r = hardwareById(id);
  if (!r) return [];
  const out = [hardwareById("ct-ref-3u")!];
  if (r.subsystem && r.subsystem !== r.id) { const s = hardwareById(r.subsystem); if (s) out.push(s); }
  if (r.group && r.group !== r.id) { const g = hardwareById(r.group); if (g) out.push(g); }
  if (r.id !== "ct-ref-3u") out.push(r);
  return out;
}

/** Bottom-up mass properties of the L3 parts (point masses at their envelope centres plus box inertias). */
export function massProperties() {
  let m = 0;
  const c = [0, 0, 0];
  const parts = HARDWARE.records.filter((r) => r.level === 3 && r.mass && r.geometry.positionMm);
  for (const r of parts) { const w = r.mass!.valueG; m += w; for (let k = 0; k < 3; k++) c[k]! += w * r.geometry.positionMm![k]!; }
  // Board laminates and harness are not L3 records with positions: add the boards at their own position.
  for (const b of BOARDS) { const own = boardLaminateG(b); m += own; c[2]! += own * (b.z - PC104.thicknessMm / 2); }
  const com = c.map((v) => v / m) as [number, number, number];
  const I = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const r of parts) {
    const w = r.mass!.valueG / 1000, p = r.geometry.positionMm!.map((v, k) => (v - com[k]!) / 1000);
    const d = (r.geometry.dimensionsMm ?? [0, 0, 0]).map((v) => v / 1000);
    const box = [w * (d[1]! ** 2 + d[2]! ** 2) / 12, w * (d[0]! ** 2 + d[2]! ** 2) / 12, w * (d[0]! ** 2 + d[1]! ** 2) / 12];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) I[i]![j]! += (i === j ? box[i]! + w * (p[0]! ** 2 + p[1]! ** 2 + p[2]! ** 2) : 0) - w * p[i]! * p[j]!;
  }
  // The board laminates too (counted in the mass and centre of mass above): thin plates at their own height.
  for (const b of BOARDS) {
    const w = boardLaminateG(b) / 1000, p = [-com[0]! / 1000, -com[1]! / 1000, (b.z - PC104.thicknessMm / 2 - com[2]!) / 1000];
    const d = (b.outline === "pc104" ? [PC104.lengthMm, PC104.widthMm, PC104.thicknessMm] : [83, 83, PC104.thicknessMm]).map((v) => v / 1000);
    const box = [w * (d[1]! ** 2 + d[2]! ** 2) / 12, w * (d[0]! ** 2 + d[2]! ** 2) / 12, w * (d[0]! ** 2 + d[1]! ** 2) / 12];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) I[i]![j]! += (i === j ? box[i]! + w * (p[0]! ** 2 + p[1]! ** 2 + p[2]! ** 2) : 0) - w * p[i]! * p[j]!;
  }
  return { massKg: m / 1000, comMm: com.map(r2) as [number, number, number], inertiaKgM2: I.map((row) => row.map((v) => Number(v.toExponential(4)))), parts: parts.length, cds: CDS };
}
