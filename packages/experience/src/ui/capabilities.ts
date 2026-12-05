"use client";
// Browser capabilities as external stores: correct during hydration (server
// snapshot first), no setState inside effects.
import { useSyncExternalStore } from "react";

const noop = () => () => {};

function detectWebGL(): boolean {
  try { const c = document.createElement("canvas"); return !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { return false; }
}
let webglCache: boolean | null = null;
export function useWebGL(): boolean {
  return useSyncExternalStore(noop, () => (webglCache ??= detectWebGL()), () => true);
}

const RM = "(prefers-reduced-motion: reduce)";
export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => { const mq = window.matchMedia(RM); mq.addEventListener("change", cb); return () => mq.removeEventListener("change", cb); },
    () => window.matchMedia(RM).matches,
    () => false,
  );
}

/** The URL hash as an external store; `setHash` updates it with replaceState and notifies subscribers. */
const hashListeners = new Set<() => void>();
export function useHash(): string {
  return useSyncExternalStore(
    (cb) => { hashListeners.add(cb); window.addEventListener("hashchange", cb); return () => { hashListeners.delete(cb); window.removeEventListener("hashchange", cb); }; },
    () => window.location.hash,
    () => "",
  );
}
export function setHash(h: string) {
  if (typeof window === "undefined" || window.location.hash === h) return;
  window.history.replaceState(null, "", h);
  hashListeners.forEach((l) => l());
}

/** A CSS media query as an external store (false on the server). */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (cb) => { const mq = window.matchMedia(query); mq.addEventListener("change", cb); return () => mq.removeEventListener("change", cb); },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
