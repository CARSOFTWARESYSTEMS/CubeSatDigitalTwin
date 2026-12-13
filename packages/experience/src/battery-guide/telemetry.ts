// A FUTURE, read-only battery telemetry contract (guide lesson 23) and the stream checks a twin applies before it
// trusts a message. Nothing here connects to hardware, opens a network connection or sends commands: physical
// connectivity defaults to read-only telemetry and remote actuation, charging control and protection overrides are out
// of scope by design. The contract is a draft for discussion, not an interface of any existing BMS or firmware.

export const TELEMETRY_SCHEMA = "cubetwin.battery-telemetry/0.1-draft" as const;

export type TelemetrySource = "SIMULATED" | "EMULATED" | "MEASURED" | "REPLAYED";

export interface BatteryTelemetry {
  schema: typeof TELEMETRY_SCHEMA;
  /** Battery identifier, e.g. "CT-REF-3U/P1". */
  batteryId: string;
  /** Measurement time (UTC, ISO 8601 with Z), set where the sample was taken, not where it was received. */
  utc: string;
  /** Sequence number per source, +1 per message; used to find duplicates, gaps and reordering. */
  seq: number;
  source: { id: string; kind: TelemetrySource };
  /** Pack terminal voltage (V) and current (A, positive in discharge: the twin's sign convention). */
  pack: { voltageV: number; currentA: number };
  cells: { id: string; voltageV: number }[];
  temperatures: { sensor: string; valueC: number }[];
  bms: { chargeFet: boolean; dischargeFet: boolean; faults: string[] };
  units: { voltage: "V"; current: "A"; temperature: "degC" };
  /** Calibration record the values were converted with; null when uncalibrated (the twin then marks them suspect). */
  calibration: { id: string; validUntilUtc: string } | null;
  /** Quality the source itself reports. */
  quality: "good" | "suspect" | "bad";
}

export type StreamStatus = "accepted" | "duplicate" | "out-of-order" | "stale" | "invalid";

export interface Classified {
  seq: number;
  status: StreamStatus;
  /** Messages missing immediately before this one (sequence gap), 0 when contiguous. */
  missingBefore: number;
  reasons: string[];
}

/** Plausibility of one message against the contract (units, ranges, consistency). Empty = valid. */
export function validateTelemetry(m: BatteryTelemetry, limits = { cellMinV: 0, cellMaxV: 5, packAbsMaxA: 20, tempMinC: -60, tempMaxC: 120 }): string[] {
  const e: string[] = [];
  if (m.schema !== TELEMETRY_SCHEMA) e.push(`unknown schema "${m.schema}"`);
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(m.utc) || Number.isNaN(Date.parse(m.utc))) e.push("timestamp is not UTC ISO 8601");
  if (!Number.isInteger(m.seq) || m.seq < 0) e.push("sequence number is not a non-negative integer");
  if (m.units.voltage !== "V" || m.units.current !== "A" || m.units.temperature !== "degC") e.push("units differ from V, A, degC");
  if (!m.cells.length) e.push("no cell voltages");
  for (const c of m.cells) if (!(c.voltageV >= limits.cellMinV && c.voltageV <= limits.cellMaxV)) e.push(`cell ${c.id} voltage ${c.voltageV} V outside ${limits.cellMinV}–${limits.cellMaxV} V`);
  if (!(Math.abs(m.pack.currentA) <= limits.packAbsMaxA)) e.push(`pack current ${m.pack.currentA} A outside ±${limits.packAbsMaxA} A`);
  for (const t of m.temperatures) if (!(t.valueC >= limits.tempMinC && t.valueC <= limits.tempMaxC)) e.push(`temperature ${t.sensor} ${t.valueC} °C outside range`);
  // Series pack: the terminal voltage should be close to the sum of the cell voltages (sense-path drops allowed).
  const sum = m.cells.reduce((a, c) => a + c.voltageV, 0);
  if (m.cells.length > 0 && Math.abs(sum - m.pack.voltageV) > 0.25) e.push(`pack voltage ${m.pack.voltageV} V differs from Σ cells ${sum.toFixed(3)} V by more than 0.25 V`);
  return e;
}

/**
 * Classifies a stream in arrival order. A message is
 *  · invalid when validateTelemetry rejects it;
 *  · a duplicate when its sequence number was already accepted;
 *  · out-of-order when its sequence number is below the highest accepted one (it is kept out of the live state but
 *    may be stored for replay);
 *  · stale when its measurement time is older than `staleAfterMs` at `receivedAtMs`;
 *  · otherwise accepted, with the number of messages missing before it.
 */
export function classifyStream(messages: readonly { message: BatteryTelemetry; receivedAtMs: number }[], staleAfterMs = 30_000): Classified[] {
  const seen = new Set<number>();
  let highest = -1;
  return messages.map(({ message: m, receivedAtMs }) => {
    const reasons = validateTelemetry(m);
    if (reasons.length) return { seq: m.seq, status: "invalid" as const, missingBefore: 0, reasons };
    if (seen.has(m.seq)) return { seq: m.seq, status: "duplicate" as const, missingBefore: 0, reasons: [`sequence ${m.seq} already accepted`] };
    if (m.seq < highest) return { seq: m.seq, status: "out-of-order" as const, missingBefore: 0, reasons: [`sequence ${m.seq} arrived after ${highest}`] };
    const age = receivedAtMs - Date.parse(m.utc);
    if (age > staleAfterMs) return { seq: m.seq, status: "stale" as const, missingBefore: 0, reasons: [`measured ${(age / 1000).toFixed(1)} s before arrival (limit ${staleAfterMs / 1000} s)`] };
    const missingBefore = highest >= 0 ? Math.max(0, m.seq - highest - 1) : 0;
    seen.add(m.seq);
    highest = m.seq;
    return { seq: m.seq, status: "accepted" as const, missingBefore, reasons: missingBefore ? [`${missingBefore} message(s) missing before it`] : [] };
  });
}

/** MQTT-style topic for a message (a suggested layout; any read-only transport can carry the same payload). */
export const telemetryTopic = (m: Pick<BatteryTelemetry, "batteryId" | "source">) => `cubetwin/battery/${m.batteryId.replace(/[^A-Za-z0-9_-]+/g, "_")}/${m.source.kind.toLowerCase()}/telemetry`;
