// Local learning progress of the battery guide: which lessons were opened and which the reader marked done, and the
// chosen depth. Stored in this browser only (localStorage); no account, no server. The depth shares CubeTwin's
// key ("cubetwin.level") with the Research Studies, so a reader's choice carries across.
import { useCallback, useSyncExternalStore } from "react";

export type Level = "concept" | "engineering" | "research";
export const LEVELS: readonly Level[] = ["concept", "engineering", "research"];
export const LEVEL_LABEL: Record<Level, string> = { concept: "Concept", engineering: "Engineering", research: "Research" };
export const LEVEL_HINT: Record<Level, string> = {
  concept: "Plain words, pictures and experiments",
  engineering: "Adds equations, worked numbers and the real code",
  research: "Adds assumptions, numerical methods, uncertainty and evidence",
};

const LEVEL_KEY = "cubetwin.level";
const PROGRESS_KEY = "cubetwin.battery-guide.v1";
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === LEVEL_KEY || e.key === PROGRESS_KEY) cb(); };
  if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
  return () => { listeners.delete(cb); if (typeof window !== "undefined") window.removeEventListener("storage", onStorage); };
};
const read = (k: string): string | null => { try { return window.localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string | null) => { try { if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, v); } catch { /* private mode: progress is not kept */ } emit(); };

const readLevel = (): Level => { const v = read(LEVEL_KEY); return v === "concept" || v === "research" ? v : "engineering"; };
export function useLevel(): [Level, (l: Level) => void] {
  const level = useSyncExternalStore(subscribe, readLevel, () => "engineering" as Level);
  return [level, useCallback((l: Level) => write(LEVEL_KEY, l), [])];
}

export interface GuideProgress { visited: string[]; done: string[]; last: string | null }
const EMPTY: GuideProgress = { visited: [], done: [], last: null };
let cacheRaw: string | null = null, cache: GuideProgress = EMPTY;
function readProgress(): GuideProgress {
  const raw = read(PROGRESS_KEY);
  if (raw === cacheRaw) return cache;
  cacheRaw = raw;
  try {
    const p = raw ? (JSON.parse(raw) as Partial<GuideProgress>) : {};
    cache = { visited: Array.isArray(p.visited) ? p.visited.filter((x) => typeof x === "string") : [], done: Array.isArray(p.done) ? p.done.filter((x) => typeof x === "string") : [], last: typeof p.last === "string" ? p.last : null };
  } catch { cache = EMPTY; }
  return cache;
}
const save = (p: GuideProgress) => write(PROGRESS_KEY, JSON.stringify(p));

export function useGuideProgress() {
  const p = useSyncExternalStore(subscribe, readProgress, () => EMPTY);
  return {
    progress: p,
    visit: useCallback((slug: string) => { const c = readProgress(); if (c.last === slug && c.visited.includes(slug)) return; save({ ...c, visited: c.visited.includes(slug) ? c.visited : [...c.visited, slug], last: slug }); }, []),
    toggleDone: useCallback((slug: string) => { const c = readProgress(); save({ ...c, done: c.done.includes(slug) ? c.done.filter((x) => x !== slug) : [...c.done, slug] }); }, []),
    reset: useCallback(() => write(PROGRESS_KEY, null), []),
  };
}
