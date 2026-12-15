// Shared layout of the documentation, about, contact and 404 pages: the landing page's design
// tokens (.lp), a header that works without JavaScript, visible breadcrumbs that match the
// BreadcrumbList JSON-LD, and the landing page's footer text.
import { useContext, type ReactNode } from "react";
import { BRAND, DISCLOSURE, MATURITY } from "../landing/content";
import { breadcrumbs, DOCS_PATH, type RouteMeta } from "../seo/routes";
import { Icon } from "../../../../packages/experience/src/design/icons";
import SiteNav from "../../../../packages/experience/src/design/SiteNav";
import { BrandName } from "../../../../packages/experience/src/design/BrandName";
import { AllBrandsContext, DEFAULT_BRAND, HOST_BRANDS, useBrand, type Brand } from "../../../../packages/experience/src/design/brand";
import { CONTENT_REVIEWED, PERSON } from "../seo/site";

export const humanDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

// The shared site navigation (the same component and link table as every other page). Documentation
// pages ship without JavaScript; the navigation is plain links and a <details> menu, so it still works.
function SiteHeader({ path }: { path: string }) {
  return <SiteNav path={path} variant="solid" position="static" cta={<a className="ct-nav-cta" href="/research" data-cta="nav_start" aria-label="Explore Research"><Icon.Book /> <span>Explore Research</span></a>} />;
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

/** The brand at the right of the footer: Gamyaa on cubetwin.gamyaa.in, EV.ENGINEER™ elsewhere (design/brand.ts).
 *  App pages switch after loading; static pages carry both and the <head> line picks one. */
export function FooterMark() {
  const brand = useBrand();
  const all = useContext(AllBrandsContext);
  const mark = (b: Brand, hostBrand?: string) => (
    <p key={b} className="lp-footer-mark" data-host-brand={hostBrand}>{b === "gamyaa" ? <BrandName>Gamyaa</BrandName> : "EV.ENGINEER™"}</p>
  );
  return all ? <>{[DEFAULT_BRAND, ...HOST_BRANDS].map((b) => mark(b, b === DEFAULT_BRAND ? "default" : b))}</> : mark(brand);
}

export function SiteFooter() {
  return (
    <footer className="lp-footer dx-footer">
      <div className="lp-wrap lp-footer-grid">
        <div>
          <p className="lp-footer-name"><strong>{BRAND}</strong></p>
          <p className="lp-footer-tag">From First Principles to Digital Twins.</p>
        </div>
        <FooterMark />
      </div>
      <nav className="lp-wrap dx-footer-links" aria-label="Site">
        <a href="/">Home</a><a href="/platform">Platform</a><a href="/keynote">Keynote</a><a href="/quantum">Quantum Lab</a><a href="/research">Research</a>
        <a href={DOCS_PATH}>Documentation</a><a href={`${DOCS_PATH}/references`}>References</a><a href="/about">About</a><a href="/contact">Contact Us</a>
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
              <section data-analytics-section="layout-section-1" key={s.id} id={s.id} aria-labelledby={`${s.id}-h`}>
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
