// Engineering graph of CT-REF-3U: one entry per component, keyed by a stable
// engineering identifier shared by the 3D model, the parameter file, telemetry,
// lessons and the inspector. Fixed reference mission (R1); a visual subsystem
// builder is a later release. Dimensions are engineering-informed educational
// values (mm), not a manufacturer's drawing.

export type InterfaceKind = "power" | "data" | "thermal" | "mechanical" | "rf";
export type Subsystem = "structure" | "power" | "avionics" | "adcs" | "comms" | "thermal" | "payload";

export interface ComponentInterface {
  to: string;
  kind: InterfaceKind;
  label: string;
}

export interface ComponentSpec {
  id: string;
  name: string;
  subsystem: Subsystem;
  purpose: string;
  /** Physical principles the component relies on. */
  principles: string[];
  /** Model IDs (MODEL_REGISTRY) that represent it. */
  models: string[];
  /** Parameter keys in spec/parameters/reference-3u.json (section.key). */
  parameters: string[];
  /** Simulated telemetry channels that observe it. */
  telemetry: string[];
  interfaces: ComponentInterface[];
  failureModes: string[];
  /** Representative envelope, mm (educational). */
  envelopeMm: [number, number, number];
  /** Fidelity note shown in the inspector. */
  representation: string;
  /** Order in the guided assembly (1 = first). */
  assemblyStep: number;
}

const generic = "Generic educational component; dimensions are engineering-informed, not a manufacturer's design.";

export const COMPONENTS: readonly ComponentSpec[] = [
  {
    id: "structure", name: "Primary structure and rails", subsystem: "structure", assemblyStep: 1,
    purpose: "Carries launch loads, provides the four deployer rails and the mounting points for every board and panel.",
    principles: ["Stiffness and strength of machined aluminium", "Rail interface to the deployer (CubeSat Design Specification)"],
    models: [], parameters: ["structure.dimensions", "structure.mass"], telemetry: [],
    interfaces: [{ to: "solar-px", kind: "mechanical", label: "panel fasteners" }, { to: "eps", kind: "mechanical", label: "stack standoffs" }],
    failureModes: ["Loss of preload in fasteners", "Rail galling or cold welding"],
    envelopeMm: [100, 100, 340.5], representation: "Machined frame with four 8.5 mm rails and 1U ribs. " + generic,
  },
  ...(["px", "mx", "py", "my"] as const).map((f, i): ComponentSpec => ({
    id: `solar-${f}`, name: `Solar panel ${({ px: "+X", mx: "−X", py: "+Y", my: "−Y" })[f]}`, subsystem: "power", assemblyStep: 9 + i,
    purpose: "Converts sunlight into electrical power for the bus.",
    principles: ["Photovoltaic effect in multi-junction cells", "Projected area: power ∝ cos θ between face normal and Sun"],
    models: ["solar.body-mounted.l1", "attitude.kinematic.l1", "environment.eclipse.cylindrical.l1"],
    parameters: ["solar.cellAreaPerLongFace", "solar.cellEfficiency", "solar.conversionEfficiency"],
    telemetry: [`solar.${f}.power`, `solar.${f}.incidence`],
    interfaces: [{ to: "eps", kind: "power", label: "array string to MPPT input" }, { to: "structure", kind: "mechanical", label: "panel fasteners" }],
    failureModes: ["Cell string open circuit", "Cover-glass darkening", "Partial shading"],
    envelopeMm: [83, 1.6, 326], representation: "Eight cells (2 × 4) of 0.0022 m² each, about 0.018 m² active. " + generic,
  })),
  {
    id: "eps", name: "Electrical Power System board", subsystem: "power", assemblyStep: 4,
    purpose: "Tracks the array's maximum power point, regulates the bus, charges the battery and switches loads.",
    principles: ["DC–DC conversion with losses", "Energy balance at the bus"],
    models: ["eps.balance-modes.l1", "solar.body-mounted.l1"], parameters: ["solar.conversionEfficiency", "loads.epsOverhead"],
    telemetry: ["eps.bus_power_from_array", "eps.load_served"],
    interfaces: [{ to: "battery", kind: "power", label: "charge/discharge" }, { to: "obc", kind: "data", label: "I²C housekeeping" }, { to: "obc", kind: "power", label: "switched 3.3/5 V rails" }],
    failureModes: ["Converter failure", "Latch-up on a switched rail", "MPPT stuck off the maximum power point"],
    envelopeMm: [90, 96, 12], representation: "PC/104-size board with converters and switches. " + generic,
  },
  {
    id: "battery", name: "Battery pack (2S Li-ion)", subsystem: "power", assemblyStep: 5,
    purpose: "Stores energy for eclipse and peak loads.",
    principles: ["Electrochemical energy storage", "Charge and discharge efficiency", "State of charge and state of health"],
    models: ["battery.energy.l1", "battery.thevenin.l2"], parameters: ["battery.nominalEnergy", "battery.socMin", "battery.socMax", "initial.soh"],
    telemetry: ["battery.soc", "battery.energy"],
    interfaces: [{ to: "eps", kind: "power", label: "battery bus" }, { to: "bms", kind: "data", label: "cell monitoring" }, { to: "thermal-heater-battery", kind: "thermal", label: "heater film" }],
    failureModes: ["Capacity fade", "Internal resistance rise", "Cell imbalance", "Charging below 0 °C"],
    envelopeMm: [90, 96, 24], representation: "Two 18650-format cells on a carrier board, about 20 Wh nominal. " + generic,
  },
  {
    id: "bms", name: "Battery management electronics", subsystem: "power", assemblyStep: 6,
    purpose: "Monitors cell voltages and temperature, protects against over- and under-voltage.",
    principles: ["Cell monitoring and protection thresholds"], models: ["battery.energy.l1", "battery.thevenin.l2"],
    parameters: ["battery.socMin", "battery.socMax"], telemetry: ["battery.soc"],
    interfaces: [{ to: "battery", kind: "data", label: "cell sense lines" }, { to: "obc", kind: "data", label: "I²C" }],
    failureModes: ["Sense-line fault", "Protection trip"], envelopeMm: [40, 20, 3], representation: "Protection IC area on the battery board. " + generic,
  },
  {
    id: "obc", name: "Onboard Computer", subsystem: "avionics", assemblyStep: 3,
    purpose: "Runs flight software: mode management, scheduling, housekeeping and fault detection.",
    principles: ["Discrete state machines", "Watchdog supervision"], models: ["eps.balance-modes.l1"], parameters: ["loads.obc", "operations.safeEntrySoc", "operations.recoverySoc"],
    telemetry: ["obc.mode"], interfaces: [{ to: "radio-uhf", kind: "data", label: "UART" }, { to: "adcs-reaction-wheels", kind: "data", label: "SPI/I²C" }, { to: "payload-hm", kind: "data", label: "SPI" }],
    failureModes: ["Single-event upset and reset", "Memory corruption"], envelopeMm: [90, 96, 10], representation: "PC/104-size processor board. " + generic,
  },
  {
    id: "radio-uhf", name: "UHF transceiver", subsystem: "comms", assemblyStep: 7,
    purpose: "Sends telemetry and receives commands during ground contacts.",
    principles: ["RF power amplification", "Free-space propagation (link budget in R3)"], models: ["eps.balance-modes.l1"],
    parameters: ["loads.radioReceive", "loads.radioTransmit", "loads.radioRfFraction", "operations.passesPerDay"], telemetry: ["obc.mode"],
    interfaces: [{ to: "antenna-uhf", kind: "rf", label: "coax" }, { to: "obc", kind: "data", label: "UART" }],
    failureModes: ["PA overheating", "Receiver desensitisation"], envelopeMm: [90, 96, 14], representation: "Board with RF shield can. " + generic,
  },
  {
    id: "antenna-uhf", name: "UHF tape antenna", subsystem: "comms", assemblyStep: 14,
    purpose: "Radiates and receives the UHF signal.",
    principles: ["Quarter-wave monopole elements in a turnstile"], models: [], parameters: [], telemetry: [],
    interfaces: [{ to: "radio-uhf", kind: "rf", label: "coax" }], failureModes: ["Deployment failure", "Burn-wire release failure"],
    envelopeMm: [100, 100, 6], representation: "End-cap board with four deployed tape-spring elements, each about a quarter wavelength (≈0.17 m at 437 MHz). " + generic,
  },
  {
    id: "adcs-reaction-wheels", name: "Reaction wheels", subsystem: "adcs", assemblyStep: 2,
    purpose: "Exchange angular momentum with the body to point it precisely.",
    principles: ["Conservation of angular momentum", "Rigid-body dynamics (R3)"], models: ["attitude.kinematic.l1"],
    parameters: ["loads.adcsPointing"], telemetry: [], interfaces: [{ to: "obc", kind: "data", label: "SPI/I²C" }, { to: "eps", kind: "power", label: "5 V" }],
    failureModes: ["Bearing wear", "Momentum saturation"], envelopeMm: [90, 96, 30], representation: "Three orthogonal wheels; pointing is kinematic in L1. " + generic,
  },
  {
    id: "adcs-magnetorquers", name: "Magnetorquers", subsystem: "adcs", assemblyStep: 2,
    purpose: "Create magnetic dipoles that react against Earth's field to detumble and desaturate wheels.",
    principles: ["Torque τ = m × B"], models: ["attitude.kinematic.l1"], parameters: ["loads.adcsSafe"], telemetry: [],
    interfaces: [{ to: "obc", kind: "data", label: "PWM drive" }], failureModes: ["Coil open circuit"],
    envelopeMm: [70, 10, 10], representation: "Two rods and one air-core coil. " + generic,
  },
  {
    id: "adcs-sun-sensors", name: "Sun sensors", subsystem: "adcs", assemblyStep: 15,
    purpose: "Measure the Sun direction in the body frame.",
    principles: ["Photodiode current ∝ cos θ"], models: ["attitude.kinematic.l1"], parameters: [], telemetry: [],
    interfaces: [{ to: "obc", kind: "data", label: "ADC" }], failureModes: ["Albedo contamination", "Bias"],
    envelopeMm: [10, 10, 3], representation: "Small sensors on each long face. " + generic,
  },
  {
    id: "payload-hm", name: "Health-monitoring payload", subsystem: "payload", assemblyStep: 8,
    purpose: "Samples bus voltages, currents and temperatures at high rate to study spacecraft health and energy autonomy.",
    principles: ["High-rate measurement", "Data provenance"], models: ["eps.balance-modes.l1"], parameters: ["loads.payload", "operations.payloadDuty"],
    telemetry: ["obc.mode"], interfaces: [{ to: "obc", kind: "data", label: "SPI" }, { to: "eps", kind: "power", label: "switched rail" }],
    failureModes: ["Payload overrun", "Data corruption"], envelopeMm: [90, 96, 16], representation: "Instrument board with a diagnostic sensor window on −Z. " + generic,
  },
  {
    id: "thermal-heater-battery", name: "Battery heater", subsystem: "thermal", assemblyStep: 6,
    purpose: "Keeps the battery above its minimum charge temperature.",
    principles: ["Joule heating", "Thermostat with hysteresis"], models: ["thermal.one-node.l1", "eps.balance-modes.l1"],
    parameters: ["thermal.heaterEnabled", "thermal.heaterPower", "thermal.heaterOnBelow", "thermal.heaterOffAbove"], telemetry: ["thermal.node_temperature"],
    interfaces: [{ to: "battery", kind: "thermal", label: "bonded film" }, { to: "eps", kind: "power", label: "switched rail" }],
    failureModes: ["Heater stuck on", "Thermostat failure"], envelopeMm: [70, 40, 0.3],
    representation: "Polyimide film heater. Off in the reference mission: a one-node model cannot represent battery heater energy realistically (correction 13.9). " + generic,
  },
  {
    id: "thermal-sensors", name: "Temperature sensors", subsystem: "thermal", assemblyStep: 16,
    purpose: "Measure battery, board and panel temperatures.",
    principles: ["Resistance or junction voltage vs temperature"], models: ["thermal.one-node.l1"], parameters: [], telemetry: ["thermal.node_temperature"],
    interfaces: [{ to: "obc", kind: "data", label: "ADC / 1-Wire" }], failureModes: ["Sensor bias", "Open circuit"],
    envelopeMm: [3, 3, 1], representation: "Small sensors on the battery and panels. The L1 model provides one node temperature only. " + generic,
  },
  {
    id: "harness", name: "Wiring harness", subsystem: "power", assemblyStep: 13,
    purpose: "Carries power and data between panels, boards and the antenna.",
    principles: ["Conductor resistance losses (lumped into conversion efficiency in L1)"], models: [], parameters: [], telemetry: [],
    interfaces: [{ to: "eps", kind: "power", label: "panel strings" }], failureModes: ["Connector fretting", "Chafed insulation"],
    envelopeMm: [80, 80, 300], representation: "Representative cable routes. " + generic,
  },
];

export const componentById = (id: string) => COMPONENTS.find((c) => c.id === id) ?? null;
