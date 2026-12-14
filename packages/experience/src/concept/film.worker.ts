// Runs the story's engine runs off the main thread (data.ts holds the functions; the tests call them directly).
import type { SimulationResult } from "@cubetwin/core";
import { computeStory } from "./data";

self.onmessage = (e: MessageEvent<SimulationResult>) => {
  try { (self as unknown as Worker).postMessage({ story: computeStory(e.data) }); } catch (err) { (self as unknown as Worker).postMessage({ error: String(err) }); }
};
