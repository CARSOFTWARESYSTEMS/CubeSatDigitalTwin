// CubeSat Digital Twin landing page: four sections (project, researcher, research
// projects, ecosystem). The interactive platform lives at /platform; the Keynote
// at /keynote. The hero reuses the platform's CT-REF-3U model and engine.
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
// Direct module imports keep the landing entry free of three.js and the Keynote.
import { useReducedMotion, useWebGL } from "../../../../packages/experience/src/ui/capabilities";
import { EARTH } from "../earth";
import { IMAGES } from "../seo/images";
import { DOCS_PATH, routeMeta } from "../seo/routes";
import type { ResearchProject } from "./content";
import {
  APPROACHES, BRAND, CONCEPT_HREF, DISCLOSURE, ECOSYSTEM, ECOSYSTEM_OPERATOR, ECOSYSTEM_SOURCE, FOUNDATION, HERO, INTRODUCTION, INTRODUCTION_LEAD, KEYNOTE_HREF, MATURITY, PLATFORM_HREF, PRESENTATION_HREF, PROJECTS,
  PROJECTS_SOURCE, RESEARCHER,
} from "./content";
import "./landing.css";
import { CONTACT_PATH, CONTACT_RESEARCHER, WHATSAPP, WHATSAPP_MESSAGES, whatsappHref } from "../contact/contact";
import { WhatsAppIcon } from "../contact/WhatsApp";
import { BrandName } from "../../../../packages/experience/src/design/BrandName";
import SiteNav from "../../../../packages/experience/src/design/SiteNav";
import ContinueLearning from "../../../../packages/experience/src/learn/ContinueLearning";

const HeroStage = lazy(() => import("./HeroStage"));



/**
 * False while React hydrates the prerendered page, then true. The 3D hero mounts only after
 * hydration, so the server HTML (poster and text) and the first client render are identical.
 */
const noop = () => () => {};
const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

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

/** The section currently in view, for the header's active link (state set only in the observer callback). */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") return;
    const els = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver((entries) => {
      const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (hit) setActive(hit.target.id);
    }, { rootMargin: "-40% 0px -50% 0px", threshold: [0, 0.25, 0.5] });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return active;
}

// The shared site navigation (one component and link table for every page); the landing page adds
// its own sections to the menu.
function Header() {
  return <SiteNav path="/" variant="auto" extra={[{ label: "Projects", href: "#projects" }, { label: "Partners", href: "#partners" }, { label: "Researcher", href: "#researcher" }]} cta={<ContinueLearning />} />;
}

function Hero() {
  const webgl = useWebGL();
  const hydrated = useHydrated();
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
    <section data-analytics-section="landing-page-section-1" ref={ref} id="top" className="lp-hero" aria-labelledby="lp-title">
      <div className="lp-stage">
        {/* The poster is the static picture of the spacecraft (no JavaScript or WebGL needed); once the live render is ready it fades out and the canvas's label takes over. */}
        <img className={`lp-poster${ready ? " hidden" : ""}`} src={IMAGES.heroPoster.path} alt={ready ? "" : IMAGES.heroPoster.alt} aria-hidden={ready || undefined}
          width={IMAGES.heroPoster.width} height={IMAGES.heroPoster.height} decoding="async" fetchPriority="high" />
        {webgl && hydrated && (
          <Suspense fallback={null}>
            <HeroStage earth={EARTH} reducedMotion={reducedMotion} visible={visible} compact={compact} onReady={() => setReady(true)} />
          </Suspense>
        )}
        <div className="lp-scrim" />
      </div>
      <div className="lp-hero-copy">
        <p className="lp-eyebrow">{HERO.eyebrow}</p>
        <h1 id="lp-title"><span>CubeSat</span> <span>Digital Twin</span> <span className="lp-h1-tail">&amp; Satellite Engineering Platform</span></h1>
        <p className="lp-subtitle">{HERO.subtitle}</p>
        <div className="lp-ctas">
          <a className="lp-btn primary" href={PLATFORM_HREF} data-cta="hero_platform">Explore Platform <Arrow /></a>
          <a className="lp-btn ghost" href={KEYNOTE_HREF} data-cta="hero_keynote">Keynote</a>
          <a className="lp-btn ghost" href={PRESENTATION_HREF} data-cta="hero_presentation">Presentation</a>
          <a className="lp-btn ghost" href={CONCEPT_HREF} data-cta="hero_concept_design">Concept Design</a>
        </div>
      </div>
      <p className="lp-hero-note">CT-REF-3U reference spacecraft, rendered live from the CubeTwin engine · Earth imagery: NASA</p>
      <a href="#lp-intro" className="lp-scroll-cue" aria-label="Continue to the project introduction"><i aria-hidden="true" /></a>
    </section>
  );
}

function Introduction() {
  return (
    <section data-analytics-section="landing-page-section-2" id="lp-intro" className="lp-section lp-intro" aria-label="Project introduction">
      <div className="lp-wrap">
        <Reveal className="lp-intro-grid">
          <p className="lp-index">01 <span>Project</span></p>
          <div>
            <p className="lp-lede"><strong>{BRAND}</strong>{INTRODUCTION_LEAD.slice(BRAND.length)}</p>
            <ul className="lp-approaches" aria-label="Approaches">
              {APPROACHES.map((a) => <li key={a}>{a}</li>)}
            </ul>
            <div className="lp-intro-more">
              <p>{INTRODUCTION[1]}</p>
              <p>{INTRODUCTION[2]}</p>
            </div>
          </div>
        </Reveal>
        <Reveal className="lp-foundation" delay={120}>
          <p aria-label={`Scientific foundation: ${FOUNDATION.join(", ")}`}>
            {FOUNDATION.flatMap((f, i) => (i > 0 ? [<b key={`dot-${f}`} aria-hidden="true">·</b>, <span key={f}>{f}</span>] : [<span key={f}>{f}</span>]))}
          </p>
        </Reveal>
      </div>
    </section>
  );
}

function Researcher() {
  return (
    <section data-analytics-section="landing-page-section-3" id="researcher" className="lp-section lp-researcher" aria-labelledby="lp-researcher-title">
      <div className="lp-wrap lp-researcher-grid">
        <Reveal className="lp-portrait">
          <img src={RESEARCHER.photo} alt={`Portrait of ${RESEARCHER.name}`} width={960} height={1200} loading="lazy" decoding="async" />
        </Reveal>
        <Reveal className="lp-researcher-copy" delay={120}>
          <p className="lp-index">04 <span id="lp-researcher-title">Meet the Researcher</span></p>
          <h2 className="lp-name">{RESEARCHER.name}</h2>
          <p className="lp-designation">
            <span><External href={RESEARCHER.identity.url} className="lp-identity">{RESEARCHER.identity.label}</External></span>
            {RESEARCHER.designation.map((d) => <span key={d}><b aria-hidden="true">|</b>{d}</span>)}
          </p>
          <p className="lp-researcher-pitch">{CONTACT_RESEARCHER.pitch}</p>
          <p className="lp-researcher-wa">
            <span className="lp-researcher-wa-k">WhatsApp</span>
            <External href={whatsappHref(WHATSAPP_MESSAGES.researcher)} className="lp-researcher-wa-n">{WHATSAPP.display}</External>
          </p>
          <div className="lp-ctas lp-researcher-ctas">
            <a className="lp-btn primary lp-wa" href={whatsappHref(WHATSAPP_MESSAGES.researcher)} target="_blank" rel="noopener noreferrer" data-cta="researcher_whatsapp">
              <WhatsAppIcon className="lp-wa-icon" />Contact Researcher on WhatsApp<span className="lp-sr"> (opens WhatsApp in a new tab)</span>
            </a>
            <External href={RESEARCHER.profileUrl} className="lp-btn ghost">View Researcher Profile <Arrow external /></External>
          </div>
          <p className="lp-researcher-more">More ways to work together: <a href={CONTACT_PATH} className="lp-link small" data-cta="researcher_contact_page">Contact Us</a></p>
        </Reveal>
      </div>
    </section>
  );
}

/**
 * A project's visual: its recorded animation from the Space page, playing only while at least
 * a third of it is on screen (and never under reduced motion, where the poster still shows),
 * or its still image where the Space page shows the visual still.
 */
function ProjectMedia({ project, index = 0 }: { project: ResearchProject; index?: number }) {
  const reducedMotion = useReducedMotion();
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || reducedMotion || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => {
      if (!e) return;
      if (e.isIntersecting) void v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.33 });
    io.observe(v);
    return () => { io.disconnect(); v.pause(); };
  }, [reducedMotion]);
  // Each card's border light starts at a different point, so they never move in step.
  const style = { "--lp-border-delay": `${-1.7 * index}s` } as CSSProperties;
  if (!project.video) return <span className="lp-card-media" style={style}><img src={project.image} alt={project.alt} loading="lazy" decoding="async" /></span>;
  return (
    <span className="lp-card-media" style={style}>
      <video ref={ref} poster={project.image} muted loop playsInline preload="none" role="img" aria-label={project.alt} disablePictureInPicture>
        <source src={project.video.webm} type="video/webm" />
        <source src={project.video.mp4} type="video/mp4" />
      </video>
    </span>
  );
}

function Projects() {
  const [featured, ...rest] = PROJECTS;
  return (
    <section data-analytics-section="landing-page-section-4" id="projects" className="lp-section lp-projects" aria-labelledby="lp-projects-title">
      <div className="lp-wrap">
        <Reveal className="lp-section-head">
          <p className="lp-index">02 <span>Research</span></p>
          <div>
            <h2 id="lp-projects-title">Explore Research Projects</h2>
            <p className="lp-section-desc">Explore related research initiatives in satellite engineering, spacecraft systems, Digital Twins, space technology and scientific computing.</p>
          </div>
        </Reveal>
        {featured && (
          <Reveal className="lp-featured">
            <External href={featured.url} className="lp-card lp-card-featured">
              <ProjectMedia project={featured} />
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
                <ProjectMedia project={p} index={i + 1} />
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
    <section data-analytics-section="landing-page-section-5" id="partners" className="lp-section lp-ecosystem" aria-labelledby="lp-ecosystem-title">
      <div className="lp-wrap">
        <Reveal className="lp-section-head">
          <p className="lp-index">03 <span>Ecosystem</span></p>
          <div>
            <h2 id="lp-ecosystem-title">Research &amp; Engineering Ecosystem</h2>
            <p className="lp-section-desc">Explore the collaborative ecosystem supporting engineering, technology, education and research initiatives.</p>
          </div>
        </Reveal>
        <Reveal>
          <External href={ECOSYSTEM_OPERATOR.url} className="lp-operator lp-org-link">
            <span className="lp-org-rel">{ECOSYSTEM_OPERATOR.relationship}</span>
            <span className="lp-org-name">{ECOSYSTEM_OPERATOR.name} <Arrow external /></span>
            <span className="lp-org-desc">{ECOSYSTEM_OPERATOR.description}</span>
          </External>
        </Reveal>
        <ul className="lp-orgs" aria-label="Organisations listed on the EV.ENGINEER™ partners page">
          {ECOSYSTEM.map((o, i) => (
            <Reveal as="li" key={o.name} className="lp-org" delay={(i % 3) * 70}>
              <External href={o.url} className="lp-org-link">
                <span className="lp-org-rel">{o.relationship}{o.external && <em>External</em>}</span>
                <span className="lp-org-name"><BrandName>{o.name}</BrandName> <Arrow external /></span>
                <span className="lp-org-desc">{o.description}</span>
              </External>
            </Reveal>
          ))}
        </ul>
        <Reveal className="lp-eco-foot">
          <p className="lp-fine">
            As listed on ev.engineer/partners, the ecosystem page iTelematics® operates, with each organisation's relationship as stated there. “External” marks an external organisation, independent of iTelematics®.
            A listing describes a relationship with the EV.ENGINEER™ engineering ecosystem; it does not make an organisation a partner of CubeSat Digital Twin.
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
          <p className="lp-footer-name"><strong>{BRAND}</strong></p>
          <p className="lp-footer-tag">From First Principles to Digital Twins.</p>
        </div>
        <p className="lp-footer-mark">EV.ENGINEER™</p>
      </div>
      <nav className="lp-wrap lp-footer-nav" aria-label="Site">
        <a href={PLATFORM_HREF}>Platform</a><a href={KEYNOTE_HREF}>Keynote</a><a href="/research">Research</a>
        <a href={DOCS_PATH}>Documentation</a><a href={`${DOCS_PATH}/references`}>References</a><a href="/about">About</a><a href="/contact">Contact Us</a>
      </nav>
      <div className="lp-wrap lp-footer-fine">
        <p>{DISCLOSURE}</p>
        <p>{MATURITY}</p>
      </div>
    </footer>
  );
}

export default function LandingPage() {
  useEffect(() => {
    document.title = routeMeta("/")!.title;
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
        <Projects />
        <Ecosystem />
        <Researcher />
      </main>
      <Footer />
    </div>
  );
}
