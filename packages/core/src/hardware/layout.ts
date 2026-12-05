// CT-REF-3U hardware revision HW-A: mechanical layout and board layouts.
// Body frame, millimetres: +Z long axis (antenna end), ±X/±Y long faces, origin at the
// geometric centre. Board-local frame: origin at the board centre, x along body X,
// y along body Y, z up from the top copper. Values are design choices of this
// educational reference design unless a standard is cited.

/** CubeSat Design Specification Rev 14.1 values used by the structure [CDS14.1]. */
export const CDS = {
  envelopeMm: [100.0, 100.0, 340.5] as const,
  railWidthMm: 8.5, railEdgeRadiusMm: 1.0, railEndContactMm: 6.5, maxProtrusionMm: 6.5,
  massLimitKg3U: 6.0, comLimitXYMm: 20, comLimitZMm: 70,
};

/** PC/104 module outline and hole pattern [PC104], LibreCube stack values [LIBRECUBE-BOARD]. */
export const PC104 = {
  /** First coordinate (long side, along body X) × second (along body Y). */
  lengthMm: 95.89, widthMm: 90.17, thicknessMm: 1.57,
  holeDiameterMm: 3.18, padDiameterMm: 6.35,
  /** Hole centres from the bus-connector corner (first, second coordinate). */
  holesFromCornerMm: [[5.08, 5.08], [5.08, 85.09], [90.81, 8.89], [90.81, 82.55]] as const,
  cornerReliefMm: 2.0,
  pitchMm: 16, topHeightMm: 8.5, bottomHeightMm: 4.5,
};

/** Hole centres in board-local coordinates (origin at the board centre). */
export const PC104_HOLES: readonly [number, number][] = PC104.holesFromCornerMm.map(([a, b]) => [a - PC104.lengthMm / 2, b - PC104.widthMm / 2] as [number, number]);

export const STRUCTURE = {
  halfOuter: 50, railLeg: 8.5, railWall: 2.0, railFootLength: 8, railLength: 340.5,
  sideFrameThickness: 1.5, ribWidth: 8, endPlateThickness: 3, endPlateRecess: 2,
  /** Inner face of the −Z and +Z end plates. */
  endPlateInnerZ: 165.25,
  rodDiameter: 3.0, spacerOuterDiameter: 5.0, nutAcrossFlats: 5.5, nutHeight: 2.4,
  ribZ: [-56.75, 56.75],
  panel: { width: 83, length: 326, thickness: 1.6, cellPitch: 41.2, cellLength: 80, cellWidth: 40, cellChamferMm: 13.5, coverglassOverhang: 0.075 },
};

export type FaceKey = "px" | "mx" | "py" | "my";
export const FACE_KEYS: readonly FaceKey[] = ["px", "mx", "py", "my"];
/** Outward normal and in-face "across" axis w (panel-local u) for each long face. */
export const FACE_AXES: Record<FaceKey, { n: [number, number, number]; w: [number, number, number]; label: string; channel: number }> = {
  px: { n: [1, 0, 0], w: [0, 1, 0], label: "+X", channel: 1 },
  mx: { n: [-1, 0, 0], w: [0, -1, 0], label: "−X", channel: 2 },
  py: { n: [0, 1, 0], w: [-1, 0, 0], label: "+Y", channel: 3 },
  my: { n: [0, -1, 0], w: [1, 0, 0], label: "−Y", channel: 4 },
};
/** Panel-local positions (u across, z along) of the back-side connector, sensors. */
export const PANEL_PARTS = {
  cellZ: [-103, -61.8, -20.6, 20.6, 61.8, 103],
  J1: { u: 34, z: -95 }, RT1: { u: 14, z: 140 }, PD1: { u: 0, z: 140 },
  /** Panel outer copper surface, distance from the body centre. */
  outerMm: 51.6,
};

export type Mask = "green" | "black" | "blue";

export interface PlacedPart {
  ref: string;
  pkg: string;
  x: number;
  y: number;
  rot?: number;
  side?: "top" | "bottom";
  cls: string;
  value?: string;
  role: string;
  nets: string[];
  /** R1 functional group this part belongs to when it is not its board's (e.g. the BMS on the battery board). */
  group?: string;
  /** Hidden under a shield can (shown in cutaway or when selected). */
  shielded?: boolean;
}

export interface BoardDef {
  id: string;
  name: string;
  subsystem: string;
  /** Top-copper z in the body frame (mm). */
  z: number;
  mask: Mask;
  outline: "pc104" | "square83";
  /** Stack slot index (16 mm pitch from the ADCS board) or null if not on the bus. */
  slot: number | null;
  parts: PlacedPart[];
  silk: string;
}

const pp = (ref: string, pkg: string, x: number, y: number, cls: string, role: string, nets: string[], o: Partial<PlacedPart> = {}): PlacedPart =>
  ({ ref, pkg, x, y, cls, role, nets, ...o });

/** The stack bus: both headers on every bus board (CT-REF-3U pin map, §5.6 of the architecture). */
const headers = (): PlacedPart[] => [
  pp("J901", "HDR2x26", 0, -39.0, "header", "Stack-through header H1 (power: VBAT, 5 V, 3.3 V, LSW1–LSW6, GND)", ["VBAT", "5V", "3V3", "LSW1", "LSW2", "LSW3", "LSW4", "LSW5", "LSW6", "GND"]),
  pp("J902", "HDR2x26", 0, -32.4, "header", "Stack-through header H2 (data: I²C housekeeping, ADCS bus, UART, sense lines, inhibits, reset)", ["I2C_HK", "ADCS_BUS", "UART_RADIO", "SUN_PX", "SUN_MX", "SUN_PY", "SUN_MY", "DEPLOY_SENSE", "RBF_SENSE", "NRST", "GND"]),
];

const FACE_OF_CHANNEL: FaceKey[] = ["px", "mx", "py", "my"];

/** One MPPT channel (synchronous buck, 22 µH, 2 × 10 µF out) in a 20 × 30 mm block. */
function mpptChannel(n: number, cx: number, cy: number): PlacedPart[] {
  const f = FACE_OF_CHANNEL[n - 1]!.toUpperCase();
  const at = (x: number, y: number) => [cx + x, cy + y] as const;
  const P = (r: string, pkg: string, xy: readonly [number, number], cls: string, role: string, nets: string[], o: Partial<PlacedPart> = {}) =>
    pp(`${r[0]}${n}${r.slice(1)}`, pkg, xy[0], xy[1], cls, role, nets, o);
  const sa = `SA_${f}_P`, sw = `SW_${n}`, vo = `VOUT_${n}`;
  return [
    P("J01", "WTB4", at(0, 12.5), "connector", `Solar input from panel SA-${f} (string +, string −, panel thermistor, Sun-sensor photodiode)`, [sa, "GND", `RT_${f}`, `SUN_${f}`]),
    P("D01", "SOD123F", at(-6, 8.5), "diode-tvs", `Input transient-voltage suppressor, channel ${n}`, [sa, "GND"]),
    P("C01", "C1210", at(2.5, 8), "mlcc", `Input capacitor, channel ${n}`, [sa, "GND"], { rot: 90, value: "10 µF 25 V X7R" }),
    P("C02", "C1210", at(6.5, 8), "mlcc", `Input capacitor, channel ${n}`, [sa, "GND"], { rot: 90, value: "10 µF 25 V X7R" }),
    P("Q01", "DFN8-3.3", at(-2.2, 4), "mosfet", `High-side switch, MPPT channel ${n}`, [sa, sw], { value: "30 V N-channel, representative" }),
    P("Q02", "DFN8-3.3", at(2.0, 4), "mosfet", `Synchronous low-side switch, MPPT channel ${n}`, [sw, "GND"], { value: "30 V N-channel, representative" }),
    P("U01", "QFN16-3", at(-7, 1.5), "gate-driver", `Gate driver / buck control stage, channel ${n} (duty from the EPS MCU's perturb-and-observe tracker)`, [sw, `PWM_${n}`, "3V3"]),
    P("L01", "IND6", at(6.6, -1), "inductor", `Buck power inductor, channel ${n} (22 µH from the worked ripple calculation, §5.2)`, [sw, vo], { value: "22 µH shielded" }),
    P("C03", "C1210", at(-3.5, -4), "mlcc", `Output capacitor, channel ${n}`, [vo, "GND"], { value: "10 µF 25 V X7R" }),
    P("C04", "C1210", at(0.3, -4), "mlcc", `Output capacitor, channel ${n}`, [vo, "GND"], { value: "10 µF 25 V X7R" }),
    P("R01", "R2512", at(7.5, -8.5), "shunt", `Output current shunt, channel ${n}`, [vo, `ISNS_${n}`], { rot: 90, value: "20 mΩ" }),
    P("U02", "SOT23-6", at(-7, -5), "sense-amp", `Current-sense amplifier, channel ${n}`, [vo, `ISNS_${n}`, `IMON_${n}`]),
    P("R02", "R0603", at(-7.5, -9), "resistor", `Input-voltage divider (top), channel ${n}`, [sa, `VMON_${n}`], { value: "100 kΩ" }),
    P("R03", "R0603", at(-5, -9), "resistor", `Input-voltage divider (bottom), channel ${n}`, [`VMON_${n}`, "GND"], { value: "10 kΩ" }),
    P("Q03", "DFN8-3.3", at(1, -9.5), "mosfet", `Ideal-diode ORing switch, channel ${n}`, [`ISNS_${n}`, "VBAT"], { value: "30 V N-channel, representative" }),
    P("U03", "SOT23-6", at(-2.5, -13), "ideal-diode", `Ideal-diode controller, channel ${n} (reverse-current blocking)`, [`ISNS_${n}`, "VBAT"]),
    P("C05", "C0402", at(-9.2, 5.5), "mlcc", `Driver supply decoupling, channel ${n}`, ["3V3", "GND"], { value: "100 nF" }),
    P("C06", "C0402", at(-9.2, -1.2), "mlcc", `Bootstrap capacitor, channel ${n}`, [sw, `BST_${n}`], { value: "100 nF" }),
    P("C07", "C0402", at(-4.5, -15.2), "mlcc", `Controller decoupling, channel ${n}`, ["VBAT", "GND"], { value: "100 nF" }),
  ];
}

function regulator(n: 1 | 2, y: number, rail: "5V" | "3V3"): PlacedPart[] {
  const b = 500, u = `U50${n}`, l = `L50${n}`;
  const c = (k: number) => `C5${String((n - 1) * 5 + k).padStart(2, "0")}`;
  const r = (k: number) => `R5${String((n - 1) * 2 + k).padStart(2, "0")}`;
  void b;
  return [
    pp(u, "QFN16-3", -36, y, "buck-regulator", `${rail === "5V" ? "5 V" : "3.3 V"} synchronous buck regulator from VBAT`, ["VBAT", `SW5${n}`, rail, "GND"]),
    pp(l, "IND4", -30, y, "inductor", `${rail === "5V" ? "5 V" : "3.3 V"} regulator inductor`, [`SW5${n}`, rail], { value: "4.7 µH shielded" }),
    pp(c(1), "C1206", -40.5, y, "mlcc", "Regulator input capacitor", ["VBAT", "GND"], { rot: 90, value: "10 µF 25 V" }),
    pp(c(2), "C1206", -36, y - 5, "mlcc", "Regulator output capacitor", [rail, "GND"], { value: "22 µF 10 V" }),
    pp(c(3), "C1206", -31, y - 5, "mlcc", "Regulator output capacitor", [rail, "GND"], { value: "22 µF 10 V" }),
    pp(c(4), "C0402", -36, y + 3, "mlcc", "Bootstrap capacitor", [`SW5${n}`, `BST5${n}`], { value: "100 nF" }),
    pp(r(1), "R0402", -39.3, y - 2.2, "resistor", "Feedback divider (top)", [rail, `FB5${n}`]),
    pp(r(2), "R0402", -39.3, y - 3.4, "resistor", "Feedback divider (bottom)", [`FB5${n}`, "GND"]),
  ];
}

const LSW: [string, string, string][] = [
  ["3V3", "OBC", "LSW1"], ["5V", "ADCS", "LSW2"], ["5V", "payload", "LSW3"], ["VBAT", "UHF transceiver", "LSW4"], ["VBAT", "battery heater", "LSW5"], ["3V3", "sensors and thermistor bias", "LSW6"],
];

export const BOARDS: BoardDef[] = [
  {
    id: "eps", name: "EPS board", subsystem: "sys:power", z: -72, mask: "black", outline: "pc104", slot: 2, silk: "EPS · HW-A",
    parts: [
      ...mpptChannel(1, -30, 27), ...mpptChannel(2, -10, 27), ...mpptChannel(3, 10, 27), ...mpptChannel(4, 30, 27),
      ...regulator(1, 2, "5V"), ...regulator(2, -10, "3V3"),
      ...LSW.flatMap(([rail, load, ch], i) => {
        const x = -20 + 5.5 * i;
        return [
          pp(`U60${i + 1}`, "DFN6-2", x, 4, "load-switch", `Current-limited load switch ${ch}: ${rail === "3V3" ? "3.3 V" : rail === "5V" ? "5 V" : "VBAT"} to the ${load}`, [rail, ch, `FLT_${ch}`]),
          pp(`R60${i + 1}`, "R0402", x, 0.6, "resistor", `Current-limit set resistor, ${ch}`, [`ILIM_${ch}`, "GND"]),
          pp(`C60${i + 1}`, "C0402", x, 7.4, "mlcc", `Output capacitor, ${ch}`, [ch, "GND"], { value: "1 µF" }),
        ];
      }),
      pp("C901", "CT7343", 22, 5, "mlcc", "VBAT bulk capacitor (polymer tantalum)", ["VBAT", "GND"], { value: "100 µF 16 V" }),
      pp("C902", "CT7343", 34, 5, "mlcc", "VBAT bulk capacitor (polymer tantalum)", ["VBAT", "GND"], { value: "100 µF 16 V" }),
      pp("U701", "TSSOP16", -18, -12, "adc", "Housekeeping ADC (rail voltages, channel currents, panel temperatures)", ["IMON_1", "IMON_2", "IMON_3", "IMON_4", "VMON_1", "VMON_2", "VMON_3", "VMON_4", "I2C_HK"]),
      pp("C701", "C0402", -14.3, -8.6, "mlcc", "ADC reference decoupling", ["VREF", "GND"], { value: "1 µF" }),
      ...[0, 1, 2, 3].map((k) => pp(`R70${k + 1}`, "R0402", -24 + 1.2 * k, -20, "resistor", `Rail monitor divider ${k + 1}`, [["VBAT", "5V", "3V3", "VBAT"][k]!, `RMON_${k + 1}`])),
      pp("U801", "LQFP48", 2, -13, "mcu", "EPS microcontroller: MPPT perturb-and-observe, load-switch control, housekeeping, I²C slave to the OBC", ["I2C_HK", "PWM_1", "PWM_2", "PWM_3", "PWM_4", "3V3"]),
      ...[[-3.5, -8.4], [7.4, -17.4], [7.4, -8.4], [-3.5, -17.4]].map(([x, y], k) => pp(`C80${k + 1}`, "C0402", x!, y!, "mlcc", "MCU supply decoupling", ["3V3", "GND"], { value: "100 nF" })),
      pp("Y801", "XTAL3225", 10.8, -13, "crystal", "EPS MCU clock crystal", ["XTAL_I", "XTAL_O"], { value: "8 MHz" }),
      pp("C805", "C0402", 10.8, -10.4, "mlcc", "Crystal load capacitor", ["XTAL_I", "GND"], { value: "12 pF" }),
      pp("C806", "C0402", 10.8, -15.6, "mlcc", "Crystal load capacitor", ["XTAL_O", "GND"], { value: "12 pF" }),
      pp("R801", "R0402", -4.2, -13, "resistor", "Reset pull-up", ["NRST", "3V3"], { rot: 90, value: "10 kΩ" }),
      pp("J903", "WTB6", 36, -8, "connector", "Inhibit harness: deployment switches INH-1, INH-2 and RBF INH-3", ["DEPLOY_1", "DEPLOY_2", "RBF", "DEPLOY_SENSE", "RBF_SENSE", "GND"]),
      pp("J904", "WTB6", 36, -16, "connector", "Sense harness to the health-monitoring payload (bus voltage and current taps)", ["RMON_1", "RMON_2", "RMON_3", "IMON_BUS", "GND", "3V3"]),
      ...headers(),
    ],
  },
  {
    id: "battery", name: "Battery pack carrier board", subsystem: "sys:power", z: -56, mask: "green", outline: "pc104", slot: 3, silk: "BATTERY 2S1P · HW-A",
    parts: [
      pp("U1", "TSSOP16", -22, 31, "bms-ic", "Cell monitor and protector (2S): cell voltages, pack current, protection FET control, balancing", ["CELL1", "CELL2", "PACK_N", "CHG_G", "DSG_G", "I2C_HK"], { group: "bms" }),
      pp("C1", "C0402", -16.6, 33, "mlcc", "BMS supply decoupling", ["VBAT", "GND"], { group: "bms", value: "100 nF" }),
      pp("C2", "C0402", -16.6, 29, "mlcc", "Cell-sense filter capacitor", ["CELL1", "GND"], { group: "bms", value: "100 nF" }),
      pp("Q1", "DFN8-3.3", -10, 31, "mosfet", "Charge protection FET (back-to-back pair with Q2)", ["PACK_N", "Q_MID"], { group: "bms" }),
      pp("Q2", "DFN8-3.3", -5.5, 31, "mosfet", "Discharge protection FET", ["Q_MID", "GND"], { group: "bms" }),
      pp("F1", "F1206", 2, 31, "fuse", "Pack fuse", ["CELL2_P", "VBAT"], { group: "bms", value: "5 A" }),
      pp("R1", "R2512", 10, 31, "shunt", "Pack current shunt", ["PACK_N", "BMS_SNS"], { group: "bms", value: "5 mΩ" }),
      pp("R2", "R1206", 19, 34, "resistor", "Balancing bleed resistor, cell 1", ["CELL1", "BAL1"], { group: "bms", value: "39 Ω" }),
      pp("R3", "R1206", 19, 28, "resistor", "Balancing bleed resistor, cell 2", ["CELL2", "BAL2"], { group: "bms", value: "39 Ω" }),
      pp("Q3", "SOT23", 24.5, 34, "mosfet", "Balancing switch, cell 1", ["BAL1", "CELL1_N"], { group: "bms" }),
      pp("Q4", "SOT23", 24.5, 28, "mosfet", "Balancing switch, cell 2", ["BAL2", "CELL2_N"], { group: "bms" }),
      pp("J1", "WTB4", 31.5, 31, "connector", "Pack ground-test connector (charging and diagnostics on the ground; the flight pack connects to the EPS through the stack headers)", ["VBAT", "GND", "RT1", "RT2"]),
      ...headers(),
    ],
  },
  {
    id: "obc", name: "Onboard computer board", subsystem: "sys:avionics", z: -88, mask: "green", outline: "pc104", slot: 1, silk: "OBC · HW-A",
    parts: [
      pp("U1", "LQFP100", -6, 12, "mcu", "Flight microcontroller: scheduler, mode machine, telemetry, bus master for I²C, SPI and UART", ["3V3", "I2C_HK", "ADCS_BUS", "UART_RADIO", "SPI_PAY", "NRST"]),
      pp("Y1", "XTAL3225", 6, 6, "crystal", "OBC clock crystal", ["OSC_I", "OSC_O"], { value: "16 MHz" }),
      pp("C1", "C0402", 3.4, 6, "mlcc", "Crystal load capacitor", ["OSC_I", "GND"], { rot: 90, value: "12 pF" }),
      pp("C2", "C0402", 8.6, 6, "mlcc", "Crystal load capacitor", ["OSC_O", "GND"], { rot: 90, value: "12 pF" }),
      ...[[-16, 6], [-16, 10], [-16, 14], [-16, 18], [-2, 22], [-10, 22], [4, 14], [4, 18]].map(([x, y], k) => pp(`C${k + 3}`, "C0402", x!, y!, "mlcc", "MCU supply decoupling", ["3V3", "GND"], { value: "100 nF" })),
      pp("U2", "SOIC8", 18, 24, "memory", "Non-volatile memory (NOR flash): software images and stored telemetry", ["SPI_MEM", "3V3"]),
      pp("U3", "SOIC8", 18, 12, "memory", "FRAM: mode state and counters that must survive resets", ["SPI_MEM", "3V3"]),
      pp("C11", "C0402", 23, 24, "mlcc", "Memory decoupling", ["3V3", "GND"], { value: "100 nF" }),
      pp("C12", "C0402", 23, 12, "mlcc", "Memory decoupling", ["3V3", "GND"], { value: "100 nF" }),
      pp("U4", "SOT23-6", 30, 2, "supervisor", "Voltage supervisor and external watchdog", ["3V3", "NRST", "WDI"]),
      pp("U5", "SOT23-6", 30, 26, "ldo", "Low-noise LDO for the MCU analogue supply", ["3V3", "VDDA"]),
      pp("C13", "C0603", 34.5, 26, "mlcc", "LDO output capacitor", ["VDDA", "GND"], { rot: 90, value: "4.7 µF" }),
      pp("C14", "C0603", 25.5, 26, "mlcc", "LDO input capacitor", ["3V3", "GND"], { rot: 90, value: "4.7 µF" }),
      pp("J1", "SWD10", -34, 26, "connector", "Debug connector (ground use)", ["SWDIO", "SWCLK", "NRST", "3V3", "GND"]),
      pp("J2", "WTB6", 34, 12, "connector", "Payload harness: SPI and switched 5 V (LSW3)", ["SPI_PAY", "LSW3", "GND"]),
      pp("Q1", "DFN8-3.3", 26, -6, "mosfet", "Antenna release switch (burn-wire path, inhibit INH-5)", ["LSW4", "BURN"]),
      pp("J3", "WTB4", 35, -6, "connector", "Antenna release harness (burn resistors, deployment status)", ["BURN", "GND", "ANT_STATUS", "3V3"]),
      ...[0, 1, 2, 3].map((k) => pp(`R${k + 1}`, "R0402", -20 + 1.2 * k, -4, "resistor", ["I²C SDA pull-up", "I²C SCL pull-up", "ADCS bus pull-up", "Watchdog input pull-up"][k]!, ["3V3"], { value: "4.7 kΩ" })),
      ...headers(),
    ],
  },
  {
    id: "adcs", name: "ADCS board", subsystem: "sys:adcs", z: -104, mask: "black", outline: "pc104", slot: 0, silk: "ADCS · HW-A",
    parts: [
      ...[-24, -12, 0].flatMap((x, k) => [
        pp(`U${k + 1}`, "QFN24-4", x, 18, "motor-driver", `Brushless motor driver, reaction wheel ${"XYZ"[k]}`, [`RW${"XYZ"[k]}`, "5V", "ADCS_BUS"]),
        pp(`C${k + 1}`, "C0603", x, 13.4, "mlcc", `Driver bulk capacitor, wheel ${"XYZ"[k]}`, ["5V", "GND"], { value: "10 µF" }),
        pp(`C${k + 4}`, "C0402", x + 3.4, 18, "mlcc", `Driver decoupling, wheel ${"XYZ"[k]}`, ["5V", "GND"], { rot: 90, value: "100 nF" }),
        pp(`U${k + 4}`, "TSSOP16", x, 4, "h-bridge", `H-bridge driver, magnetorquer ${"XYZ"[k]}`, [`MTQ${"XYZ"[k]}`, "5V"]),
      ]),
      pp("U7", "LGA12-2", -34, 10, "magnetometer", "Three-axis magnetometer (sampled while torquers are off)", ["ADCS_BUS", "3V3"]),
      pp("U8", "LGA14-3", 20, 18, "imu", "MEMS gyroscope / IMU", ["ADCS_BUS", "3V3"]),
      pp("U9", "TSSOP16", 20, 4, "adc", "Sun-sensor ADC (four panel photodiodes)", ["SUN_PX", "SUN_MX", "SUN_PY", "SUN_MY", "ADCS_BUS"]),
      pp("C7", "C0402", -31, 10, "mlcc", "Magnetometer decoupling", ["3V3", "GND"], { value: "100 nF" }),
      pp("C8", "C0402", 23, 18, "mlcc", "IMU decoupling", ["3V3", "GND"], { rot: 90, value: "100 nF" }),
      pp("C9", "C0402", 24, 4, "mlcc", "ADC decoupling", ["3V3", "GND"], { rot: 90, value: "100 nF" }),
      pp("J1", "WTB6", -24, 30, "connector", "Reaction wheel X cable", ["RWX", "5V", "GND"], { side: "bottom" }),
      pp("J2", "WTB6", -6, 30, "connector", "Reaction wheel Y cable", ["RWY", "5V", "GND"], { side: "bottom" }),
      pp("J3", "WTB6", 12, 30, "connector", "Reaction wheel Z cable", ["RWZ", "5V", "GND"], { side: "bottom" }),
      pp("J4", "WTB6", 30, 30, "connector", "Magnetorquer cable (X, Y rods and Z air coil)", ["MTQX", "MTQY", "MTQZ", "GND"], { side: "bottom" }),
      ...headers(),
    ],
  },
  {
    id: "radio-uhf", name: "UHF transceiver board", subsystem: "sys:comms", z: -24, mask: "blue", outline: "pc104", slot: 5, silk: "UHF TRX · HW-A",
    parts: [
      pp("SH1", "SHIELD40x30", -6, 12, "shield", "RF shield can over the transceiver, PA, filters and T/R switch", ["GND"]),
      pp("U1", "QFN32-5", -16, 18, "rf-transceiver", "UHF transceiver (437 MHz amateur-satellite band, assumption)", ["UART_RADIO", "RF_TX", "RF_RX"], { shielded: true }),
      pp("U2", "QFN16-3", -2, 18, "pa", "RF power amplifier", ["RF_TX", "RF_PA", "LSW4"], { shielded: true }),
      pp("Y1", "TCXO2520", -20, 6, "crystal", "Temperature-compensated reference oscillator", ["TCXO"], { shielded: true }),
      pp("FL1", "SAW3", 7, 21, "rf-passive", "Transmit harmonic filter", ["RF_PA", "RF_F1"], { shielded: true }),
      pp("FL2", "SAW3", 7, 13, "rf-passive", "Receive SAW filter", ["RF_ANT", "RF_RX"], { shielded: true }),
      pp("SW1", "DFN6-2", 9, 4, "rf-passive", "Transmit/receive switch", ["RF_F1", "RF_ANT", "RF_RX"], { shielded: true }),
      ...[[-10, 22], [-10, 14], [2, 12], [2, 24], [-22, 12], [-22, 22]].map(([x, y], k) => pp(`C${k + 1}`, "C0402", x!, y!, "rf-passive", "RF matching / decoupling capacitor", ["RF", "GND"], { shielded: true })),
      pp("J1", "MMCX", 36, 20, "connector", "RF connector to the antenna (coaxial cable)", ["RF_ANT", "GND"]),
      pp("U3", "SOT23-6", 26, 4, "ldo", "Transceiver supply regulator", ["LSW4", "VRF"]),
      pp("C7", "C0603", 26, 8.4, "mlcc", "Regulator output capacitor", ["VRF", "GND"], { value: "4.7 µF" }),
      pp("C8", "C0603", 26, -0.4, "mlcc", "Regulator input capacitor", ["LSW4", "GND"], { value: "4.7 µF" }),
      ...headers(),
    ],
  },
  {
    id: "payload-hm", name: "Health-monitoring payload board", subsystem: "sys:payload", z: -150, mask: "blue", outline: "pc104", slot: null, silk: "PAYLOAD HM · HW-A",
    parts: [
      pp("U1", "TSSOP20", -16, 14, "adc", "Multichannel ADC front-end: bus voltages, currents and temperatures sampled at high rate", ["RMON_1", "RMON_2", "RMON_3", "IMON_BUS", "SPI_ADC"]),
      pp("U2", "QFN32-5", 0, 14, "mcu", "Payload microcontroller: sampling schedule, time stamps, data provenance", ["SPI_ADC", "SPI_PAY", "SPI_MEM2"]),
      pp("U3", "SOIC8", 14, 14, "memory", "Payload data memory", ["SPI_MEM2"]),
      pp("U4", "SOT23-6", 14, 26, "ldo", "Payload analogue supply regulator", ["LSW3", "VA"]),
      ...[0, 1, 2, 3].map((k) => pp(`R${k + 1}`, "R0402", -24 + 1.2 * k, 4, "resistor", `Input divider ${k + 1}`, [`RMON_${(k % 3) + 1}`])),
      ...[[-16, 21], [0, 20], [14, 20], [18, 26]].map(([x, y], k) => pp(`C${k + 1}`, "C0402", x!, y!, "mlcc", "Decoupling", ["3V3", "GND"], { value: "100 nF" })),
      pp("J1", "WTB6", 30, 26, "connector", "Harness to the OBC (SPI and switched 5 V)", ["SPI_PAY", "LSW3", "GND"]),
      pp("J2", "WTB6", 30, 8, "connector", "Sense harness from the EPS", ["RMON_1", "RMON_2", "RMON_3", "IMON_BUS", "GND", "3V3"]),
    ],
  },
  {
    id: "antenna-uhf", name: "UHF antenna deployer board", subsystem: "sys:comms", z: 167.82, mask: "black", outline: "square83", slot: null, silk: "UHF ANT · HW-A",
    parts: [
      pp("U1", "QFN16-3", 0, 0, "rf-passive", "Phasing network (quadrature hybrid) feeding the four elements", ["RF_ANT", "EL1", "EL2", "EL3", "EL4"]),
      ...[[4, 3], [-4, 3], [4, -3], [-4, -3]].map(([x, y], k) => pp(`C${k + 1}`, "C0402", x!, y!, "rf-passive", "Matching capacitor", ["RF", "GND"])),
      pp("J1", "MMCX", 30, 25, "connector", "RF input from the transceiver (coaxial cable)", ["RF_ANT", "GND"], { side: "bottom" }),
      pp("J2", "WTB4", -30, -25, "connector", "Release harness from the OBC", ["BURN", "GND", "ANT_STATUS", "3V3"], { side: "bottom" }),
      ...[0, 1, 2, 3].map((k) => {
        const a = (k * Math.PI) / 2, c = Math.cos(a), s = Math.sin(a);
        return pp(`R${k + 1}`, "R1206", 34 * c - 18 * s, 34 * s + 18 * c, "burn-resistor", `Burn resistor, element ${k + 1} release (inhibit INH-5)`, ["BURN", "GND"], { rot: (k * 90 + 90) % 180 });
      }),
    ],
  },
];

export const boardById = (id: string) => BOARDS.find((b) => b.id === id) ?? null;

/** ADCS wheel bracket (aluminium plate on the stack rods) and actuators, body frame (mm). */
export const ADCS_MODULE = {
  bracketTopZ: -136.5, bracketThickness: 2.0,
  wheels: [
    { id: "rw-x", axis: [1, 0, 0] as const, c: [14, 14, -123.5] as const },
    { id: "rw-y", axis: [0, 1, 0] as const, c: [0, -20, -123.5] as const },
    { id: "rw-z", axis: [0, 0, 1] as const, c: [-18, 14, -129] as const },
  ],
  wheelDiameter: 25, wheelHeight: 15, flange: 27,
  rods: [
    { id: "mtq-x", axis: [1, 0, 0] as const, c: [0, 34, -128] as const },
    { id: "mtq-y", axis: [0, 1, 0] as const, c: [34, -5, -128] as const },
  ],
  rodLength: 60, rodDiameter: 8, coreDiameter: 5,
  coil: { id: "mtq-z", halfX: 38, halfY: 34, band: 3, height: 3, z: -135 },
};

export const BATTERY_CELLS = {
  diameter: 18.4, length: 65.0, axisZ: -56 + 10.2, ys: [11, -11] as const, holderX: [-25, 25] as const,
};

/** Assembly origins (body frame, mm) for parts that are not on a board. */
export const PAYLOAD_SENSOR = { x: 0, y: 0, diameter: 16, bottomZ: -169.75 };
export const RBF = { x: 25, z: -140 };
export const ANTENNA = { elementLength: 170, elementWidth: 4.5, elementOffset: 18, edge: 41.5 };
