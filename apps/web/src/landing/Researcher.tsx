import { WhatsAppIcon } from "../contact/WhatsApp";
import { CONTACT_PATH, CONTACT_RESEARCHER, WHATSAPP, WHATSAPP_MESSAGES, whatsappHref } from "../contact/contact";
import { RESEARCHER } from "./content";
import { Arrow, External, Reveal } from "./parts";
import "./landing.css";

/** "Meet the Researcher": the home page and the Quantum Lab show the same section, each with its own number. */
export default function Researcher({ index }: { index: string }) {
  return (
    <section data-analytics-section="landing-page-section-3" id="researcher" className="lp-section lp-researcher" aria-labelledby="lp-researcher-title">
      <div className="lp-wrap lp-researcher-grid">
        <Reveal className="lp-portrait">
          <img src={RESEARCHER.photo} alt={`Portrait of ${RESEARCHER.name}`} width={960} height={1200} loading="lazy" decoding="async" />
        </Reveal>
        <Reveal className="lp-researcher-copy" delay={120}>
          <p className="lp-index">{`${index} `}<span id="lp-researcher-title">Meet the Researcher</span></p>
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
