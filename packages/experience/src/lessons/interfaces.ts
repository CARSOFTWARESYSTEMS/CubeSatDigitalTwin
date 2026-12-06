// Subsystem interface analysis of CT-REF-3U (lessons 05, 07, 31), derived only from the hardware
// registry's interface table (packages/core/src/hardware). No physics: a directed graph of which
// subsystem supplies, commands or informs which, and what a broken link takes with it.
//
// Dependency rules (stated in lesson 05):
//  · PWR and RF links are supplies: without them the receiving subsystem cannot operate;
//  · the EPS bus is supplied by the battery OR any solar panel (redundant sources);
//  · DATA links from the OBC are commands: the receiver keeps running but loses commanding
//    (degraded); for the radio and the payload this loses their mission function (downlink, science);
//  · SIG and THM links carry information or heat: losing them degrades the receiver;
//  · MECH and GND links are shown in the N² chart but not propagated (a structural failure is
//    not a functional dependency in this sense).
import { HARDWARE, type InterfaceRecord } from "@cubetwin/core";
import { assemblyOf } from "@cubetwin/three";

export type NodeId = "structure" | "solar" | "sun-sensors" | "eps" | "battery" | "heater" | "obc" | "adcs" | "mtq" | "radio" | "antenna" | "payload" | "tsensors";

export const NODES: { id: NodeId; name: string; short: string; asm: string[] }[] = [
  { id: "structure", name: "Structure", short: "STR", asm: ["structure"] },
  { id: "solar", name: "Solar array", short: "SOL", asm: ["solar-px", "solar-mx", "solar-py", "solar-my"] },
  { id: "sun-sensors", name: "Sun sensors", short: "SUN", asm: ["adcs-sun-sensors"] },
  { id: "tsensors", name: "Temperature sensors", short: "TMP", asm: ["thermal-sensors"] },
  { id: "battery", name: "Battery", short: "BAT", asm: ["battery", "bms"] },
  { id: "heater", name: "Battery heater", short: "HTR", asm: ["thermal-heater-battery"] },
  { id: "eps", name: "EPS", short: "EPS", asm: ["eps"] },
  { id: "obc", name: "Onboard computer", short: "OBC", asm: ["obc"] },
  { id: "adcs", name: "ADCS and wheels", short: "ADC", asm: ["adcs-reaction-wheels"] },
  { id: "mtq", name: "Magnetorquers", short: "MTQ", asm: ["adcs-magnetorquers"] },
  { id: "radio", name: "UHF radio", short: "RAD", asm: ["radio-uhf"] },
  { id: "antenna", name: "Antenna", short: "ANT", asm: ["antenna-uhf"] },
  { id: "payload", name: "Payload", short: "PLD", asm: ["payload-hm"] },
];

const byAsm = new Map(NODES.flatMap((n) => n.asm.map((a) => [a, n.id] as const)));
export const nodeOfAssembly = (asm: string | null | undefined): NodeId | null => (asm ? byAsm.get(asm) ?? null : null);
export const nodeOfPart = (id: string): NodeId | null => nodeOfAssembly(assemblyOf(id) ?? id.split("/")[0]?.split(":")[0] ?? null);

export interface Link { id: string; kind: InterfaceRecord["kind"]; name: string; from: NodeId; to: NodeId; nominal: string | null; protocol: string | null; route: InterfaceRecord["route"] }

/** Every registry interface between two subsystems (links inside one subsystem are kept and marked). */
export const LINKS: Link[] = HARDWARE.interfaces.flatMap((i) => {
  const from = nodeOfPart(i.from.component), to = nodeOfPart(i.to.component);
  return from && to ? [{ id: i.id, kind: i.kind, name: i.name, from, to, nominal: i.nominal, protocol: i.protocol, route: i.route }] : [];
});

/** N² cell (row = output side, column = input side): the links from `row` to `col`. */
export function n2(row: NodeId, col: NodeId): Link[] { return LINKS.filter((l) => l.from === row && l.to === col); }

export type Effect = "lost" | "degraded";

/** Links shown but not propagated, with the reason (see the rules above). */
export const NOT_PROPAGATED: Record<string, string> = Object.fromEntries(LINKS.flatMap((l) =>
  l.kind === "MECH" || l.kind === "GND" ? [[l.id, "structural or ground reference"]]
    : l.id === "IF-PWR-012" ? [[l.id, "one-time deployment actuation"]]
      : /INH-/.test(l.name) ? [[l.id, "inhibit line: effect depends on switch polarity"]] : []));

/**
 * Effects of breaking a set of links (or failing a set of subsystems, which breaks every link out of
 * them and the subsystems themselves). Iterates to a fixed point: a subsystem that has lost its supply
 * cannot supply others.
 */
export function propagate(brokenLinks: ReadonlySet<string>, failedNodes: ReadonlySet<NodeId> = new Set()): Map<NodeId, { effect: Effect; because: string[] }> {
  const out = new Map<NodeId, { effect: Effect; because: string[] }>();
  failedNodes.forEach((n) => out.set(n, { effect: "lost", because: ["failed"] }));
  const alive = (n: NodeId) => out.get(n)?.effect !== "lost";
  const linkUp = (l: Link) => !brokenLinks.has(l.id) && alive(l.from);
  for (let iter = 0; iter < 20; iter++) {
    let changed = false;
    const mark = (n: NodeId, effect: Effect, why: string) => {
      const cur = out.get(n);
      if (cur?.effect === "lost") return;
      if (cur && effect === "degraded") { if (!cur.because.includes(why)) cur.because.push(why); return; }
      out.set(n, { effect, because: cur ? [...cur.because, why] : [why] });
      changed = true;
    };
    // The EPS bus: battery OR any solar panel (each panel has its own power link).
    const sources = LINKS.filter((l) => l.to === "eps" && l.kind === "PWR" && l.from !== "eps"); // external sources only
    if (alive("eps") && !sources.some(linkUp)) mark("eps", "lost", "no power source: battery and every panel lost");
    for (const l of LINKS) {
      if (l.from === l.to || l.id in NOT_PROPAGATED || linkUp(l) || !alive(l.to)) continue;
      const why = `${l.id} ${l.name}`;
      if (l.kind === "PWR" && l.to !== "eps") mark(l.to, "lost", why);
      else if (l.kind === "RF") mark(l.to, "lost", why);
      else if (l.kind === "DATA") mark(l.to, (l.to === "radio" || l.to === "payload") ? "lost" : "degraded", why);
      else if (l.kind === "SIG" || l.kind === "THM") mark(l.to, "degraded", why);
      else if (l.kind === "PWR" && l.to === "eps") mark("eps", "degraded", why);
    }
    if (!changed) break;
  }
  return out;
}

/** Mission-level functions and the subsystems each one needs. */
export const FUNCTIONS: { name: string; needs: NodeId[] }[] = [
  { name: "Generate and store energy", needs: ["eps"] },
  { name: "Run the flight software", needs: ["obc", "eps"] },
  { name: "Point the spacecraft", needs: ["adcs", "eps"] },
  { name: "Downlink telemetry", needs: ["radio", "antenna", "obc", "eps"] },
  { name: "Do the science (payload)", needs: ["payload", "obc", "eps"] },
  { name: "Keep the battery warm", needs: ["heater", "eps"] },
];
