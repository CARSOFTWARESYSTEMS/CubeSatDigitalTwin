// One table for every way to reach the researcher and the company (owner's brief, 7 Dec 2026): the
// navigation's Contact Us page, the landing page's "Meet the Researcher" section and the floating
// WhatsApp button all read it, on every host (cubetwin.ev.engineer, cubetwin.gamyaa.in and others).
import { RESEARCHER } from "../landing/content";

export const CONTACT_PATH = "/contact";

/** The researcher's WhatsApp number: digits only (wa.me's international format) and as shown. */
export const WHATSAPP = { e164: "919108206147", display: "+91 91082 06147" } as const;

/** Pre-filled first messages, one per place the conversation starts from; each also asks for CubeTwin demo access. */
export const WHATSAPP_MESSAGES = {
  researcher: "Hello EV.ENGINEER team, I visited the CubeTwin website and would like to discuss Satellite Digital Twin consultation and collaboration opportunities. I would also like to request CubeTwin demo access.",
  floating: "Hello EV.ENGINEER team, I found you through the CubeTwin website and would like to discuss a Satellite Digital Twin consultation. I would also like to request CubeTwin demo access.",
  project: "Hello EV.ENGINEER team, I visited the CubeTwin Contact page and would like to discuss my Satellite Digital Twin project and possible collaboration. I would also like to request CubeTwin demo access.",
} as const;

/** A wa.me link that opens a chat with the researcher, the message already typed. */
export function whatsappHref(message: string): string {
  return `https://wa.me/${WHATSAPP.e164}?text=${encodeURIComponent(message)}`;
}

export const CONTACT_RESEARCHER = {
  name: RESEARCHER.name,
  /** As on the landing page's section 04. */
  landingRole: ["EV.ENGINEER™", ...RESEARCHER.designation] as readonly string[],
  /** As on the Contact Us page. */
  contactRole: ["Engineering Strategy", "Satellite & Space Systems", "Digital Twins", "Cybersecurity"] as readonly string[],
  pitch: "Discuss Satellite Digital Twin architecture, spacecraft systems engineering, digital twin development, simulation, and research collaboration.",
  profileUrl: RESEARCHER.profileUrl,
  /** Shown in bold under the name on the Contact Us page, linked to the EV.ENGINEER site (new tab). */
  designation: { label: "EV.ENGINEER™", href: "https://www.ev.engineer" },
} as const;

export const CONTACT_COMPANY = {
  /** The registered name: shown as the name and, in bold beneath it like the researcher's
   *  designation, the company form (not a link). */
  name: "Gamyaa Aero Systems Private Limited",
  displayName: "Gamyaa Aero Systems",
  designation: "Private Limited",
  short: "Gamyaa AeroSystems",
  role: ["Gamyaa AeroSystems", "Official Company Contact"],
  /** The company's website, email and phone, as given by the owner (7 Dec 2026). */
  siteUrl: "https://aerosystems.gamyaa.in",
  siteDisplay: "aerosystems.gamyaa.in",
  email: "gamyaa.aerosystems@gmail.com",
  phone: { display: "+91 98866 43942", e164: "+919886643942" },
} as const;

export const CONSULTATION_AREAS: readonly { title: string; body: string }[] = [
  { title: "Satellite Digital Twin Consultation", body: "Scope, architecture and maturity of a digital twin for your spacecraft or mission: what to model, what to measure, how to keep the two honest." },
  { title: "CubeSat & Small Satellite Systems Engineering", body: "Requirements, budgets, operating modes and trade studies for CubeSats and small satellites, from concept to flight readiness." },
  { title: "Satellite Architecture & Subsystem Modelling", body: "Physics-based models of power, thermal, attitude, avionics and communications subsystems, and how they couple." },
  { title: "Digital Twin Simulation & Telemetry", body: "Simulation engines, telemetry pipelines, data quality and the comparison of models with what the spacecraft reports." },
  { title: "Space Systems Research & Development", body: "Research questions in spacecraft engineering, verification and validation, and the methods to answer them." },
  { title: "Engineering Collaboration & Strategic Partnerships", body: "Joint research, teaching programmes and engineering partnerships with universities, laboratories and industry." },
];
