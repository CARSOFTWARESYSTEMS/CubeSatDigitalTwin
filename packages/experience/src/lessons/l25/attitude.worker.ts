// Web Worker for lesson 25: one attitude run (or the live checks) off the main thread.
import { runJob, type Job } from "./attitude";

self.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  try {
    (self as unknown as Worker).postMessage({ id: e.data.id, result: runJob(e.data.job) });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: e.data.id, error: String(err) });
  }
};
