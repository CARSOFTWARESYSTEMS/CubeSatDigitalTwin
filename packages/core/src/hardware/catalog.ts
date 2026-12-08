// Package catalogue and part-class templates for CT-REF-3U hardware revision HW-A.
// Packages are generic industry outlines (EIA/JEDEC body sizes, typical values);
// no manufacturer part numbers. Masses are labelled estimates unless a reference is given.

export type BodyStyle =
  | "epoxy" | "ceramic" | "resistor" | "inductor" | "metal-lid" | "tantalum" | "connector-white" | "connector-black"
  | "header" | "shield" | "photodiode" | "rf-gold" | "thermistor";
export type LeadKind = "gull" | "end-cap" | "flat" | "pins" | "none";

export interface PackageSpec {
  id: string;
  label: string;
  /** Body length (board x), width (board y) and height above the board, mm. */
  body: readonly [number, number, number];
  leads: { kind: LeadKind; perSide?: number; sides?: 2 | 4; pitch?: number; span?: number };
  massG: number;
  style: BodyStyle;
  /** Pin-1 marker on the top face (ICs). */
  pin1?: boolean;
}

const P = (id: string, label: string, body: [number, number, number], leads: PackageSpec["leads"], massG: number, style: BodyStyle, pin1 = false): PackageSpec =>
  ({ id, label, body, leads, massG, style, pin1 });

/** Generic package outlines (typical body dimensions, mm). */
export const PACKAGES: Record<string, PackageSpec> = Object.fromEntries([
  P("C0402", "0402 multilayer ceramic capacitor", [1.0, 0.5, 0.5], { kind: "end-cap" }, 0.001, "ceramic"),
  P("R0402", "0402 thick-film resistor", [1.0, 0.5, 0.35], { kind: "end-cap" }, 0.0006, "resistor"),
  P("C0603", "0603 multilayer ceramic capacitor", [1.6, 0.8, 0.8], { kind: "end-cap" }, 0.004, "ceramic"),
  P("R0603", "0603 thick-film resistor", [1.6, 0.8, 0.45], { kind: "end-cap" }, 0.002, "resistor"),
  P("NTC0603", "0603 NTC thermistor", [1.6, 0.8, 0.8], { kind: "end-cap" }, 0.004, "thermistor"),
  P("C1206", "1206 multilayer ceramic capacitor", [3.2, 1.6, 1.6], { kind: "end-cap" }, 0.03, "ceramic"),
  P("R1206", "1206 thick-film resistor", [3.2, 1.6, 0.55], { kind: "end-cap" }, 0.01, "resistor"),
  P("F1206", "1206 chip fuse", [3.2, 1.6, 0.6], { kind: "end-cap" }, 0.01, "ceramic"),
  P("C1210", "1210 multilayer ceramic capacitor, 25 V class", [3.2, 2.5, 2.0], { kind: "end-cap" }, 0.06, "ceramic"),
  P("R2512", "2512 metal-strip current-sense resistor", [6.3, 3.2, 0.65], { kind: "end-cap" }, 0.04, "resistor"),
  P("CT7343", "7343 (D-case) polymer tantalum capacitor", [7.3, 4.3, 2.8], { kind: "end-cap" }, 0.5, "tantalum"),
  P("SOD123F", "SOD-123F diode", [2.8, 1.8, 1.0], { kind: "flat", perSide: 1, sides: 2, span: 3.7 }, 0.02, "epoxy"),
  P("SOT23", "SOT-23 (3 leads)", [2.9, 1.3, 1.0], { kind: "gull", perSide: 2, sides: 2, pitch: 1.9, span: 2.4 }, 0.008, "epoxy", true),
  P("SOT23-6", "SOT-23-6", [2.9, 1.6, 1.1], { kind: "gull", perSide: 3, sides: 2, pitch: 0.95, span: 2.8 }, 0.015, "epoxy", true),
  P("SOIC8", "SOIC-8", [4.9, 3.9, 1.5], { kind: "gull", perSide: 4, sides: 2, pitch: 1.27, span: 6.0 }, 0.08, "epoxy", true),
  P("TSSOP16", "TSSOP-16", [5.0, 4.4, 1.0], { kind: "gull", perSide: 8, sides: 2, pitch: 0.65, span: 6.4 }, 0.06, "epoxy", true),
  P("TSSOP20", "TSSOP-20", [6.5, 4.4, 1.0], { kind: "gull", perSide: 10, sides: 2, pitch: 0.65, span: 6.4 }, 0.08, "epoxy", true),
  P("DFN8-3.3", "DFN-8 3.3 × 3.3 mm power MOSFET", [3.3, 3.3, 0.8], { kind: "flat", perSide: 4, sides: 2, pitch: 0.65 }, 0.03, "epoxy", true),
  P("DFN6-2", "DFN-6 2 × 2 mm", [2.0, 2.0, 0.75], { kind: "flat", perSide: 3, sides: 2, pitch: 0.65 }, 0.01, "epoxy", true),
  P("QFN16-3", "QFN-16 3 × 3 mm", [3.0, 3.0, 0.9], { kind: "flat", perSide: 4, sides: 4, pitch: 0.5 }, 0.02, "epoxy", true),
  P("QFN24-4", "QFN-24 4 × 4 mm", [4.0, 4.0, 0.9], { kind: "flat", perSide: 6, sides: 4, pitch: 0.5 }, 0.04, "epoxy", true),
  P("QFN32-5", "QFN-32 5 × 5 mm", [5.0, 5.0, 0.9], { kind: "flat", perSide: 8, sides: 4, pitch: 0.5 }, 0.06, "epoxy", true),
  P("LGA12-2", "LGA-12 2 × 2 mm sensor", [2.0, 2.0, 1.0], { kind: "none" }, 0.01, "epoxy", true),
  P("LGA14-3", "LGA-14 3 × 2.5 mm sensor", [3.0, 2.5, 0.86], { kind: "none" }, 0.02, "epoxy", true),
  P("LQFP48", "LQFP-48 7 × 7 mm", [7.0, 7.0, 1.4], { kind: "gull", perSide: 12, sides: 4, pitch: 0.5, span: 9.0 }, 0.2, "epoxy", true),
  P("LQFP100", "LQFP-100 14 × 14 mm", [14.0, 14.0, 1.4], { kind: "gull", perSide: 25, sides: 4, pitch: 0.5, span: 16.0 }, 0.65, "epoxy", true),
  P("IND6", "Shielded power inductor 6 × 6 × 3 mm", [6.0, 6.0, 3.0], { kind: "flat", perSide: 1, sides: 2 }, 0.5, "inductor"),
  P("IND4", "Shielded power inductor 4 × 4 × 2 mm", [4.0, 4.0, 2.0], { kind: "flat", perSide: 1, sides: 2 }, 0.15, "inductor"),
  P("XTAL3225", "3.2 × 2.5 mm SMD crystal", [3.2, 2.5, 0.8], { kind: "none" }, 0.03, "metal-lid"),
  P("TCXO2520", "2.5 × 2.0 mm TCXO", [2.5, 2.0, 0.8], { kind: "none" }, 0.02, "metal-lid"),
  P("SAW3", "3 × 3 mm ceramic SAW filter", [3.0, 3.0, 1.2], { kind: "none" }, 0.03, "ceramic"),
  P("PD-SMD", "Silicon photodiode, ceramic SMD package with window", [5.0, 4.0, 1.2], { kind: "none" }, 0.1, "photodiode"),
  P("WTB4", "4-pin wire-to-board connector, 1.25 mm pitch", [6.75, 4.25, 4.25], { kind: "pins", perSide: 4, sides: 2, pitch: 1.25 }, 0.1, "connector-white"),
  P("WTB6", "6-pin wire-to-board connector, 1.25 mm pitch", [9.25, 4.25, 4.25], { kind: "pins", perSide: 6, sides: 2, pitch: 1.25 }, 0.14, "connector-white"),
  P("SWD10", "2 × 5 debug header, 1.27 mm pitch", [6.35, 3.81, 3.0], { kind: "pins", perSide: 5, sides: 2, pitch: 1.27 }, 0.3, "connector-black"),
  P("MMCX", "MMCX RF jack, board mount", [4.85, 4.85, 4.6], { kind: "none" }, 0.4, "rf-gold"),
  P("HDR2x26", "2 × 26 stack-through header, 2.54 mm pitch", [66.04, 5.08, 8.5], { kind: "pins", perSide: 26, sides: 2, pitch: 2.54 }, 5.5, "header"),
  P("SHIELD40x30", "Tin-plated steel RF shield can, 40 × 30 × 5 mm", [40.0, 30.0, 5.0], { kind: "none" }, 3.0, "shield"),
].map((p) => [p.id, p]));

export type ValueProvenance = "assumption" | "cited" | "derived" | "estimate" | "measured";

export interface ClassTemplate {
  /** Inspector "Physics" tab. */
  principles: string[];
  /** Inspector "Mathematics" tab (KaTeX). */
  equations: { label: string; tex: string }[];
  failureModes: string[];
  /** Typical operating ranges for the generic class (labelled assumptions). */
  operating: Record<string, { value: string; provenance: ValueProvenance; note?: string }>;
  /** Behavioural fidelity now and target; visual target. */
  b: [number, number];
  v: [number, number];
  phase: "H1" | "H2" | "H3" | "H4";
  behaviour: string;
  firmware?: string;
  construction?: string;
}

const T = (t: Partial<ClassTemplate> & Pick<ClassTemplate, "principles">): ClassTemplate => ({
  equations: [], failureModes: [], operating: {}, b: [0, 0], v: [3, 3], phase: "H1", behaviour: "Geometry only: no behavioural model.", ...t,
});

const tempIndustrial = { value: "−40 to +85 °C", provenance: "assumption" as const, note: "Typical industrial grade for the generic class" };
const tempAuto = { value: "−40 to +125 °C", provenance: "assumption" as const, note: "Typical for the generic class" };

/** Templates keyed by part class. Statements are textbook physics for the generic class, not a specific product. */
export const CLASS_TEMPLATES: Record<string, ClassTemplate> = {
  mlcc: T({
    principles: ["Charge stored between interleaved electrodes in a ceramic dielectric", "Displacement current: the capacitor passes AC ripple and blocks DC", "Class II dielectrics lose capacitance with DC bias and temperature"],
    equations: [{ label: "Current–voltage", tex: "i = C\\,\\frac{dv}{dt}" }, { label: "Stored energy", tex: "E = \\tfrac{1}{2} C V^2" }, { label: "Impedance", tex: "Z = \\mathrm{ESR} + \\frac{1}{j\\omega C} + j\\omega\\,\\mathrm{ESL}" }],
    failureModes: ["Flex cracking from board bending → short or open", "Capacitance loss under DC bias (Class II)", "Dielectric breakdown above rated voltage"],
    operating: { temperature: { value: "−55 to +125 °C", provenance: "assumption", note: "X7R class" } }, b: [0, 3], v: [3, 3], phase: "H2",
    behaviour: "Planned (H2): ideal C with ESR for ripple and loss in the MPPT and regulator models.",
    construction: "Stacked metal electrode layers in a sintered ceramic body with tin-plated nickel end terminations (generic construction).",
  }),
  resistor: T({
    principles: ["Ohmic conduction in a resistive film", "Joule heating", "Voltage division and pull-up/pull-down biasing"],
    equations: [{ label: "Ohm's law", tex: "v = R\\,i" }, { label: "Dissipation", tex: "P = i^2 R = v^2 / R" }, { label: "Divider", tex: "V_\\mathrm{out} = V_\\mathrm{in}\\,\\frac{R_2}{R_1 + R_2}" }],
    failureModes: ["Open circuit after overstress", "Resistance drift with temperature and age"], operating: { temperature: tempAuto }, b: [0, 2], phase: "H2",
    behaviour: "Planned (H2): ideal resistor in the housekeeping and divider models.",
  }),
  shunt: T({
    principles: ["Current measurement by the voltage across a low-value resistor", "Kelvin (four-terminal) sensing removes lead resistance"],
    equations: [{ label: "Sense voltage", tex: "V_\\mathrm{sense} = I\\,R_\\mathrm{shunt}" }, { label: "Loss", tex: "P = I^2 R_\\mathrm{shunt}" }],
    failureModes: ["Solder-joint fatigue changes the effective resistance", "Thermal drift (temperature coefficient)"], operating: { temperature: tempAuto }, b: [0, 2], phase: "H2",
    behaviour: "Planned (H2): sense voltage and quantisation feed the housekeeping telemetry model.",
  }),
  inductor: T({
    principles: ["Faraday induction: a changing current induces an opposing voltage", "Magnetic energy stored in the core's air gap", "Core saturation limits the usable current"],
    equations: [{ label: "Faraday", tex: "v = L\\,\\frac{di}{dt}" }, { label: "Stored energy", tex: "E = \\tfrac{1}{2} L I^2" }, { label: "Buck ripple", tex: "\\Delta I_L = \\frac{V_\\mathrm{in}\\,D\\,(1-D)}{L\\,f_\\mathrm{sw}}" }, { label: "Winding loss", tex: "P_\\mathrm{DCR} = I_\\mathrm{rms}^2\\,R_\\mathrm{DCR}" }],
    failureModes: ["Saturation at excessive current → current spike", "Overheating from winding (DCR) and core loss", "Mechanical cracking of the ferrite under vibration"],
    operating: { temperature: tempAuto }, b: [0, 3], phase: "H2",
    behaviour: "Planned (H2): averaged and switched buck models use L, DCR and the saturation current as parameters.",
    construction: "Copper winding on a ferrite drum core inside a magnetic shield (generic construction; layer details conceptual).",
  }),
  mosfet: T({
    principles: ["Field-effect conduction controlled by gate voltage", "Conduction loss in the on-resistance", "Switching loss during voltage and current transitions"],
    equations: [{ label: "Conduction loss", tex: "P_\\mathrm{cond} = I_\\mathrm{rms}^2\\,R_\\mathrm{DS(on)}" }, { label: "Switching loss", tex: "P_\\mathrm{sw} \\approx \\tfrac{1}{2} V_\\mathrm{in} I_\\mathrm{out} (t_r + t_f) f_\\mathrm{sw}" }],
    failureModes: ["Gate-oxide breakdown from overvoltage", "Single-event burnout (radiation) at high drain voltage", "Thermal runaway when cooling is insufficient"],
    operating: { temperature: { value: "−55 to +150 °C junction", provenance: "assumption" } }, b: [0, 3], phase: "H2",
    behaviour: "Planned (H2): ideal switch with R_DS(on) and transition times in the converter models.",
    construction: "Vertical power MOSFET die soldered to an exposed copper pad, moulded in epoxy (die internals conceptual).",
  }),
  "diode-tvs": T({
    principles: ["Avalanche breakdown clamps transient overvoltage"], equations: [{ label: "Clamp", tex: "V \\le V_\\mathrm{clamp} \\text{ for } I \\le I_\\mathrm{pp}" }],
    failureModes: ["Short circuit after energy overstress"], operating: { temperature: tempAuto }, b: [0, 2], phase: "H2", behaviour: "Planned (H2): clamp in the input-protection model.",
  }),
  "diode-bypass": T({
    principles: ["Forward-biased when its cell is shaded, so the string current bypasses the cell", "Prevents reverse-bias hot spots"],
    equations: [{ label: "Diode law", tex: "I = I_0\\left(e^{V/(n V_T)} - 1\\right)" }],
    failureModes: ["Open diode → hot spot on a shaded cell", "Short diode → loss of one cell's voltage"], b: [0, 3], v: [2, 2], phase: "H2",
    behaviour: "Planned (H2): part of the 6S string model with partial shading.",
  }),
  "gate-driver": T({
    principles: ["Charges and discharges the MOSFET gate capacitance quickly", "Dead time prevents shoot-through of the half bridge"],
    equations: [{ label: "Gate drive power", tex: "P = Q_g\\,V_\\mathrm{drv}\\,f_\\mathrm{sw}" }],
    failureModes: ["Shoot-through if dead time is lost", "Undervoltage lockout trips on low supply"], operating: { temperature: tempAuto }, b: [0, 2], phase: "H2",
    behaviour: "Planned (H2): duty cycle from the firmware P&O tracker drives the averaged buck model.",
  }),
  "ideal-diode": T({
    principles: ["A controller turns a MOSFET on while current flows forward and off when it reverses", "Lower drop than a Schottky diode (ORing of four channels)"],
    equations: [{ label: "Forward drop", tex: "V_F = I\\,R_\\mathrm{DS(on)}" }],
    failureModes: ["Reverse current if the controller fails", "Controller stuck off → channel lost"], operating: { temperature: tempAuto }, b: [0, 2], phase: "H2",
    behaviour: "Planned (H2): reverse-current blocking state in the power-path model.",
  }),
  "sense-amp": T({
    principles: ["Differential amplification of a small shunt voltage", "High common-mode rejection"],
    equations: [{ label: "Output", tex: "V_\\mathrm{out} = G\\,I\\,R_\\mathrm{shunt} + V_\\mathrm{offset}" }],
    failureModes: ["Offset drift → current reading bias", "Saturation at overcurrent"], operating: { temperature: tempAuto }, b: [0, 2], phase: "H2",
    behaviour: "Planned (H2): gain, offset and noise feed SYNTHETIC housekeeping telemetry.",
  }),
  "buck-regulator": T({
    principles: ["Switch-mode step-down conversion: the inductor's average voltage is zero in steady state", "Feedback loop holds the output at the set point"],
    equations: [{ label: "Ideal conversion", tex: "V_\\mathrm{out} = D\\,V_\\mathrm{in}" }, { label: "Efficiency", tex: "\\eta = \\frac{P_\\mathrm{out}}{P_\\mathrm{out} + P_\\mathrm{loss}}" }],
    failureModes: ["Output overvoltage if feedback opens", "Loss of regulation at low input (dropout)"], operating: { temperature: tempAuto }, b: [0, 3], phase: "H2",
    behaviour: "Planned (H2): averaged regulator with an efficiency curve; L1 treats loads as bus-side power.",
  }),
  "load-switch": T({
    principles: ["MOSFET switch with current limit and fault flag", "Latch-off and retry after overcurrent"],
    equations: [{ label: "Trip", tex: "I > I_\\mathrm{lim} \\Rightarrow \\text{off (latch or retry)}" }],
    failureModes: ["Latch-up of the load (single-event latch-up) trips the switch", "Switch stuck on → no protection"], operating: { temperature: tempAuto }, b: [0, 2], phase: "H2",
    behaviour: "Planned (H2): trip, latch and retry state machine per channel (LSW1–LSW6).",
  }),
  adc: T({
    principles: ["Successive-approximation or sigma-delta conversion", "Quantisation to N bits against a reference voltage"],
    equations: [{ label: "Code", tex: "\\text{code} = \\left\\lfloor \\frac{V_\\mathrm{in}}{V_\\mathrm{ref}}\\,2^N \\right\\rfloor" }, { label: "LSB", tex: "\\mathrm{LSB} = V_\\mathrm{ref}/2^N" }],
    failureModes: ["Reference drift → gain error on every channel", "Single-event upset corrupts a reading"], operating: { temperature: tempIndustrial }, b: [0, 2], phase: "H2",
    behaviour: "Planned (H2): quantisation and noise on SYNTHETIC housekeeping channels.",
  }),
  mcu: T({
    principles: ["Stored-program digital computer", "Deterministic tasks scheduled against a clock", "Peripherals (I²C, SPI, UART, ADC, timers) interface the physical world"],
    equations: [{ label: "Dynamic power", tex: "P \\approx \\alpha\\,C\\,V^2 f" }],
    failureModes: ["Single-event upset → corrupted state (watchdog reset)", "Single-event latch-up → overcurrent (load-switch trip)", "Software fault → mode-machine stall"],
    operating: { temperature: tempIndustrial }, b: [0, 2], phase: "H3",
    behaviour: "Planned (H3): firmware behaviour model (tasks, modes, telemetry), not instruction-level emulation.",
    firmware: "Representative flight software: HAL, drivers, scheduler, mode machine, telemetry. Modelled as behaviour in H3; no firmware binary is executed.",
  }),
  crystal: T({
    principles: ["Piezoelectric quartz resonance sets the clock frequency"], equations: [{ label: "Series resonance", tex: "f_s = \\frac{1}{2\\pi\\sqrt{L_m C_m}}" }],
    failureModes: ["Frequency drift with temperature and age", "No start-up (insufficient drive)"], operating: { temperature: tempIndustrial }, b: [0, 0], phase: "H3",
  }),
  memory: T({
    principles: ["Non-volatile storage (NOR flash: charge trapped on a floating gate; FRAM: ferroelectric polarisation)"],
    equations: [{ label: "Capacity", tex: "\\text{bits} = 2^{\\text{address bits}} \\times \\text{word width}" }],
    failureModes: ["Bit flips from radiation (mitigated by EDAC)", "Wear-out after many erase cycles (flash)"], operating: { temperature: tempIndustrial }, b: [0, 2], phase: "H3",
    behaviour: "Planned (H3): storage and data-volume model.",
  }),
  supervisor: T({
    principles: ["Watchdog timer resets the processor if software stops servicing it", "Voltage supervisor holds reset while the supply is low"],
    equations: [{ label: "Reset", tex: "t_\\mathrm{since\\,kick} > t_\\mathrm{WD} \\Rightarrow \\text{reset}" }],
    failureModes: ["Spurious resets", "Failure to reset (stuck)"], operating: { temperature: tempIndustrial }, b: [0, 2], phase: "H3",
    behaviour: "Planned (H3): timeout → reset in the OBC behaviour model.",
  }),
  ldo: T({
    principles: ["Linear regulation: a pass transistor drops the excess voltage"], equations: [{ label: "Loss", tex: "P = (V_\\mathrm{in} - V_\\mathrm{out})\\,I" }],
    failureModes: ["Thermal shutdown", "Dropout at low input"], operating: { temperature: tempAuto }, b: [0, 2], phase: "H3",
  }),
  connector: T({
    principles: ["Separable electrical contact between assemblies", "Contact resistance and current rating per pin"],
    equations: [{ label: "Contact loss", tex: "P = I^2 R_\\mathrm{contact}" }],
    failureModes: ["Intermittent contact under vibration", "Mis-mating (keyed housings prevent it)"], operating: { temperature: tempAuto }, b: [0, 0], phase: "H1",
    behaviour: "Structural and electrical interface only: no independent dynamic model. Its pins carry the interface table's nets.",
  }),
  header: T({
    principles: ["Board-to-board bus through stack-through headers (two 52-pin headers, LibreCube-style)", "Power and data shared by every board in the stack"],
    equations: [{ label: "Pin current sharing", tex: "I_\\mathrm{pin} = I_\\mathrm{rail} / n_\\mathrm{pins}" }],
    failureModes: ["Bent pin during integration", "Fretting corrosion"], b: [0, 2], phase: "H1",
    behaviour: "Interface only. The CT-REF-3U pin map is published in the registry (stack bus).",
  }),
  "rf-transceiver": T({
    principles: ["Digital modulation and frequency synthesis", "Receiver sensitivity sets the weakest decodable signal"],
    equations: [{ label: "Received power", tex: "P_r = P_t + G_t + G_r - L_\\mathrm{fs} - L_\\mathrm{misc}" }, { label: "Free-space loss", tex: "L_\\mathrm{fs} = 20\\log_{10}\\!\\left(\\frac{4\\pi d}{\\lambda}\\right)" }],
    failureModes: ["Frequency drift", "Lock-up (watchdog recovery)"], operating: { temperature: tempIndustrial }, b: [0, 3], phase: "H4",
    behaviour: "Planned (H4): link budget with ground visibility; power drawn per mode in L1 (loads.radioReceive / radioTransmit).",
  }),
  pa: T({
    principles: ["RF power amplification with finite efficiency; the rest is heat"], equations: [{ label: "Efficiency", tex: "\\eta_\\mathrm{PA} = P_\\mathrm{RF}/P_\\mathrm{DC}" }],
    failureModes: ["Overheating during long transmissions", "Damage from high VSWR"], operating: { temperature: tempIndustrial }, b: [0, 3], phase: "H4",
    behaviour: "Planned (H4): RF fraction of transmit power (L1 parameter loads.radioRfFraction) as heat input.",
  }),
  "rf-passive": T({
    principles: ["Frequency-selective filtering and impedance matching to 50 Ω"], equations: [{ label: "Return loss", tex: "RL = -20\\log_{10}|\\Gamma|" }],
    failureModes: ["Detuning with temperature"], b: [0, 2], phase: "H4",
  }),
  shield: T({
    principles: ["A grounded conductive enclosure reflects and absorbs electromagnetic fields"], equations: [{ label: "Skin depth", tex: "\\delta = \\sqrt{\\frac{2\\rho}{\\omega\\mu}}" }],
    failureModes: ["Lid detachment under vibration"], b: [0, 0], phase: "H4", behaviour: "Structural: no dynamic model.",
  }),
  photodiode: T({
    principles: ["Photocurrent proportional to absorbed irradiance", "Cosine response to the Sun angle"],
    equations: [{ label: "Photocurrent", tex: "I = I_0 \\max(0,\\cos\\theta)" }],
    failureModes: ["Albedo contamination (Earth-reflected light)", "Window degradation"], operating: { temperature: tempIndustrial }, b: [0, 2], phase: "H3",
    behaviour: "Planned (H3): SYNTHETIC measurement from the engine's face incidence cos θ.",
  }),
  thermistor: T({
    principles: ["Semiconductor resistance falls with temperature (NTC)"], equations: [{ label: "Beta model", tex: "R(T) = R_{25}\\,e^{B\\left(\\frac{1}{T} - \\frac{1}{298.15}\\right)}" }],
    failureModes: ["Detachment from the measured surface → wrong reading", "Open circuit"], operating: { temperature: tempAuto }, b: [0, 2], phase: "H4",
    behaviour: "Planned (H4): reads its thermal node in the multi-node model.",
  }),
  fuse: T({
    principles: ["Melts at sustained overcurrent, isolating a shorted pack"], equations: [{ label: "Melting integral", tex: "\\int i^2\\,dt \\ge I^2t_\\mathrm{melt}" }],
    failureModes: ["Nuisance opening", "Failure to open"], b: [0, 2], phase: "H2",
  }),
  "bms-ic": T({
    principles: ["Monitors each cell voltage and pack current", "Opens the protection FETs outside safe limits", "Passive balancing bleeds the higher cell"],
    equations: [{ label: "Protection", tex: "V_\\mathrm{cell} \\notin [V_\\mathrm{UV}, V_\\mathrm{OV}] \\Rightarrow \\text{open FETs}" }],
    failureModes: ["Sense-line open → unprotected cell", "False trip → bus dropout"], operating: { temperature: tempIndustrial }, b: [2, 2], phase: "H2",
    behaviour: "Mission engine (L1): SOC window only (battery.socMin/socMax). Circuit and BMS model (battery.thevenin.l2): protection state machine with CC/CV charging, over- and under-voltage, over-current (latched), over-temperature and cold-charge faults with hysteresis; thresholds are a research configuration, not this IC's data. Implemented and numerically verified; not experimentally compared.",
  }),
  "li-ion-cell": T({
    principles: ["Lithium ions shuttle between graphite anode and metal-oxide cathode", "Terminal voltage = open-circuit voltage − polarisation", "Capacity fades with cycling and temperature"],
    equations: [{ label: "Energy (L1)", tex: "\\frac{dE}{dt} = \\eta_c P_\\mathrm{chg} - P_\\mathrm{dis}/\\eta_d" }, { label: "ECM (H2)", tex: "V = \\mathrm{OCV}(\\mathrm{SOC},T) - I R_0 - V_{RC}" }, { label: "Coulomb counting", tex: "\\mathrm{SOC}(t) = \\mathrm{SOC}_0 - \\frac{1}{Q}\\int I\\,dt" }],
    failureModes: ["Over-discharge → copper dissolution", "Over-charge → lithium plating, thermal runaway", "Cold charging → plating"],
    operating: { temperature: { value: "0 to +45 °C charge; −20 to +60 °C discharge", provenance: "assumption", note: "Generic Li-ion limits" }, voltage: { value: "3.0–4.2 V per cell", provenance: "assumption" } },
    b: [3, 3], v: [2, 2], phase: "H2", behaviour: "Mission engine (L1): energy reservoir (battery.energy.l1). Circuit and BMS model (battery.thevenin.l2): Thevenin cell with one RC pair and a representative OCV (published electrode potentials of another cell, PyBaMM Chen2020). Implemented and numerically verified; not experimentally compared.",
    construction: "Spirally wound jelly roll (cathode, separator, anode, current collectors) in a nickel-plated steel can with a safety vent cap (generic; layer details conceptual).",
  }),
  heater: T({
    principles: ["Joule heating in a resistive foil", "Thermostat with hysteresis keeps the pack above its charge limit"],
    equations: [{ label: "Heat", tex: "P = V^2/R" }, { label: "Control", tex: "T < T_\\mathrm{on} \\Rightarrow \\text{on};\\; T > T_\\mathrm{off} \\Rightarrow \\text{off}" }],
    failureModes: ["Stuck-on → battery overheating and energy drain", "Open element"], b: [2, 3], v: [2, 2], phase: "H4",
    behaviour: "L1: heater power with on/off thresholds (thermal.heater*). Planned (H4): multi-node placement.",
  }),
  "solar-cell": T({
    principles: ["Photovoltaic effect in three stacked junctions (InGaP/GaAs/Ge)", "Series string adds voltage; current set by the weakest cell", "Output falls with temperature (voltage coefficient)"],
    equations: [{ label: "L1 face power", tex: "P = G\\,A\\,\\eta\\,\\max(0,\\cos\\theta)" }, { label: "Single-diode (H2)", tex: "I = I_\\mathrm{ph} - I_0\\left(e^{\\frac{V + I R_s}{n V_T}} - 1\\right) - \\frac{V + I R_s}{R_\\mathrm{sh}}" }],
    failureModes: ["Coverglass crack", "Interconnect fatigue from thermal cycling", "Radiation degradation of current"],
    operating: { temperature: { value: "−100 to +100 °C (typical qualification range of the class)", provenance: "assumption" } },
    b: [2, 3], v: [2, 3], phase: "H2", behaviour: "L1: body-mounted area × efficiency × cos θ. Planned (H2): single-diode model fitted to the published 3G30-class points.",
    construction: "Triple-junction InGaP/GaAs/Ge on germanium with coverglass on adhesive, welded interconnects and a bypass diode (published build-up; layer thicknesses conceptual).",
  }),
  "reaction-wheel": T({
    principles: ["Conservation of angular momentum: wheel speed change torques the body the other way", "Brushless DC motor: torque proportional to current"],
    equations: [{ label: "Momentum", tex: "h_w = I_w\\,\\omega_w" }, { label: "Motor torque", tex: "\\tau = k_t\\,i" }, { label: "Body reaction", tex: "\\dot{\\mathbf h}_\\mathrm{body} = -\\dot{\\mathbf h}_w + \\boldsymbol\\tau_\\mathrm{ext}" }],
    failureModes: ["Bearing degradation → friction rise", "Saturation (maximum speed) → momentum dumping needed", "Driver failure"],
    operating: { temperature: { value: "−20 to +60 °C", provenance: "assumption" } }, b: [0, 4], v: [2, 3], phase: "H3",
    behaviour: "L1: attitude is kinematic (no wheel dynamics). Planned (H3): rigid body + wheels, opt-in.",
    construction: "Flywheel on a shaft with ball bearings, brushless outer-rotor motor with Hall sensors, in a sealed aluminium housing (representative).",
  }),
  "torquer-rod": T({
    principles: ["Current in a coil creates a magnetic dipole; a ferromagnetic core multiplies it", "Torque from the dipole in Earth's magnetic field"],
    equations: [{ label: "Dipole", tex: "m = \\mu_\\mathrm{eff}\\,N I A" }, { label: "Torque", tex: "\\boldsymbol\\tau = \\mathbf m \\times \\mathbf B" }],
    failureModes: ["Open winding", "Residual core magnetisation disturbs the magnetometer"], b: [0, 3], v: [2, 3], phase: "H3",
    behaviour: "Planned (H3): dipole and torque with the tilted-dipole field model.",
  }),
  "air-coil": T({
    principles: ["Planar coil dipole without a core"], equations: [{ label: "Dipole", tex: "m = N I A" }, { label: "Torque", tex: "\\boldsymbol\\tau = \\mathbf m \\times \\mathbf B" }],
    failureModes: ["Open winding", "Insulation breakdown"], b: [0, 3], v: [2, 3], phase: "H3",
  }),
  "motor-driver": T({
    principles: ["Three-phase commutation of a brushless motor from Hall-sensor position"], equations: [{ label: "Back-EMF", tex: "e = k_e\\,\\omega" }],
    failureModes: ["Overcurrent shutdown", "Hall-sensor fault"], operating: { temperature: tempAuto }, b: [0, 2], phase: "H3",
  }),
  "h-bridge": T({
    principles: ["Four switches drive current in either direction through a coil (PWM)"], equations: [{ label: "Average current", tex: "\\bar I = \\frac{D\\,V}{R_\\mathrm{coil}}" }],
    failureModes: ["Shoot-through", "Stuck output → constant dipole"], operating: { temperature: tempAuto }, b: [0, 2], phase: "H3",
  }),
  magnetometer: T({
    principles: ["Magnetoresistive or Hall sensing of the local magnetic field vector"], equations: [{ label: "Measurement", tex: "\\tilde{\\mathbf B} = S\\,\\mathbf B + \\mathbf b + \\boldsymbol\\nu" }],
    failureModes: ["Bias from nearby currents and magnetised parts", "Saturation"], operating: { temperature: tempIndustrial }, b: [0, 2], phase: "H3",
    behaviour: "Planned (H3): SYNTHETIC measurement model (scale, bias, noise).",
  }),
  imu: T({
    principles: ["MEMS gyroscope: Coriolis force on a vibrating proof mass"], equations: [{ label: "Measurement", tex: "\\tilde{\\boldsymbol\\omega} = \\boldsymbol\\omega + \\mathbf b(t) + \\boldsymbol\\nu" }],
    failureModes: ["Bias instability", "Saturation"], operating: { temperature: tempIndustrial }, b: [0, 2], phase: "H3",
    behaviour: "Planned (H3): SYNTHETIC rate measurement with bias random walk.",
  }),
  antenna: T({
    principles: ["Quarter-wave monopoles fed in phase quadrature form a turnstile (circular polarisation)", "Tape springs store elastic energy and deploy when the restraint is released"],
    equations: [{ label: "Element length", tex: "\\ell \\approx \\lambda/4 = \\frac{c}{4 f}" }],
    failureModes: ["Partial deployment", "Detuning from nearby structure"], b: [0, 2], v: [2, 2], phase: "H4",
    behaviour: "Planned (H4): deployment event and pattern model with cited sources.",
  }),
  "burn-resistor": T({
    principles: ["Joule heating melts a restraint line to release a deployable"], equations: [{ label: "Energy", tex: "E = \\frac{V^2}{R}\\,t" }],
    failureModes: ["Line does not melt (low voltage)", "Premature release"], b: [0, 2], phase: "H4",
    behaviour: "Planned (H4): release event behind inhibit INH-5.",
  }),
  structural: T({
    principles: ["Carries launch loads and provides the dispenser interface", "Conducts heat between assemblies"],
    equations: [{ label: "Mass", tex: "m = \\rho V" }, { label: "Axial stress", tex: "\\sigma = F/A" }],
    failureModes: ["Galling of rails in the dispenser", "Fastener loosening under vibration"], b: [0, 2], v: [2, 2], phase: "H1",
    behaviour: "Structural, no independent dynamic model. Contributes to the bottom-up mass properties (H1).",
  }),
  fastener: T({
    principles: ["Preload clamps joints; friction resists slip"], equations: [{ label: "Preload", tex: "F \\approx \\frac{T}{K d}" }],
    failureModes: ["Loss of preload under vibration (thread-locker used)"], b: [0, 0], v: [2, 2], phase: "H1",
    behaviour: "Structural, no independent dynamic model.",
  }),
  switch: T({
    principles: ["A mechanical plunger opens or closes the power path"], equations: [{ label: "Inhibit", tex: "\\text{depressed} \\Rightarrow \\text{power path open}" }],
    failureModes: ["Switch fails closed (one inhibit lost)", "Switch fails open (no power after deployment)"], b: [0, 2], v: [2, 2], phase: "H2",
    behaviour: "Planned (H2): inhibit logic and pre-launch reset (CDS 2.3.2).",
  }),
  spring: T({
    principles: ["Compressed spring plunger separates adjacent CubeSats after deployment (CDS 2.2.14)"], equations: [{ label: "Hooke", tex: "F = k\\,x" }],
    failureModes: ["Seized plunger"], b: [0, 0], v: [2, 2], phase: "H1", behaviour: "Structural, no dynamic model.",
  }),
  cable: T({
    principles: ["Conductor resistance causes voltage drop and heat", "Twisted pairs and shields reduce interference"],
    equations: [{ label: "Resistance", tex: "R = \\rho \\ell / A" }, { label: "Loss", tex: "P = I^2 R" }],
    failureModes: ["Chafing on sharp edges", "Connector back-out"], b: [1, 2], v: [2, 2], phase: "H1",
    behaviour: "L1 lumps conductor loss into solar.conversionEfficiency. Planned (H2): I²R per route.",
  }),
  coax: T({
    principles: ["Guided TEM wave in a 50 Ω coaxial line"], equations: [{ label: "Loss", tex: "L = \\alpha\\,\\ell \\;\\text{(dB)}" }],
    failureModes: ["Kinking changes impedance", "Connector damage"], b: [0, 2], v: [2, 2], phase: "H4",
  }),
  board: T({
    principles: ["Copper layers on FR-4 route power and signals between parts", "Copper planes spread heat"],
    equations: [{ label: "Trace resistance", tex: "R = \\rho\\,\\ell/(w\\,t)" }],
    failureModes: ["Delamination from thermal cycling", "Via cracking"], b: [0, 2], v: [3, 3], phase: "H1",
  }),
  sensor: T({
    principles: ["Optical sensor head with a protective window"], equations: [], failureModes: ["Window contamination"], b: [0, 2], v: [2, 2], phase: "H4",
  }),
  generic: T({ principles: ["See the parent assembly"] }),
};

/** Sources the hardware registry cites (referenceSources keys). Facts are cited; no file is redistributed. */
export const HARDWARE_REFERENCES: Record<string, string> = {
  "CDS14.1": "Cal Poly, CubeSat Design Specification Rev. 14.1 (CP-CDS-R14.1, 2022)",
  "AZUR-3G30-4x8": "AZUR SPACE, TJ 3G30-Advanced (4x8) data sheet (2025). Values cited; the data sheet is not redistributed.",
  PC104: "PC/104 Embedded Consortium, PC/104 Specification Version 2.6 (2008)",
  "LIBRECUBE-BOARD": "LibreCube, Board Specification (v1.1)",
  "SOA-POWER": "NASA Ames, State-of-the-Art of Small Spacecraft Technology (2026 edition), Power chapter",
};
