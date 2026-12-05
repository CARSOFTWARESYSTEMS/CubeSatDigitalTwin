// Web Worker: runs the deterministic engine off the main thread.
// `stride` > 1 returns every stride-th engine sample (plus the last) for charts of
// long comparison runs; metrics, ledger, orbits and events always come from the full run.
import { simulate, type MissionParameters } from "@cubetwin/core";
import { decimate } from "./decimate";

self.onmessage = (e: MessageEvent<{ id: number; params: MissionParameters; stride?: number }>) => {
  try {
    const result = decimate(simulate(e.data.params), e.data.stride ?? 1);
    (self as unknown as Worker).postMessage({ id: e.data.id, result });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: e.data.id, error: String(err) });
  }
};
