// Shared layout of the documentation, about, tutorial and 404 pages: the landing page's design
// tokens (.lp), a header that works without JavaScript, visible breadcrumbs that match the
// BreadcrumbList JSON-LD, and the landing page's footer text.
import type { ReactNode } from "react";
import { BRAND, DISCLOSURE, MATURITY } from "../landing/content";
import { breadcrumbs, DOCS_PATH, type RouteMeta } from "../seo/routes";
import { CONTENT_REVIEWED, PERSON } from "../seo/site";

const NAV = [
  { label: "Platform", href: "/platform", cta: "nav_platform" },
  { label: "Keynote", href: "/keynote", cta: "nav_keynote" },
  { label: "Tutorial", href: "/tutorial", cta: "nav_tutorial" },
  { label: "Docs", href: DOCS_PATH, cta: "nav_docs" },
  { label: "About", href: "/about", cta: "nav_about" },
];

export const humanDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

function SiteHeader({ path }: { path: string }) {
  const active = (href: string) => (href === DOCS_PATH ? path === DOCS_PATH || path.startsWith(`${DOCS_PATH}/`) : path === href);
  return (
    <header className="dx-header">
      <a href="/" className="dx-brand" aria-label="CubeTwin home">CubeTwin</a>
      <nav className="dx-nav" aria-label="Main">
        {NAV.map((n) => <a key={n.href} href={n.href} data-cta={n.cta} aria-current={active(n.href) ? "page" : undefined}>{n.label}</a>)}
      </nav>
    </header>
  );
}

export function Breadcrumbs({ meta }: { meta: RouteMeta }) {
  const trail = breadcrumbs(meta);
  if (!trail.length) return null;
  return (
    <nav className="dx-crumbs" aria-label="Breadcrumb">
      <ol>
        {trail.map((c, i) => (
          <li key={c.path}>{i === trail.length - 1 ? <span aria-current="page">{c.name}</span> : <a href={c.path}>{c.name}</a>}</li>
        ))}
      </ol>
    </nav>
  );
}

function SiteFooter() {
  return (
    <footer className="lp-footer dx-footer">
      <div className="lp-wrap lp-footer-grid">
        <div>
          <p className="lp-footer-name"><strong>{BRAND}</strong></p>
          <p className="lp-footer-tag">From First Principles to Digital Twins.</p>
        </div>
        <p className="lp-footer-mark">EV.ENGINEER™</p>
      </div>
      <nav className="lp-wrap dx-footer-links" aria-label="Site">
        <a href="/">Home</a><a href="/platform">Platform</a><a href="/keynote">Keynote</a><a href="/tutorial">Tutorial</a>
        <a href={DOCS_PATH}>Documentation</a><a href={`${DOCS_PATH}/references`}>References</a><a href="/about">About</a>
      </nav>
      <div className="lp-wrap lp-footer-fine">
        <p>{DISCLOSURE}</p>
        <p>{MATURITY}</p>
      </div>
    </footer>
  );
}

/** Page frame without the article layout (hub, about, tutorial wrapper, 404). */
export function Shell({ meta, children, crumbs = true }: { meta: RouteMeta; children: ReactNode; crumbs?: boolean }) {
  return (
    <div className="lp dx">
      <a className="lp-skip" href="#content">Skip to content</a>
      <SiteHeader path={meta.path} />
      <main id="content" className="dx-main">
        <div className="lp-wrap">
          {crumbs && <Breadcrumbs meta={meta} />}
          {children}
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}

export interface Section { id: string; title: string; body: ReactNode }

/** A documentation article: header with byline, optional status and facts, a table of contents and numbered sections. */
export function Article({ meta, eyebrow, h1, lead, model, status, facts, figure, sections }: {
  meta: RouteMeta; eyebrow: string; h1: string; lead: ReactNode; model?: string; status?: ReactNode; facts?: ReactNode; figure?: ReactNode; sections: Section[];
}) {
  return (
    <Shell meta={meta}>
      <article className="dx-article">
        <header className="dx-head">
          <p className="dx-eyebrow">{eyebrow}</p>
          <h1>{h1}</h1>
          <div className="dx-lead">{lead}</div>
          <p className="dx-byline">
            By <a href="/about#researcher" rel="author">{PERSON.name}</a> · Last reviewed <time dateTime={meta.updated}>{humanDate(meta.updated || CONTENT_REVIEWED)}</time>
            {model && <> · Model <code>{model}</code></>}
          </p>
        </header>
        {status}
        {facts}
        {figure}
        <div className="dx-body">
          <nav className="dx-toc" aria-label="On this page">
            <p>On this page</p>
            <ol>{sections.map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>)}</ol>
          </nav>
          <div className="dx-prose">
            {sections.map((s) => (
              <section key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
                <h2 id={`${s.id}-h`}>{s.title}</h2>
                {s.body}
              </section>
            ))}
          </div>
        </div>
      </article>
    </Shell>
  );
}
