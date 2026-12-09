import { EVENTS } from "./events";
import type { EventName } from "./events";
import { canonicalPath, CONSENT_KEY, CONSENT_MAX_AGE, eligible, platformOrigins, safeUrl, sanitize } from "./privacy";
import type { AnalyticsClient, AnalyticsConfig, Consent, EventParams } from "./types";

const DENIED = { analytics_storage: "denied", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };
export function createAnalytics(config: AnalyticsConfig, w: Window = window): AnalyticsClient {
  const d = w.document;
  let consent: Consent = "unknown", loaded = false, disposed = false, lastPath = "", previous = "", entry = "", userId: string | null = null;
  let lastTick = Date.now(), lastActivity = lastTick, activeMs = 0, reportedMs = 0, exited = false;
  const features = new Map<string, number>();
  const scrollSeen = new Set<number>();
  const recent = new Map<string, number>();
  let minute = Date.now(), count = 0;
  const cleanups: (() => void)[] = [];
  const enabled = eligible(config, w);
  // Both CubeTwin hosts are one platform: each page is reported under the origin it was visited on, so GA4's
  // Hostname dimension separates the domains while every other report combines them.
  const origin = platformOrigins(config).includes(w.location.origin) ? w.location.origin : config.origin;
  const push = (v: unknown) => { try { (w.dataLayer ??= []).push(v); } catch { /* A blocked or broken vendor must not break navigation. */ } };
  function command(..._args: unknown[]) { push(arguments); }
  const tick = () => {
    const now = Date.now();
    if (!d.hidden) activeMs += Math.max(0, Math.min(now, lastActivity + 30_000) - lastTick);
    lastTick = now;
  };
  const meta = () => config.routes.find((r) => r.path === canonicalPath(w.location.pathname)) ?? { path: "/404", title: "Page not found", category: "error", section: "error" };
  let currentMeta: ReturnType<typeof meta> | undefined;
  const track = (event: EventName, params: EventParams = {}) => {
    if (!enabled || disposed || consent !== "granted" || !EVENTS.includes(event)) return;
    const fields = sanitize(params, config);
    const now = Date.now();
    if (now - minute >= 60_000) { minute = now; count = 0; recent.clear(); }
    const key = event + JSON.stringify(fields);
    // Suppress duplicate handlers / StrictMode and bound bursts; page navigation and summaries are never rate-limited.
    const critical = ["page_view", "page_exit", "page_engagement", "feature_open", "feature_close"].includes(event);
    if (!critical && (now - (recent.get(key) ?? -Infinity) < 250 || count >= 120)) return;
    if (!critical) { count++; recent.set(key, now); }
    const m = currentMeta ?? meta();
    push({ ct_params: null, ct_user_id: null }); // Reset GTM v2 nested state so absent fields cannot leak from the previous event.
    push({ event: "ct_event", ct_event_name: event, ct_consent: "granted", ct_params: {
      page_location: origin + m.path, page_path: m.path, page_title: m.title,
      page_category: m.category, page_section: m.section, module_name: m.module ?? m.section,
      project_name: "cubetwin", platform_name: "cubetwin", 
      page_referrer: previous || safeUrl(d.referrer, config, origin), auth_state: userId ? "authenticated" : "anonymous", ...fields,
    }, ct_user_id: userId });
  };
  const closeFeature = (name: string) => {
    tick(); const start = features.get(name); if (start === undefined) return;
    track("feature_close", { feature_name: name, duration_seconds: (activeMs - start) / 1000 }); features.delete(name);
  };
  const feature = (name: string) => {
    if (consent !== "granted" || !config.values.includes(name) || features.has(name)) return () => {};
    tick(); features.set(name, activeMs); track("feature_open", { feature_name: name }); return () => closeFeature(name);
  };
  const flush = () => { tick(); const duration = (activeMs - reportedMs) / 1000; if (duration > 0) track("page_engagement", { duration_seconds: duration }); reportedMs = activeMs; };
  const page = () => {
    if (!enabled || consent !== "granted" || disposed) return;
    const path = canonicalPath(w.location.pathname);
    if (path === lastPath) return;
    // End the old page using its stored context before advancing to the new page.
    flush(); [...features.keys()].forEach(closeFeature);
    previous = lastPath ? origin + (config.routes.some((r) => r.path === lastPath) ? lastPath : "/404") : "";
    lastPath = path; const m = meta(); currentMeta = m;
    entry ||= m.path;
    activeMs = 0; reportedMs = 0; lastTick = lastActivity = Date.now(); exited = false; scrollSeen.clear();
    // Sanitized defaults also apply to Google's automatic session/engagement events.
    command("set", { page_location: origin + m.path, page_title: m.title, page_referrer: previous || safeUrl(d.referrer, config, origin) });
    track("page_view"); feature(m.section);
    if (["/platform", "/subsystems/battery"].includes(m.path)) track("digital_twin_open");
    if (m.path.startsWith("/research/")) track("research_topic_view");
    if (m.path.startsWith("/experiment/")) track("experiment_open");
  };
  const removeCookies = () => {
    for (const c of d.cookie.split(";")) {
      const name = c.trim().split("=")[0]!;
      if (!/^_ga(?:_|$)/.test(name)) continue;
      const domains = ["", ...w.location.hostname.split(".").map((_, i, a) => a.slice(i).join(".")).filter((v) => v.includes("."))];
      for (const domain of domains) d.cookie = `${name}=; Max-Age=0; path=/;${domain ? ` domain=${domain};` : ""} SameSite=Lax; Secure`;
    }
  };
  const setConsent = (value: "granted" | "denied") => {
    if (!enabled || disposed) return;
    const wasGranted = consent === "granted";
    consent = value;
    try { w.localStorage.setItem(CONSENT_KEY, JSON.stringify({ value, at: Date.now() })); } catch {}
    if (value === "denied") {
      // Disable the destination before updating consent; reload unloads vendor listeners and timers.
      (w as unknown as Record<string, unknown>)[`ga-disable-${config.measurementId}`] = true;
      userId = null; features.clear(); command("set", { user_id: null }); command("consent", "update", DENIED); removeCookies();
      if (wasGranted && loaded) w.location.reload();
    } else if (!wasGranted) {
      (w as unknown as Record<string, unknown>)[`ga-disable-${config.measurementId}`] = false;
      command("consent", "update", { ...DENIED, analytics_storage: "granted" });
      command("set", { send_page_view: false, allow_google_signals: false, allow_ad_personalization_signals: false, ads_data_redaction: true, url_passthrough: false, user_id: userId });
      if (!loaded && !d.getElementById("cubetwin-gtm")) {
        loaded = true;
        // Official async GTM loader; consent has already been configured, no noscript bypass.
        push({ "gtm.start": Date.now(), event: "gtm.js" });
        const script = d.createElement("script"); script.async = true; script.id = "cubetwin-gtm";
        script.src = `https://www.googletagmanager.com/gtm.js?id=${config.containerId}`;
        const nonce = d.querySelector<HTMLScriptElement>("script[nonce]")?.nonce; if (nonce) script.nonce = nonce;
        d.head.appendChild(script);
      }
      lastPath = ""; activeMs = reportedMs = 0; lastTick = lastActivity = Date.now(); page();
    }
    w.dispatchEvent(new Event("cubetwin:consent"));
  };
  const listen = (target: EventTarget, name: string, fn: EventListener, options?: AddEventListenerOptions) => {
    target.addEventListener(name, fn, options); cleanups.push(() => target.removeEventListener(name, fn, options));
  };
  if (enabled) {
    command("consent", "default", DENIED);
    try {
      const saved = JSON.parse(w.localStorage.getItem(CONSENT_KEY) ?? "null");
      if (saved && ["granted", "denied"].includes(saved.value) && typeof saved.at === "number" && Date.now() - saved.at >= 0 && Date.now() - saved.at < CONSENT_MAX_AGE) setConsent(saved.value);
    } catch {}
    const activity = () => { tick(); lastActivity = Date.now(); };
    // Presence only: no keys, coordinates, text or form contents are read.
    for (const event of ["pointerdown", "keydown", "scroll", "touchstart"]) listen(d, event, activity, { passive: true });
    listen(d, "visibilitychange", () => { if (d.hidden) { // tick was last visible until this instant
      const now = Date.now(); activeMs += Math.max(0, Math.min(now, lastActivity + 30_000) - lastTick); lastTick = now; flush();
    } else { lastTick = lastActivity = Date.now(); } });
    listen(w, "pagehide", () => { if (exited) return; flush(); [...features.keys()].forEach(closeFeature); track("page_exit"); exited = true; });
    listen(w, "pageshow", (event) => { if ((event as PageTransitionEvent).persisted) { lastPath = ""; activeMs = reportedMs = 0; page(); } });
    listen(w, "popstate", page);
    for (const key of ["pushState", "replaceState"] as const) {
      const original = w.history[key];
      const wrapped: History[typeof key] = function (data, unused, url) { original.call(w.history, data, unused, url); queueMicrotask(page); };
      w.history[key] = wrapped; cleanups.push(() => { if (w.history[key] === wrapped) w.history[key] = original; });
    }
    listen(w, "storage", (e) => { if ((e as StorageEvent).key === CONSENT_KEY) w.location.reload(); });
    listen(d, "scroll", () => {
      if (consent !== "granted") return;
      const height = d.documentElement.scrollHeight - w.innerHeight; if (height <= 0) return;
      const percent = Math.min(100, Math.round(w.scrollY / height * 100));
      for (const p of [25, 50, 75, 90, 100]) if (percent >= p && !scrollSeen.has(p)) { scrollSeen.add(p); track("scroll_depth", { percent_scrolled: p }); }
    }, { passive: true });
    listen(w, "error", () => track("app_error", { error_code: "runtime_error" }));
    listen(w, "unhandledrejection", () => track("app_error", { error_code: "unhandled_rejection" }));
  }
  return { track, page, consent: setConsent, getConsent: () => consent, feature,
    setUserId(id) {
      // Opaque identifiers only (apps/web/src/auth/identity.ts hashes the sign-in account's id): never an email or name.
      if (id !== null && !/^(?:[a-f0-9]{32,64}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(id)) return;
      userId = id;
      if (enabled && consent === "granted") { command("set", { user_id: id }); push({ event: "ct_identity", ct_user_id: id, ct_consent: consent }); }
    },
    dispose() { if (disposed) return; flush(); [...features.keys()].forEach(closeFeature); disposed = true; cleanups.forEach((f) => f()); features.clear(); recent.clear(); },
  };
}
