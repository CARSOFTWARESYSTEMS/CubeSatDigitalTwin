// Browser state for sign-in and demo-access requests on this host: UX state only.
//
// Which page a Login click left from (so the page it comes back to can say "Authentication
// successful"), which request dialogs this tab has shown, whether this tab opened WhatsApp and came
// back, and which pages this browser asked for (so an approval is greeted once). Keys are page
// paths. Never an email, a message, a WhatsApp link or anything else from the session.
//
// None of it is evidence that a request was sent: Click-to-Chat reports nothing back. And none of it
// opens anything: access is the session's roles (access.ts). Storage can be missing or throw (private
// modes, blocked storage); every access is guarded.
//
// Mirrors AutonomousEV's src/lib/auth/demoAccessState.ts, which the same visitors meet there.

/** A Login click counts as coming back for this long (the sign-in's own state lasts 10 minutes too). */
export const LOGIN_PENDING_MS = 10 * 60_000;
/** A request this browser made is greeted on approval for this long. */
export const DEMO_REQUEST_MEMORY_MS = 30 * 24 * 60 * 60_000;

export const DEMO_STORAGE_KEYS = {
  /** sessionStorage: the page a Login click in this tab left from ({ path, at }). */
  loginPending: "cubetwin.login-pending",
  /** sessionStorage: pages whose request dialog opened in this tab (it opens by itself once). */
  dialogShown: "cubetwin.demo-dialog-shown",
  /** sessionStorage: this tab opened WhatsApp for a page ({ key, at, returned }). */
  whatsApp: "cubetwin.demo-whatsapp",
  /** localStorage: pages this browser opened a request for ({ [path]: at }). */
  requested: "cubetwin.demo-requested",
} as const;

type Area = "local" | "session";

function area(kind: Area): Storage | null {
  try {
    return kind === "local" ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

function readJson(kind: Area, key: string): unknown {
  try {
    const raw = area(kind)?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeJson(kind: Area, key: string, value: unknown): void {
  try {
    area(kind)?.setItem(key, JSON.stringify(value));
  } catch {
    // UX state only: losing it is harmless.
  }
}

function remove(kind: Area, key: string): void {
  try {
    area(kind)?.removeItem(key);
  } catch {
    // As above.
  }
}

const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

// ── A Login click on its way back ────────────────────────────────────────────

export function markLoginPending(path: string, now: number): void {
  writeJson("session", DEMO_STORAGE_KEYS.loginPending, { path, at: now });
}

/** Whether a Login click in this tab left from `path` and can be coming back now. Forgets it either way. */
export function takeLoginPending(path: string, now: number): boolean {
  const value = readJson("session", DEMO_STORAGE_KEYS.loginPending) as { path?: unknown; at?: unknown } | null;
  remove("session", DEMO_STORAGE_KEYS.loginPending);
  if (!value || value.path !== path || !isTime(value.at)) return false;
  return value.at <= now && now - value.at < LOGIN_PENDING_MS;
}

// ── The request dialog opens by itself once per page per tab ─────────────────

function shownKeys(): string[] {
  const value = readJson("session", DEMO_STORAGE_KEYS.dialogShown);
  return Array.isArray(value) ? value.filter((k): k is string => typeof k === "string") : [];
}

export function dialogShownFor(key: string): boolean {
  return shownKeys().includes(key);
}

export function markDialogShown(key: string): void {
  const keys = shownKeys();
  if (!keys.includes(key)) writeJson("session", DEMO_STORAGE_KEYS.dialogShown, [...keys, key].slice(-50));
}

// ── WhatsApp opened from this tab ────────────────────────────────────────────

export interface WhatsAppVisit {
  at: number;
  /** The visitor has come back to this tab since. */
  returned: boolean;
}

export function whatsAppVisitFor(key: string): WhatsAppVisit | null {
  const value = readJson("session", DEMO_STORAGE_KEYS.whatsApp) as { key?: unknown; at?: unknown; returned?: unknown } | null;
  if (!value || value.key !== key || !isTime(value.at)) return null;
  return { at: value.at, returned: value.returned === true };
}

export function markWhatsAppOpened(key: string, now: number): void {
  writeJson("session", DEMO_STORAGE_KEYS.whatsApp, { key, at: now, returned: false });
  const requested = requestedPages();
  requested[key] = now;
  writeJson("local", DEMO_STORAGE_KEYS.requested, requested);
}

export function markWhatsAppReturned(key: string): void {
  const visit = whatsAppVisitFor(key);
  if (visit && !visit.returned) writeJson("session", DEMO_STORAGE_KEYS.whatsApp, { key, at: visit.at, returned: true });
}

// ── Requests this browser made, for greeting an approval once ────────────────

function requestedPages(): Record<string, number> {
  const value = readJson("local", DEMO_STORAGE_KEYS.requested);
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter(([, at]) => isTime(at))) as Record<string, number>;
}

/** Whether this browser opened a request for `key` in the last 30 days; forgets it either way. */
export function takeRequestFor(key: string, now: number): boolean {
  const requested = requestedPages();
  const at = requested[key];
  if (at === undefined) return false;
  delete requested[key];
  if (Object.keys(requested).length > 0) writeJson("local", DEMO_STORAGE_KEYS.requested, requested);
  else remove("local", DEMO_STORAGE_KEYS.requested);
  return at <= now && now - at < DEMO_REQUEST_MEMORY_MS;
}

// ── Opening WhatsApp ─────────────────────────────────────────────────────────

/**
 * Opens a Click-to-Chat link in a new tab, which hands over to the WhatsApp app where one is
 * installed and otherwise shows WhatsApp Web or its download page, so this page and its session stay
 * as they are. Where the browser refuses a new tab (some in-app browsers), the link opens here and
 * Back returns to the page.
 *
 * Call it straight from a click handler, before any await, or the new tab is blocked as a pop-up.
 */
export function openWhatsApp(href: string): "new-tab" | "this-tab" {
  // Not "noopener" in the features: with it, window.open returns null and a blocked tab can't be told apart.
  const opened = window.open(href, "_blank");
  if (opened) {
    try {
      opened.opener = null;
    } catch {
      // Cross-origin already: nothing to sever.
    }
    return "new-tab";
  }
  window.location.assign(href);
  return "this-tab";
}
