// Inhibit scheme and launch safety (spec/models/distribution.md; architecture §5.7; CDS Rev 14.1
// §2.3.1–2.3.8 and §2.4.4–2.4.5). The circuit is described as series devices between the power
// system (battery assemblies and solar cells, CDS 2.3.1.1) and each powered function; a function
// is energised when a source reaches it through closed devices. An inhibit is a physical device
// (§2.3.7.1); timers are modelled separately and never counted (§2.3.7.2).
import type { LswId } from "./load-switch";
import { EPS_L2_PARAMETERS } from "./parameters";

const SAFETY = EPS_L2_PARAMETERS.safety;

export type InhibitId = "INH-1" | "INH-2" | "INH-3" | "INH-4" | "INH-5";
export type DeviceId = InhibitId | LswId;

export interface InhibitDevice {
  id: InhibitId;
  name: string;
  kind: "deployment-switch" | "rbf" | "load-switch" | "burn-wire-switch";
  /** Registry part that realises the device. */
  registryId: string;
  side: "high" | "low";
  cds: string;
}

export const INHIBITS: Record<InhibitId, InhibitDevice> = {
  "INH-1": { id: "INH-1", name: "Deployment switch 1", kind: "deployment-switch", registryId: "structure/deploy-switch-1", side: "high", cds: "2.3.2" },
  "INH-2": { id: "INH-2", name: "Deployment switch 2", kind: "deployment-switch", registryId: "structure/deploy-switch-2", side: "low", cds: "2.3.2" },
  "INH-3": { id: "INH-3", name: "Remove-before-flight switch", kind: "rbf", registryId: "structure/rbf", side: "high", cds: "2.3.5" },
  "INH-4": { id: "INH-4", name: "Radio load switch LSW4 (normally open)", kind: "load-switch", registryId: "eps:U604", side: "high", cds: "2.3.7" },
  "INH-5": { id: "INH-5", name: "Burn-wire switches", kind: "burn-wire-switch", registryId: "obc:Q1", side: "high", cds: "2.3.8" },
};

export type PoweredFunction = "eps-mcu" | "obc" | "adcs" | "payload" | "uhf-transceiver" | "antenna-release" | "heater" | "sensors";
export const POWERED_FUNCTIONS: PoweredFunction[] = ["eps-mcu", "obc", "adcs", "payload", "uhf-transceiver", "antenna-release", "heater", "sensors"];

/** Hazards with a required inhibit count. */
export const HAZARDS = { "RF transmission": "uhf-transceiver", "Deployable release": "antenna-release" } as const satisfies Record<string, PoweredFunction>;

export interface InhibitTopology {
  id: string;
  label: string;
  /** Devices between each source and the VBAT bus. */
  sources: { battery: DeviceId[]; solar: DeviceId[] };
  /** Devices between the bus and every powered function (main power path). */
  common: DeviceId[];
  /** Devices in each function's own branch. */
  branches: Record<PoweredFunction, DeviceId[]>;
}

const BRANCHES: Record<PoweredFunction, DeviceId[]> = {
  "eps-mcu": [],
  obc: ["LSW1"],
  adcs: ["LSW2"],
  payload: ["LSW3"],
  "uhf-transceiver": ["INH-4"],
  "antenna-release": ["INH-5"],
  heater: ["LSW5"],
  sensors: ["LSW6"],
};

/**
 * HW-A as reviewed in H2: the RBF switch moved from the battery path into the main power path, in
 * series with the deployment switches, because CDS 2.3.1.1 counts the solar cells as part of the
 * power system and 2.3.5 requires the RBF to cut all power to the satellite; in the battery path an
 * illuminated array would still energise the bus. The EPS MCU is supplied behind the inhibits.
 */
export const HW_A_INHIBITS: InhibitTopology = {
  id: "hw-a.h2",
  label: "HW-A inhibit scheme (H2 review): RBF in the main power path",
  sources: { battery: [], solar: [] },
  common: ["INH-3", "INH-1", "INH-2"],
  branches: BRANCHES,
};

/** The H0 draft of architecture §5.7 (RBF in the battery path), kept to show the review finding. */
export const HW_A_INHIBITS_H0_DRAFT: InhibitTopology = {
  id: "hw-a.h0-draft",
  label: "HW-A inhibit scheme (H0 draft): RBF in the battery path",
  sources: { battery: ["INH-3"], solar: [] },
  common: ["INH-1", "INH-2"],
  branches: BRANCHES,
};

/** Physical configuration. Software-controlled devices are closed only when commanded and powered. */
export interface SafetyConfiguration {
  /** Deployment switches held (actuated) by the dispenser: open. */
  deploymentSwitchesActuated: boolean;
  rbfInserted: boolean;
  /** Arrays illuminated. Conservative: an illuminated array is assumed to energise the bus (converter self-start). */
  solarIlluminated: boolean;
  /** Battery connected to the bus (BMS discharge FET closed). */
  batteryConnected: boolean;
  /** Load switches and burn-wire switches commanded closed by software. */
  commandedClosed: ReadonlySet<DeviceId>;
}

/** In the dispenser: switches actuated, RBF removed, dark, nothing commanded (CDS 2.3.1, 2.3.2.2, 2.3.5.1). */
export const LAUNCH_CONFIGURATION: SafetyConfiguration = { deploymentSwitchesActuated: true, rbfInserted: false, solarIlluminated: false, batteryConnected: true, commandedClosed: new Set() };

function deviceClosed(id: DeviceId, c: SafetyConfiguration, controllerPowered: boolean): boolean {
  if (id === "INH-1" || id === "INH-2") return !c.deploymentSwitchesActuated;
  if (id === "INH-3") return !c.rbfInserted;
  const sw: DeviceId = id === "INH-4" ? "LSW4" : id;
  // Normally open: closed only while commanded and while the controller (EPS MCU / OBC) is powered.
  return controllerPowered && (c.commandedClosed.has(sw) || c.commandedClosed.has(id));
}

/** Whether the controller of a function's branch switch is powered. */
const controllerOn = (f: PoweredFunction, mcu: boolean, obc: boolean) => (f === "antenna-release" || f === "uhf-transceiver" ? obc : mcu);

const pathFor = (t: InhibitTopology, f: PoweredFunction, source: "battery" | "solar") => [...t.sources[source], ...t.common, ...t.branches[f]];

/** Functions energised in a configuration (and whether the battery protection is powered: always, inside the pack). */
// #region excerpt:inhibits-energised
export function energised(t: InhibitTopology, c: SafetyConfiguration): Record<PoweredFunction, boolean> & { batteryProtection: true } {
  const sourceOn = { battery: c.batteryConnected, solar: c.solarIlluminated };
  const reach = (f: PoweredFunction, controller: boolean) =>
    (["battery", "solar"] as const).some((src) => sourceOn[src] && pathFor(t, f, src).every((d) => deviceClosed(d, c, controller)));
  // The EPS MCU drives the load-switch enables; the OBC commands the RF switch (INH-4, through the
  // EPS MCU) and drives the burn-wire switch (INH-5). Both controllers sit behind the main path.
  const mcu = reach("eps-mcu", false);
  const obc = mcu && reach("obc", mcu);
  const out = { batteryProtection: true } as Record<PoweredFunction, boolean> & { batteryProtection: true };
  for (const f of POWERED_FUNCTIONS) out[f] = f === "eps-mcu" ? mcu : reach(f, controllerOn(f, mcu, obc));
  return out;
}
// #endregion excerpt:inhibits-energised

/**
 * Independent inhibits between the power system and a function in a configuration: the open
 * devices on the path, taking the source with the fewest (each source path must be inhibited).
 */
// #region excerpt:inhibits-count
export function openInhibits(t: InhibitTopology, f: PoweredFunction, c: SafetyConfiguration): DeviceId[] {
  const on = energised(t, c);
  let best: DeviceId[] | null = null;
  for (const src of ["battery", "solar"] as const) {
    const open = pathFor(t, f, src).filter((d) => !deviceClosed(d, c, controllerOn(f, on["eps-mcu"], on.obc)));
    if (best === null || open.length < best.length) best = open;
  }
  return best!;
}
// #endregion excerpt:inhibits-count

export const REQUIRED_INHIBITS = SAFETY.requiredInhibits.value;

// ---------------------------------------------------------------------------------------------
// Launch safety state: hold-off timers and the pre-launch reset (CDS 2.3.2.4, 2.4.4, 2.4.5).

export interface LaunchSafetyState {
  /** Time since the powered functions were energised (deployment), s; null before deployment. */
  sinceDeploymentS: number | null;
  deployablesEnabled: boolean;
  transmitEnabled: boolean;
  /** Software commands to the normally open devices (all open in the pre-launch state). */
  commanded: DeviceId[];
  /** Physical state of the antenna: a reset does not fold it back. */
  antennaDeployed: boolean;
  resets: number;
}

export const preLaunchState = (antennaDeployed = false, resets = 0): LaunchSafetyState => ({
  sinceDeploymentS: null, deployablesEnabled: false, transmitEnabled: false, commanded: [], antennaDeployed, resets,
});

export interface SafetyEvent {
  tS: number;
  kind: "deployment" | "pre-launch-reset" | "deployables-enabled" | "transmit-enabled";
}

/** Advances the timers over dt with the powered functions on or off; events at their exact times. */
// #region excerpt:launch-safety
export function launchSafetyStep(s: LaunchSafetyState, dt: number, powered: boolean, holdoff = { deployS: SAFETY.deployableHoldoff.value, transmitS: SAFETY.transmitHoldoff.value }): { state: LaunchSafetyState; events: SafetyEvent[] } {
  const events: SafetyEvent[] = [];
  if (!powered) {
    if (s.sinceDeploymentS === null) return { state: s, events };
    events.push({ tS: 0, kind: "pre-launch-reset" });
    return { state: preLaunchState(s.antennaDeployed, s.resets + 1), events };
  }
  const t0 = s.sinceDeploymentS ?? 0;
  if (s.sinceDeploymentS === null) events.push({ tS: 0, kind: "deployment" });
  const t1 = t0 + dt;
  const next = { ...s, sinceDeploymentS: t1 };
  if (!s.deployablesEnabled && t1 >= holdoff.deployS) {
    next.deployablesEnabled = true;
    events.push({ tS: holdoff.deployS - t0, kind: "deployables-enabled" });
  }
  if (!s.transmitEnabled && t1 >= holdoff.transmitS) {
    next.transmitEnabled = true;
    events.push({ tS: holdoff.transmitS - t0, kind: "transmit-enabled" });
  }
  events.sort((a, b) => a.tS - b.tS);
  return { state: next, events };
}
// #endregion excerpt:launch-safety

/** Commands a normally open device; burn-wire switches only once deployables are enabled. */
export function commandDevice(s: LaunchSafetyState, id: DeviceId, closed: boolean): LaunchSafetyState {
  if (s.sinceDeploymentS === null) return s; // nothing is powered to command it
  if (id === "INH-5" && closed && !s.deployablesEnabled) return s;
  const set = new Set(s.commanded);
  if (closed) set.add(id);
  else set.delete(id);
  return { ...s, commanded: [...set].sort(), antennaDeployed: s.antennaDeployed || (id === "INH-5" && closed) };
}

