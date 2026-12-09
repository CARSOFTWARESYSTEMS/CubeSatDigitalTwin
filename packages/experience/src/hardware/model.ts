import { trackEvent } from "../../../analytics/src";
// Hardware Explorer data helpers: a selection bus shared by the tree, the 3D stage and the
// inspector; registry lookups (trees, nets, interfaces); fidelity scales; telemetry mapping
// from registry channels to the L1 engine sample. No physics is computed here.
import { useSyncExternalStore } from "react";
import {
  HARDWARE, HARDWARE_REFERENCES, hardwareById, sampleIndexAt, type HardwareRecord, type InterfaceRecord, type SimulationResult,
} from "@cubetwin/core";

// ---------- selection bus ----------------------------------------------------------------------
interface SelectionState { selected: string | null; hovered: string | null }
let state: SelectionState = { selected: null, hovered: null };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export const hardwareSelection = {
  get: () => state,
  select(id: string | null) { if (id !== state.selected) { state = { ...state, selected: id }; emit(); const r = id ? hardwareById(id) : null; if (r) trackEvent(r.level === 1 ? "subsystem_select" : r.level >= 3 ? "subcomponent_select" : "component_select", { component_name: r.id, subsystem_name: r.subsystem ?? undefined }); } },
  hover(id: string | null) { if (id !== state.hovered) { state = { ...state, hovered: id }; emit(); } },
  subscribe(f: () => void) { subs.add(f); return () => { subs.delete(f); }; },
};

export function useHardwareSelection() {
  return useSyncExternalStore(hardwareSelection.subscribe, hardwareSelection.get, hardwareSelection.get);
}

// ---------- registry views ---------------------------------------------------------------------
export const ROOT_ID = "ct-ref-3u";
const isFunctional = (r: HardwareRecord) => r.id.startsWith("sys:") || r.id.startsWith("phen:");

const CHILDREN = new Map<string, HardwareRecord[]>();
for (const r of HARDWARE.records) {
  if (!r.parent || isFunctional(r)) continue;
  const list = CHILDREN.get(r.parent) ?? [];
  list.push(r);
  CHILDREN.set(r.parent, list);
}
/** Physical children (structure of the hardware), in registry order. */
export const physicalChildren = (id: string) => CHILDREN.get(id) ?? [];

export const SUBSYSTEMS = HARDWARE.records.filter((r) => r.id.startsWith("sys:"));
/** Top-most records of a subsystem: their physical parent belongs to another subsystem (or is the spacecraft). */
export function subsystemRoots(sys: string) {
  return HARDWARE.records.filter((r) => {
    if (r.subsystem !== sys || isFunctional(r) || r.id === ROOT_ID) return false;
    const p = r.parent ? hardwareById(r.parent) : null;
    return !p || p.id === ROOT_ID || p.subsystem !== sys;
  });
}

const KIND_LABEL: Record<string, string> = {
  mlcc: "Capacitors", capacitor: "Capacitors", resistor: "Resistors", shunt: "Current shunts", inductor: "Inductors", mosfet: "MOSFETs", "diode-tvs": "TVS diodes",
  "diode-bypass": "Bypass diodes", diode: "Diodes", "gate-driver": "Gate drivers", "ideal-diode": "Ideal-diode controllers", "sense-amp": "Current-sense amplifiers",
  "buck-regulator": "Regulators", ldo: "Regulators", "load-switch": "Load switches", adc: "ADCs", mcu: "Microcontrollers", crystal: "Timing", memory: "Memory",
  supervisor: "Supervisors", connector: "Connectors", header: "Stack headers", "rf-transceiver": "RF", pa: "RF", "rf-passive": "RF", shield: "RF", thermistor: "Thermistors",
  photodiode: "Photodiodes", fuse: "Fuses", "bms-ic": "Battery protection", "motor-driver": "Motor drivers", "h-bridge": "H-bridges", magnetometer: "Sensors", imu: "Sensors",
  sensor: "Sensors", "burn-resistor": "Burn resistors", switch: "Switches",
};
export const kindLabel = (k: string) => KIND_LABEL[k] ?? k.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

const LEVEL_NAME = ["Spacecraft", "Subsystem", "Assembly", "Part", "Construction feature", "Phenomenon"];
export const levelName = (l: number) => LEVEL_NAME[l] ?? `L${l}`;

// Nets: which parts share each net (for the schematic view).
const NETS = new Map<string, string[]>();
for (const r of HARDWARE.records) for (const n of r.nets) { const l = NETS.get(n) ?? []; l.push(r.id); NETS.set(n, l); }
export const partsOnNet = (net: string) => NETS.get(net) ?? [];

/** True when `id` is `target` or below it by registry ID convention. */
export const within = (id: string, target: string) =>
  id === target || id.startsWith(`${target}#`) || id.startsWith(`${target}/`) || id.startsWith(`${target}:`);

/** Interfaces of a record: its own list plus any interface with an endpoint inside it. */
export function interfacesOf(r: HardwareRecord): InterfaceRecord[] {
  const own = new Set(r.interfaces);
  return HARDWARE.interfaces.filter((i) => own.has(i.id) || (r.id !== ROOT_ID && (within(i.from.component, r.id) || within(i.to.component, r.id))));
}

export const POWER_NET = /^(VBAT|VBUS|5V|3V3|GND|LSW\d|SA_|VPACK|VCELL|BAT|PGND|AGND|VIN|VOUT|BURN)/;

// ---------- fidelity scales (the project's internal scales, not aerospace standards) ----------
export const VISUAL_SCALE: Record<string, string> = {
  V0: "Placeholder", V1: "Recognisable", V2: "Detailed dimensional", V3: "CAD/PCB-derived", V4: "Verified as-built",
};
export const BEHAVIOUR_SCALE: Record<string, string> = {
  B0: "Geometry only", B1: "Descriptive or conceptual", B2: "Analytical, functional", B3: "Dynamic, physics-based", B4: "Coupled subsystem", B5: "Experimentally validated, asset-specific",
};

// ---------- geometry basis: where a part's shape and dimensions come from ---------------------------
/**
 * The six-class physical-fidelity classification, derived only from what the registry records
 * (geometry source, package, cited references, conceptual flag); nothing is asserted beyond them.
 * "manufacturer" (verified manufacturer CAD) is listed for completeness: no HW-A part uses
 * manufacturer CAD, so no record is placed in it.
 */
export type GeometryBasis = "manufacturer" | "datasheet" | "reference-design" | "approximation" | "placeholder" | "insufficient";
export const GEOMETRY_BASIS: Record<GeometryBasis, { label: string; detail: string }> = {
  manufacturer: { label: "Verified manufacturer geometry", detail: "Shape from the manufacturer's CAD, checked against the part. No HW-A part has this basis." },
  datasheet: { label: "Datasheet-based reconstruction", detail: "Shape rebuilt from published dimensions: a cited data sheet, or the standard outline of the package family (typical values, not one manufacturer's part)." },
  "reference-design": { label: "Reference-design geometry", detail: "Shape and position from the documented CT-REF-3U layout tables and the cited CubeSat and PC/104 specifications." },
  approximation: { label: "Engineering approximation", detail: "Dimensioned to the class of part and the space it occupies; no single document defines it." },
  placeholder: { label: "Illustrative placeholder", detail: "Drawn to explain the design (an internal feature); not a dimensioned part." },
  insufficient: { label: "Insufficient source information", detail: "No geometry is modelled for this record itself; where it groups other parts, each of them shows its own basis." },
};
const DIMENSION_REFS = new Set(["CDS14.1", "PC104", "LIBRECUBE-BOARD"]);
export function geometryBasis(r: HardwareRecord): GeometryBasis {
  if (r.geometry.source === "none") return "insufficient";
  if (r.conceptual || r.geometry.source === "conceptual") return "placeholder";
  // Datasheet: a standard package outline, or the solar cell, whose format and area the AZUR data sheet
  // gives. Cell build-up parts (coverglass, interconnects, bypass diodes) cite it for their existence
  // and order only, not for dimensions, so they stay approximations.
  if (r.geometry.package || (r.kind === "solar-cell" && r.referenceSources.some((s) => s.key === "AZUR-3G30-4x8"))) return "datasheet";
  if (r.geometry.source === "layout-generated" || r.referenceSources.some((s) => DIMENSION_REFS.has(s.key))) return "reference-design";
  return "approximation";
}

// ---------- references (cited, never redistributed) --------------------------------------------
export const REFERENCE_TITLES: Record<string, string> = HARDWARE_REFERENCES;

// ---------- telemetry: registry channel → L1 engine sample ------------------------------------
const FACE_INDEX: Record<string, number> = { px: 0, mx: 1, py: 2, my: 3 };
export interface TelemetryValue { value: number | string; unit: string; digits: number }

export function engineTelemetry(id: string, result: SimulationResult | null, t: number): TelemetryValue | null {
  if (!result) return null;
  const s = result.samples[sampleIndexAt(result.samples, t)];
  if (!s) return null;
  const face = /^solar\.(px|mx|py|my)\.(power|incidence)$/.exec(id);
  if (face) {
    const i = FACE_INDEX[face[1]!]!;
    return face[2] === "power" ? { value: s.pvPerFaceW[i] ?? 0, unit: "W", digits: 2 } : { value: s.faceIncidenceDeg[i] ?? 0, unit: "°", digits: 1 };
  }
  switch (id) {
    case "eps.bus_power_from_array": return { value: s.busW, unit: "W", digits: 2 };
    case "eps.load_served": return { value: s.servedW, unit: "W", digits: 2 };
    case "battery.soc": return { value: s.soc * 100, unit: "%", digits: 1 };
    case "battery.energy": return { value: s.energyJ / 3600, unit: "Wh", digits: 2 };
    case "obc.mode": return { value: s.mode, unit: "", digits: 0 };
    case "thermal.node_temperature": return { value: s.temperatureK - 273.15, unit: "°C", digits: 1 };
    default: return null;
  }
}

/** Value of a dotted mission-parameter path (e.g. "solar.cellEfficiency"), for the Specifications tab. */
export function parameterValue(params: unknown, path: string): unknown {
  let o: unknown = params;
  for (const k of path.split(".")) { if (o && typeof o === "object" && k in (o as Record<string, unknown>)) o = (o as Record<string, unknown>)[k]; else return undefined; }
  return o;
}

export function searchRecords(q: string, limit = 80): HardwareRecord[] {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const out: HardwareRecord[] = [];
  for (const r of HARDWARE.records) {
    if (r.id.startsWith("phen:")) continue;
    if (r.id.toLowerCase().includes(s) || r.name.toLowerCase().includes(s) || r.kind.toLowerCase().includes(s) || r.role.toLowerCase().includes(s)) out.push(r);
    if (out.length >= limit) break;
  }
  return out;
}
