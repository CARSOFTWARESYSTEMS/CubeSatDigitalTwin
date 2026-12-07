// Web Worker for lesson 24: one coupled day (or a check built from several) off the main thread.
import { runJob, type Job } from "./coupled";

self.onmessage = (e: MessageEvent<{ id: number; job: Job }>) => {
  try {
    (self as unknown as Worker).postMessage({ id: e.data.id, result: runJob(e.data.job) });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: e.data.id, error: String(err) });
  }
};
