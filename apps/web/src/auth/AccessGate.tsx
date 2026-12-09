// The gate in front of the interactive pages on hosts with sign-in (access.ts says which).
//   checking                      → a blank page in the site's background (no flash for members)
//   signed out                    → Login (back to this exact page)
//   signed in, no role            → Request Demo Access via WhatsApp, Check access again, Use another account
//   signed in with a role         → the page itself
//   no usable answer              → "Sign-in isn't available right now" (no access, as Intern2026 requires)
// The page's script loads only once access is granted. Around the card the visitor sees the page's
// public summary: the same text its HTML carries in <noscript> for visitors and crawlers without
// JavaScript, so people and crawlers that run JavaScript get the same preview.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Shell } from "../docs/Layout";
import { routeMeta } from "../seo/routes";
import {
  checkSession, demoRequestHref, hasDemoAccess, loginHref, logoutAction, requestUrlFor,
  type PageLocation, type SessionCheck, type SignInSite,
} from "./access";
import "./gate.css";

type View = { kind: "checking" } | SessionCheck;

const REQUEST_KEY = "cubetwin.demo-request";

function here(): PageLocation {
  const { hostname, pathname, search, hash } = window.location;
  return { hostname, pathname, search, hash };
}

/** Whether this tab asked for demo access to this page (only to choose the status line; never sent anywhere). */
function readRequested(path: string): boolean {
  try {
    return window.sessionStorage.getItem(`${REQUEST_KEY}:${path}`) === "1";
  } catch {
    return false;
  }
}

function markRequested(path: string) {
  try {
    window.sessionStorage.setItem(`${REQUEST_KEY}:${path}`, "1");
  } catch {
    // Private mode without storage: the status line still shows for this page view.
  }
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

export function AccessGate({ site, path, children }: { site: SignInSite; path: string; children: ReactNode }) {
  const [view, setView] = useState<View>({ kind: "checking" });
  const [busy, setBusy] = useState(false);
  const [requested, setRequested] = useState(() => readRequested(path));

  const check = useCallback(async (signal?: AbortSignal) => {
    setBusy(true);
    const result = await checkSession(site.host, signal);
    if (signal?.aborted) return;
    setView(result);
    setBusy(false);
  }, [site.host]);

  useEffect(() => {
    const controller = new AbortController();
    void check(controller.signal);
    return () => controller.abort();
  }, [check]);

  const granted = view.kind === "authenticated" && hasDemoAccess(view.roles);
  const waiting = view.kind === "authenticated" && !granted;

  // Back from WhatsApp or the dashboard: read the roles again, so an approval opens the page at once.
  useEffect(() => {
    if (!waiting) return;
    const onVisible = () => { if (document.visibilityState === "visible") void check(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [waiting, check]);

  if (granted) return <>{children}</>;
  if (view.kind === "checking") {
    return <div className="ct-gate-blank" role="status" aria-live="polite"><span className="ct-gate-sr">Checking access…</span></div>;
  }
  return <GateView site={site} path={path} view={view} busy={busy} requested={requested}
    onCheck={() => void check()} onRequest={() => { markRequested(path); setRequested(true); }} />;
}

function GateView({ site, path, view, busy, requested, onCheck, onRequest }: {
  site: SignInSite; path: string; view: SessionCheck; busy: boolean; requested: boolean; onCheck: () => void; onRequest: () => void;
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
          {view.kind === "anonymous" && <SignedOut site={site} label={meta.label} page={page} />}
          {view.kind === "authenticated" && (
            <NoAccess site={site} email={view.user.email} label={meta.label} page={page} busy={busy} requested={requested} onCheck={onCheck} onRequest={onRequest} />
          )}
          {view.kind === "unavailable" && <Unavailable busy={busy} onCheck={onCheck} />}
        </section>
        {preview && <div className="dx-prose dx-prose-wide ct-gate-preview" dangerouslySetInnerHTML={{ __html: preview }} />}
      </article>
    </Shell>
  );
}

function SignedOut({ site, label, page }: { site: SignInSite; label: string; page: PageLocation }) {
  return (
    <>
      <p className="ct-gate-kicker">Sign in required</p>
      <h2 id="ct-gate-title">Sign in to open {label}</h2>
      <p>The interactive CubeTwin pages are for signed-in visitors with demo access. Sign in with Google through {site.brand}; you come straight back to this page.</p>
      <div className="ct-gate-actions">
        <a className="ct-btn primary" href={loginHref(page, label)} data-cta="gate_login">Login</a>
        <a className="ct-btn" href="/docs">Read the documentation</a>
      </div>
      <p className="ct-gate-fine">Sign-in is provided by {site.brand} at {site.loginHost}.</p>
    </>
  );
}

function NoAccess({ site, email, label, page, busy, requested, onCheck, onRequest }: {
  site: SignInSite; email: string; label: string; page: PageLocation; busy: boolean; requested: boolean; onCheck: () => void; onRequest: () => void;
}) {
  // The request names this gate's host (the gate only runs on it, so it is the address bar's host).
  const asked = { ...page, hostname: site.host };
  const href = demoRequestHref(asked, email);
  const url = requestUrlFor(asked);
  // A button, not a link: the request names the visitor's email, and analytics records the address
  // of links that leave the site. Nothing about the request is sent anywhere but WhatsApp.
  const open = () => {
    if (!href) return;
    window.open(href, "_blank", "noopener,noreferrer");
    onRequest();
  };
  return (
    <>
      <p className="ct-gate-kicker">Demo access</p>
      <h2 id="ct-gate-title">Request demo access</h2>
      {href ? (
        <p>You are signed in as <strong>{email}</strong>. This account does not have demo access to CubeTwin yet.</p>
      ) : (
        <p>You are signed in, but we couldn't read an email address for this account. Use another account to request demo access.</p>
      )}
      {href && url && (
        <dl className="ct-gate-facts">
          <div><dt>Page</dt><dd>{label}</dd></div>
          <div><dt>URL</dt><dd>{url}</dd></div>
        </dl>
      )}
      <div className="ct-gate-actions">
        {href && <button type="button" className="ct-btn primary" onClick={open} data-cta="gate_demo_request" data-analytics-id="access-gate-demo-request" data-analytics-event="cta_click">Request Demo Access via WhatsApp</button>}
        <button type="button" className="ct-btn" onClick={onCheck} disabled={busy} data-cta="gate_check_again" data-analytics-id="access-gate-check-again" data-analytics-event="feature_use">{busy ? "Checking…" : "Check access again"}</button>
        <form method="post" action={logoutAction(page)} className="ct-gate-form">
          <button type="submit" className="ct-btn" data-cta="gate_other_account" data-analytics-id="access-gate-other-account" data-analytics-event="logout">Use another account</button>
        </form>
      </div>
      <p className="ct-gate-status" role="status" aria-live="polite">
        {requested ? "If you have sent your WhatsApp request, our team will review it." : ""}
      </p>
      <p className="ct-gate-fine">WhatsApp opens with the request written out; you send it yourself. Opening WhatsApp unlocks nothing: this page opens once the team approves your email.</p>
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
