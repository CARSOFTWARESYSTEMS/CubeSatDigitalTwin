// The gate in front of the interactive pages on hosts with sign-in (access.ts says which).
//   checking                      → a blank page in the site's background (no flash for members)
//   signed out                    → Login (back to this exact page)
//   signed in, no role            → "Authentication successful · Request Demo Access": the dialog opens by
//                                   itself once per page per tab; WhatsApp with the request written out;
//                                   then Continue to Website opens the page; Check access again;
//                                   Use another account
//   signed in, requested and continued (this browser, 30 days) → the page itself
//   signed in with a role         → the page itself (with a one-time greeting after an approval)
//   no usable answer              → "Sign-in isn't available right now" (no access, as Intern2026 requires)
// The page's script loads only once access is granted. Around the card the visitor sees the page's
// public summary: the same text its HTML carries in <noscript> for visitors and crawlers without
// JavaScript, so people and crawlers that run JavaScript get the same preview.
//
// The request asks the team for a demo, which they schedule over WhatsApp; it doesn't hold back the
// pages (owner's decision, 9 Dec 2026). Opening WhatsApp proves nothing (Click-to-Chat reports nothing
// back), so the page opens on Continue to Website after it, not on the click itself. An approval is
// still the session's roles, granted by an Admin in Intern2026; coming back re-reads them.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { BrandName } from "../../../../packages/experience/src/design/BrandName";
import { Shell } from "../docs/Layout";
import { routeMeta } from "../seo/routes";
import {
  checkSession, demoRequestHref, hasDemoAccess, loginHref, logoutAction, requestUrlFor,
  type PageLocation, type SessionCheck, type SignInSite,
} from "./access";
import { CheckIcon, DemoAccessDialog } from "./DemoAccessDialog";
import { trackDemo } from "./demoAnalytics";
import { syncAnalyticsIdentity } from "./identity";
import {
  continuedFor, dialogShownFor, markContinued, markDialogShown, markLoginPending, markWhatsAppOpened, markWhatsAppReturned,
  openWhatsApp, takeLoginPending, takeRequestFor, whatsAppVisitFor, type WhatsAppVisit,
} from "./demoState";
import "./gate.css";

type View = { kind: "checking" } | SessionCheck;

/** Coming back to the tab re-reads the session at most this often (WhatsApp's return re-reads it at once). */
const RECHECK_MS = 15_000;
const GREETING_MS = 8_000;

function here(): PageLocation {
  const { hostname, pathname, search, hash } = window.location;
  return { hostname, pathname, search, hash };
}

/** The "On this page" and "Read more" lists of the page's prerendered <noscript> summary, or null (dev server). */
function noscriptPreview(): string | null {
  for (const ns of Array.from(document.querySelectorAll("noscript"))) {
    if (!ns.textContent?.includes("dx-prose")) continue;
    // With scripting on, a <noscript>'s content is plain text: parse it inertly (no scripts run).
    const doc = new DOMParser().parseFromString(ns.textContent, "text/html");
    const prose = doc.querySelector(".dx-prose");
    if (prose) return prose.innerHTML;
  }
  return null;
}

function pageLabel(path: string): string {
  return (routeMeta(path) ?? routeMeta("/platform")!).label;
}

export function AccessGate({ site, path, children }: { site: SignInSite; path: string; children: ReactNode }) {
  const [view, setView] = useState<View>({ kind: "checking" });
  const [busy, setBusy] = useState(false);
  // A Login click from this page in this tab, back now: signed in ("Authentication successful") or not (cancelled).
  const [justSignedIn, setJustSignedIn] = useState(false);
  const [cancelled, setCancelled] = useState(false);
  const [greeting, setGreeting] = useState<string | null>(null);
  const answered = useRef(false);
  const lastCheck = useRef(0);

  const check = useCallback(async (signal?: AbortSignal) => {
    setBusy(true);
    lastCheck.current = Date.now();
    const result = await checkSession(site.host, signal);
    if (signal?.aborted) return;
    if (!answered.current) {
      answered.current = true;
      if (takeLoginPending(path, Date.now())) {
        if (result.kind === "authenticated") {
          setJustSignedIn(true);
          trackDemo("demo_login_success", path, hasDemoAccess(result.roles, result.approved) ? "granted" : "demo_required");
        } else if (result.kind === "anonymous") {
          setCancelled(true);
        }
      }
    }
    setView(result);
    setBusy(false);
    // The opaque GA4 User-ID follows the session (sent only with analytics consent).
    void syncAnalyticsIdentity(result);
  }, [site.host, path]);

  useEffect(() => {
    const controller = new AbortController();
    void check(controller.signal);
    return () => controller.abort();
  }, [check]);

  // Set when this tab chooses Continue to Website; storage answers for earlier visits.
  const [, setContinuedAt] = useState(0);
  const accountId = view.kind === "authenticated" ? view.user.id : null;
  const continued = continuedFor(accountId, Date.now());
  const approved = view.kind === "authenticated" && hasDemoAccess(view.roles, view.approved);
  const granted = approved || (view.kind === "authenticated" && continued);
  const waiting = view.kind === "authenticated" && !approved;
  const continueToWebsite = useCallback(() => {
    if (!accountId) return;
    const now = Date.now();
    markContinued(accountId, now);
    setContinuedAt(now);
  }, [accountId]);

  // Back in this tab (from the dashboard, another tab, an Admin's approval): read the roles again.
  useEffect(() => {
    if (!waiting) return;
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - lastCheck.current > RECHECK_MS) void check();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [waiting, check]);

  // A request this browser made has been approved: say so once.
  useEffect(() => {
    if (!approved || !takeRequestFor(path, Date.now())) return;
    trackDemo("demo_access_granted", path, "granted");
    setGreeting(`Demo access approved. Welcome to CubeTwin ${pageLabel(path)}.`);
    const timer = window.setTimeout(() => setGreeting(null), GREETING_MS);
    return () => window.clearTimeout(timer);
  }, [approved, path]);

  if (granted) {
    return (
      <>
        {children}
        {greeting && <p className="ct-demo-greeting" role="status">{greeting}</p>}
      </>
    );
  }
  if (view.kind === "checking") {
    return <div className="ct-gate-blank" role="status" aria-live="polite"><span className="ct-gate-sr">Checking access…</span></div>;
  }
  return <GateView site={site} path={path} view={view} busy={busy} justSignedIn={justSignedIn} cancelled={cancelled} recheck={check} onContinue={continueToWebsite} />;
}

function GateView({ site, path, view, busy, justSignedIn, cancelled, recheck, onContinue }: {
  site: SignInSite; path: string; view: SessionCheck; busy: boolean; justSignedIn: boolean; cancelled: boolean; recheck: () => Promise<void>; onContinue: () => void;
}) {
  const meta = routeMeta(path) ?? routeMeta("/platform")!;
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
        <section className="ct-gate" aria-labelledby="ct-gate-title" aria-busy={busy} data-analytics-section="access-gate">
          {view.kind === "anonymous" && <SignedOut site={site} path={path} label={meta.label} page={page} cancelled={cancelled} />}
          {view.kind === "authenticated" && (
            <NoAccess site={site} path={path} email={view.user.email} label={meta.label} page={page} busy={busy} justSignedIn={justSignedIn} recheck={recheck} onContinue={onContinue} />
          )}
          {view.kind === "unavailable" && <Unavailable busy={busy} onCheck={() => void recheck()} />}
        </section>
        {preview && <div className="dx-prose dx-prose-wide ct-gate-preview" dangerouslySetInnerHTML={{ __html: preview }} />}
      </article>
    </Shell>
  );
}

function SignedOut({ site, path, label, page, cancelled }: { site: SignInSite; path: string; label: string; page: PageLocation; cancelled: boolean }) {
  return (
    <>
      <p className="ct-gate-kicker">Sign in required</p>
      <h2 id="ct-gate-title">Sign in to open {label}</h2>
      <p>The interactive CubeTwin pages are for signed-in visitors with demo access. Sign in with Google through <BrandName>{site.brand}</BrandName>; you come straight back to this page, and request demo access there if your account needs it.</p>
      {cancelled && <p className="ct-gate-status" role="status">Sign-in wasn’t completed. You can log in again whenever you’re ready.</p>}
      <div className="ct-gate-actions">
        <a
          className="ct-btn primary"
          href={loginHref(page, label)}
          data-cta="gate_login"
          onClick={() => {
            markLoginPending(path, Date.now());
            trackDemo("demo_login_started", path, "signed_out");
          }}
        >
          Login
        </a>
        <a className="ct-btn" href="/docs">Read the documentation</a>
      </div>
      <p className="ct-gate-fine">Sign-in is provided by <BrandName>{site.brand}</BrandName> at {site.loginHost}.</p>
    </>
  );
}

interface DemoRequest {
  visit: WhatsAppVisit | null;
  checking: boolean;
  notYet: boolean;
  openRequest: () => void;
  checkAgain: () => Promise<void>;
}

/**
 * The WhatsApp request for this page, and the visitor's return. Coming back (the tab visible or
 * focused again, or restored from the back/forward cache) re-reads the session at once. Coming back is
 * never taken as a sent request.
 */
function useDemoRequest(path: string, href: string | null, recheck: () => Promise<void>): DemoRequest {
  // Browser state: this component renders only in the browser, once the session is known.
  const [visit, setVisit] = useState<WhatsAppVisit | null>(() => whatsAppVisitFor(path));
  const [checking, setChecking] = useState(false);
  const [notYet, setNotYet] = useState(false);
  // Opened from this page load: wait for the visitor to leave and come back. A visit from before (a reload, or
  // this tab went to WhatsApp and back without the back/forward cache) has already come back.
  const openedHere = useRef(false);
  const waitingForReturn = useRef(false);
  const left = useRef(false);

  const cameBack = useCallback(() => {
    markWhatsAppReturned(path);
    setVisit((v) => (v && !v.returned ? { ...v, returned: true } : v));
    trackDemo("demo_website_returned", path, "demo_required");
    setNotYet(false);
    void recheck();
  }, [path, recheck]);
  const cameBackRef = useRef(cameBack);
  useEffect(() => { cameBackRef.current = cameBack; }, [cameBack]);

  // A visit from an earlier page load that never came back has come back now.
  useEffect(() => {
    const stored = whatsAppVisitFor(path);
    if (stored && !stored.returned && !openedHere.current) cameBackRef.current();
  }, [path]);

  // Attached for the component's life, so the blur that opening WhatsApp causes is never missed.
  useEffect(() => {
    const leave = () => { if (waitingForReturn.current) left.current = true; };
    const back = () => {
      if (!waitingForReturn.current || !left.current || document.visibilityState !== "visible") return;
      waitingForReturn.current = false;
      left.current = false;
      cameBackRef.current();
    };
    const onVisibility = () => (document.visibilityState === "hidden" ? leave() : back());
    const onPageShow = (event: PageTransitionEvent) => { if (event.persisted) back(); };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", leave);
    window.addEventListener("pagehide", leave);
    window.addEventListener("focus", back);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", leave);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("focus", back);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  const openRequest = useCallback(() => {
    if (!href) return;
    const now = Date.now();
    trackDemo("demo_whatsapp_clicked", path, "demo_required");
    openedHere.current = true;
    waitingForReturn.current = true;
    left.current = false;
    markWhatsAppOpened(path, now);
    setVisit({ at: now, returned: false });
    setNotYet(false);
    openWhatsApp(href);
  }, [href, path]);

  const checkAgain = useCallback(async () => {
    setChecking(true);
    setNotYet(false);
    await recheck();
    // Still mounted only if access didn't open the page.
    setChecking(false);
    setNotYet(true);
  }, [recheck]);

  return { visit, checking, notYet, openRequest, checkAgain };
}

function NoAccess({ site, path, email, label, page, busy, justSignedIn, recheck, onContinue }: {
  site: SignInSite; path: string; email: string; label: string; page: PageLocation; busy: boolean; justSignedIn: boolean; recheck: () => Promise<void>; onContinue: () => void;
}) {
  // The request names this gate's host (the gate only runs on it, so it is the address bar's host).
  const asked = { ...page, hostname: site.host };
  const href = demoRequestHref(asked, email);
  const requestUrl = requestUrlFor(asked);
  const pageName = `CubeTwin ${label}`;
  const request = useDemoRequest(path, href, recheck);
  const { visit, checking, notYet, openRequest, checkAgain } = request;
  // Opens by itself once per page per tab (right after sign-in, usually), and again when this tab comes back from
  // WhatsApp through a reload (phones often reload a background tab, and some in-app browsers open WhatsApp in this
  // tab), so Continue to Website is in front of the visitor.
  const [open, setOpen] = useState(() => {
    const stored = whatsAppVisitFor(path);
    return !dialogShownFor(path) || Boolean(stored && !stored.returned);
  });
  useEffect(() => { if (open) markDialogShown(path); }, [open, path]);

  // Viewed: each time it opens offering the request (not the status after WhatsApp).
  const offered = open && !visit;
  useEffect(() => { if (offered) trackDemo("demo_access_modal_viewed", path, "demo_required"); }, [offered, path]);

  const status = checking
    ? "Checking your access…"
    : notYet
      ? "Demo access hasn’t been approved yet. If you have sent your WhatsApp request, our team will review it."
      : visit
        ? "If you have sent your WhatsApp request, our team will review it."
        : "";

  return (
    <>
      <p className="ct-gate-kicker">Demo access</p>
      <p className="ct-demo-signed-in">
        <CheckIcon />
        <span>{justSignedIn ? "Authentication successful" : "Signed in"}{email && <> · <span className="ct-demo-email">{email}</span></>}</span>
      </p>
      <h2 id="ct-gate-title">Request Demo Access</h2>
      {href ? (
        <p>This engineering platform opens once you have requested demo access on WhatsApp. Our team schedules your demo with you there.</p>
      ) : (
        <p>You are signed in, but we couldn't read an email address for this account. Use another account to request demo access.</p>
      )}
      {/* Always present, so a status that appears is announced. */}
      <p className="ct-gate-status" role="status" aria-live="polite">{status}</p>
      <div className="ct-gate-actions">
        {/* Once WhatsApp has been opened, the pages are the visitor's: the demo itself is arranged on WhatsApp. */}
        {visit && (
          <button type="button" className="ct-btn primary" onClick={onContinue} data-analytics-id="access-gate-continue" data-analytics-event="feature_use">
            Continue to Website
          </button>
        )}
        {href && (
          <button
            type="button"
            className={visit ? "ct-btn" : "ct-btn primary"}
            aria-haspopup="dialog"
            onClick={(event) => {
              // Safari doesn't focus a clicked button; the dialog gives focus back to whatever had it.
              event.currentTarget.focus({ preventScroll: true });
              setOpen(true);
            }}
            data-analytics-id="access-gate-demo-request"
            data-analytics-event="cta_click"
          >
            Request Demo Access
          </button>
        )}
        <button type="button" className="ct-btn" onClick={() => void checkAgain()} disabled={busy || checking} data-analytics-id="access-gate-check-again" data-analytics-event="feature_use">{checking ? "Checking…" : "Check access again"}</button>
        <form method="post" action={logoutAction(page)} className="ct-gate-form">
          <button type="submit" className="ct-btn" data-analytics-id="access-gate-other-account" data-analytics-event="logout">Use another account</button>
        </form>
      </div>
      <p className="ct-gate-fine">Sign-in is provided by <BrandName>{site.brand}</BrandName>. Once you have sent the request, Continue to Website in the request window opens this page; our team schedules your demo on WhatsApp.</p>
      {href && (
        <DemoAccessDialog
          open={open}
          brand={site.brand}
          justSignedIn={justSignedIn}
          email={email}
          pageName={pageName}
          requestUrl={requestUrl}
          ready={Boolean(href)}
          visit={visit}
          checking={checking}
          notYet={notYet}
          onRequest={openRequest}
          onContinue={onContinue}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function Unavailable({ busy, onCheck }: { busy: boolean; onCheck: () => void }) {
  return (
    <>
      <p className="ct-gate-kicker">Sign in required</p>
      <h2 id="ct-gate-title">Sign-in isn't available right now</h2>
      <p>We couldn't check your access. Please try again in a moment.</p>
      <div className="ct-gate-actions">
        <button type="button" className="ct-btn primary" onClick={onCheck} disabled={busy} data-analytics-id="access-gate-retry" data-analytics-event="feature_use">{busy ? "Checking…" : "Try again"}</button>
        <a className="ct-btn" href="/docs">Read the documentation</a>
      </div>
    </>
  );
}
