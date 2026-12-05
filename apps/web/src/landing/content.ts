// Landing-page content. Every project and partner entry is copied from the live
// source page named beside it (read 4 December 2026); nothing here is invented.
// Images: assets/landing/** (provenance in THIRD_PARTY_NOTICES.md).

export const PLATFORM_HREF = "/platform";
export const KEYNOTE_HREF = "/keynote";
export const REPOSITORY_URL = "https://github.com/CARSOFTWARESYSTEMS/CubeSatDigitalTwin";

export const HERO = {
  eyebrow: "Spacecraft Engineering & Digital Twin Research",
  title: "CubeSat Digital Twin",
  subtitle: "From First Principles to Digital Twins.",
} as const;

export const INTRODUCTION = [
  "CubeSatDigitalTwin is an interactive spacecraft engineering and research platform designed to explore, understand, model and simulate CubeSat systems using physics-based, mathematical model-based and data-driven approaches.",
  "Explore spacecraft hardware, embedded systems, subsystem interactions, orbital mechanics, electrical power, thermal behavior and scientific models through immersive 3D visualization and reproducible engineering experiments.",
  "The platform bridges fundamental science, mathematical modeling, software engineering and experimental research.",
] as const;

export const FOUNDATION = ["Physics", "Mathematics", "Data", "Engineering", "Research"] as const;

/** Researcher: name, designation and link as given by the product owner; photograph from the researcher's own profile page. */
export const RESEARCHER = {
  name: "Sudarshana Karkala",
  designation: ["EV.ENGINEER™", "Satellite & Space Systems", "Digital Twins", "Cybersecurity"],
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
}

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
    alt: "A 1U CubeSat, exploded into its subsystems: the Space Academy's own teaching model.",
  },
  {
    key: "space-station",
    label: "Interactive Research Platform",
    title: "Space Station",
    lead: "How orbital research stations are designed, powered and operated.",
    url: "https://autonomous.ev.engineer/space/space-station",
    image: "/landing/projects/space-station.webp",
    alt: "A generic modular station: modules, truss, solar arrays, radiators and a docked vehicle. Not a model of any real station.",
  },
  {
    key: "rocket-engine-digital-twin",
    label: "Interactive Digital Twin",
    title: "Next-Generation Rocket Engine Digital Twin",
    lead: "Inside a reusable liquid rocket engine, system by system.",
    url: "https://autonomous.ev.engineer/space/rocket-engine-digital-twin",
    image: "/landing/projects/rocket-engine-digital-twin.webp",
    alt: "The tutorial's own reference engine, cut away. An educational reference architecture, not a real engine.",
  },
  {
    key: "rocket-engine-digital-twin-advanced",
    label: "Physics · Pressure Monitoring · AI/ML · FDIR · Prognostics",
    title: "Advanced Rocket Propulsion Digital Twin",
    lead: "Pressure monitoring, fault detection and prognostics for a propulsion system.",
    url: "https://autonomous.ev.engineer/space/rocket-engine-digital-twin-advanced",
    image: "/landing/projects/rocket-engine-digital-twin-advanced.webp",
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
}

export const ECOSYSTEM_SOURCE = "https://www.ev.engineer/partners";

/** The nine organisations on ev.engineer/partners, in the page's order, with its relationship labels and descriptions. */
export const ECOSYSTEM: readonly EcosystemOrganisation[] = [
  { name: "Gamyaa AeroSystems", relationship: "Engineering Collaboration", description: "Aerospace and defence engineering assurance." },
  { name: "APEX Rocket Systems", relationship: "Proposed · Concept Stage", description: "Rocket propulsion and launch systems.", external: true },
  { name: "UFlight™", relationship: "Engineering Ecosystem", description: "Health and usage monitoring (HUMS) for aerospace and autonomous platforms." },
  { name: "iFab Innovations", relationship: "Engineering & Innovation Ecosystem", description: "Bengaluru engineering solutions. No formal partnership claimed.", external: true },
  { name: "EV Society™", relationship: "Ecosystem Partner", description: "Technical and engineering community." },
  { name: "EV.ENGINEER™", relationship: "Operated by iTelematics®", description: "Engineering platform hosting Satellite Engineering resources." },
  { name: "Thasmai Infotech Private Limited", relationship: "CanSat & Model Rocketry", description: "CanSat and model rocketry engineering research programme: avionics, telemetry, simulation and validation." },
  { name: "ISHAVASYAM.ORG", relationship: "Space Station Research Initiative", description: "One Universe. Two Ways of Knowing." },
  { name: "STELLR SPACE", relationship: "Space Education", description: "Space education." },
];

export const DISCLOSURE = "Educational and research software. Simulation-based engineering models. Not flight-qualified software.";
export const MATURITY = "Internal maturity M2: integrated simulation. No physical spacecraft is connected; no result here is an experimental validation.";
