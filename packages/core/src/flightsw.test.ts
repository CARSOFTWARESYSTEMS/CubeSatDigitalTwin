import { describe, expect, test } from "vitest";
import { APID, buildCommand, commandByName, commandLatency, COMMAND_TESTS, crc16, decodeHeader, encodePacket, handleTelecommand, INITIAL_ONBOARD, runCommandTests, SEQ_MODULO, SPEED_OF_LIGHT } from "./flightsw";

describe("flight-software command path (lesson 09)", () => {
  test("CRC-16/CCITT-FALSE: published check value and error detection", () => {
    expect(crc16(Array.from("123456789", (c) => c.charCodeAt(0)))).toBe(0x29b1);
    expect(crc16([])).toBe(0xffff);
    // every single-bit error in a command is detected
    const p = buildCommand(commandByName("EPS_SET_SWITCH")!, [3, 1], 42);
    for (let i = 0; i < p.length; i++) for (let b = 0; b < 8; b++) {
      const q = p.slice(); q[i] = q[i]! ^ (1 << b);
      expect(handleTelecommand(q, { ...INITIAL_ONBOARD, expectedSequence: 42 }).accepted, `octet ${i} bit ${b}`).toBe(false);
    }
  });
  test("CCSDS primary header round trip and field limits", () => {
    for (const [apid, seq] of [[0, 0], [0x7ff, SEQ_MODULO - 1], [APID.EPS, 1234]] as const) {
      const p = encodePacket({ type: 1, apid, sequenceCount: seq }, [1, 2, 3]);
      const h = decodeHeader(p);
      expect(h).toEqual({ version: 0, type: 1, secondaryHeader: 0, apid, sequenceFlags: 3, sequenceCount: seq, dataLength: 3 + 2 - 1 });
      expect(p.length).toBe(6 + 3 + 2);
    }
    expect(() => encodePacket({ type: 1, apid: 0x800, sequenceCount: 0 }, [])).toThrow();
  });
  test("the test campaign passes and covers every rejection stage", () => {
    const r = runCommandTests();
    expect(r.every((x) => x.pass), JSON.stringify(r.filter((x) => !x.pass))).toBe(true);
    const stages = new Set(COMMAND_TESTS.map((t) => t.expect.stage));
    for (const s of ["length", "crc", "apid", "sequence", "opcode", "range", "authorisation", "executed"]) expect(stages.has(s as never), s).toBe(true);
  });
  test("execution changes state only when accepted; the sequence advances by one", () => {
    const v = handleTelecommand(buildCommand(commandByName("EPS_SET_SWITCH")!, [3, 1], 0), INITIAL_ONBOARD);
    expect(v.accepted).toBe(true);
    expect(v.next.switches[2]).toBe(true);
    expect(v.next.expectedSequence).toBe(1);
    const r = handleTelecommand(buildCommand(commandByName("EPS_SET_SWITCH")!, [3, 1], 0), v.next); // replay
    expect(r.accepted).toBe(false);
    expect(r.next).toBe(v.next);
  });
  test("latency: hop sum, worst ≥ expected, propagation from the slant range", () => {
    const l = commandLatency({ packetOctets: 11, frameOverheadOctets: 20, uplinkBps: 9600, slantRangeM: 2_000_000, dispatchTickS: 1, fSclHz: 1e5, i2cOctets: 5, softStartS: 1e-3, housekeepingPeriodS: 10, telemetryOctets: 64, downlinkBps: 9600 });
    expect(l.expectedS).toBeCloseTo(l.hops.reduce((s, h) => s + h.expectedS, 0), 12);
    expect(l.worstS).toBeGreaterThan(l.expectedS);
    expect(l.hops.find((h) => h.id === "prop-up")!.expectedS).toBeCloseTo(2e6 / SPEED_OF_LIGHT, 12);
    expect(l.hops.find((h) => h.id === "uplink")!.expectedS).toBeCloseTo((31 * 8) / 9600, 12);
  });
});
