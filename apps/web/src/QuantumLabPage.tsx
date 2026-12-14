// /quantum — the CubeTwin Quantum Lab (owner's brief, 14 Dec 2026): one page that proposes ten research projects on
// quantum-assisted satellite engineering. Prerendered and hydrated like the Research page, so every word is readable
// without JavaScript; the project details are native <details>. It reuses the landing page's live spacecraft and the
// design system. It is a proposal: no quantum code runs here, and the page says so wherever a reader could think it does.
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Icon, useInView, useReducedMotion, useWebGL } from "@cubetwin/experience";
import { BrandName } from "../../../packages/experience/src/design/BrandName";
import { SiteFooter } from "./docs/Layout";
import { EARTH } from "./earth";
import { EVIDENCE, HERO, LANDSCAPE, LAYERS, LIMITS, PHASES, projectPicture, PROJECTS, QUANTUM_PATH, QUESTIONS, REASONS, RELATION, STACK, STAGES, VISION, type Layer, type Project, type Ref } from "./quantum/content";
import { FIGURES, QaoaCircuit } from "./quantum/figures";
import OrbitPlan from "./quantum/OrbitPlan";
import Researcher from "./landing/Researcher";
import { IMAGES } from "./seo/images";
import PageShell from "./shell";

const HeroStage = lazy(() => import("./landing/HeroStage"));
const noop = () => () => {};
/** False during the prerender and hydration, true afterwards (the 3D view waits for it; the poster stands in). */
const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

const FRAMING = { wide: { x: 0.25, y: -0.24, distance: 1.62 }, compact: { x: 0, y: -0.06, distance: 1.3 } };
const CIRCUIT_LABEL = "Illustration of a small hybrid quantum circuit for a payload plan. Four qubits stand for four slots of one orbit. Gates prepare every plan, add the energy rules, mix the plans and measure one plan. A classical computer adjusts the two angles and repeats. It has not been run.";

const External = ({ href, children, className }: { href: string; children: ReactNode; className?: string }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}<span className="ct-sr"> (opens in a new tab)</span></a>
);
const Refs = ({ refs }: { refs: readonly Ref[] }) => (
  <ul className="qu-refs">{refs.map((r) => <li key={r.href}><External href={r.href} className="ct-link">{r.label}</External></li>)}</ul>
);
function Head({ n, id, kicker, title, children }: { n: string; id: string; kicker: string; title: string; children?: ReactNode }) {
  return (
    <header className="qu-head">
      <div><p className="ct-eyebrow"><b>{n}</b> {kicker}</p><h2 id={id} className="ct-h1">{title}</h2></div>
      {children && <p className="ct-lede">{children}</p>}
    </header>
  );
}

function Hero() {
  const webgl = useWebGL();
  const hydrated = useHydrated();
  const reduced = useReducedMotion();
  const stage = useRef<HTMLDivElement>(null);
  const visible = useInView(stage, "0px");
  const [ready, setReady] = useState(false);
  const [compact, setCompact] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 1040px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 1040px)");
    const on = () => setCompact(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const im = IMAGES.quantum;
  return (
    <section data-analytics-section="quantum-hero" className="qu-hero" aria-labelledby="qu-title">
      <div ref={stage} className="qu-stage ct-stage">
        {/* The same view as a still, until the live one is ready (and without JavaScript or WebGL). */}
        <picture>
          <source media="(max-width: 1040px)" srcSet={im.path.replace(".webp", "-tall.webp")} />
          <img className={`qu-poster${ready ? " hidden" : ""}`} src={im.path} alt={ready ? "" : im.alt} aria-hidden={ready || undefined} width={im.width} height={im.height} decoding="async" fetchPriority="high" />
        </picture>
        {webgl && hydrated && <Suspense fallback={null}><HeroStage earth={EARTH} reducedMotion={reduced} visible={visible} compact={compact} framing={FRAMING} onReady={() => setReady(true)} /></Suspense>}
        <div className="qu-scrim" aria-hidden="true" />
      </div>
      <div className="qu-hero-copy">
        <p className="ct-eyebrow">{HERO.eyebrow}</p>
        <h1 id="qu-title" className="ct-hero-title">{HERO.title}</h1>
        <p className="qu-sub">{HERO.subtitle}</p>
        <p className="ct-lede">{HERO.description}</p>
        <div className="ct-row qu-ctas">
          <a className="ct-btn primary" href="#projects" data-cta="quantum_projects">Explore Research Projects</a>
          <a className="ct-btn" href="#architecture" data-cta="quantum_architecture">Understand the Architecture</a>
        </div>
      </div>
      <div className="qu-ground-wrap">
        <p className="qu-orbit-tag"><b>In orbit</b> A conventional flight computer</p>
        <ul className="qu-link" aria-label="Data between the spacecraft and the ground">
          <li><svg viewBox="0 0 12 44" aria-hidden="true"><path d="M6 1v41M1.5 36.5 6 42l4.5-5.5" /></svg>Telemetry</li>
          <li><svg viewBox="0 0 12 44" aria-hidden="true"><path d="M6 43V2M1.5 7.5 6 2l4.5 5.5" /></svg>Checked plan</li>
        </ul>
        <figure className="qu-ground ct-glass strong">
          <figcaption><b>On the ground</b> Proposed quantum circuit for a payload plan</figcaption>
          <QaoaCircuit label={CIRCUIT_LABEL} />
          <p className="ct-small">Illustration of a proposed experiment. It would run on a simulator first. CubeTwin has not run it.</p>
        </figure>
      </div>
    </section>
  );
}

function Why() {
  return (
    <section data-analytics-section="quantum-why" id="why" className="qu-sec ct-wrap" aria-labelledby="why-t">
      <Head n="02" id="why-t" kicker="The reason" title="Why Quantum Computing for Satellite Engineering?">
        Some questions in satellite engineering have more possible answers than any computer can check one by one. Quantum computing is a new method to study for a few of them.
      </Head>
      <ol className="qu-relation">
        {RELATION.map((r) => <li key={r.title}><p className="ct-eyebrow">{r.role}</p><h3 className="ct-h3">{r.title}</h3><p>{r.body}</p></li>)}
      </ol>
      <ul className="qu-reasons">
        {REASONS.map((r) => <li key={r.title}><h3 className="ct-h3">{r.title}</h3><p>{r.body}</p><span className="ct-micro">{r.kind}</span></li>)}
      </ul>
      <div className="qu-limits">
        <h3 className="ct-h2">What it cannot do today</h3>
        <ul>{LIMITS.map((l) => <li key={l.body}>{l.body}{l.ref && <> <External href={l.ref.href} className="ct-link">{l.ref.label}</External></>}</li>)}</ul>
      </div>
    </section>
  );
}

const Subsystems = ({ p }: { p: Project }) => <>{p.subsystems.map((s, i) => <span key={s.label}>{i > 0 && ", "}{s.href ? <a className="ct-link" href={s.href}>{s.label}</a> : s.label}</span>)}</>;

function Details({ p }: { p: Project }) {
  return (
    <details className="qu-details">
      <summary data-analytics-id={`quantum-details-${p.id.toLowerCase()}`} data-analytics-event="feature_open"><span>Research details<span className="ct-sr"> of {p.id}, {p.title}</span></span><i aria-hidden="true" /></summary>
      <div className="qu-details-body">
        {p.note && <p className="qu-note"><b>{p.note.title}</b>{p.note.body}</p>}
        <div><p className="qu-k">To investigate</p><ul className="qu-list">{p.investigate.map((x) => <li key={x}>{x}</li>)}</ul></div>
        {p.levels && <div><p className="qu-k">{p.levels.title}</p><dl className="qu-levels">{p.levels.rows.map((r) => <div key={r.name}><dt>{r.name}</dt><dd>{r.body}<small>{r.state}</small></dd></div>)}</dl></div>}
        <div><p className="qu-k">How results will be compared</p><p>{p.compare}</p></div>
        <div><p className="qu-k">Limitations</p><p>{p.limits}</p></div>
        {p.refs && <div><p className="qu-k">Sources</p><Refs refs={p.refs} /></div>}
      </div>
    </details>
  );
}


function Card({ p, lead }: { p: Project; lead?: boolean }) {
  const field = (k: string, body: ReactNode, cls = "") => <div className={`qu-f${cls}`}><p className="qu-k">{k}</p><p>{body}</p></div>;
  return (
    <li id={p.id.toLowerCase()} className={`qu-card${lead ? " lead" : ""}`}>
      <div className="qu-pic"><img src={projectPicture(p.id)} alt={p.picture} width={1200} height={750} loading="lazy" decoding="async" /></div>
      <header>
        <p className="qu-card-top"><span className="qu-n">{p.id}</span><span className="ct-chip">{lead ? "Primary Research Initiative" : p.horizon}</span></p>
        <h3>{p.title}</h3>
        {lead && <p className="ct-lede">{p.problem}</p>}
      </header>
      {lead && <OrbitPlan />}
      {!lead && field("Engineering problem", p.problem)}
      {field("Proposed approach", p.approach)}
      {field("Expected benefits", p.benefits)}
      {lead && field("Research maturity", p.maturity)}
      {field("CubeTwin subsystems", <Subsystems p={p} />, " meta")}
      {field("Algorithms and technologies", p.methods.join(", "), " meta")}
      {!lead && field("Research maturity", p.maturity, " meta")}
      <Details p={p} />
    </li>
  );
}

function Projects() {
  const [lead, ...rest] = PROJECTS;
  return (
    <section data-analytics-section="quantum-projects" id="projects" className="qu-sec ct-wrap" aria-labelledby="projects-t">
      <Head n="03" id="projects-t" kicker="Research projects" title="Ten proposed research projects.">
        Every project starts with a real engineering problem and a classical baseline. All of them are proposals. None has a quantum result yet.
      </Head>
      <ul className="qu-cards" aria-label="Research projects">
        <Card p={lead!} lead />
        {rest.map((p) => <Card key={p.id} p={p} />)}
      </ul>
      <p className="ct-small qu-credit">Pictures: engineering models and simulated scenes rendered by CubeTwin, not photographs of a mission. Earth imagery: NASA.</p>
    </section>
  );
}

function LayerBox({ l }: { l: Layer }) {
  return (
    <section data-analytics-section={`quantum-layer-${l.n}`} className={`qu-layer l${l.n}${l.proposed ? " proposed" : ""}`} aria-label={`Layer ${l.n}: ${l.title}${l.proposed ? ", proposed" : ""}`}>
      <p className="qu-layer-n">{l.n}{l.proposed && <span className="ct-chip">Proposed</span>}</p>
      <h3>{l.title}</h3>
      <ul>{l.items.map((x) => <li key={x}>{x}</li>)}</ul>
    </section>
  );
}
/** What passes from one layer to the next, on an arrow that points right on wide screens and down on narrow ones. */
const Flow = ({ cls, children }: { cls: string; children: ReactNode }) => <p className={`qu-flow ${cls}`}><span>{children}</span><svg viewBox="0 0 40 12" preserveAspectRatio="none" aria-hidden="true"><path d="M0 6h39" vectorEffect="non-scaling-stroke" /></svg><i aria-hidden="true" /></p>;

function Architecture() {
  const [platform, problem, classical, quantum, check, view] = LAYERS;
  return (
    <section data-analytics-section="quantum-architecture" id="architecture" className="qu-sec ct-wrap" aria-labelledby="arch-t">
      <Head n="04" id="arch-t" kicker="Hybrid quantum-classical architecture" title="One problem, two ways to solve it, one check.">
        The classical engine and the proposed quantum engine receive the same problem. Both answers go through the same validation. Only a checked answer reaches the Digital Twin.
      </Head>
      <div className="qu-arch">
        <LayerBox l={platform!} />
        <Flow cls="f12">{platform!.out}</Flow>
        <LayerBox l={problem!} />
        <Flow cls="f23">Same problem</Flow>
        <div className="qu-engines">
          <LayerBox l={classical!} />
          <p className="qu-swap"><svg viewBox="0 0 12 40" aria-hidden="true"><path d="M3 2v36M.5 33.5 3 38l2.5-4.5M9 38V2M6.5 6.5 9 2l2.5 4.5" /></svg><span>Hybrid loop: settings and measurements</span></p>
          <LayerBox l={quantum!} />
        </div>
        <Flow cls="f45">Both answers</Flow>
        <LayerBox l={check!} />
        <Flow cls="f56">{check!.out}</Flow>
        <LayerBox l={view!} />
        <p className="qu-return"><span>{view!.out} go back to the platform</span></p>
      </div>
      <div className="qu-evidence">
        <h3 className="ct-h2">Three kinds of results, never mixed</h3>
        <ol>{EVIDENCE.map((e) => <li key={e.title}><b>0<small> so far</small></b><span className="t">{e.title}</span><span>{e.body}</span></li>)}</ol>
      </div>
    </section>
  );
}

function Learning() {
  return (
    <section data-analytics-section="quantum-learning" id="first-principles" className="qu-sec ct-wrap" aria-labelledby="learn-t">
      <Head n="05" id="learn-t" kicker="From first principles to quantum engineering" title="Eight steps from a bit to a satellite." />
      <ol className="qu-stages">
        {STAGES.map((s, i) => <li key={s.title}>{FIGURES[s.figure]()}<p className="qu-step">{i + 1}</p><h3 className="ct-h3">{s.title}</h3><p>{s.body}</p></li>)}
      </ol>
    </section>
  );
}

function Stack() {
  return (
    <section data-analytics-section="quantum-stack" id="technology" className="qu-sec ct-wrap" aria-labelledby="stack-t">
      <Head n="06" id="stack-t" kicker="Research technology stack" title="Open-source tools on an ordinary computer.">
        Small quantum experiments need no quantum computer. A simulator calculates them on a normal computer. Every extra qubit doubles the memory: a full simulation of 30 qubits needs about 16 GB. Real quantum hardware is optional future work, and no paid service is required.
      </Head>
      <ul className="qu-stack">
        {STACK.map((t) => (
          <li key={t.name}>
            <External href={t.href} className="qu-tool">
              <span className="ct-micro">{t.role}</span><b>{t.name}</b><span>{t.body}</span><small>{t.state}</small><Icon.ArrowUpRight />
            </External>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Landscape() {
  return (
    <section data-analytics-section="quantum-landscape" id="landscape" className="qu-sec ct-wrap" aria-labelledby="land-t">
      <Head n="07" id="land-t" kicker="International research landscape" title="Who studies this today.">
        Public research that we read and learn from. The links open each organisation's own page.
      </Head>
      <ul className="qu-land">
        {LANDSCAPE.map((o) => <li key={o.name}><div><h3 className="ct-h3">{o.name}</h3><p className="ct-micro">{o.place}</p></div><p>{o.body}</p><Refs refs={o.links} /></li>)}
      </ul>
      <p className="ct-small qu-indep">These organisations are independent. <BrandName>Gamyaa has no partnership with them, no affiliation and no endorsement from them.</BrandName> Links and statements checked on 14 December 2026.</p>
    </section>
  );
}

function Roadmap() {
  return (
    <section data-analytics-section="quantum-roadmap" id="roadmap" className="qu-sec ct-wrap" aria-labelledby="road-t">
      <Head n="08" id="road-t" kicker="Research roadmap" title="Five proposed phases.">
        A phase begins when the results of the phase before it can be repeated. There are no dates, because this is research.
      </Head>
      <ol className="qu-phases">
        {PHASES.map((p, i) => <li key={p.title}><p className="qu-step">Phase {String(i + 1).padStart(2, "0")}</p><h3 className="ct-h3">{p.title}</h3><ul>{p.items.map((x) => <li key={x}>{x}</li>)}</ul></li>)}
      </ol>
    </section>
  );
}

function Questions() {
  return (
    <section data-analytics-section="quantum-questions" id="questions" className="qu-sec ct-wrap" aria-labelledby="questions-t">
      <Head n="10" id="questions-t" kicker="Questions and answers" title="In short." />
      <dl className="qu-faq">{QUESTIONS.map((x) => <div key={x.q}><dt>{x.q}</dt><dd><BrandName>{x.a}</BrandName></dd></div>)}</dl>
    </section>
  );
}

function Vision() {
  return (
    <section data-analytics-section="quantum-vision" id="vision" className="qu-vision" aria-labelledby="vision-t">
      <img className="qu-vision-pic" src="/images/quantum/vision.webp" alt="The CT-REF-3U reference CubeSat above the night side of Earth at sunrise, rendered by CubeTwin." width={1920} height={1080} loading="lazy" decoding="async" />
      <div className="ct-wrap">
        <p className="ct-eyebrow"><b>11</b> Research vision</p>
        <h2 id="vision-t" className="ct-hero-title">Engineering the Future of Intelligent Space Systems.</h2>
        <ol>{VISION.map((v) => <li key={v}>{v}</li>)}</ol>
        <p className="qu-brand"><BrandName>Gamyaa Space Engineering</BrandName></p>
      </div>
    </section>
  );
}

export default function QuantumLabPage() {
  return (
    <PageShell path={QUANTUM_PATH} variant="auto" extra={[{ label: "Research projects", href: "#projects" }, { label: "Architecture", href: "#architecture" }, { label: "Roadmap", href: "#roadmap" }, { label: "Researcher", href: "#researcher" }]}>
      <main id="main" className="qu">
        <Hero /><Why /><Projects /><Architecture /><Learning /><Stack /><Landscape /><Roadmap />
        {/* The same section as on the home page. */}
        <div className="lp qu-researcher"><Researcher index="09" /></div>
        <Questions /><Vision />
      </main>
      <div className="lp dx qu-footer"><SiteFooter /></div>
    </PageShell>
  );
}
