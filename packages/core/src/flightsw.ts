// Flight- and ground-software model for lesson 09: one telecommand from the operator to a load
// switch, the onboard checks it must pass, the time each hop takes, and a test campaign that
// exercises the checks. CubeTwin contains no flight software: this is a teaching model of the
// command path with an illustrative command dictionary (APIDs, opcodes) for CT-REF-3U.
//
// Packet format: CCSDS Space Packet primary header (CCSDS 133.0-B-2), six octets:
//   version (3 bits, 0) · type (1 bit, 1 = telecommand) · secondary-header flag (1) · APID (11)
//   sequence flags (2 bits, 3 = unsegmented) · sequence count (14) · data length (16) = octets in the data field − 1.
// Data field: opcode (1 octet), arguments (1 octet each), packet error control CRC-16/CCITT-FALSE
// (polynomial 0x1021, initial 0xFFFF; check value 0x29B1 for the ASCII string "123456789").
import { LOAD_SWITCHES, LSW_IDS } from "./eps/load-switch";

export const SPEED_OF_LIGHT = 299792458;
export const SEQ_MODULO = 16384;

/* ------------------------------------------------------------------ CRC and packets */
// #region excerpt:crc
export function crc16(bytes: ArrayLike<number>): number {
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= (bytes[i]! & 0xff) << 8;
    for (let b = 0; b < 8; b++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}
// #endregion excerpt:crc

export interface PacketHeader { version: number; type: 0 | 1; secondaryHeader: 0 | 1; apid: number; sequenceFlags: number; sequenceCount: number; dataLength: number }

/** A packet: six-octet primary header, then data octets, then the CRC over header and data. */
export function encodePacket(h: { type: 0 | 1; apid: number; sequenceCount: number }, data: readonly number[]): Uint8Array {
  if (h.apid < 0 || h.apid > 0x7ff) throw new Error("APID is 11 bits.");
  const n = data.length + 2; // data + CRC
  const out = new Uint8Array(6 + n);
  const seq = ((h.sequenceCount % SEQ_MODULO) + SEQ_MODULO) % SEQ_MODULO;
  out[0] = (0 << 5) | (h.type << 4) | (0 << 3) | ((h.apid >> 8) & 0x07);
  out[1] = h.apid & 0xff;
  out[2] = (3 << 6) | ((seq >> 8) & 0x3f);
  out[3] = seq & 0xff;
  out[4] = ((n - 1) >> 8) & 0xff;
  out[5] = (n - 1) & 0xff;
  data.forEach((d, i) => { out[6 + i] = d & 0xff; });
  const crc = crc16(out.subarray(0, 6 + data.length));
  out[6 + data.length] = crc >> 8;
  out[7 + data.length] = crc & 0xff;
  return out;
}

export function decodeHeader(b: ArrayLike<number>): PacketHeader {
  return {
    version: (b[0]! >> 5) & 0x07, type: ((b[0]! >> 4) & 1) as 0 | 1, secondaryHeader: ((b[0]! >> 3) & 1) as 0 | 1,
    apid: ((b[0]! & 0x07) << 8) | b[1]!, sequenceFlags: (b[2]! >> 6) & 0x03, sequenceCount: ((b[2]! & 0x3f) << 8) | b[3]!,
    dataLength: (b[4]! << 8) | b[5]!,
  };
}

/* ------------------------------------------------------------------ command dictionary (illustrative) */
export type Mode = "nominal" | "payload" | "downlink" | "safe";
export const MODES: readonly Mode[] = ["nominal", "payload", "downlink", "safe"];
export const APID = { OBC: 0x010, EPS: 0x020 } as const;

export interface ArgDef { name: string; min: number; max: number; unit?: string; labels?: readonly string[] }
export interface CommandDef { name: string; apid: number; opcode: number; args: readonly ArgDef[]; description: string }

export const COMMANDS: readonly CommandDef[] = [
  { name: "OBC_PING", apid: APID.OBC, opcode: 0x00, args: [], description: "Ask the flight computer to answer; changes nothing." },
  { name: "OBC_SET_MODE", apid: APID.OBC, opcode: 0x03, args: [{ name: "mode", min: 0, max: 3, labels: MODES }], description: "Change the mission mode." },
  { name: "EPS_SET_SWITCH", apid: APID.EPS, opcode: 0x01, args: [{ name: "channel", min: 1, max: 6, labels: LSW_IDS.map((id) => `${id} ${LOAD_SWITCHES[id].load}`) }, { name: "state", min: 0, max: 1, labels: ["off", "on"] }], description: "Open or close one EPS load switch (eps:U601–U606)." },
  { name: "EPS_SET_PAYLOAD_DUTY", apid: APID.EPS, opcode: 0x02, args: [{ name: "duty", min: 0, max: 80, unit: "% of each orbit" }], description: "Set the payload's share of every orbit." },
];
export const commandByName = (name: string) => COMMANDS.find((c) => c.name === name) ?? null;

export function buildCommand(def: CommandDef, args: readonly number[], sequenceCount: number): Uint8Array {
  if (args.length !== def.args.length) throw new Error(`${def.name} takes ${def.args.length} arguments.`);
  return encodePacket({ type: 1, apid: def.apid, sequenceCount }, [def.opcode, ...args]);
}

/* ------------------------------------------------------------------ onboard command handler */
export interface OnboardState { expectedSequence: number; mode: Mode; switches: readonly boolean[]; payloadDutyPct: number }
export const INITIAL_ONBOARD: OnboardState = { expectedSequence: 0, mode: "nominal", switches: [true, true, false, true, false, true], payloadDutyPct: 30 };

export type CheckStage = "length" | "header" | "crc" | "apid" | "sequence" | "opcode" | "range" | "authorisation" | "executed";
export const CHECK_ORDER: readonly CheckStage[] = ["length", "header", "crc", "apid", "sequence", "opcode", "range", "authorisation", "executed"];
export interface Verdict { accepted: boolean; stage: CheckStage; reason: string; command?: string; next: OnboardState }

/**
 * The onboard checks, in the order a command handler applies them. A rejected command changes
 * nothing except that it is reported; an accepted one is executed and the expected sequence count
 * advances. Flight rules: the OBC's own switch (LSW1) cannot be opened by command; in safe mode the
 * payload cannot be switched on, its duty cannot be changed, and only the ground may leave safe mode.
 */
// #region excerpt:handler
export function handleTelecommand(bytes: ArrayLike<number>, st: OnboardState): Verdict {
  const reject = (stage: CheckStage, reason: string, command?: string): Verdict => ({ accepted: false, stage, reason, command, next: st });
  if (bytes.length < 9) return reject("length", `${bytes.length} octets; the shortest command is 9.`);
  const h = decodeHeader(bytes);
  if (h.version !== 0 || h.type !== 1 || h.sequenceFlags !== 3) return reject("header", "Not an unsegmented version-0 telecommand.");
  if (h.dataLength + 7 !== bytes.length) return reject("length", `Header says ${h.dataLength + 7} octets, ${bytes.length} received.`);
  const crc = (bytes[bytes.length - 2]! << 8) | bytes[bytes.length - 1]!;
  const body = Array.from({ length: bytes.length - 2 }, (_, i) => bytes[i]!);
  if (crc16(body) !== crc) return reject("crc", `CRC 0x${crc.toString(16).padStart(4, "0")} does not match 0x${crc16(body).toString(16).padStart(4, "0")}: corrupted in transit.`);
  if (!COMMANDS.some((c) => c.apid === h.apid)) return reject("apid", `No onboard application has APID 0x${h.apid.toString(16)}.`);
  if (h.sequenceCount !== st.expectedSequence) {
    const behind = (st.expectedSequence - h.sequenceCount + SEQ_MODULO) % SEQ_MODULO;
    return reject("sequence", behind > 0 && behind < SEQ_MODULO / 2 ? `Sequence ${h.sequenceCount} already executed (replay).` : `Sequence ${h.sequenceCount}, expected ${st.expectedSequence}: a command was lost.`);
  }
  const opcode = bytes[6]!;
  const def = COMMANDS.find((c) => c.apid === h.apid && c.opcode === opcode);
  if (!def) return reject("opcode", `APID 0x${h.apid.toString(16)} has no opcode 0x${opcode.toString(16)}.`);
  const args = body.slice(7);
  if (args.length !== def.args.length) return reject("range", `${def.name} takes ${def.args.length} arguments, got ${args.length}.`, def.name);
  const bad = def.args.findIndex((a, i) => args[i]! < a.min || args[i]! > a.max);
  if (bad >= 0) return reject("range", `${def.args[bad]!.name} = ${args[bad]} is outside ${def.args[bad]!.min}…${def.args[bad]!.max}.`, def.name);
  let next: OnboardState = { ...st, expectedSequence: (st.expectedSequence + 1) % SEQ_MODULO };
  switch (def.name) {
    case "OBC_SET_MODE":
      next = { ...next, mode: MODES[args[0]!]! };
      break;
    case "EPS_SET_SWITCH": {
      const ch = args[0]! - 1, on = args[1] === 1;
      if (ch === 0 && !on) return reject("authorisation", "Flight rule: the OBC's own supply (LSW1) cannot be switched off by command.", def.name);
      if (ch === 2 && on && st.mode === "safe") return reject("authorisation", "Flight rule: the payload stays off in safe mode.", def.name);
      next = { ...next, switches: st.switches.map((s, i) => (i === ch ? on : s)) };
      break;
    }
    case "EPS_SET_PAYLOAD_DUTY":
      if (st.mode === "safe") return reject("authorisation", "Flight rule: payload planning is frozen in safe mode.", def.name);
      next = { ...next, payloadDutyPct: args[0]! };
      break;
  }
  return { accepted: true, stage: "executed", reason: `${def.name} executed.`, command: def.name, next };
}
// #endregion excerpt:handler

/* ------------------------------------------------------------------ test campaign */
export interface CommandTest { id: string; title: string; expect: { accepted: boolean; stage: CheckStage }; input: () => { bytes: Uint8Array; state: OnboardState } }

const SW = commandByName("EPS_SET_SWITCH")!;
const flip = (b: Uint8Array, i: number, bit: number) => { const c = b.slice(); c[i] = c[i]! ^ (1 << bit); return c; };

export const COMMAND_TESTS: readonly CommandTest[] = [
  { id: "TC-01", title: "Valid: payload switch on in nominal mode", expect: { accepted: true, stage: "executed" }, input: () => ({ bytes: buildCommand(SW, [3, 1], 0), state: INITIAL_ONBOARD }) },
  { id: "TC-02", title: "One bit flipped in the argument (radio noise)", expect: { accepted: false, stage: "crc" }, input: () => ({ bytes: flip(buildCommand(SW, [3, 1], 0), 8, 0), state: INITIAL_ONBOARD }) },
  { id: "TC-03", title: "Packet truncated by a dropped frame", expect: { accepted: false, stage: "length" }, input: () => ({ bytes: buildCommand(SW, [3, 1], 0).slice(0, 8), state: INITIAL_ONBOARD }) },
  { id: "TC-04", title: "Replay of an already executed command", expect: { accepted: false, stage: "sequence" }, input: () => ({ bytes: buildCommand(SW, [3, 1], 4), state: { ...INITIAL_ONBOARD, expectedSequence: 5 } }) },
  { id: "TC-05", title: "Gap: the previous command was lost", expect: { accepted: false, stage: "sequence" }, input: () => ({ bytes: buildCommand(SW, [3, 1], 7), state: { ...INITIAL_ONBOARD, expectedSequence: 5 } }) },
  { id: "TC-06", title: "Unknown application (APID 0x7FF)", expect: { accepted: false, stage: "apid" }, input: () => ({ bytes: encodePacket({ type: 1, apid: 0x7ff, sequenceCount: 0 }, [0x01, 3, 1]), state: INITIAL_ONBOARD }) },
  { id: "TC-07", title: "Unknown opcode for the EPS", expect: { accepted: false, stage: "opcode" }, input: () => ({ bytes: encodePacket({ type: 1, apid: APID.EPS, sequenceCount: 0 }, [0x7e, 3, 1]), state: INITIAL_ONBOARD }) },
  { id: "TC-08", title: "Channel 9 does not exist", expect: { accepted: false, stage: "range" }, input: () => ({ bytes: buildCommand(SW, [9, 1], 0), state: INITIAL_ONBOARD }) },
  { id: "TC-09", title: "Flight rule: never switch off the OBC", expect: { accepted: false, stage: "authorisation" }, input: () => ({ bytes: buildCommand(SW, [1, 0], 0), state: INITIAL_ONBOARD }) },
  { id: "TC-10", title: "Flight rule: payload stays off in safe mode", expect: { accepted: false, stage: "authorisation" }, input: () => ({ bytes: buildCommand(SW, [3, 1], 0), state: { ...INITIAL_ONBOARD, mode: "safe" } }) },
  { id: "TC-11", title: "Sequence count wraps from 16383 to 0", expect: { accepted: true, stage: "executed" }, input: () => ({ bytes: buildCommand(commandByName("OBC_PING")!, [], 16383), state: { ...INITIAL_ONBOARD, expectedSequence: 16383 } }) },
];

export interface TestResult { id: string; title: string; expected: string; actual: string; reason: string; pass: boolean; next: OnboardState }
/** Runs every test case against the handler (really executed; nothing is precomputed). */
export function runCommandTests(handler: (b: ArrayLike<number>, s: OnboardState) => Verdict = handleTelecommand): TestResult[] {
  return COMMAND_TESTS.map((t) => {
    const { bytes, state } = t.input();
    const v = handler(bytes, state);
    const fmt = (a: boolean, s: CheckStage) => (a ? "accepted" : `rejected at ${s}`);
    return { id: t.id, title: t.title, expected: fmt(t.expect.accepted, t.expect.stage), actual: fmt(v.accepted, v.stage), reason: v.reason, pass: v.accepted === t.expect.accepted && v.stage === t.expect.stage, next: v.next };
  });
}

/* ------------------------------------------------------------------ end-to-end timing */
export interface Hop { id: string; label: string; where: "ground" | "link" | "space"; expectedS: number; worstS: number; how: string }
export interface LatencyInput {
  packetOctets: number; frameOverheadOctets: number; uplinkBps: number; slantRangeM: number;
  dispatchTickS: number; fSclHz: number; i2cOctets: number; softStartS: number;
  housekeepingPeriodS: number; telemetryOctets: number; downlinkBps: number;
}

/** Time from the operator's "send" to the confirming telemetry on the ground, hop by hop. */
export function commandLatency(i: LatencyInput): { hops: Hop[]; expectedS: number; worstS: number } {
  const prop = i.slantRangeM / SPEED_OF_LIGHT;
  const up = ((i.packetOctets + i.frameOverheadOctets) * 8) / i.uplinkBps;
  const i2c = (9 * i.i2cOctets + 3) / i.fSclHz;
  const down = ((i.telemetryOctets + i.frameOverheadOctets) * 8) / i.downlinkBps;
  const hops: Hop[] = [
    { id: "uplink", label: "Uplink: serialise the frame", where: "link", expectedS: up, worstS: up, how: "(packet + frame overhead) × 8 / uplink rate" },
    { id: "prop-up", label: "Propagation to the spacecraft", where: "link", expectedS: prop, worstS: prop, how: "slant range / c" },
    { id: "dispatch", label: "Wait for the command dispatcher", where: "space", expectedS: i.dispatchTickS / 2, worstS: i.dispatchTickS, how: "uniform arrival in a dispatcher period" },
    { id: "i2c", label: "OBC → EPS over I²C", where: "space", expectedS: i2c, worstS: i2c, how: "(9 n + 3) / f_SCL" },
    { id: "switch", label: "Load switch soft start", where: "space", expectedS: i.softStartS, worstS: i.softStartS, how: "EPS L2 load-switch parameter" },
    { id: "hk", label: "Wait for the next housekeeping packet", where: "space", expectedS: i.housekeepingPeriodS / 2, worstS: i.housekeepingPeriodS, how: "uniform in a housekeeping period" },
    { id: "downlink", label: "Downlink: serialise telemetry", where: "link", expectedS: down, worstS: down, how: "(telemetry + overhead) × 8 / downlink rate" },
    { id: "prop-down", label: "Propagation to the ground", where: "link", expectedS: prop, worstS: prop, how: "slant range / c" },
  ];
  return { hops, expectedS: hops.reduce((s, h) => s + h.expectedS, 0), worstS: hops.reduce((s, h) => s + h.worstS, 0) };
}
