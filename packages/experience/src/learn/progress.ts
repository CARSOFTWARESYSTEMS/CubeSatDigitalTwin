"use client";
// Learning progress, kept in this browser only (localStorage): no account, no server, no
// personal data. A lesson counts as complete only after an explicit "Complete lesson" action
// taken once its knowledge check is answered (LessonShell); opening a page never completes it.
// The store is an external store, so prerendered pages hydrate with "no progress" and then
// show the learner's own state without a hydration mismatch.
import { useSyncExternalStore } from "react";

export type StageId = "wonder" | "observe" | "understand" | "derive" | "implement" | "experiment" | "validate" | "research";
export const STAGE_IDS: readonly StageId[] = ["wonder", "observe", "understand", "derive", "implement", "experiment", "validate", "research"];

export interface LessonProgress {
  /** ISO time of the first visit. */
  startedAt: string;
  /** Furthest stage reached (by scrolling or the stage rail). */
  stage: StageId;
  /** Stages the learner has seen. */
  seen: StageId[];
  /** Knowledge-check answers: question id → chosen option index. */
  answers: Record<string, number>;
  /** ISO time of the explicit completion, or undefined. */
  completedAt?: string;
}

export interface Progress {
  v: 1;
  lessons: Record<string, LessonProgress>;
  /** Slug of the lesson most recently opened. */
  last?: string;
}

const KEY = "cubetwin.learning.v1";
const EMPTY: Progress = { v: 1, lessons: {} };
const listeners = new Set<() => void>();
let cache: Progress | null = null;
let raw: string | null | undefined;

function read(): Progress {
  if (typeof window === "undefined") return EMPTY;
  let r: string | null = null;
  try { r = window.localStorage.getItem(KEY); } catch { r = null; }
  if (r === raw && cache) return cache;
  raw = r;
  try {
    const p = r ? (JSON.parse(r) as Progress) : null;
    cache = p && p.v === 1 && typeof p.lessons === "object" ? p : EMPTY;
  } catch {
    cache = EMPTY; // a corrupted entry is ignored, never thrown
  }
  return cache;
}

function write(next: Progress) {
  cache = next;
  try { raw = JSON.stringify(next); window.localStorage.setItem(KEY, raw); } catch { /* private mode: progress lives for this page only */ }
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb(); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(cb); window.removeEventListener("storage", onStorage); };
}

export function useProgress(): Progress {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}

const now = () => new Date().toISOString();
const later = (a: StageId, b: StageId) => (STAGE_IDS.indexOf(b) > STAGE_IDS.indexOf(a) ? b : a);

function update(slug: string, f: (l: LessonProgress) => LessonProgress, setLast = true) {
  const p = read();
  const cur = p.lessons[slug] ?? { startedAt: now(), stage: "wonder", seen: [], answers: {} };
  write({ ...p, last: setLast ? slug : p.last, lessons: { ...p.lessons, [slug]: f(cur) } });
}

export const progress = {
  visit(slug: string) { update(slug, (l) => l); },
  reachStage(slug: string, stage: StageId) {
    const l = read().lessons[slug];
    if (l && l.seen.includes(stage) && STAGE_IDS.indexOf(l.stage) >= STAGE_IDS.indexOf(stage)) return; // nothing new: no write
    update(slug, (x) => ({ ...x, stage: later(x.stage, stage), seen: x.seen.includes(stage) ? x.seen : [...x.seen, stage] }));
  },
  answer(slug: string, question: string, option: number) { update(slug, (l) => ({ ...l, answers: { ...l.answers, [question]: option } })); },
  complete(slug: string) { update(slug, (l) => ({ ...l, completedAt: l.completedAt ?? now() })); },
  reopen(slug: string) { update(slug, (l) => { const { completedAt: _done, ...rest } = l; void _done; return rest; }); },
  /** Forget everything (the tutorial's "Reset progress"). */
  reset() { write(EMPTY); },
};

export const isComplete = (p: Progress, slug: string) => !!p.lessons[slug]?.completedAt;
