// Sign-in and demo access on the hosted site (owner's request, 9 Dec 2026).
//
// CubeTwin has no server and no accounts of its own. Each host signs visitors in through its
// Intern2026 login host: vercel.json rewrites /api/auth/{login,callback,session,logout} there, so
// the session is an HttpOnly cookie on this host that scripts cannot read. The browser only learns
// what /api/auth/session says (Intern2026 docs/auth/multi-domain-sso.md).
//
// Demo access is authorization and stays Intern2026's: a visitor has it while /api/auth/session
// reports any role for the host's Partner (an Active membership, or Platform Admin). Signed in
// with roles: [] ("Authenticated · No Membership") is no access. Any error or unexpected answer is
// no access too.
//
// Since 15 Dec 2026 CubeTwin is a time-limited restricted application in Intern2026 (one Partner,
// `cubetwin`, for both hosts; Intern2026 src/auth/appAccess.ts). The session also reports `access`:
// granted, not configured, pending, expired, rejected, suspended, blocked or revoked, with the plan
// (Intern2 / Intern7 / Intern30 / Intern90 / Permanent) and its dates, decided with the server's clock. The
// home page, Platform, Hardware, Research, the experiment, Presentation and Concept Design open for
// members only (MembershipGate.tsx); everyone else gets one two-minute preview (POST
// /api/auth/preview) and can ask for access (POST /api/auth/request-access). Keynote keeps its
// demo-access gate (AccessGate.tsx) unchanged.
//
// This is a gate in the browser, not access control: the pages, their scripts and the
// documentation are public files. Nothing confidential may depend on it.
//
// The same rules as AutonomousEV's src/lib/auth (sites.ts, session.ts, demoAccess.ts), so a demo
// request reads the same wherever it starts.
import { WHATSAPP } from "../contact/contact";

export interface SignInSite {
  host: string;
  /** Intern2026 login host; mirrors AUTH_PROVIDERS in Intern2026 src/auth/providers.ts, which is the authority. */
  loginHost: string;
  /** The brand of the sign-in, as its login host shows it. */
  brand: string;
}

/**
 * Hosts with sign-in. One deployment serves both; each signs in under its own brand, so a demo
 * approval on one host does not open the other (ev-engineer and gamyaa memberships).
 * Every other host (localhost, Vercel previews) has no sign-in and no gate.
 */
export const SIGN_IN_SITES: readonly SignInSite[] = [
  { host: "cubetwin.ev.engineer", loginHost: "login.autonomous.ev.engineer", brand: "EV.ENGINEER™" },
  { host: "cubetwin.gamyaa.in", loginHost: "login.gamyaa.in", brand: "Gamyaa™ AeroSystems" },
];

export const AUTH_API = {
  login: "/api/auth/login",
  session: "/api/auth/session",
  logout: "/api/auth/logout",
  preview: "/api/auth/preview",
  requestAccess: "/api/auth/request-access",
} as const;

/** Lower case, without a port or a trailing dot; null for anything that is not a bare hostname. */
export function normalizeHostname(host: string | null | undefined): string | null {
  if (typeof host !== "string") return null;
  const h = host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  return h !== "" && /^[a-z0-9.-]+$/.test(h) ? h : null;
}

export function signInSiteFor(host: string | null | undefined): SignInSite | null {
  const h = normalizeHostname(host);
  return (h && SIGN_IN_SITES.find((s) => s.host === h)) || null;
}

// ── Which pages are gated ──────────────────────────────────────────────────
//
// Public: Quantum Lab, documentation, About, Contact and Privacy (their prerendered text, search listing
// and llms.txt are unchanged).
// Keynote: the demo-access gate, as before (sign in; any role or an approval, or the WhatsApp request).
// Members (CubeTwin access): every other page — the home page and the Research Framework index (a
// visitor may start the preview there without signing in: they were public pages), and Platform,
// Hardware Explorer, Battery Digital Twin, each Research Study, the experiment, Presentation, Concept
// Design and any other address that would open the platform (sign in first, as before).

/** True for the pages anyone may open. `path` has no trailing slash ("" is the home page). */
export function isPublicPath(path: string): boolean {
  return path === "/quantum"
    || path === "/docs" || path.startsWith("/docs/")
    || path === "/about" || path === "/contact" || path === "/privacy";
}

/** How a page is protected on a host with sign-in. */
export type Protection =
  | "public"
  /** Keynote: the demo-access gate (AccessGate), unchanged. */
  | "demo"
  /** CubeTwin access; the preview starts without signing in (home page, Research Framework index). */
  | "members-open"
  /** CubeTwin access; sign in first. */
  | "members";

export function protectionFor(path: string): Protection {
  if (isPublicPath(path)) return "public";
  if (path === "/keynote") return "demo";
  if (path === "" || path === "/" || path === "/research") return "members-open";
  return "members";
}

/** The sign-in site whose gate this page sits behind, or null when the page is open. */
export function gateFor(host: string, path: string): SignInSite | null {
  return isPublicPath(path) ? null : signInSiteFor(host);
}

// ── Return destinations (the same rules as Intern2026's sanitizeReturnPath) ──

const MAX_RETURN_PATH_LENGTH = 2048;

/** Query parameters that can carry credentials. They never go round a sign-in or into a request. */
const CREDENTIAL_PARAMS = new Set(["code", "state", "token", "access_token", "id_token", "refresh_token", "session", "session_id", "sid", "password", "secret"]);

/** Ad-click and campaign parameters: they identify a click, not the page. */
const TRACKING_PARAM = /^(utm_[a-z_]+|gclid|gbraid|wbraid|dclid|fbclid|msclkid|mc_eid|_ga|_gl)$/i;

function filterQuery(search: string, keep: (key: string) => boolean): string {
  const pairs = search.replace(/^\?/, "").split("&").filter((pair) => {
    if (pair === "") return false;
    const rawKey = pair.split("=")[0]!;
    let key = rawKey;
    try {
      key = decodeURIComponent(rawKey.replace(/\+/g, " "));
    } catch {
      // A malformed escape is kept as written.
    }
    return keep(key);
  });
  return pairs.length > 0 ? `?${pairs.join("&")}` : "";
}

export const withoutCredentialParams = (search: string) => filterQuery(search, (k) => !CREDENTIAL_PARAMS.has(k.toLowerCase()));
const withoutTrackingParams = (search: string) => filterQuery(search, (k) => !TRACKING_PARAM.test(k));

function hasControlCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const c = value.charCodeAt(i);
    if (c < 32 || c === 127) return true;
  }
  return false;
}

/** A normalised path + query + hash that stays on `host`, or null when `raw` could leave it. */
export function sanitizeReturnPath(raw: string | null | undefined, host: string): string | null {
  if (typeof raw !== "string" || raw.length === 0 || raw.length > MAX_RETURN_PATH_LENGTH) return null;
  if (raw[0] !== "/" || raw[1] === "/" || raw[1] === "\\" || raw.includes("\\") || hasControlCharacter(raw)) return null;
  const origin = `https://${host}`;
  let url: URL;
  try {
    url = new URL(raw, origin);
  } catch {
    return null;
  }
  return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : null;
}

export interface PageLocation {
  hostname: string;
  pathname: string;
  search: string;
  hash: string;
}

/** Where a sign-in returns to: path, query without credentials, hash. Too long, it drops the hash, then the query. */
export function returnPathFor(page: PageLocation): string {
  const host = normalizeHostname(page.hostname) ?? "localhost";
  const query = withoutCredentialParams(page.search);
  for (const candidate of [`${page.pathname}${query}${page.hash}`, `${page.pathname}${query}`, page.pathname]) {
    const path = sanitizeReturnPath(candidate, host);
    if (path) return path;
  }
  return "/";
}

/**
 * The Login button's destination: this host's sign-in start, back to this exact page. The trigger
 * and label appear in the visitor's activation record in Intern2026 (display only).
 */
export function loginHref(page: PageLocation, label: string): string {
  return `${AUTH_API.login}?return=${encodeURIComponent(returnPathFor(page))}&trigger=premium_route_required&label=${encodeURIComponent(label.slice(0, 80))}`;
}

/** The Use another account form's action: ends this host's session and single sign-on, then back here. */
export function logoutAction(page: PageLocation): string {
  return `${AUTH_API.logout}?return=${encodeURIComponent(returnPathFor(page))}`;
}

// ── The session, as Intern2026 reports it ─────────────────────────────────

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}

/** CubeTwin access as Intern2026 decides it (with its own clock). */
export type AccessState = "granted" | "not_configured" | "pending" | "expired" | "rejected" | "suspended" | "blocked" | "revoked";

const ACCESS_STATES: readonly AccessState[] = ["granted", "not_configured", "pending", "expired", "rejected", "suspended", "blocked", "revoked"];

/** Why access is granted: an approved plan, a Gamyaa™ AeroSystems / EV.ENGINEER™ Admin role, or Platform Admin. */
export type AccessSource = "membership" | "organization" | "platform_admin";

export interface AppAccessInfo {
  state: AccessState;
  source: AccessSource | null;
  /** Intern2, Intern7, Intern30, Intern90, Permanent, or null (an organisation member's or no plan). */
  plan: string | null;
  activatedAt: number | null;
  expiresAt: number | null;
  /** Granted with an end: what is left, by the server's clock. */
  remainingMs: number | null;
  requestedAt: number | null;
  /** The preview's length (two minutes). */
  previewMs: number;
}

export type SessionCheck =
  | { kind: "anonymous" }
  /**
   * `approved`: an Admin has already approved this person somewhere in Intern2026 (it opens nothing there).
   * `access`: CubeTwin access, when the login host reports it (absent from a login host without it).
   */
  | { kind: "authenticated"; user: AuthUser; roles: string[]; approved: boolean; access?: AppAccessInfo }
  /** No usable answer: the service is not deployed, refused this host, or failed. */
  | { kind: "unavailable" };

const text = (value: unknown): string => (typeof value === "string" ? value : "");
const time = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null);

/** Reads the session's `access`; null for anything else (fail closed: no access). */
export function parseAccess(value: unknown): AppAccessInfo | null {
  if (typeof value !== "object" || value === null) return null;
  const a = value as Record<string, unknown>;
  if (a.app !== "cubetwin" || !ACCESS_STATES.includes(a.state as AccessState)) return null;
  const remaining = typeof a.remainingMs === "number" && Number.isFinite(a.remainingMs) && a.remainingMs >= 0 ? a.remainingMs : null;
  const preview = typeof a.previewMs === "number" && a.previewMs > 0 && a.previewMs <= 10 * 60_000 ? a.previewMs : 120_000;
  const source = a.source === "membership" || a.source === "organization" || a.source === "platform_admin" ? a.source : null;
  return {
    state: a.state as AccessState,
    source,
    plan: typeof a.plan === "string" && a.plan !== "" ? a.plan : null,
    activatedAt: time(a.activatedAt),
    expiresAt: time(a.expiresAt),
    remainingMs: remaining,
    requestedAt: time(a.requestedAt),
    previewMs: preview,
  };
}

/** Reads a /api/auth/session body. A session for another host, or any other shape, is not a session. */
export function parseSession(body: unknown, host: string): SessionCheck {
  if (typeof body !== "object" || body === null) return { kind: "unavailable" };
  const value = body as Record<string, unknown>;
  if (value.authenticated === false) return { kind: "anonymous" };
  if (value.authenticated !== true || value.domain !== host) return { kind: "unavailable" };
  const user = (typeof value.user === "object" && value.user !== null ? value.user : {}) as Record<string, unknown>;
  const access = parseAccess(value.access);
  return {
    kind: "authenticated",
    user: { id: text(user.id), name: text(user.name), email: text(user.email) },
    roles: Array.isArray(value.roles) ? value.roles.filter((role): role is string => typeof role === "string") : [],
    approved: value.approved === true,
    ...(access ? { access } : {}),
  };
}

export async function checkSession(host: string, signal?: AbortSignal): Promise<SessionCheck> {
  try {
    const res = await fetch(AUTH_API.session, { cache: "no-store", credentials: "same-origin", headers: { accept: "application/json" }, signal });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("application/json")) return { kind: "unavailable" };
    return parseSession(await res.json(), host);
  } catch {
    return { kind: "unavailable" };
  }
}

// ── CubeTwin access: the preview and the request ──────────────────────────

/** Whether someone in this state may have the preview (once): no access yet, or a request waiting. */
export function previewAllowed(state: AccessState): boolean {
  return state === "not_configured" || state === "pending";
}

export type PreviewAnswer =
  | { state: "active"; remainingMs: number; durationMs: number }
  | { state: "expired" }
  /** A member: no preview needed. */
  | { state: "not_needed" }
  /** Expired, rejected, suspended, blocked or revoked: no preview. */
  | { state: "unavailable"; access: AccessState | null }
  /** No usable answer. */
  | { state: "error" };

async function postJson(url: string, signal?: AbortSignal): Promise<{ status: number; body: Record<string, unknown> | null }> {
  const res = await fetch(url, { method: "POST", cache: "no-store", credentials: "same-origin", headers: { accept: "application/json" }, signal });
  const json = (res.headers.get("content-type") ?? "").includes("application/json") ? await res.json().catch(() => null) : null;
  return { status: res.status, body: typeof json === "object" && json !== null ? (json as Record<string, unknown>) : null };
}

/** Reads a POST /api/auth/preview body. */
export function parsePreview(body: unknown): PreviewAnswer {
  if (typeof body !== "object" || body === null) return { state: "error" };
  const v = body as Record<string, unknown>;
  switch (v.state) {
    case "active": {
      const remaining = typeof v.remainingMs === "number" && Number.isFinite(v.remainingMs) ? Math.max(0, v.remainingMs) : null;
      const duration = typeof v.durationMs === "number" && v.durationMs > 0 ? v.durationMs : 120_000;
      if (remaining === null) return { state: "error" };
      return remaining > 0 ? { state: "active", remainingMs: Math.min(remaining, duration), durationMs: duration } : { state: "expired" };
    }
    case "expired": return { state: "expired" };
    case "not_needed": return { state: "not_needed" };
    case "unavailable": return { state: "unavailable", access: ACCESS_STATES.includes(v.access as AccessState) ? (v.access as AccessState) : null };
    default: return { state: "error" };
  }
}

/** Starts (or reads) this visitor's preview. Its start is kept by Intern2026; reloading never restarts it. */
export async function startPreview(signal?: AbortSignal): Promise<PreviewAnswer> {
  try {
    const { status, body } = await postJson(AUTH_API.preview, signal);
    return status === 200 ? parsePreview(body) : { state: "error" };
  } catch {
    return { state: "error" };
  }
}

export type AccessRequestResult =
  | "created" | "renewal_requested" | "already_pending" | "already_granted"
  | "not_allowed" | "requests_closed" | "email_unverified"
  | "not_signed_in" | "rate_limited" | "error";

const REQUEST_RESULTS: readonly AccessRequestResult[] = [
  "created", "renewal_requested", "already_pending", "already_granted", "not_allowed", "requests_closed", "email_unverified",
];

/** Asks Intern2026 for CubeTwin access (or its renewal). It grants nothing: an administrator decides. */
export async function requestAccess(): Promise<{ result: AccessRequestResult; access: AppAccessInfo | null }> {
  try {
    const { status, body } = await postJson(AUTH_API.requestAccess);
    if (status === 401) return { result: "not_signed_in", access: null };
    if (status === 429) return { result: "rate_limited", access: null };
    const result = body?.result;
    if (status !== 200 || !REQUEST_RESULTS.includes(result as AccessRequestResult)) return { result: "error", access: null };
    return { result: result as AccessRequestResult, access: parseAccess(body?.access) };
  } catch {
    return { result: "error", access: null };
  }
}

/**
 * Whether the session opens the interactive pages without a request: any role for this host's Partner, or
 * someone an Admin has already approved anywhere in Intern2026 (`approved`). The WhatsApp request is only
 * for people the team doesn't know yet.
 */
export function hasDemoAccess(roles: readonly string[], approved: boolean): boolean {
  return roles.length > 0 || approved;
}

// ── The WhatsApp demo-access request ───────────────────────────────────────

/** The page as a request names it: https on a sign-in host, no credential or ad-click parameters; else null. */
export function requestUrlFor(page: PageLocation): string | null {
  const site = signInSiteFor(page.hostname);
  if (!site) return null;
  const path = returnPathFor({ ...page, hostname: site.host, search: withoutTrackingParams(page.search) });
  return `https://${site.host}${path}`;
}

/** The predefined message, word for word (the same as AutonomousEV's). */
export function demoRequestMessage({ url, email }: { url: string; email: string }): string {
  return [
    "Hello Team,",
    "",
    "I would like to request demo access to the following platform.",
    "",
    `URL: ${url}`,
    "",
    `Registered Email: ${email}`,
    "",
    "Kindly provide me with demo access.",
    "",
    "Thank you.",
  ].join("\n");
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** WhatsApp Click-to-Chat with the request filled in, or null when the URL or email is not acceptable. */
export function demoRequestHref(page: PageLocation, rawEmail: string): string | null {
  const url = requestUrlFor(page);
  const email = rawEmail.trim();
  if (!url || email.length > 254 || !EMAIL.test(email)) return null;
  return `https://wa.me/${WHATSAPP.e164}?text=${encodeURIComponent(demoRequestMessage({ url, email }))}`;
}
