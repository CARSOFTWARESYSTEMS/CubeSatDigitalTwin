// CubeTwin access (Intern2026's time-limited restricted application; access.ts says which pages).
//
//   checking                     → the page itself on a prerendered, hydrated page (its HTML is public);
//                                  elsewhere a blank page in the site's background
//   member (access granted)      → the page, with a small access chip when the access has an end
//                                  (plan, days left, expiry date); re-checked every minute, when the tab
//                                  comes back and at the expiry, so suspension, revocation and expiry
//                                  close the page without a reload
//   no access yet / pending      → the page for the two-minute preview (once: Intern2026 keeps its start,
//                                  so reloads, page changes, signing in and the other domain never
//                                  restart it), with a quiet countdown; then the state's screen
//   signed out                   → home page and Research Framework: the preview, then Sign in;
//                                  every other page: Sign in first (as before)
//   expired / rejected / suspended / blocked / revoked → that state's screen, no preview
//   no usable answer             → "Sign-in isn't available right now" (no access)
//
// The screens are the admin portal's Access not configured / Access request pending cards, in the
// site's own gate style (gate.css). Requests go to Intern2026 (POST /api/auth/request-access), where
// the GAMYAA™ AeroSystems and EV.ENGINEER™ administrators decide; signing in or asking opens nothing.
// Timers run on the browser's monotonic clock against the server's remaining time: the device's date
// changes nothing.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BrandName } from "../../../../packages/experience/src/design/BrandName";
import { CONTACT_COMPANY } from "../contact/contact";
import { Shell } from "../docs/Layout";
import { routeMeta } from "../seo/routes";
import {
  checkSession, loginHref, logoutAction, previewAllowed, requestAccess, startPreview,
  type AccessRequestResult, type AppAccessInfo, type AuthUser, type PageLocation, type SignInSite,
} from "./access";
import { syncAnalyticsIdentity } from "./identity";
import "./gate.css";

/** How often an open page re-reads its access (suspension or revocation closes it within this). */
export const RECHECK_MS = 60_000;
/** Coming back to the tab re-reads the access when the last check is older than this. */
const RETURN_RECHECK_MS = 15_000;
/** setTimeout's largest delay; longer waits are re-armed by the periodic re-check. */
const MAX_TIMER_MS = 2_147_483_647;

type Phase =
  | { kind: "checking" }
  | { kind: "unavailable" }
  | { kind: "sign-in"; previewOver: boolean }
  /**
   * `endsAt`: when the preview, or a member's access, ends — on performance.now()'s monotonic clock, from the
   * server's remaining time — or null when the access has no end.
   */
  | { kind: "open"; user: AuthUser | null; access: AppAccessInfo | null; preview: boolean; endsAt: number | null }
  | { kind: "closed"; user: AuthUser; access: AppAccessInfo; previewOver: boolean };

function here(): PageLocation {
  const { hostname, pathname, search, hash } = window.location;
  return { hostname, pathname, search, hash };
}

/** The page's prerendered <noscript> summary, as AccessGate shows it, or null. */
function noscriptPreview(): string | null {
  for (const ns of Array.from(document.querySelectorAll("noscript"))) {
    if (!ns.textContent?.includes("dx-prose")) continue;
    const doc = new DOMParser().parseFromString(ns.textContent, "text/html");
    const prose = doc.querySelector(".dx-prose");
    if (prose) return prose.innerHTML;
  }
  return null;
}

export function formatDate(ms: number | null): string {
  if (!ms) return "";
  return new Date(ms).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

/** "30 days" (from two days, to the nearest day), "1 day 6 h", "5 h 20 min", "14 min", "less than a minute". */
export function formatLeft(ms: number): string {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  if (minutes >= 2 * 1440) return `${Math.round(minutes / 1440)} days`;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return `1 day${hours ? ` ${hours} h` : ""}`;
  if (hours > 0) return `${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
  if (minutes > 0) return `${minutes} min`;
  return "less than a minute";
}

/** "1:42" */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function MembershipGate({ site, path, allowAnonymousPreview, renderFirst = false, children }: {
  site: SignInSite;
  path: string;
  /** Home page and Research Framework: the preview starts without signing in. */
  allowAnonymousPreview: boolean;
  /** A prerendered page React hydrates: render it until the answer, so the first render matches its HTML. */
  renderFirst?: boolean;
  children: ReactNode;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: "checking" });
  const phaseRef = useRef<Phase>(phase);
  phaseRef.current = phase;
  const lastCheck = useRef(0);
  const run = useRef(0);

  const decide = useCallback(async (signal?: AbortSignal) => {
    const mine = ++run.current;
    lastCheck.current = Date.now();
    const current = phaseRef.current;
    const wasOpen = current.kind === "open";
    const set = (next: Phase) => { if (!signal?.aborted && mine === run.current) setPhase(next); };

    const session = await checkSession(site.host, signal);
    if (signal?.aborted || mine !== run.current) return;
    void syncAnalyticsIdentity(session);

    if (session.kind === "unavailable") {
      // An open page survives a passing network error (its expiry timer still closes it on time).
      if (!wasOpen) set({ kind: "unavailable" });
      return;
    }
    if (session.kind === "anonymous") {
      if (!allowAnonymousPreview) return set({ kind: "sign-in", previewOver: false });
      const p = await startPreview(signal);
      if (p.state === "active") return set({ kind: "open", user: null, access: null, preview: true, endsAt: performance.now() + p.remainingMs });
      if (p.state === "expired" || p.state === "unavailable") return set({ kind: "sign-in", previewOver: true });
      if (!wasOpen) set({ kind: "unavailable" });
      return;
    }
    const access = session.access;
    // A login host that doesn't report CubeTwin access yet: no access (fail closed).
    if (!access) return set({ kind: "unavailable" });
    if (access.state === "granted") {
      return set({ kind: "open", user: session.user, access, preview: false, endsAt: access.remainingMs === null ? null : performance.now() + access.remainingMs });
    }
    if (!previewAllowed(access.state)) return set({ kind: "closed", user: session.user, access, previewOver: false });
    const p = await startPreview(signal);
    if (p.state === "active") return set({ kind: "open", user: session.user, access, preview: true, endsAt: performance.now() + p.remainingMs });
    // Granted between the two answers (an approval just now): open; the next minute's check brings the dates.
    if (p.state === "not_needed") return set({ kind: "open", user: session.user, access: { ...access, state: "granted", remainingMs: null }, preview: false, endsAt: null });
    return set({ kind: "closed", user: session.user, access, previewOver: p.state === "expired" || p.state === "unavailable" });
  }, [site.host, allowAnonymousPreview]);

  useEffect(() => {
    const controller = new AbortController();
    void decide(controller.signal);
    return () => controller.abort();
  }, [decide]);

  // The preview's end, and a member's expiry: close the page at once, then ask the server.
  const endsAt = phase.kind === "open" ? phase.endsAt : null;
  useEffect(() => {
    if (endsAt === null) return;
    const timer = window.setTimeout(() => {
      const now = phaseRef.current;
      if (now.kind !== "open") return;
      // A wait longer than setTimeout allows (about 24.8 days) fired early: ask the server, close nothing.
      if (performance.now() < endsAt - 1_000) return void decide();
      if (now.user && now.access) {
        const state = now.preview ? now.access.state : "expired";
        setPhase({ kind: "closed", user: now.user, access: { ...now.access, state, remainingMs: null }, previewOver: Boolean(now.preview) });
      } else {
        setPhase({ kind: "sign-in", previewOver: true });
      }
      void decide();
    }, Math.min(Math.max(0, endsAt - performance.now()) + 250, MAX_TIMER_MS));
    return () => window.clearTimeout(timer);
  }, [endsAt, decide]);

  // An open page, or a request waiting for approval, re-reads the access every minute and when the visitor comes back.
  const kind = phase.kind;
  const waiting = phase.kind === "closed" && phase.access.state === "pending";
  useEffect(() => {
    if (kind === "checking") return;
    const interval = kind === "open" || waiting ? window.setInterval(() => void decide(), RECHECK_MS) : 0;
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastCheck.current > RETURN_RECHECK_MS) void decide();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    return () => {
      if (interval) window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
    };
  }, [kind, waiting, decide]);

  if (phase.kind === "open") {
    return (
      <>
        {children}
        {phase.preview && phase.endsAt !== null
          ? <PreviewPill endsAt={phase.endsAt} site={site} signedIn={phase.user !== null}
              access={phase.access} onAccess={(a) => setPhase({ ...phase, access: a })} />
          : phase.user && phase.access
            ? <AccountPanel user={phase.user} access={phase.access} endsAt={phase.endsAt} />
            : null}
      </>
    );
  }
  if (phase.kind === "checking") {
    if (renderFirst) return <>{children}</>;
    return <div className="ct-gate-blank" role="status" aria-live="polite"><span className="ct-gate-sr">Checking access…</span></div>;
  }
  return <GateScreen site={site} path={path} phase={phase} recheck={decide} onAccess={(user, access) => setPhase({ kind: "closed", user, access, previewOver: phase.kind === "closed" && phase.previewOver })} />;
}

// ── The preview countdown and a member's access chip ──────────────────────

/** Time left until `endsAt` (performance.now() clock), refreshed every `stepMs`. */
function useCountdown(endsAt: number, stepMs: number): number {
  const [left, setLeft] = useState(() => Math.max(0, endsAt - performance.now()));
  useEffect(() => {
    const tick = () => setLeft(Math.max(0, endsAt - performance.now()));
    tick();
    const timer = window.setInterval(tick, stepMs);
    return () => window.clearInterval(timer);
  }, [endsAt, stepMs]);
  return left;
}

const REQUEST_MESSAGES: Partial<Record<AccessRequestResult, string>> = {
  created: "Request sent. An administrator will review it.",
  renewal_requested: "Request sent. An administrator will review it.",
  already_pending: "Your request is already waiting for approval.",
  not_allowed: "Access can’t be requested for this account. Please contact us.",
  requests_closed: "Access requests are closed right now. Please contact us.",
  email_unverified: "This account’s email isn’t verified. Sign out and use another account.",
  not_signed_in: "Your session has ended. Sign in again to ask for access.",
  rate_limited: "Too many requests. Please wait a minute and try again.",
  error: "We couldn’t send your request. Please try again.",
};

function PreviewPill({ endsAt, site, signedIn, access, onAccess }: {
  endsAt: number; site: SignInSite; signedIn: boolean; access: AppAccessInfo | null; onAccess: (a: AppAccessInfo) => void;
}) {
  const left = useCountdown(endsAt, 1000);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const pending = access?.state === "pending";
  const seconds = Math.ceil(left / 1000);
  const ask = async () => {
    setBusy(true);
    const r = await requestAccess();
    setBusy(false);
    setNote(REQUEST_MESSAGES[r.result] ?? "");
    if (r.access) onAccess(r.access);
  };
  return (
    <div className="ct-access-pill ct-preview-pill" role="group" aria-label="CubeTwin preview">
      <span className="ct-preview-dot" aria-hidden="true" />
      <span className="ct-access-pill-text">
        Preview · <span className="ct-access-pill-time" aria-hidden="true">{formatClock(left)}</span>
        <span className="ct-gate-sr">{`${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds`}</span> left
      </span>
      {!signedIn && (
        <a className="ct-access-pill-action" href={loginHref(here(), "CubeTwin")} data-analytics-id="preview-sign-in" data-analytics-event="cta_click">
          Sign in
        </a>
      )}
      {signedIn && !pending && !note && (
        <button type="button" className="ct-access-pill-action" onClick={() => void ask()} disabled={busy} data-analytics-id="preview-request-access" data-analytics-event="cta_click">
          {busy ? "Sending…" : "Request access"}
        </button>
      )}
      {signedIn && (pending || note) && <span className="ct-access-pill-note" role="status">{note || "Request pending"}</span>}
      <span className="ct-gate-sr">Sign-in is provided by {site.brand}.</span>
    </div>
  );
}

/** "Intern30 · 30 days", "Permanent", "Platform Admin", "Organisation Admin". */
export function planLabel(access: Pick<AppAccessInfo, "plan" | "source">): string {
  if (access.source === "platform_admin") return "Platform Admin";
  const days = access.plan?.match(/^Intern(\d+)$/)?.[1];
  if (access.plan && days) return `${access.plan} · ${days} day${days === "1" ? "" : "s"}`;
  if (access.plan) return access.plan;
  if (access.source === "organization") return "Organisation Admin";
  return "Member";
}

/**
 * The signed-in member's account: a small chip bottom-left (first name, plan, time left), opening a panel
 * with the name, email, plan, start and expiry dates, time left and Sign out. Shown to every member.
 * The X, Escape or a click outside closes the panel back to the chip.
 */
function AccountPanel({ user, access, endsAt }: { user: AuthUser; access: AppAccessInfo; endsAt: number | null }) {
  const left = useCountdown(endsAt ?? 0, 30_000);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => { setOpen(false); toggleRef.current?.focus(); }, []);
  const timed = endsAt !== null && access.expiresAt !== null;
  const plan = planLabel(access);
  const name = user.name.trim() || user.email;
  const first = name.split(/\s+/)[0] ?? name;
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    const onDown = (e: PointerEvent) => { if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("pointerdown", onDown); };
  }, [open, close]);
  return (
    <div ref={boxRef} className={`ct-access-pill ct-access-chip${open ? " is-open" : ""}`}>
      <div className="ct-access-chip-head">
        <button ref={toggleRef} type="button" className="ct-access-chip-toggle" aria-expanded={open} aria-controls="ct-account-panel" onClick={() => setOpen((v) => !v)}
          data-analytics-id="account-toggle" data-analytics-event="feature_use"
          aria-label={`Your CubeTwin account: ${name}, ${plan}${timed ? `, ${formatLeft(left)} left` : ""}`}>
          <span className="ct-access-chip-avatar" aria-hidden="true">{first.charAt(0).toUpperCase()}</span>
          <span className="ct-access-chip-summary">{first} · {access.plan ?? plan}{timed ? ` · ${formatLeft(left)} left` : ""}</span>
        </button>
        {open && (
          <button type="button" className="ct-account-close" aria-label="Close your account details" title="Close" onClick={close}
            data-analytics-id="account-close" data-analytics-event="feature_use">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>
      {open && (
        <div className="ct-access-chip-detail" id="ct-account-panel">
          <p className="ct-account-name">{name}</p>
          {user.email && user.email !== name && <p className="ct-account-email">{user.email}</p>}
          <dl className="ct-account-facts">
            <div><dt>Plan</dt><dd>{plan}</dd></div>
            <div><dt>Start</dt><dd>{access.activatedAt ? formatDate(access.activatedAt) : "—"}</dd></div>
            <div><dt>Expiry</dt><dd>{access.expiresAt ? formatDate(access.expiresAt) : "No expiry"}</dd></div>
            {timed && <div><dt>Time left</dt><dd>{formatLeft(left)}</dd></div>}
          </dl>
          {timed && <p className="ct-account-note">Renewal is by an administrator: when it ends you can ask again here.</p>}
          <form method="post" action={logoutAction(here())} className="ct-account-form">
            <button type="submit" className="ct-access-pill-action" data-analytics-id="account-sign-out" data-analytics-event="logout">Sign out</button>
          </form>
        </div>
      )}
    </div>
  );
}

// ── The screens ───────────────────────────────────────────────────────────

function GateScreen({ site, path, phase, recheck, onAccess }: {
  site: SignInSite;
  path: string;
  phase: Exclude<Phase, { kind: "checking" } | { kind: "open" }>;
  recheck: () => Promise<void>;
  onAccess: (user: AuthUser, access: AppAccessInfo) => void;
}) {
  const meta = routeMeta(path || "/") ?? routeMeta("/platform")!;
  const page = here();
  const preview = useMemo(noscriptPreview, []);
  const heading = meta.title.replace(/ \| CubeTwin$/, "");
  return (
    <Shell meta={meta} crumbs={false}>
      <article className="dx-article ct-gate-page">
        <header className="dx-head">
          <p className="dx-eyebrow">CubeTwin · {meta.label}</p>
          <h1>{heading}</h1>
          <div className="dx-lead"><p>{meta.description}</p></div>
        </header>
        <section className="ct-gate" aria-labelledby="ct-gate-title" data-analytics-section="access-gate">
          {phase.kind === "sign-in" && <SignIn site={site} label={meta.label} page={page} previewOver={phase.previewOver} />}
          {phase.kind === "closed" && <AccessState site={site} page={page} user={phase.user} access={phase.access} previewOver={phase.previewOver} recheck={recheck} onAccess={(a) => onAccess(phase.user, a)} />}
          {phase.kind === "unavailable" && <Unavailable recheck={recheck} />}
        </section>
        {preview && <div className="dx-prose dx-prose-wide ct-gate-preview" dangerouslySetInnerHTML={{ __html: preview }} />}
      </article>
    </Shell>
  );
}

function SignIn({ site, label, page, previewOver }: { site: SignInSite; label: string; page: PageLocation; previewOver: boolean }) {
  return (
    <>
      <p className="ct-gate-kicker">{previewOver ? "Preview ended" : "Sign in required"}</p>
      <h2 id="ct-gate-title">{previewOver ? "Your two-minute preview has ended" : `Sign in to open ${label}`}</h2>
      {previewOver ? (
        <p>Sign in with Google through <BrandName>{site.brand}</BrandName> to request access to CubeTwin. An administrator reviews each request, and you come straight back to this page.</p>
      ) : (
        <p>CubeTwin is open to approved members. Sign in with Google through <BrandName>{site.brand}</BrandName>; you come straight back to this page. Without access yet, you can explore CubeTwin for two minutes and request access.</p>
      )}
      <div className="ct-gate-actions">
        <a className="ct-btn primary" href={loginHref(page, label)} data-cta="gate_login" data-analytics-id="access-gate-login" data-analytics-event="cta_click">Login</a>
        <a className="ct-btn" href="/docs">Read the documentation</a>
      </div>
      <p className="ct-gate-fine">Sign-in is provided by <BrandName>{site.brand}</BrandName> at {site.loginHost}.</p>
    </>
  );
}

function Facts({ user, extra }: { user: AuthUser; extra?: ReactNode }) {
  return (
    <dl className="ct-gate-facts ct-access-facts">
      {user.email && <div><dt>Signed in as</dt><dd>{user.name.trim() && user.name.trim() !== user.email ? <>{user.name.trim()}<br />{user.email}</> : user.email}</dd></div>}
      {extra}
      <div><dt>Contact</dt><dd><a href={`mailto:${CONTACT_COMPANY.email}`}>{CONTACT_COMPANY.email}</a></dd></div>
    </dl>
  );
}

const ADMINS = <><BrandName>Gamyaa™ AeroSystems</BrandName> or <BrandName>EV.ENGINEER™</BrandName></>;

function AccessState({ site, page, user, access, previewOver, recheck, onAccess }: {
  site: SignInSite; page: PageLocation; user: AuthUser; access: AppAccessInfo; previewOver: boolean;
  recheck: () => Promise<void>; onAccess: (a: AppAccessInfo) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const signOut = (
    <form method="post" action={logoutAction(page)} className="ct-gate-form">
      <button type="submit" className="ct-btn" data-analytics-id="access-gate-sign-out" data-analytics-event="logout">Sign out</button>
    </form>
  );
  const ask = async () => {
    setBusy(true);
    setMessage("");
    const r = await requestAccess();
    setBusy(false);
    if (r.result === "already_granted" || r.result === "not_signed_in") return void recheck();
    if (r.access) onAccess(r.access);
    else if (r.result === "created" || r.result === "renewal_requested" || r.result === "already_pending") onAccess({ ...access, state: "pending", requestedAt: Date.now() });
    if (r.result !== "created" && r.result !== "renewal_requested") setMessage(REQUEST_MESSAGES[r.result] ?? "");
  };
  const check = async () => {
    setBusy(true);
    setMessage("");
    await recheck();
    setBusy(false);
    setMessage("Not approved yet. This page opens as soon as an administrator approves your request.");
  };
  const status = <p className="ct-gate-status" role="status" aria-live="polite">{message}</p>;

  switch (access.state) {
    case "not_configured":
      return (
        <>
          <p className="ct-gate-kicker">CubeTwin access</p>
          <h2 id="ct-gate-title">Access not configured for CubeTwin</h2>
          <p>{previewOver && "Your two-minute preview has ended. "}CubeTwin is open to approved members. Request access and an administrator of {ADMINS} will review it, or contact your Partner Administrator or Platform Administrator.</p>
          <Facts user={user} />
          {status}
          <div className="ct-gate-actions">
            <button type="button" className="ct-btn primary" onClick={() => void ask()} disabled={busy} data-analytics-id="access-gate-request" data-analytics-event="cta_click">{busy ? "Sending…" : "Request access"}</button>
            {signOut}
          </div>
          <p className="ct-gate-fine">Signing in or asking opens nothing by itself: an administrator decides. Sign-in is provided by <BrandName>{site.brand}</BrandName>.</p>
        </>
      );
    case "pending":
      return (
        <>
          <p className="ct-gate-kicker">CubeTwin access</p>
          <h2 id="ct-gate-title">Access request pending</h2>
          <p>{previewOver && "Your two-minute preview has ended. "}Your CubeTwin access request is pending approval. This page opens as soon as an administrator of {ADMINS} approves it.</p>
          <Facts user={user} extra={access.requestedAt ? <div><dt>Requested</dt><dd>{formatDate(access.requestedAt)}</dd></div> : undefined} />
          {status}
          <div className="ct-gate-actions">
            <button type="button" className="ct-btn primary" onClick={() => void check()} disabled={busy} data-analytics-id="access-gate-check-again" data-analytics-event="feature_use">{busy ? "Checking…" : "Check again"}</button>
            {signOut}
          </div>
        </>
      );
    case "expired":
      return (
        <>
          <p className="ct-gate-kicker">CubeTwin access</p>
          <h2 id="ct-gate-title">Access expired</h2>
          <p>Your CubeTwin access{access.plan ? ` (${access.plan})` : ""} {access.expiresAt ? <>ended on <strong>{formatDate(access.expiresAt)}</strong></> : "has ended"}. Request access again and an administrator can renew it.</p>
          <Facts user={user} />
          {status}
          <div className="ct-gate-actions">
            <button type="button" className="ct-btn primary" onClick={() => void ask()} disabled={busy} data-analytics-id="access-gate-renew" data-analytics-event="cta_click">{busy ? "Sending…" : "Request access again"}</button>
            {signOut}
          </div>
        </>
      );
    default: {
      const words = {
        rejected: ["Access request not approved", "Your request for CubeTwin access wasn’t approved. If you think this is a mistake, contact your Partner Administrator or Platform Administrator."],
        suspended: ["Access suspended", "Your CubeTwin access is suspended. Contact your Partner Administrator or Platform Administrator."],
        blocked: ["Access suspended", "Your CubeTwin access is blocked. Contact your Partner Administrator or Platform Administrator."],
        revoked: ["Access revoked", "Your CubeTwin access has been revoked. Contact your Partner Administrator or Platform Administrator."],
        granted: ["CubeTwin access", ""],
      } as const;
      const [title, body] = words[access.state as keyof typeof words] ?? words.suspended;
      return (
        <>
          <p className="ct-gate-kicker">CubeTwin access</p>
          <h2 id="ct-gate-title">{title}</h2>
          {body && <p>{body}</p>}
          <Facts user={user} />
          {status}
          <div className="ct-gate-actions">
            <a className="ct-btn" href="/contact">Contact us</a>
            {signOut}
          </div>
        </>
      );
    }
  }
}

function Unavailable({ recheck }: { recheck: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  return (
    <>
      <p className="ct-gate-kicker">Sign in required</p>
      <h2 id="ct-gate-title">Sign-in isn't available right now</h2>
      <p>We couldn't check your access. Please try again in a moment.</p>
      <div className="ct-gate-actions">
        <button type="button" className="ct-btn primary" disabled={busy} onClick={async () => { setBusy(true); await recheck(); setBusy(false); }} data-analytics-id="access-gate-retry" data-analytics-event="feature_use">{busy ? "Checking…" : "Try again"}</button>
        <a className="ct-btn" href="/docs">Read the documentation</a>
      </div>
    </>
  );
}
