// The spacecraft's conductors as paths for moving energy and data. Harness paths are the routes of the Hardware
// Explorer (one per registry interface); stack-bus paths run along the two PC/104 headers between the boards that share
// the net. Positions are in the body frame, mm.
import { Vector3 } from "three";
import { BOARDS } from "@cubetwin/core";
import { HARNESS_IFS, flowOverlays, harnessRoute } from "../hardware/Harness";
import { DATA, Flows, POWER, type FlowOptions } from "./props/flow";

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
export const boardZ = (id: string) => BOARDS.find((b) => b.id === id)!.z;
const overlay = new Map(flowOverlays().map((f) => [f.id, f.points]));
const route = (id: string) => harnessRoute(HARNESS_IFS.find((i) => i.id === id)!);

export const PANEL_POWER = { px: "IF-PWR-001", mx: "IF-PWR-002", py: "IF-PWR-003", my: "IF-PWR-004" } as const;
export type PanelKey = keyof typeof PANEL_POWER;

/** Panel string power: panel connector J1 → EPS input connector. */
export const panelPower = (f: PanelKey) => overlay.get(`array-${f}`)!;
/** Regulated bus on the header, EPS → upper boards and EPS → lower boards. */
export const bus = (from: string, to: string, x = 35.2) => [V(x, -35.7, boardZ(from)), V(x, -35.7, (boardZ(from) + boardZ(to)) / 2), V(x, -35.7, boardZ(to))];
/** A data net on the outer header row (faces −Y). */
export const dataBus = (from: string, to: string, x = 12) => [V(x, -42.4, boardZ(from) + 1.5), V(x, -42.4, (boardZ(from) + boardZ(to)) / 2), V(x, -42.4, boardZ(to) + 1.5)];
export const coax = () => overlay.get("coax")!;
export const payloadSpi = () => route("IF-DATA-004");
export const payloadPower = () => route("IF-PWR-008");

/** The flows most scenes share. */
export function craftFlows(o: { data?: FlowOptions; power?: FlowOptions } = {}) {
  const f = new Flows(), P = { colour: POWER, radius: 1.35, ...o.power }, D = { colour: DATA, radius: 1.2, gap: 26, width: 4.5, speed: 70, ...o.data };
  (Object.keys(PANEL_POWER) as PanelKey[]).forEach((k) => f.add(`panel-${k}`, panelPower(k), P));
  f.add("battery", bus("eps", "battery", -35.2), { ...P, gap: 12, width: 3.6, speed: 18, radius: 2.1 });
  f.add("battery-out", bus("battery", "eps", -35.2), { ...P, gap: 12, width: 3.6, speed: 18, radius: 2.1 });
  f.add("bus-up", bus("eps", "radio-uhf"), { ...P, gap: 16, width: 4, speed: 26, radius: 2.1 });
  f.add("bus-down", bus("eps", "adcs"), { ...P, gap: 16, width: 4, speed: 26, radius: 2.1 });
  f.add("payload-power", payloadPower(), P);
  f.add("data-up", dataBus("obc", "radio-uhf"), { ...D, gap: 22, speed: 40, radius: 1.5 });
  f.add("data-down", dataBus("obc", "adcs"), { ...D, gap: 12, width: 3, speed: 24, radius: 1.5 });
  f.add("payload-data", payloadSpi().reverse(), D);
  f.add("coax", coax(), { ...D, colour: "#dfeaff" });
  return f;
}
