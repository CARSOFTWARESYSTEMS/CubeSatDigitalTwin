// Landing-page content. Every project and partner entry is copied from the live
// source page named beside it (read 4 December 2026); nothing here is invented.
// Images: assets/landing/** (provenance in THIRD_PARTY_NOTICES.md).
import { QUANTUM_PATH } from "../quantum/content";

export const PLATFORM_HREF = "/platform";
export const KEYNOTE_HREF = "/keynote";
export const PRESENTATION_HREF = "/presentation";
export const CONCEPT_HREF = "/concept-design";

export const HERO = {
  eyebrow: "Spacecraft Engineering & Digital Twin Research",
  title: "CubeSat Digital Twin",
  subtitle: "From First Principles to Digital Twins.",
} as const;

/** The project's name as the page shows it (in bold in running text, at the owner's request). */
export const BRAND = "CubeSat Digital Twin";

export const INTRODUCTION = [
  "CubeSat Digital Twin is an interactive spacecraft engineering and research platform designed to explore, understand, model and simulate CubeSat systems using physics-based, mathematical model-based and data-driven approaches.",
  "Explore spacecraft hardware, embedded systems, subsystem interactions, orbital mechanics, electrical power, thermal behavior and scientific models through immersive 3D visualization and reproducible engineering experiments.",
  "The platform bridges fundamental science, mathematical modeling, software engineering and experimental research.",
] as const;

/** The landing page's opening sentence with its three approaches as highlighted bullet points (owner's
 *  request, 7 Dec 2026). INTRODUCTION[0] keeps the full sentence for the About page and metadata. */
export const INTRODUCTION_LEAD = "CubeSat Digital Twin is an interactive spacecraft engineering and research platform designed to explore, understand, model and simulate CubeSat systems using three approaches:";
export const APPROACHES = ["Physics-based", "Mathematical model-based", "Data-driven"] as const;

/** "AI" added at the owner's request (5 Dec 2026); it matches the Keynote: AI assists analysis inside physical bounds.
 *  "Cybersecurity" replaced "Engineering" at the owner's request (7 Dec 2026); "Quantum AI" replaced "AI" and
 *  "Research" was removed at the owner's request (14 Dec 2026). */
export const FOUNDATION = ["Physics", "Mathematics", "Data", "Quantum AI", "Cybersecurity"] as const;
/** Topics that open a page: "Quantum AI" opens the Quantum Lab (owner's request, 15 Dec 2026). A relative
 *  address, so each host (cubetwin.ev.engineer, cubetwin.gamyaa.in) opens its own. */
export const FOUNDATION_LINKS: Readonly<Partial<Record<(typeof FOUNDATION)[number], string>>> = { "Quantum AI": QUANTUM_PATH };

/** Researcher: name, designation and link as given by the product owner; photograph from the researcher's own profile page. */
export const RESEARCHER = {
  name: "Sudarshana Karkala",
  /** The engineering identity, shown first, bold and linked (owner's request, 5 Dec 2026). */
  identity: { label: "EV.ENGINEER™", url: "https://EV.ENGINEER" },
  designation: ["Satellite & Space Systems", "Digital Twins", "Cybersecurity"],
  profileUrl: "https://aerospace.ishavasyam.org/about/sudarshana-karkala",
  photo: "/landing/researcher/sudarshana-karkala.webp",
} as const;

export interface ResearchProject {
  key: string;
  label: string;
  title: string;
  subtitle?: string;
  /** The project's existing one-line description on the Space page. */
  lead: string;
  url: string;
  image: string;
  /** The project's own caption for this visual on the Space page. */
  alt: string;
  /**
   * The Space page's own animation, recorded as a seamless loop (scripts/capture-project-loops.mjs,
   * scripts/encode-project-loops.py). Absent where the Space page shows the visual still.
   */
  video?: { webm: string; mp4: string };
}

const loop = (key: string) => ({ webm: `/landing/projects/${key}.webm`, mp4: `/landing/projects/${key}.mp4` });

export const PROJECTS_SOURCE = "https://autonomous.ev.engineer/space";

/**
 * From "Learn by building mission-ready thinking" on autonomous.ev.engineer/space.
 * Curated: CubeTwin itself is this project, and APEX Rocket Systems appears with
 * its relationship in the ecosystem section.
 */
export const PROJECTS: readonly ResearchProject[] = [
  {
    key: "satellite-engineering",
    label: "Flagship Advanced Program",
    title: "Satellite Engineering",
    subtitle: "From First Principles to Spacecraft Systems Architect",
    lead: "Systems architecture and engineering leadership for spacecraft.",
    url: "https://autonomous.ev.engineer/space/satellite-engineering",
    image: "/landing/projects/satellite-engineering.webp",
    video: loop("satellite-engineering"),
    alt: "A 1U CubeSat, exploded into its subsystems: the Space Academy's own teaching model.",
  },
  {
    key: "space-station",
    label: "Interactive Research Platform",
    title: "Space Station",
    lead: "How orbital research stations are designed, powered and operated.",
    url: "https://autonomous.ev.engineer/space/space-station",
    image: "/landing/projects/space-station.webp",
    video: loop("space-station"),
    alt: "A generic modular station: modules, truss, solar arrays, radiators and a docked vehicle. Not a model of any real station.",
  },
  {
    key: "rocket-engine-digital-twin",
    label: "Interactive Digital Twin",
    title: "Next-Generation Rocket Engine Digital Twin",
    lead: "Inside a reusable liquid rocket engine, system by system.",
    url: "https://autonomous.ev.engineer/space/rocket-engine-digital-twin",
    image: "/landing/projects/rocket-engine-digital-twin.webp",
    video: loop("rocket-engine-digital-twin"),
    alt: "The tutorial's own reference engine, cut away. An educational reference architecture, not a real engine.",
  },
  {
    key: "rocket-engine-digital-twin-advanced",
    label: "Physics · Pressure Monitoring · AI/ML · FDIR · Prognostics",
    title: "Advanced Rocket Propulsion Digital Twin",
    lead: "Pressure monitoring, fault detection and prognostics for a propulsion system.",
    url: "https://autonomous.ev.engineer/space/rocket-engine-digital-twin-advanced",
    image: "/landing/projects/rocket-engine-digital-twin-advanced.webp",
    video: loop("rocket-engine-digital-twin-advanced"),
    alt: "Pressure sensors (gold) and their harness to the controller (cyan): the measurements a propulsion Digital Twin is built on.",
  },
  {
    key: "satellite-energy-academy",
    label: "Interactive Physics & Mathematics Academy",
    title: "Satellite Energy Academy",
    subtitle: "Play with Physics. Discover Mathematics. Power a Satellite.",
    lead: "Discover physics and mathematics from the very beginning through interactive experiments, playful challenges, and satellite missions.",
    url: "https://autonomous.ev.engineer/space/satellite-energy-academy",
    image: "/landing/projects/satellite-energy-academy.webp",
    alt: "Turn a panel. Follow the light. Discover how orientation changes electrical power in the playable Capture the Sun mission.",
  },
  {
    key: "space-applications",
    label: "Interactive Learning Experience",
    title: "Space Applications",
    lead: "How satellites and space data reach everyday life on the ground.",
    url: "https://autonomous.ev.engineer/space/everyday-applications",
    image: "/landing/projects/space-applications.webp",
    video: loop("space-applications"),
    alt: "Orbit sizes to scale with Earth; satellites enlarged. Gold: Earth observation, 700 km. Cyan: navigation, 20,200 km.",
  },
  {
    key: "model-rocketry",
    label: "Interactive Learning Experience",
    title: "Model Rocketry",
    lead: "Aerospace engineering from first principles, one model rocket at a time.",
    url: "https://autonomous.ev.engineer/space/model-rocketry",
    image: "/landing/projects/model-rocketry.webp",
    alt: "A three-fin model rocket and a schematic flight: boost, coast to apogee, parachute descent. Not to scale.",
  },
];

export interface EcosystemOrganisation {
  name: string;
  /** The relationship label exactly as the partners page shows it. */
  relationship: string;
  description: string;
  /** Marked "External" on the partners page: an external organisation, independent of iTelematics®. */
  external?: boolean;
  /** The organisation's site, as given by the product owner (5 Dec 2026). */
  url: string;
}

export const ECOSYSTEM_SOURCE = "https://www.ev.engineer/partners";

/**
 * iTelematics® runs ev.engineer/partners (the page is "Engineering Ecosystem | iTelematics®", and it lists EV.ENGINEER™
 * as "Operated by iTelematics®"). The description follows autonomous.ev.engineer/space: commercial engineering
 * products and services, where applicable, are handled by iTelematics Software Private Limited under explicit agreements.
 */
export const ECOSYSTEM_OPERATOR: EcosystemOrganisation = {
  name: "iTelematics®",
  relationship: "Operator of EV.ENGINEER™",
  description: "Commercial engineering products and services, where applicable, under explicit agreements (iTelematics Software Private Limited).",
  url: "https://itelematics.com/",
};

/** The nine organisations on ev.engineer/partners, in the page's order, with its relationship labels and descriptions. */
export const ECOSYSTEM: readonly EcosystemOrganisation[] = [
  { name: "Gamyaa AeroSystems", relationship: "Engineering Collaboration", description: "Aerospace and defence engineering assurance.", url: "https://aerosystems.gamyaa.in/" },
  { name: "APEX Rocket Systems", relationship: "Proposed · Concept Stage", description: "Rocket propulsion and launch systems.", external: true, url: "https://aerospace.ev.engineer/space/partners/apexrocketsystems" },
  { name: "UFlight™", relationship: "Engineering Ecosystem", description: "Health and usage monitoring (HUMS) for aerospace and autonomous platforms.", url: "https://www.uflight.in/" },
  { name: "iFab Innovations", relationship: "Engineering & Innovation Ecosystem", description: "Bengaluru engineering solutions. No formal partnership claimed.", external: true, url: "https://ifab.tech/" },
  { name: "EV Society™", relationship: "Ecosystem Partner", description: "Technical and engineering community.", url: "https://www.evsociety.org/" },
  { name: "EV.ENGINEER™", relationship: "Operated by iTelematics®", description: "Engineering platform hosting Satellite Engineering resources.", url: "https://ev.engineer/" },
  { name: "Thasmai Infotech Private Limited", relationship: "CanSat & Model Rocketry", description: "CanSat and model rocketry engineering research programme: avionics, telemetry, simulation and validation.", url: "https://www.thasmaiinfotech.com/space-research" },
  { name: "ISHAVASYAM.ORG", relationship: "Space Station Research Initiative", description: "One Universe. Two Ways of Knowing.", url: "https://ishavasyam.org/" },
  { name: "STELLR SPACE", relationship: "Space Education", description: "Space education.", url: "https://www.stellrspace.com/" },
];

export const DISCLOSURE = "Educational and research software. Simulation-based engineering models. Not flight-qualified software.";
export const MATURITY = "Internal maturity M2: integrated simulation. No physical spacecraft is connected; no result here is an experimental validation.";
