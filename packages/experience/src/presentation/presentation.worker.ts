// Runs the presentation's engine runs off the main thread (data.ts holds the functions; the tests call them directly).
import type { SimulationResult } from "@cubetwin/core";
import { computeRuns } from "./data";

self.onmessage = (e: MessageEvent<SimulationResult>) => {
  try { (self as unknown as Worker).postMessage({ runs: computeRuns(e.data) }); } catch (err) { (self as unknown as Worker).postMessage({ error: String(err) }); }
};
