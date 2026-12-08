// The battery pack's electrical connectivity, corrected in B0.1 (decision D28, BD-03), as a reference circuit
// of the CT-REF-3U pack (hardware revision HW-A). It joins existing registry nodes only: no part, no value and
// no net name is invented. Every connection carries a class:
//   documented   stated by the reference design: registry nets, documented interfaces, a part's name or role
//   inferred     deduced from the reference design (a net name or a role) but not stated; the evidence says how
//   unspecified  not documented; listed in UNSPECIFIED and never used for current flow
// Layers are kept apart (power, control, sense, thermal, mechanical): only closed power branches carry current.
// Published to spec/hardware/ct-ref-3u.battery-circuit.json (regenerate: UPDATE_BATTERY_CIRCUIT=1 npx vitest run
// packages/core/src/battery-twin). Report: documentation/B1-ELECTRICAL-CONNECTIVITY.md.

export type ConnectionClass = "documented" | "inferred" | "unspecified";
export type SwitchId = "chargeFet" | "dischargeFet" | "balance1" | "balance2" | "fuse";

/** A two-terminal element of the power layer between two existing registry nets. */
export interface PowerBranch {
  part: string;
  kind: "cell" | "conductor" | "fuse" | "shunt" | "switch" | "resistor" | "capacitor" | "heater" | "port";
  a: string;
  b: string;
  class: ConnectionClass;
  evidence: string;
  /** Present when the branch conducts only while a switch is closed (or the fuse is intact). */
  switch?: SwitchId;
  /** False for capacitors: no DC path. */
  dc: boolean;
}

/** A control or sense connection: information, not power current. */
export interface SignalLink {
  layer: "control" | "sense";
  from: string;
  to: string;
  net: string | null;
  class: ConnectionClass;
  evidence: string;
}

export interface ThermalLink { from: string; to: string; class: ConnectionClass; evidence: string }
export interface MechanicalLink { part: string; holds: string; class: ConnectionClass; evidence: string }

export const BATTERY_CIRCUIT_VERSION = "1.0.0";

/** Power layer. The main loop, pack positive to pack negative: VBAT ← F1 ← CELL2_P ← strip-3 ← B2 ← strip-1 ←
 *  B1 ← strip-2 ← BMS_SNS ← R1 ← PACK_N ← Q1 ← Q_MID ← Q2 ← GND. The EPS closes it through the stack header. */
export const POWER_BRANCHES: readonly PowerBranch[] = [
  { part: "battery:B1", kind: "cell", a: "CELL1_N", b: "CELL1", dc: true, class: "documented", evidence: "Registry nets of B1 (CELL1 positive, CELL1_N negative)." },
  { part: "battery/strip-1", kind: "conductor", a: "CELL1", b: "CELL2_N", dc: true, class: "documented", evidence: "Strip named 'Series link B1+ → B2−'." },
  { part: "battery:B2", kind: "cell", a: "CELL2_N", b: "CELL2", dc: true, class: "documented", evidence: "Registry nets of B2 (CELL2 positive, CELL2_N negative)." },
  { part: "battery/strip-3", kind: "conductor", a: "CELL2", b: "CELL2_P", dc: true, class: "inferred", evidence: "Strip named 'Pack positive strip (B2+)'; its board end lands on CELL2_P, the fuse input, the only other node named for cell 2's positive side." },
  { part: "battery:F1", kind: "fuse", a: "CELL2_P", b: "VBAT", dc: true, switch: "fuse", class: "documented", evidence: "Registry nets of F1; role 'Pack fuse'." },
  { part: "battery/strip-2", kind: "conductor", a: "BMS_SNS", b: "CELL1_N", dc: true, class: "inferred", evidence: "Strip named 'Pack negative strip (B1−)'; its board end lands on BMS_SNS, the cell side of the current shunt, the only node of the shunt with no other connection." },
  { part: "battery:R1", kind: "shunt", a: "PACK_N", b: "BMS_SNS", dc: true, class: "documented", evidence: "Registry nets of R1; role 'Pack current shunt'." },
  { part: "battery:Q1", kind: "switch", a: "Q_MID", b: "PACK_N", dc: true, switch: "chargeFet", class: "documented", evidence: "Registry nets of Q1; role 'Charge protection FET (back-to-back pair with Q2)'." },
  { part: "battery:Q2", kind: "switch", a: "GND", b: "Q_MID", dc: true, switch: "dischargeFet", class: "documented", evidence: "Registry nets of Q2; role 'Discharge protection FET'." },
  { part: "battery:J901", kind: "port", a: "GND", b: "VBAT", dc: true, class: "documented", evidence: "Interface IF-PWR-005 'VBAT battery bus' to the EPS through stack header J901 (the load or charger)." },
  // Passive balancing: a bleed path across each cell while its switch is closed.
  { part: "battery:R2", kind: "resistor", a: "CELL1", b: "BAL1", dc: true, class: "documented", evidence: "Registry nets of R2; role 'Balancing bleed resistor, cell 1'." },
  { part: "battery:Q3", kind: "switch", a: "BAL1", b: "CELL1_N", dc: true, switch: "balance1", class: "documented", evidence: "Registry nets of Q3; role 'Balancing switch, cell 1'." },
  { part: "battery:R3", kind: "resistor", a: "CELL2", b: "BAL2", dc: true, class: "documented", evidence: "Registry nets of R3; role 'Balancing bleed resistor, cell 2'." },
  { part: "battery:Q4", kind: "switch", a: "BAL2", b: "CELL2_N", dc: true, switch: "balance2", class: "documented", evidence: "Registry nets of Q4; role 'Balancing switch, cell 2'." },
  // No DC path.
  { part: "battery:C1", kind: "capacitor", a: "VBAT", b: "GND", dc: false, class: "documented", evidence: "Registry nets of C1; role 'BMS supply decoupling'." },
  // The heater is a separate EPS-supplied circuit: load switch LSW5 → HTR1 → GND.
  { part: "battery:HTR1", kind: "heater", a: "LSW5", b: "GND", dc: true, class: "documented", evidence: "Registry nets of HTR1; interface IF-PWR-010 'LSW5: VBAT to the battery heater'." },
];

export const SIGNAL_LINKS: readonly SignalLink[] = [
  { layer: "sense", from: "CELL1", to: "battery:U1", net: "CELL1", class: "documented", evidence: "U1 carries net CELL1 (cell 1 positive, cell 2 negative)." },
  { layer: "sense", from: "CELL2", to: "battery:U1", net: "CELL2", class: "documented", evidence: "U1 carries net CELL2 (cell 2 positive)." },
  { layer: "sense", from: "PACK_N", to: "battery:U1", net: "PACK_N", class: "documented", evidence: "U1 carries net PACK_N (one side of the shunt)." },
  { layer: "sense", from: "BMS_SNS", to: "battery:U1", net: "BMS_SNS", class: "inferred", evidence: "Needed to measure cell 1 and the shunt voltage; the net is named 'BMS sense'. U1's registry nets do not list it." },
  { layer: "sense", from: "battery:C2", to: "CELL1", net: "CELL1", class: "documented", evidence: "Registry nets of C2 (CELL1, GND); role 'Cell-sense filter capacitor'." },
  { layer: "control", from: "battery:U1", to: "battery:Q1", net: "CHG_G", class: "inferred", evidence: "U1 carries CHG_G and its role names protection FET control; Q1 is the charge FET. Q1's gate terminal is not listed in the registry." },
  { layer: "control", from: "battery:U1", to: "battery:Q2", net: "DSG_G", class: "inferred", evidence: "U1 carries DSG_G; Q2 is the discharge FET. Q2's gate terminal is not listed." },
  { layer: "control", from: "battery:U1", to: "battery:Q3", net: null, class: "inferred", evidence: "U1's role includes balancing; no net is named for Q3's gate." },
  { layer: "control", from: "battery:U1", to: "battery:Q4", net: null, class: "inferred", evidence: "U1's role includes balancing; no net is named for Q4's gate." },
  { layer: "sense", from: "battery:U1", to: "battery:J902", net: "I2C_HK", class: "documented", evidence: "U1 and stack header J902 carry I2C_HK (housekeeping bus to the EPS MCU). No message set is documented." },
  { layer: "sense", from: "battery:RT1", to: "battery:J1", net: "RT1", class: "documented", evidence: "RT1 and ground-test connector J1 carry net RT1." },
  { layer: "sense", from: "battery:RT2", to: "battery:J1", net: "RT2", class: "documented", evidence: "RT2 and J1 carry net RT2." },
];

export const THERMAL_LINKS: readonly ThermalLink[] = [
  { from: "battery:HTR1", to: "battery:B1", class: "documented", evidence: "Interface IF-THM-001 'Heater to cells (bonded film)'." },
  { from: "battery:HTR1", to: "battery:B2", class: "inferred", evidence: "HTR1 role 'bonded over both cells'; IF-THM-001 names B1 only." },
  { from: "battery:B1", to: "battery:RT1", class: "documented", evidence: "RT1 role 'NTC thermistor bonded to cell B1'." },
  { from: "battery:B2", to: "battery:RT2", class: "documented", evidence: "RT2 role 'NTC thermistor bonded to cell B2'." },
];

export const MECHANICAL_LINKS: readonly MechanicalLink[] = [
  { part: "battery/holder-1", holds: "battery:B1", class: "documented", evidence: "Role 'cradle holding both cells'." },
  { part: "battery/holder-1", holds: "battery:B2", class: "documented", evidence: "Role 'cradle holding both cells'." },
  { part: "battery/holder-2", holds: "battery:B1", class: "documented", evidence: "Role 'cradle holding both cells'." },
  { part: "battery/holder-2", holds: "battery:B2", class: "documented", evidence: "Role 'cradle holding both cells'." },
  { part: "battery/strip-1", holds: "battery:B1", class: "documented", evidence: "Spot-welded to B1+ (name 'Series link B1+ → B2−')." },
  { part: "battery/strip-1", holds: "battery:B2", class: "documented", evidence: "Spot-welded to B2− (name 'Series link B1+ → B2−')." },
];

/** What the reference design does not say. Shown as "Not specified"; never filled with a value or a connection. */
export const UNSPECIFIED: readonly string[] = [
  "U1 part number and pin assignment",
  "Q1/Q2 drain-source and gate ratings, on-resistance and body-diode behaviour",
  "Gate nets of the balancing switches Q3 and Q4",
  "Flight sensing path of RT1 and RT2 (they reach only ground-test connector J1; neither U1 nor the stack header carries RT1/RT2)",
  "Second terminal (reference node) of RT1 and RT2",
  "Resistance of the nickel strips and spot welds",
  "Fuse F1 characteristics beyond its 5 A rating",
  "Which FET the charge path and the discharge path each block when one is open (body diodes are not modelled)",
];

export type SwitchState = Record<SwitchId, boolean>;
export const CLOSED: SwitchState = { chargeFet: true, dischargeFet: true, balance1: false, balance2: false, fuse: true };

const conducts = (b: PowerBranch, s: SwitchState) => b.dc && (!b.switch || s[b.switch]);

/** Nets joined by conducting internal branches (the EPS port excluded), as a find function. */
function joined(s: SwitchState, exclude: ReadonlySet<string> = new Set()) {
  const parent = new Map<string, string>();
  const find = (x: string): string => { let r = x; while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!; return r; };
  const union = (a: string, b: string) => { const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); if (!parent.has(rb)) parent.set(rb, rb); };
  for (const b of POWER_BRANCHES) if (b.kind !== "port" && conducts(b, s) && !exclude.has(b.part)) union(b.a, b.b);
  return find;
}

/** True when the pack can deliver or accept current at its terminals: a closed path VBAT → cells → GND. */
export function powerPathClosed(s: SwitchState): boolean {
  const find = joined(s, new Set(["battery:R2", "battery:Q3", "battery:R3", "battery:Q4"]));
  return find("VBAT") === find("GND");
}

/** The main-loop branches that carry the pack current in state `s`, in order from pack negative to pack
 *  positive; empty when the loop is open. Control, sense, thermal and capacitor links are never included. */
export function currentPath(s: SwitchState): string[] {
  // Breadth-first search over conducting power branches (no port, no balancing bleed, no capacitor),
  // from pack negative (GND) to pack positive (VBAT). Derived from the graph, never listed by hand.
  const usable = POWER_BRANCHES.filter((b) => b.kind !== "port" && !b.switch?.startsWith("balance") && b.kind !== "resistor" && conducts(b, s));
  const prev = new Map<string, { net: string; part: string }>();
  const seen = new Set(["GND"]);
  const queue = ["GND"];
  while (queue.length) {
    const net = queue.shift()!;
    if (net === "VBAT") break;
    for (const b of usable) {
      const other = b.a === net ? b.b : b.b === net ? b.a : null;
      if (other && !seen.has(other)) { seen.add(other); prev.set(other, { net, part: b.part }); queue.push(other); }
    }
  }
  if (!prev.has("VBAT")) return [];
  const path: string[] = [];
  for (let n = "VBAT"; n !== "GND"; n = prev.get(n)!.net) path.unshift(prev.get(n)!.part);
  return path;
}

/** Balancing bleed branches that carry current in state `s` (each across its own cell). */
export function balancingPaths(s: SwitchState): string[][] {
  const out: string[][] = [];
  if (s.balance1) out.push(["battery:R2", "battery:Q3"]);
  if (s.balance2) out.push(["battery:R3", "battery:Q4"]);
  return out;
}

/** The circuit as published to spec/hardware/ct-ref-3u.battery-circuit.json. */
export function batteryCircuitDocument() {
  return {
    id: "ct-ref-3u.battery-circuit",
    version: BATTERY_CIRCUIT_VERSION,
    hardwareRevision: "HW-A",
    generatedBy: "packages/core/src/battery-twin/circuit.ts",
    classes: { documented: "Stated by the reference design (registry nets, interfaces, names, roles).", inferred: "Deduced from the reference design; the evidence says how.", unspecified: "Not documented; never used for current flow." },
    mainLoop: currentPath(CLOSED),
    power: POWER_BRANCHES,
    signals: SIGNAL_LINKS,
    thermal: THERMAL_LINKS,
    mechanical: MECHANICAL_LINKS,
    unspecified: UNSPECIFIED,
  };
}
