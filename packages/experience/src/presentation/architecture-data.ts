// Slide 38: what CubeTwin consists of, what state each part is in, and the source file that shows it. The test checks
// that every file exists. Wording follows documentation/03-ARCHITECTURE.md §8: an integrated simulation (M2); no model
// is validated against hardware and no spacecraft is connected.
import type { V3 } from "../../../three/src/cinema/timeline";

export type Status = "reference" | "implemented" | "simulation" | "experimental" | "proposed";
export const STATUS_TEXT: Record<Status, string> = { reference: "Reference design", implemented: "Implemented", simulation: "Simulation only", experimental: "Experimental", proposed: "Proposed" };

export interface ArchNode {
  label: string;
  status: Status;
  source: string;
  side: "left" | "right";
  /** The part it belongs to (body frame, mm), or its angle on the ring of tools (degrees, 0 to the right, 90 up). */
  at: V3 | number;
}
export interface ArchLayer { title: string; note: string; nodes: readonly ArchNode[] }

const C = "packages/core/src", E = "packages/experience/src", H = `${C}/hardware/registry.ts`;

export const ARCHITECTURE: readonly [ArchLayer, ArchLayer, ArchLayer] = [
  {
    title: "Physical engineering",
    note: "CT-REF-3U is a reference design.\nIt has not been built.",
    nodes: [
      { label: "Radio and antenna", status: "reference", source: H, side: "left", at: [-30, -30, 169] },
      { label: "Solar arrays", status: "reference", source: H, side: "left", at: [-28, -51, 62] },
      { label: "Power electronics", status: "reference", source: `${C}/hardware/layout.ts`, side: "left", at: [12, -45, -71] },
      { label: "Computer", status: "reference", source: H, side: "left", at: [12, -45, -87] },
      { label: "Structure", status: "reference", source: H, side: "right", at: [50, 50, 100] },
      { label: "Battery", status: "reference", source: H, side: "right", at: [40, -6, -40] },
      { label: "Attitude control", status: "reference", source: H, side: "right", at: [44, -14, -124] },
      { label: "Payload", status: "reference", source: H, side: "right", at: [47, -10, -150] },
    ],
  },
  {
    title: "Computational engineering",
    note: "Physics and mathematics on one clock.\nVerified numerically, not validated in flight.",
    nodes: [
      { label: "Radio coverage", status: "simulation", source: `${C}/coverage.ts`, side: "left", at: [-30, -30, 169] },
      { label: "Solar power", status: "simulation", source: `${C}/eps/pv.ts`, side: "left", at: [-28, -51, 62] },
      { label: "Energy balance", status: "simulation", source: `${C}/power-chain.ts`, side: "left", at: [12, -45, -71] },
      { label: "Software schedule", status: "simulation", source: `${C}/obc.ts`, side: "left", at: [12, -45, -87] },
      { label: "Orbit and eclipse", status: "simulation", source: `${C}/orbit.ts`, side: "right", at: 47 },
      { label: "Heat flow", status: "simulation", source: `${C}/thermal-3u.ts`, side: "right", at: [51, 36, 44] },
      { label: "Battery circuit", status: "simulation", source: `${C}/eps/battery-ecm.ts`, side: "right", at: [40, -6, -40] },
      { label: "Attitude dynamics", status: "simulation", source: `${C}/attitude-dynamics.ts`, side: "right", at: [44, -14, -124] },
    ],
  },
  {
    title: "Digital engineering and research",
    note: "An integrated simulation for research.\nNo spacecraft is connected.",
    nodes: [
      { label: "Hardware Explorer", status: "implemented", source: `${E}/hardware/HardwareExplorer.tsx`, side: "left", at: 157 },
      { label: "Research studies", status: "implemented", source: `${E}/learn/curriculum.ts`, side: "left", at: 173 },
      { label: "Model verification", status: "implemented", source: `${C}/verification.test.ts`, side: "left", at: 189 },
      { label: "Data analysis", status: "implemented", source: `${C}/battery-twin/export.ts`, side: "left", at: 206 },
      { label: "Integrated simulation", status: "simulation", source: `${C}/simulate.ts`, side: "right", at: 43 },
      { label: "Battery Digital Twin", status: "simulation", source: `${C}/battery-twin/pack-twin.ts`, side: "right", at: 21 },
      { label: "Experiments", status: "simulation", source: `${E}/flagship/Flagship.tsx`, side: "right", at: 0 },
      { label: "Cell research models", status: "experimental", source: "python/battery_service/engine.py", side: "right", at: -21 },
      { label: "Hardware connection", status: "proposed", source: "documentation/08-ROADMAP-AND-R1-ACCEPTANCE.md", side: "right", at: -43 },
    ],
  },
];

/** The platform's six research pillars, for the details panel. */
export const PILLARS: readonly [string, string][] = [
  ["Physics", "Orbit, sunlight, heat, attitude and power, from first principles."],
  ["Mathematics", "Equations, solvers and the checks on their error."],
  ["Data", "Deterministic runs, exports and fits that can be repeated."],
  ["AI", "Not used in the engine. A possible tool for operations research."],
  ["Cybersecurity", "A research topic. CubeTwin has no command link to protect."],
  ["Research", "Open questions, stated limits and evidence for each claim."],
];
