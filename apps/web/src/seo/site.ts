// Site identity: the names, people and links that search engines and AI assistants should
// associate with CubeTwin. Values are the owner's own (landing page, brief of 5 Dec 2026);
// nothing here may claim an affiliation, rating, certification or validation that does not exist.
import { RESEARCHER } from "../landing/content.ts";

export const SITE = {
  /** The product name, as it should appear in search results and as og:site_name. */
  name: "CubeTwin",
  /** Other names people use for the same product. */
  alternateNames: ["CubeSat Digital Twin", "CubeTwin — CubeSat Digital Twin"],
  tagline: "From First Principles to Digital Twins",
  language: "en",
  themeColor: "#03060b",
} as const;

/**
 * The research positioning's primary search phrases (owner's brief, 7 Dec 2026). They are used where
 * they describe the page truthfully: JSON-LD keywords, the home and Research page metadata and copy.
 */
export const PRIMARY_KEYWORDS: readonly string[] = [
  "CubeSat Digital Twin Research", "Satellite Digital Twin Research", "Spacecraft Engineering Research",
  "Physics-Based Spacecraft Simulation", "Computational Spacecraft Engineering", "Satellite Systems Engineering",
  "Satellite Digital Engineering",
];

/** The date the published text was last reviewed against the code (ISO 8601). Update when content changes. */
export const CONTENT_REVIEWED = "2026-12-07";

export const PERSON = {
  name: RESEARCHER.name,
  /** As shown on the landing page: the engineering identity, then the designation. */
  identity: "EV.ENGINEER™",
  designation: RESEARCHER.designation as readonly string[],
  profileUrl: RESEARCHER.profileUrl,
  photo: RESEARCHER.photo,
  /** As on the Presentation's first and last slide (owner's text). */
  jobTitle: "Co-Founder & CTO",
  knowsAbout: ["Satellite Digital Engineering", "Satellite and space systems", "CubeSat digital twins", "Digital twins", "Quantum computing for satellite engineering", "Cybersecurity"],
} as const;

/** The company the researcher works for (contact page, Presentation slide 49; seo.test compares the values). */
export const COMPANY = {
  name: "Gamyaa Aero Systems Private Limited",
  alternateNames: ["Gamyaa", "Gamyaa Aero Systems"],
  url: "https://aerosystems.gamyaa.in/",
  city: "Bengaluru", country: "IN",
} as const;

/** The subject the site teaches, defined once: /quantum, /about, llms.txt and the structured data use this sentence. */
export const DIGITAL_ENGINEERING = {
  term: "Satellite Digital Engineering",
  definition: "Satellite Digital Engineering designs, tests and operates a satellite through connected digital models before and after the hardware exists.",
} as const;

/** Verified public links supplied by the owner (brief of 5 Dec 2026). */
export const RESEARCH_LINKS = {
  profile: RESEARCHER.profileUrl,
  spaceProjects: "https://autonomous.ev.engineer/space",
  partners: "https://www.ev.engineer/partners",
  evEngineer: "https://ev.engineer/",
} as const;

/** The organisation whose mark the site carries (footer "EV.ENGINEER™"; domain ev.engineer). */
export const ORGANIZATION = {
  name: "EV.ENGINEER",
  url: "https://ev.engineer/",
} as const;
