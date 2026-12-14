// About / Contact Us: who makes this package, where its public pages are and the licence it comes with. The names,
// designation and addresses are the owner's (13 Dec 2026); the organisation, researcher and licence come from
// package.json (cubetwin) through ./package-info. The links are plain links: the package never contacts them, and nothing
// opens until the reader chooses.
import { Fragment, useEffect, type ReactNode } from "react";
import { BrandName } from "@repo/packages/experience/src/design/BrandName";
import { LICENCE, LICENCE_IN_FORCE, LICENCE_PATH, ORGANISATION, RESEARCHER, VERSION } from "./package-info";
import "./about.css";

/** As supplied by the owner. */
export const ABOUT = {
  company: { name: ORGANISATION.name, location: ORGANISATION.location, url: ORGANISATION.url, host: "www.gamyaa.in" },
  project: { name: "CubeTwin — Battery Digital Twin", url: "https://cubetwin.gamyaa.in/hardware#battery", host: "cubetwin.gamyaa.in/hardware#battery" },
  researcher: {
    name: RESEARCHER.name,
    designation: RESEARCHER.designation,
    organisation: RESEARCHER.organisation,
    identity: { label: "EV.ENGINEER™", url: "https://ev.engineer/" },
    profile: { label: "Profile", url: "https://aerospace.gamyaa.in/about/sudarshana-karkala" },
  },
  contact: { label: "Contact Us", url: "https://cubetwin.gamyaa.in/contact", host: "cubetwin.gamyaa.in/contact" },
} as const;

/** An address as text, with break points after "/" and before "#" (never inside a word). */
function Addr({ text }: { text: string }) {
  const parts = text.replace(/\//g, "/\n").replace(/#/g, "\n#").split("\n");
  return <span className="ab-addr">{parts.map((p, i) => <Fragment key={i}>{i > 0 && <wbr />}{p}</Fragment>)}</span>;
}

function Out({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener noreferrer">
      {children}
      <span className="ct-sr"> (opens in a new tab)</span>
      <svg className="ab-out" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
    </a>
  );
}

export default function About({ nav }: { nav?: ReactNode }) {
  const { company, project, researcher, contact } = ABOUT;
  useEffect(() => { document.title = "About / Contact Us · CubeTwin — Battery Digital Twin"; }, []);
  return (
    <div className="ab-page">
      {nav}
      <main className="ab" id="main">
        <header className="ab-head">
          <p className="ct-eyebrow">CubeTwin — Battery Digital Twin · v{VERSION}</p>
          <h1 className="ct-h2">About / Contact Us</h1>
          <p className="ct-lede">
            CubeTwin — Battery Digital Twin is a physics-, mathematics- and data-driven satellite battery engineering
            simulation and educational platform. This standalone package enables students, educators and academic
            researchers to explore, understand and build satellite battery digital twins through interactive simulations,
            realistic hardware visualisation and step-by-step engineering guidance.
          </p>
          <p className="ct-small ab-purpose">This software is provided exclusively for non-commercial educational and academic learning purposes.</p>
        </header>

        <div className="ab-grid">
          <section className="ab-card ct-glass" aria-labelledby="ab-company">
            <p className="ct-eyebrow">Company</p>
            <h2 className="ct-h3" id="ab-company"><BrandName>{company.name}</BrandName></h2>
            <p className="ct-small">{company.location}</p>
            <p className="ab-links"><Out className="ct-link ab-link" href={company.url}><Addr text={company.host} /></Out></p>
          </section>

          <section className="ab-card ct-glass" aria-labelledby="ab-project">
            <p className="ct-eyebrow">Project</p>
            <h2 className="ct-h3" id="ab-project">{project.name}</h2>
            <p className="ct-small">The battery pack of the CT-REF-3U reference CubeSat on the CubeTwin website.</p>
            <p className="ab-links"><Out className="ct-link ab-link" href={project.url}><Addr text={project.host} /></Out></p>
          </section>

          <section className="ab-card ct-glass" aria-labelledby="ab-researcher">
            <p className="ct-eyebrow">Researcher</p>
            <h2 className="ct-h3" id="ab-researcher">{researcher.name}</h2>
            <p className="ct-small">{researcher.designation}<br /><BrandName>{researcher.organisation}</BrandName></p>
            <p className="ab-actions">
              <Out className="ct-btn small primary" href={researcher.identity.url}>{researcher.identity.label}</Out>
              <Out className="ct-btn small" href={researcher.profile.url}>{researcher.profile.label}</Out>
            </p>
          </section>

          <section className="ab-card ct-glass" aria-labelledby="ab-contact">
            <p className="ct-eyebrow">Contact</p>
            <h2 className="ct-h3" id="ab-contact">{contact.label}</h2>
            <p className="ct-small">Satellite Digital Twin consultation and collaboration with the researcher, on the CubeTwin website.</p>
            <p className="ab-actions"><Out className="ct-btn small primary" href={contact.url}>{contact.label}</Out></p>
            <p className="ct-small ab-host"><Addr text={contact.host} /></p>
          </section>
        </div>

        <section className="ab-licence ct-glass" aria-labelledby="ab-licence">
          <div className="ab-licence-text">
            <p className="ct-eyebrow" id="ab-licence">Licence</p>
            <h2 className="ct-h3">{LICENCE.name}</h2>
            <p className="ab-licence-tag">For Educational Use Only. Commercial Use Prohibited.</p>
            <p className="ct-small">Source code is provided exclusively for non-commercial educational and academic learning purposes, subject to the applicable licence.</p>
            {!LICENCE_IN_FORCE && <p className="ct-small ab-status">Version {LICENCE.version} is a draft pending the copyright holder's approval; LICENSE-NOTICE.md in the package folder says what applies until then.</p>}
          </div>
          <p className="ab-actions"><a className="ct-btn small primary" href={LICENCE_PATH}>View Licence</a></p>
        </section>

        <p className="ct-small ab-note">
          The package sends nothing to these addresses or anywhere else: it has no account and no analytics, and it runs
          without an internet connection once installed.
        </p>
      </main>
    </div>
  );
}
