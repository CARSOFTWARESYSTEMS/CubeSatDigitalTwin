// Comparison metrics and time-series import for the guide's synchronisation and validation lessons (24, 36).
// Pure functions: a predicted series is interpolated linearly onto the measured times; residual = measured − predicted.

export interface Point { t: number; v: number }
export interface ComparisonMetrics { n: number; rmse: number; mae: number; maxAbs: number; bias: number; tAtMax: number }

/** Linear interpolation of a time-ordered series at t (held flat outside its range). */
export function interpolate(s: readonly Point[], t: number): number {
  if (!s.length) return Number.NaN;
  if (t <= s[0]!.t) return s[0]!.v;
  if (t >= s[s.length - 1]!.t) return s[s.length - 1]!.v;
  let lo = 0, hi = s.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m]!.t <= t) lo = m; else hi = m; }
  const a = s[lo]!, b = s[hi]!;
  return b.t === a.t ? b.v : a.v + ((t - a.t) / (b.t - a.t)) * (b.v - a.v);
}

/** Residuals (measured − predicted) at the measured times inside the predicted series' time range. */
export function residuals(measured: readonly Point[], predicted: readonly Point[]): Point[] {
  if (!predicted.length) return [];
  const t0 = predicted[0]!.t, t1 = predicted[predicted.length - 1]!.t;
  return measured.filter((p) => p.t >= t0 && p.t <= t1).map((p) => ({ t: p.t, v: p.v - interpolate(predicted, p.t) }));
}

export function compare(measured: readonly Point[], predicted: readonly Point[]): ComparisonMetrics {
  const r = residuals(measured, predicted);
  const n = r.length;
  if (!n) return { n: 0, rmse: Number.NaN, mae: Number.NaN, maxAbs: Number.NaN, bias: Number.NaN, tAtMax: Number.NaN };
  let sq = 0, abs = 0, sum = 0, max = -1, tAtMax = r[0]!.t;
  for (const p of r) { sq += p.v * p.v; abs += Math.abs(p.v); sum += p.v; if (Math.abs(p.v) > max) { max = Math.abs(p.v); tAtMax = p.t; } }
  return { n, rmse: Math.sqrt(sq / n), mae: abs / n, maxAbs: max, bias: sum / n, tAtMax };
}

export interface TimeSeries { time: number[]; current: number[]; voltage: number[]; meta: Record<string, string>; columns: { time: string; current: string; voltage: string } }

/**
 * Reads a CSV with a time column (s), a pack current column (A, positive in discharge) and a pack voltage column (V).
 * Accepts the twin's own export (time_s, pack_current_A, pack_voltage_V, with "# key: value" comment lines) and plain
 * files whose header names those quantities (time/t, current/i, voltage/v). Throws with a reason when it cannot.
 */
export function parseTimeSeriesCsv(text: string): TimeSeries {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const meta: Record<string, string> = {};
  let i = 0;
  for (; i < lines.length && (lines[i]!.startsWith("#") || !lines[i]!.trim()); i++) { const m = /^#\s*([A-Za-z0-9_]+):\s*(.*)$/.exec(lines[i]!); if (m) meta[m[1]!] = m[2]!; }
  if (i >= lines.length) throw new Error("No header row found.");
  const head = lines[i]!.split(",").map((h) => h.trim());
  const find = (re: RegExp) => head.findIndex((h) => re.test(h.toLowerCase()));
  const ti = find(/^(time_s|time|t|t_s|time \(s\))$/), ci = find(/^(pack_current_a|current_a|current|i|i_a|current \(a\))$/), vi = find(/^(pack_voltage_v|voltage_v|voltage|v|v_v|voltage \(v\))$/);
  if (ti < 0 || ci < 0 || vi < 0) throw new Error(`Columns not recognised: need time (s), current (A) and voltage (V); found ${head.join(", ")}.`);
  const time: number[] = [], current: number[] = [], voltage: number[] = [];
  for (const line of lines.slice(i + 1)) {
    if (!line.trim() || line.startsWith("#")) continue;
    const c = line.split(",");
    const t = Number(c[ti]), a = Number(c[ci]), v = Number(c[vi]);
    if (![t, a, v].every(Number.isFinite)) throw new Error(`Row "${line.slice(0, 60)}" has a non-numeric time, current or voltage.`);
    if (time.length && t <= time[time.length - 1]!) throw new Error(`Time must increase (row at ${t} s).`);
    time.push(t); current.push(a); voltage.push(v);
  }
  if (time.length < 2) throw new Error("At least two rows are needed.");
  return { time, current, voltage, meta, columns: { time: head[ti]!, current: head[ci]!, voltage: head[vi]! } };
}

/** Piecewise-constant current segments of a recorded profile (each row's current held to the next row). */
export function segmentsOf(ts: Pick<TimeSeries, "time" | "current">): { currentA: number; durationS: number }[] {
  const out: { currentA: number; durationS: number }[] = [];
  for (let k = 0; k + 1 < ts.time.length; k++) {
    const d = ts.time[k + 1]! - ts.time[k]!, a = ts.current[k]!;
    const last = out[out.length - 1];
    if (last && last.currentA === a) last.durationS += d; else out.push({ currentA: a, durationS: d });
  }
  return out;
}
