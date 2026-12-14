// Runs the story's engine runs, and shapes the fictional valley, off the main thread (data.ts holds the functions; the tests call them directly).
import type { SimulationResult } from "@cubetwin/core";
import { computeValley } from "../../../three/src/concept/valley-field";
import { computeStory } from "./data";

self.onmessage = (e: MessageEvent<SimulationResult>) => {
  try { (self as unknown as Worker).postMessage({ story: computeStory(e.data), valley: computeValley() }); } catch (err) { (self as unknown as Worker).postMessage({ error: String(err) }); }
};
