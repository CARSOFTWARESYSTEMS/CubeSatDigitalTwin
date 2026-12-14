// /contact: consultation and collaboration (owner's brief, 7 Dec 2026; premium rebuild the same day).
// Prerendered static HTML in the site layout: it works without JavaScript and is identical on every host
// (cubetwin.ev.engineer, cubetwin.gamyaa.in). All motion is CSS/SVG and stops for reduced motion.
// Two channels, kept apart on purpose: the researcher's WhatsApp, and the company's website, email and phone.
import type { ReactNode } from "react";
import { CONSULTATION_AREAS, CONTACT_COMPANY, CONTACT_RESEARCHER, WHATSAPP, WHATSAPP_MESSAGES, whatsappHref } from "../../contact/contact";
import { WhatsAppIcon } from "../../contact/WhatsApp";
import { IMAGES } from "../../seo/images";
import type { RouteMeta } from "../../seo/routes";
import { BrandName } from "../../../../../packages/experience/src/design/BrandName";
import { Shell } from "../Layout";

const NEW_TAB = <span className="lp-sr"> (opens in a new tab)</span>;
/** The researcher's designation, in bold, linked to the EV.ENGINEER site. */
const evEngineer = (cta: string) => (
  <a href={CONTACT_RESEARCHER.designation.href} target="_blank" rel="noopener" data-cta={cta}><b>{CONTACT_RESEARCHER.designation.label.replace("™", "")}<sup>™</sup></b>{NEW_TAB}</a>
);

/** Line icons for the six areas (24 × 24, 1.5 px strokes), decorative. */
const AREA_ICONS: ReactNode[] = [
  // a model and its twin
  <><path d="M2.75 8.6 7.5 6.2l4.75 2.4v5.8L7.5 16.8l-4.75-2.4Z" /><path d="M2.75 8.6 7.5 11l4.75-2.4M7.5 11v5.8" /><path className="cx-dash" d="m11.75 9.6 4.75-2.4 4.75 2.4v5.8l-4.75 2.4-4.75-2.4M16.5 12v5.8M11.75 9.6l4.75 2.4 4.75-2.4" /></>,
  // a CubeSat with its panels
  <><path d="M9 7.4 12 5.9l3 1.5v5.2l-3 1.5-3-1.5Z" /><path d="M9 7.4l3 1.5 3-1.5M12 8.9v5.2" /><path d="M2.5 8.2h4.5v5.6H2.5ZM17 8.2h4.5v5.6H17ZM4.75 8.2v5.6M19.25 8.2v5.6M7 11h2M15 11h2" /><path d="M12 14.1v4M10.5 18.1h3" /></>,
  // subsystems and their couplings
  <><rect x="3" y="3.5" width="7" height="5.5" rx="1.4" /><rect x="14" y="3.5" width="7" height="5.5" rx="1.4" /><rect x="8.5" y="15" width="7" height="5.5" rx="1.4" /><path d="M10 6.25h4M6.5 9v3.2h11V9M12 12.2V15" /></>,
  // a simulated trace against telemetry points
  <><path d="M3 19.5h18M3 4.5v15" /><path d="M3.5 15.5c2.2 0 2.6-7 5-7s2.6 5.2 4.8 5.2 2.8-8.2 5.2-8.2 1.8 2.2 2.5 2.2" /><circle cx="8.5" cy="8.5" r="1" /><circle cx="13.3" cy="13.7" r="1" /><circle cx="18.5" cy="5.5" r="1" /></>,
  // an orbit
  <><circle cx="12" cy="12" r="3.25" /><ellipse cx="12" cy="12" rx="9.5" ry="4.2" transform="rotate(-24 12 12)" /><circle cx="19.6" cy="7.9" r="1.2" className="cx-fill" /></>,
  // two organisations, linked
  <><circle cx="8.8" cy="12" r="5.3" /><circle cx="15.2" cy="12" r="5.3" /><path d="M12 7.8v8.4" className="cx-dash" /></>,
];

function Icon({ children }: { children: ReactNode }) {
  return <svg className="cx-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>;
}

/** The orbital line drawing behind the hero's card: two tilted orbits, Earth's limb, a satellite. */
function Orbits() {
  const orbit = "M40,300 a260,88 0 1,0 520,0 a260,88 0 1,0 -520,0";
  return (
    <svg className="cx-orbits" viewBox="0 0 600 600" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="cx-limb" cx="50%" cy="0%" r="70%"><stop offset="0" stopColor="#ffffff" stopOpacity="0.16" /><stop offset="1" stopColor="#ffffff" stopOpacity="0" /></radialGradient>
        <linearGradient id="cx-arc" x1="0" x2="1"><stop offset="0" stopColor="#ffffff" stopOpacity="0" /><stop offset="0.5" stopColor="#ffffff" stopOpacity="0.7" /><stop offset="1" stopColor="#ffffff" stopOpacity="0" /></linearGradient>
      </defs>
      <ellipse cx="300" cy="640" rx="430" ry="170" fill="url(#cx-limb)" />
      <path d="M-20 560 Q300 400 620 560" fill="none" stroke="url(#cx-arc)" strokeWidth="1.4" />
      <g transform="rotate(-18 300 300)">
        <path d={orbit} className="cx-orbit" />
        <ellipse cx="300" cy="300" rx="196" ry="64" className="cx-orbit faint" />
        <circle r="4" className="cx-sat"><animateMotion dur="26s" repeatCount="indefinite" path={orbit} /></circle>
      </g>
      <g transform="rotate(14 300 300)"><ellipse cx="300" cy="300" rx="290" ry="118" className="cx-orbit faint" /></g>
    </svg>
  );
}

export default function Contact({ meta }: { meta: RouteMeta }) {
  const portrait = IMAGES.portrait;
  const project = whatsappHref(WHATSAPP_MESSAGES.project);
  const wa = (label: ReactNode, cls: string, cta: string) => (
    <a className={cls} href={project} target="_blank" rel="noopener noreferrer" data-cta={cta}><WhatsAppIcon />{label}{NEW_TAB}</a>
  );
  return (
    <Shell meta={meta}>
      <article className="cx">
        {/* ---------------------------------------------------------------- hero */}
        <section data-analytics-section="contact-section-1" className="cx-hero" aria-labelledby="cx-title">
          <div className="cx-hero-copy">
            <p className="cx-eyebrow">Contact Us</p>
            <h1 id="cx-title">Let&apos;s Discuss Your <span className="cx-grad">Satellite Digital Twin</span></h1>
            <p className="cx-lead">Looking to explore Satellite Digital Twin development, spacecraft systems engineering, simulation, or research collaboration? Connect with our researcher to discuss your requirements and potential opportunities.</p>
            <div className="cx-actions">
              {wa("Discuss Your Project on WhatsApp", "cx-btn primary", "contact_whatsapp_primary")}
              <a className="cx-btn ghost" href="#cx-areas">Consultation areas</a>
            </div>
          </div>
          <div className="cx-hero-visual">
            <Orbits />
            <section data-analytics-section="contact-section-2" className="cx-console" aria-labelledby="cx-console-name">
              <p className="cx-console-kind"><span className="cx-wa-dot" aria-hidden="true"><WhatsAppIcon /></span>Direct line to the researcher</p>
              <div className="cx-console-person">
                <img src={portrait.path} alt={portrait.alt} width={portrait.width} height={portrait.height} decoding="async" />
                <div>
                  <h2 id="cx-console-name" className="cx-console-name">{CONTACT_RESEARCHER.name}</h2>
                  <p className="cx-desig cx-console-desig">{evEngineer("contact_evengineer_console")}</p>
                  <p className="cx-console-role">{CONTACT_RESEARCHER.contactRole.join(" | ")}</p>
                </div>
              </div>
              <a className="cx-console-number" href={project} target="_blank" rel="noopener noreferrer" data-cta="contact_whatsapp_number">
                <span>WhatsApp</span><b>{WHATSAPP.display}</b>{NEW_TAB}
              </a>
              {wa("Message on WhatsApp", "cx-btn primary block", "contact_whatsapp_console")}
            </section>
          </div>
        </section>

        {/* ---------------------------------------------------------------- consultation areas */}
        <section data-analytics-section="contact-section-3" id="cx-areas" className="cx-sec" aria-labelledby="cx-areas-h">
          <header className="cx-sec-head">
            <p className="cx-kicker">01 <span>Consultation</span></p>
            <h2 id="cx-areas-h">Where we can help</h2>
            <p>Six areas, from a first architecture discussion to a long-term research partnership.</p>
          </header>
          <ol className="cx-areas">
            {CONSULTATION_AREAS.map((a, i) => (
              <li key={a.title} className="cx-area">
                <div className="cx-area-top"><Icon>{AREA_ICONS[i]}</Icon><span className="cx-area-n" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span></div>
                <h3>{a.title}</h3>
                <p>{a.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ---------------------------------------------------------------- process */}
        <section data-analytics-section="contact-section-4" className="cx-sec" aria-labelledby="cx-how-h">
          <header className="cx-sec-head">
            <p className="cx-kicker">02 <span>Process</span></p>
            <h2 id="cx-how-h">How a conversation starts</h2>
          </header>
          <ol className="cx-steps">
            <li>
              <span className="cx-step-n" aria-hidden="true">1</span>
              <h3>Send a message</h3>
              <p>Every WhatsApp button on this site opens a chat with the researcher, the first message already typed. Edit it, or send it as it is.</p>
            </li>
            <li>
              <span className="cx-step-n" aria-hidden="true">2</span>
              <h3>Share the context</h3>
              <p>A few lines make the first conversation useful:</p>
              <ul className="cx-chips">
                <li>Who you are and your role</li><li>The spacecraft or mission, its orbit and phase</li><li>The question the work should answer</li><li>Milestones and deadlines</li>
              </ul>
            </li>
            <li>
              <span className="cx-step-n" aria-hidden="true">3</span>
              <h3>Scope it together</h3>
              <p>Agree what to answer, what to deliver and the next step: a call, a focused study or a longer collaboration.</p>
            </li>
          </ol>
        </section>

        {/* ---------------------------------------------------------------- researcher and company */}
        <section data-analytics-section="contact-section-5" className="cx-sec" aria-labelledby="cx-who-h">
          <header className="cx-sec-head">
            <p className="cx-kicker">03 <span>Contact</span></p>
            <h2 id="cx-who-h">Researcher and company</h2>
            <p>Two channels, kept apart: talk to the researcher directly on WhatsApp; reach the company through its website, email or phone.</p>
          </header>
          <div className="cx-duo">
            <section data-analytics-section="contact-section-6" className="cx-panel researcher" aria-labelledby="cx-researcher">
              <p className="cx-panel-kind">Researcher <span>Direct consultation channel</span></p>
              <div className="cx-panel-person">
                <img src={portrait.path} alt={portrait.alt} width={portrait.width} height={portrait.height} loading="lazy" decoding="async" />
                <div>
                  <h3 id="cx-researcher" className="cx-panel-name">{CONTACT_RESEARCHER.name}</h3>
                  <p className="cx-desig">{evEngineer("contact_evengineer")}</p>
                  <p className="cx-panel-role">{CONTACT_RESEARCHER.contactRole.join(" | ")}</p>
                </div>
              </div>
              <p className="cx-panel-note">{CONTACT_RESEARCHER.pitch}</p>
              <dl className="cx-facts">
                <div><dt>WhatsApp</dt><dd><a href={project} target="_blank" rel="noopener noreferrer" data-cta="contact_whatsapp_card">{WHATSAPP.display}{NEW_TAB}</a></dd></div>
              </dl>
              <div className="cx-panel-actions">
                {wa("Contact on WhatsApp", "cx-btn primary", "contact_whatsapp_card_btn")}
                <a className="cx-btn ghost" href={CONTACT_RESEARCHER.profileUrl} target="_blank" rel="noopener" data-cta="contact_profile">View Researcher Profile{NEW_TAB}</a>
              </div>
            </section>
            <section data-analytics-section="contact-section-7" className="cx-panel company" aria-labelledby="cx-company">
              <p className="cx-panel-kind">Company <span>Official contact channel</span></p>
              <div className="cx-panel-person">
                <span className="cx-panel-badge" aria-hidden="true"><img src="/brand/gamyaa/gamyaa-mark-light.svg" alt="" aria-hidden="true" width={58} height={48} decoding="async" /></span>
                <div>
                  <h3 id="cx-company" className="cx-panel-name"><BrandName>{CONTACT_COMPANY.displayName}</BrandName></h3>
                  <p className="cx-desig"><b>{CONTACT_COMPANY.designation}</b></p>
                  <p className="cx-panel-role"><BrandName>{CONTACT_COMPANY.role.join(" | ")}</BrandName></p>
                </div>
              </div>
              <p className="cx-panel-note"><BrandName>{`For company enquiries, contact ${CONTACT_COMPANY.short} by email or phone, or visit its website.`}</BrandName></p>
              <dl className="cx-facts">
                <div><dt>Website</dt><dd><a href={CONTACT_COMPANY.siteUrl} target="_blank" rel="noopener" data-cta="contact_company_site">{CONTACT_COMPANY.siteDisplay}{NEW_TAB}</a></dd></div>
                <div><dt>Email</dt><dd><a href={`mailto:${CONTACT_COMPANY.email}`} data-cta="contact_company_email">{CONTACT_COMPANY.email}</a></dd></div>
                <div><dt>Phone</dt><dd><a href={`tel:${CONTACT_COMPANY.phone.e164}`} data-cta="contact_company_phone">{CONTACT_COMPANY.phone.display}</a></dd></div>
              </dl>
              <div className="cx-panel-actions">
                <a className="cx-btn ghost" href={CONTACT_COMPANY.siteUrl} target="_blank" rel="noopener" data-cta="contact_company"><span><BrandName>{`Visit ${CONTACT_COMPANY.short}`}</BrandName></span>{NEW_TAB}</a>
              </div>
            </section>
          </div>
        </section>

        {/* ---------------------------------------------------------------- closing */}
        <section data-analytics-section="contact-section-8" className="cx-final" aria-labelledby="cx-final-h">
          <div>
            <h2 id="cx-final-h">Start the conversation</h2>
            <p>One message is enough to begin. WhatsApp opens in the app on a phone, or in WhatsApp Web on a computer, with the first message already typed; nothing is sent until you send it. CubeTwin itself collects no contact details.</p>
          </div>
          <div className="cx-final-cta">
            {wa("Message on WhatsApp", "cx-btn primary", "contact_whatsapp_final")}
            <span className="cx-final-num">{WHATSAPP.display}</span>
          </div>
        </section>
      </article>
    </Shell>
  );
}
