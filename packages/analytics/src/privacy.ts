import { PARAMS } from "./events";
import type { AnalyticsConfig, EventParams } from "./types";
export const CONSENT_KEY = "cubetwin.analytics-consent.v1";
export const CONSENT_MAX_AGE = 180 * 86400_000;
export function canonicalPath(path: string): string {
  const p = path.replace(/\/+$/, "") || "/";
  return p === "/tutorial" || p === "/lesson" ? "/research" : p.startsWith("/lesson/") ? p.replace("/lesson/", "/research/") : p;
}
export function safeUrl(raw: string, config: AnalyticsConfig): string {
  try {
    const u = new URL(raw, config.origin);
    if (!/^https?:$/.test(u.protocol) || u.username || u.password) return "";
    if (u.origin === config.origin) {
      const p = canonicalPath(u.pathname);
      return u.origin + (config.routes.some((r) => r.path === p) ? p : "/404");
    }
    return config.externalHosts.includes(u.hostname) ? u.origin + "/" : "";
  } catch { return ""; }
}
/** Drop all unrecognized keys AND values; never serialize a caller's object. */
export function sanitize(params: EventParams, config: AnalyticsConfig): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const k of PARAMS) {
    const v = params[k];
    if (v === undefined) continue;
    if (k === "link_url") { const url = typeof v === "string" ? safeUrl(v, config) : ""; if (url) out[k] = url; }
    else if (k === "duration_seconds" && typeof v === "number" && Number.isFinite(v) && v >= 0) out[k] = Math.min(86400, Math.round(v * 100) / 100);
    else if (k === "percent_scrolled" && typeof v === "number" && [25, 50, 75, 90, 100].includes(v)) out[k] = v;
    else if (typeof v === "string" && config.values.includes(v)) out[k] = v;
  }
  return out;
}
export function eligible(config: AnalyticsConfig, w: Window): boolean {
  return config.enabled && /^GTM-[A-Z0-9]+$/.test(config.containerId) && /^G-[A-Z0-9]+$/.test(config.measurementId)
    && w.location.protocol === "https:" && w.location.origin === config.origin
    && !/^(localhost|127\.|0\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])|\.(local|test|invalid)$/.test(w.location.hostname)
    && !w.navigator.webdriver;
}
