import { INTRODUCTION, RESEARCHER } from "../../landing/content";
import { IMAGES } from "../../seo/images";
import type { RouteMeta } from "../../seo/routes";
import { FEATURES } from "../../seo/schema";
import { COMPANY, DIGITAL_ENGINEERING, PERSON, RESEARCH_LINKS } from "../../seo/site";
import { FAQ } from "../faq";
import { Shell } from "../Layout";

function Ext({ href, children }: { href: string; children: string }) {
  return <a href={href} target="_blank" rel="noopener">{children}<span className="lp-sr"> (opens in a new tab)</span></a>;
}

export default function About({ meta }: { meta: RouteMeta }) {
  const portrait = IMAGES.portrait;
  return (
    <Shell meta={meta}>
      <article className="dx-article">
        <header className="dx-head">
          <p className="dx-eyebrow">About</p>
          <h1>About CubeTwin</h1>
          <div className="dx-lead"><p>{INTRODUCTION[0].replace(/^CubeSat Digital Twin/, "CubeTwin (CubeSat Digital Twin)")}</p></div>
        </header>
        <div className="dx-prose dx-prose-wide">
          <section data-analytics-section="about-section-1" aria-labelledby="about-what">
            <h2 id="about-what">What CubeTwin offers today</h2>
            <p>{INTRODUCTION[1]} {INTRODUCTION[2]}</p>
            <ul>{FEATURES.map((f) => <li key={f}>{f}</li>)}</ul>
            <p>Start with the <a href="/platform" data-cta="about_platform">3D platform</a>, the <a href="/keynote" data-cta="about_keynote">Keynote</a> or the <a href="/docs">technical documentation</a>.</p>
          </section>
          <section data-analytics-section="about-section-2" aria-labelledby="about-not">
            <h2 id="about-not">What CubeTwin is not</h2>
            <ul>
              <li>Not flight software, and not flight-qualified. All data are simulated.</li>
              <li>Not an operational digital twin: internal maturity M2 (integrated simulation). No physical spacecraft is connected, and no model is validated against measured data.</li>
              <li>CT-REF-3U is a fictional teaching spacecraft. Its values are educational assumptions or cited typical values, not a manufacturer's specification.</li>
              <li>Nothing here implies affiliation with or endorsement by any space agency or company.</li>
            </ul>
          </section>
          <section data-analytics-section="about-section-3" id="researcher" aria-labelledby="about-researcher" className="dx-person">
            <h2 id="about-researcher">The researcher</h2>
            <div className="dx-person-grid">
              <img src={portrait.path} alt={portrait.alt} width={portrait.width} height={portrait.height} loading="lazy" decoding="async" />
              <div>
                <p className="dx-person-name">{PERSON.name}</p>
                <p className="dx-person-role"><strong>{PERSON.identity}</strong> | {PERSON.designation.join(" | ")}</p>
                <p>{PERSON.jobTitle}, {COMPANY.name}, {COMPANY.city}, India.</p>
                <p>CubeTwin is the research project of {PERSON.name}, whose work spans satellite and space systems, digital twins and cybersecurity.</p>
                <ul className="dx-links">
                  <li><Ext href={RESEARCHER.profileUrl}>Researcher profile</Ext></li>
                  <li><Ext href={RESEARCH_LINKS.spaceProjects}>Space research projects</Ext></li>
                  <li><Ext href={RESEARCH_LINKS.partners}>Research and technology partners</Ext></li>
                </ul>
              </div>
            </div>
          </section>
          <section data-analytics-section="about-section-7" id="satellite-digital-engineering" aria-labelledby="about-sde">
            <h2 id="about-sde">{DIGITAL_ENGINEERING.term}</h2>
            <p>{DIGITAL_ENGINEERING.definition} {PERSON.name} presents the subject in four ways on this site:</p>
            <ul>
              <li><a href="/presentation">Presentation</a>: Satellite Digital Engineering in 49 slides, from first principles to orbit.</li>
              <li><a href="/concept-design">Concept Design</a>: a narrated 3D film, from an idea on Earth to a mission in space.</li>
              <li><a href="/keynote">Keynote</a>: orbit, sunlight, eclipse and energy with live engine values.</li>
              <li><a href="/quantum">Quantum Lab</a>: ten proposed projects on quantum computing for satellite engineering.</li>
            </ul>
          </section>
          <section data-analytics-section="about-section-4" aria-labelledby="about-checked">
            <h2 id="about-checked">How the work is checked</h2>
            <p>Each model has a written specification with equations, units, assumptions and verification cases. Independent fixtures, convergence tests and energy-closure checks run against both the TypeScript and the Python implementation, and every number shown in the browser can be traced to an engine run. The full evidence and its limits are on the <a href="/docs/verification-and-validation">verification and validation</a> page; the sources are on the <a href="/docs/references">references</a> page.</p>
          </section>
          <section data-analytics-section="about-section-5" aria-labelledby="about-eco">
            <h2 id="about-eco">Ecosystem</h2>
            <p>The landing page lists the organisations on the <Ext href={RESEARCH_LINKS.partners}>EV.ENGINEER™ partners page</Ext> with the relationships stated there. A listing describes a relationship with the EV.ENGINEER™ engineering ecosystem; it does not make an organisation a partner of CubeTwin.</p>
          </section>
          <section data-analytics-section="about-section-6" aria-labelledby="about-faq" className="dx-faq">
            <h2 id="about-faq">Frequently asked questions</h2>
            {FAQ.map((f) => (
              <div key={f.q}>
                <h3>{f.q}</h3>
                <p>{f.a}</p>
              </div>
            ))}
          </section>
        </div>
      </article>
    </Shell>
  );
}
