// CubeSatDigitalTwin landing page: four sections (project, researcher, research
// projects, ecosystem). The interactive platform lives at /platform; the Keynote
// at /keynote. The hero reuses the platform's CT-REF-3U model and engine.
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
// Direct module imports keep the landing entry free of three.js and the Keynote.
import { useReducedMotion, useWebGL } from "../../../../packages/experience/src/ui/capabilities";
import { EARTH } from "../earth";
import {
  DISCLOSURE, ECOSYSTEM, ECOSYSTEM_SOURCE, FOUNDATION, HERO, INTRODUCTION, KEYNOTE_HREF, MATURITY, PLATFORM_HREF, PROJECTS,
  PROJECTS_SOURCE, REPOSITORY_URL, RESEARCHER,
} from "./content";
import "./landing.css";

const HeroStage = lazy(() => import("./HeroStage"));

const NAV: { label: string; href: string }[] = [
  { label: "Platform", href: PLATFORM_HREF },
  { label: "Keynote", href: KEYNOTE_HREF },
  { label: "Researcher", href: "#researcher" },
  { label: "Projects", href: "#projects" },
  { label: "Partners", href: "#partners" },
];

/** Adds "in" once the element enters the viewport (state is set only in the observer callback). */
function useInView<T extends Element>(once = true, rootMargin = "0px 0px -12% 0px") {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => {
      if (!e) return;
      if (e.isIntersecting) { setInView(true); if (once) io.disconnect(); }
      else if (!once) setInView(false);
    }, { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  }, [once, rootMargin]);
  return [ref, inView] as const;
}

function Reveal({ children, className = "", as: Tag = "div", delay = 0 }: { children: ReactNode; className?: string; as?: "div" | "section" | "li" | "header"; delay?: number }) {
  const [ref, inView] = useInView<HTMLDivElement>();
  return (
    <Tag ref={ref as never} className={`lp-reveal${inView ? " in" : ""}${className ? ` ${className}` : ""}`} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>
      {children}
    </Tag>
  );
}

function External({ href, children, className }: { href: string; children: ReactNode; className?: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {children}<span className="lp-sr"> (opens in a new tab)</span>
    </a>
  );
}

const Arrow = ({ external }: { external?: boolean }) => (
  <svg className="lp-arrow" viewBox="0 0 16 16" aria-hidden="true">
    {external ? <path d="M5 11 11 5M6 5h5v5" /> : <path d="M3 8h10M9 4l4 4-4 4" />}
  </svg>
);

function Header() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("scroll", onScroll); window.removeEventListener("keydown", onKey); };
  }, []);
  return (
    <header className={`lp-header${scrolled || open ? " solid" : ""}`}>
      <a href="#top" className="lp-brand" aria-label="CubeTwin, back to top">CubeTwin</a>
      <button type="button" className="lp-menu-btn" aria-expanded={open} aria-controls="lp-nav" onClick={() => setOpen((x) => !x)}>
        <span className="lp-sr">{open ? "Close menu" : "Open menu"}</span>
        <span className={`lp-burger${open ? " open" : ""}`} aria-hidden="true"><i /><i /></span>
      </button>
      <nav id="lp-nav" className={`lp-nav${open ? " open" : ""}`} aria-label="Main">
        {NAV.map((n) => <a key={n.label} href={n.href} onClick={() => setOpen(false)}>{n.label}</a>)}
      </nav>
    </header>
  );
}

function Hero() {
  const webgl = useWebGL();
  const reducedMotion = useReducedMotion();
  const [ref, visible] = useInView<HTMLElement>(false, "0px");
  const [ready, setReady] = useState(false);
  const [compact, setCompact] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 820px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 820px)");
    const on = () => setCompact(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return (
    <section ref={ref} id="top" className="lp-hero" aria-labelledby="lp-title">
      <div className="lp-stage" aria-hidden={!webgl}>
        <img className={`lp-poster${ready ? " hidden" : ""}`} src="/landing/hero-poster.webp" alt="" aria-hidden="true" decoding="async" fetchPriority="high" />
        {webgl && (
          <Suspense fallback={null}>
            <HeroStage earth={EARTH} reducedMotion={reducedMotion} visible={visible} compact={compact} onReady={() => setReady(true)} />
          </Suspense>
        )}
        <div className="lp-scrim" />
      </div>
      <div className="lp-hero-copy">
        <p className="lp-eyebrow">{HERO.eyebrow}</p>
        <h1 id="lp-title"><span>CubeSat</span> <span>Digital Twin</span></h1>
        <p className="lp-subtitle">{HERO.subtitle}</p>
        <div className="lp-ctas">
          <a className="lp-btn primary" href={PLATFORM_HREF}>Explore Platform <Arrow /></a>
          <a className="lp-btn ghost" href={KEYNOTE_HREF}>Keynote</a>
        </div>
      </div>
      <p className="lp-hero-note">CT-REF-3U reference spacecraft, rendered live from the CubeTwin engine · Earth imagery: NASA</p>
    </section>
  );
}

function Introduction() {
  return (
    <section className="lp-section lp-intro" aria-label="Project introduction">
      <div className="lp-wrap">
        <Reveal className="lp-intro-grid">
          <p className="lp-index">01 <span>Project</span></p>
          <div>
            <p className="lp-lede">{INTRODUCTION[0]}</p>
            <div className="lp-intro-more">
              <p>{INTRODUCTION[1]}</p>
              <p>{INTRODUCTION[2]}</p>
            </div>
          </div>
        </Reveal>
        <Reveal className="lp-foundation" delay={120}>
          <p aria-label="Scientific foundation: Physics, Mathematics, Data, Engineering, Research">
            {FOUNDATION.flatMap((f, i) => (i > 0 ? [<b key={`dot-${f}`} aria-hidden="true">·</b>, <span key={f}>{f}</span>] : [<span key={f}>{f}</span>]))}
          </p>
        </Reveal>
      </div>
    </section>
  );
}

function Researcher() {
  return (
    <section id="researcher" className="lp-section lp-researcher" aria-labelledby="lp-researcher-title">
      <div className="lp-wrap lp-researcher-grid">
        <Reveal className="lp-portrait">
          <img src={RESEARCHER.photo} alt={`Portrait of ${RESEARCHER.name}`} width={960} height={1200} loading="lazy" decoding="async" />
        </Reveal>
        <Reveal className="lp-researcher-copy" delay={120}>
          <p className="lp-index">02 <span id="lp-researcher-title">Meet the Researcher</span></p>
          <h2 className="lp-name">{RESEARCHER.name}</h2>
          <p className="lp-designation">
            {RESEARCHER.designation.map((d, i) => <span key={d}>{i > 0 && <b aria-hidden="true">|</b>}{d}</span>)}
          </p>
          <External href={RESEARCHER.profileUrl} className="lp-link">View Researcher Profile <Arrow external /></External>
        </Reveal>
      </div>
    </section>
  );
}

function Projects() {
  const [featured, ...rest] = PROJECTS;
  return (
    <section id="projects" className="lp-section lp-projects" aria-labelledby="lp-projects-title">
      <div className="lp-wrap">
        <Reveal className="lp-section-head">
          <p className="lp-index">03 <span>Research</span></p>
          <div>
            <h2 id="lp-projects-title">Explore Research Projects</h2>
            <p className="lp-section-desc">Explore related research initiatives in satellite engineering, spacecraft systems, Digital Twins, space technology and scientific computing.</p>
          </div>
        </Reveal>
        {featured && (
          <Reveal className="lp-featured">
            <External href={featured.url} className="lp-card lp-card-featured">
              <span className="lp-card-media"><img src={featured.image} alt={featured.alt} loading="lazy" decoding="async" /></span>
              <span className="lp-card-body">
                <span className="lp-card-label">{featured.label}</span>
                <span className="lp-card-title">{featured.title}</span>
                {featured.subtitle && <span className="lp-card-sub">{featured.subtitle}</span>}
                <span className="lp-card-lead">{featured.lead}</span>
                <span className="lp-card-go">Explore <Arrow external /></span>
              </span>
            </External>
          </Reveal>
        )}
        <ul className="lp-grid" aria-label="More research projects">
          {rest.map((p, i) => (
            <Reveal as="li" key={p.key} delay={(i % 3) * 90}>
              <External href={p.url} className="lp-card">
                <span className="lp-card-media"><img src={p.image} alt={p.alt} loading="lazy" decoding="async" /></span>
                <span className="lp-card-body">
                  <span className="lp-card-label">{p.label}</span>
                  <span className="lp-card-title">{p.title}</span>
                  <span className="lp-card-lead">{p.lead}</span>
                </span>
              </External>
            </Reveal>
          ))}
        </ul>
        <Reveal className="lp-section-cta">
          <External href={PROJECTS_SOURCE} className="lp-btn ghost">Explore All Research Projects <Arrow external /></External>
        </Reveal>
      </div>
    </section>
  );
}

function Ecosystem() {
  return (
    <section id="partners" className="lp-section lp-ecosystem" aria-labelledby="lp-ecosystem-title">
      <div className="lp-wrap">
        <Reveal className="lp-section-head">
          <p className="lp-index">04 <span>Ecosystem</span></p>
          <div>
            <h2 id="lp-ecosystem-title">Research &amp; Engineering Ecosystem</h2>
            <p className="lp-section-desc">Explore the collaborative ecosystem supporting engineering, technology, education and research initiatives.</p>
          </div>
        </Reveal>
        <ul className="lp-orgs" aria-label="Organisations listed on the EV.ENGINEER™ partners page">
          {ECOSYSTEM.map((o, i) => (
            <Reveal as="li" key={o.name} className="lp-org" delay={(i % 3) * 70}>
              <span className="lp-org-rel">{o.relationship}{o.external && <em>External</em>}</span>
              <span className="lp-org-name">{o.name}</span>
              <span className="lp-org-desc">{o.description}</span>
            </Reveal>
          ))}
        </ul>
        <Reveal className="lp-eco-foot">
          <p className="lp-fine">
            As listed on ev.engineer/partners, with each organisation's relationship as stated there. “External” marks an external organisation, independent of iTelematics®.
            A listing describes a relationship with the EV.ENGINEER™ engineering ecosystem; it does not make an organisation a partner of CubeSatDigitalTwin.
          </p>
          <External href={ECOSYSTEM_SOURCE} className="lp-btn ghost">Explore Our Ecosystem <Arrow external /></External>
        </Reveal>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="lp-footer">
      <div className="lp-wrap lp-footer-grid">
        <div>
          <p className="lp-footer-name">CubeSatDigitalTwin</p>
          <p className="lp-footer-tag">From First Principles to Digital Twins.</p>
        </div>
        <p className="lp-footer-mark">EV.ENGINEER™</p>
        <p className="lp-footer-links">
          <External href={REPOSITORY_URL} className="lp-link small">GitHub <Arrow external /></External>
        </p>
      </div>
      <div className="lp-wrap lp-footer-fine">
        <p>{DISCLOSURE}</p>
        <p>{MATURITY}</p>
      </div>
    </footer>
  );
}

export default function LandingPage() {
  useEffect(() => {
    document.title = "CubeSat Digital Twin — From First Principles to Digital Twins";
    document.documentElement.classList.add("lp-root");
    return () => document.documentElement.classList.remove("lp-root");
  }, []);
  return (
    <div className="lp">
      <a className="lp-skip" href="#lp-main">Skip to content</a>
      <Header />
      <main id="lp-main">
        <Hero />
        <Introduction />
        <Researcher />
        <Projects />
        <Ecosystem />
      </main>
      <Footer />
    </div>
  );
}
