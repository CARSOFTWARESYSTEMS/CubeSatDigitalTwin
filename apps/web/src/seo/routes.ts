// Search metadata for every public page: one table used by the browser (document titles),
// the prerender step (HTML, head tags, JSON-LD), the sitemap, robots.txt and llms.txt.
// Keep it factual: simulated data, internal maturity M2, no flight or validation claims.
// Titles stay near 60 characters and descriptions near 155 so results are not truncated.
import { CONTENT_REVIEWED } from "./site.ts";
import type { ImageKey } from "./images.ts";
import { AVAILABLE_LESSONS, chapterOf, lessonHref, moduleLabel, RESEARCH_HREF, studyLabel } from "../../../../packages/experience/src/learn/curriculum.ts";

/**
 * home: landing page · app: interactive tool · learning: Keynote, research study, experiment · research: the Research Framework · initiative: a proposed research initiative (Quantum Lab)
 * docs-hub / doc: technical documentation · about: project and researcher · contact: consultation and contact.
 */
export type PageKind = "home" | "app" | "learning" | "research" | "initiative" | "docs-hub" | "doc" | "about" | "contact";

/**
 * hydrate: prerendered HTML that React hydrates · static: prerendered HTML, no JavaScript ·
 * client: rendered in the browser (3D and live simulation), with a prerendered <noscript> summary.
 */
export type RenderMode = "hydrate" | "static" | "client";

export interface RouteMeta {
  /** Path as served; "/" is the landing page. */
  path: string;
  title: string;
  description: string;
  /** Short name for breadcrumbs, navigation and llms.txt. */
  label: string;
  kind: PageKind;
  render: RenderMode;
  /** The page's primary image (schema.org primaryImageOfPage). */
  image: ImageKey;
  /** Further images of the page, for the image sitemap. */
  images?: readonly ImageKey[];
  /** The picture a chat or a post shows for a shared link; the site's cover when absent. */
  share?: ImageKey;
  /** Last content review, ISO 8601 (sitemap lastmod, dateModified). */
  updated: string;
  /** Subject of a documentation page (schema.org about). */
  about?: string;
}

const D = CONTENT_REVIEWED;

export const DOCS_PATH = "/docs";

export const ROUTES: readonly RouteMeta[] = [
  {
    path: "/", kind: "home", render: "hydrate", label: "Home", image: "cover", images: ["heroPoster", "portrait"], updated: "2026-12-14",
    title: "CubeTwin | CubeSat Digital Twin Research & Engineering",
    description: "CubeSat Digital Twin research: physics-based spacecraft simulation, satellite systems engineering and computational models of a reference 3U CubeSat, in 3D.",
  },
  {
    path: "/platform", kind: "app", render: "client", label: "Platform", image: "platform", images: ["exploded", "subsystems"], updated: D,
    title: "CubeSat 3D Digital Twin Platform (CT-REF-3U) | CubeTwin",
    description: "Explore the CT-REF-3U 3U CubeSat in 3D: exploded and x-ray views, power flow, face normals, thermal and orbit views, all computed by the CubeTwin engine.",
  },
  {
    path: "/hardware", kind: "app", render: "client", label: "Hardware Explorer", image: "exploded", images: ["subsystems"], updated: D,
    title: "CubeSat Hardware Explorer: Every Part in 3D | CubeTwin",
    description: "Every modelled part of the CT-REF-3U reference CubeSat in 3D: boards, panels, battery, wheels and harness, with interfaces, equations and engine telemetry.",
  },
  {
    path: "/subsystems/battery", kind: "app", render: "client", label: "Battery Digital Twin", image: "exploded", images: ["subsystems"], updated: D,
    title: "Battery Digital Twin: CubeSat Battery Pack | CubeTwin",
    description: "The CT-REF-3U battery pack (two cells in series, one BMS) as a Digital Twin subsystem: circuit and BMS simulation, energy ledger, export and PyBaMM experiments.",
  },
  {
    path: "/subsystems/battery/build", kind: "learning", render: "client", label: "Battery Digital Twin guide", image: "exploded", images: ["subsystems"], updated: D,
    title: "How to Build a Battery Digital Twin for a Satellite | CubeTwin",
    description: "39 interactive lessons in six stages: the CT-REF-3U battery pack in 3D, cell and pack equations, the engine's code, experiments and how a battery twin is validated.",
  },
  {
    path: "/keynote", kind: "learning", render: "client", label: "Keynote", image: "cover", share: "shareKeynote", updated: D,
    title: "Digital Twin Keynote: Orbit, Eclipse & Energy | CubeTwin",
    description: "Can we understand a spacecraft without touching it? A 10-chapter interactive keynote on orbit, sunlight, eclipse and CubeSat energy, with live engine values.",
  },
  {
    path: "/presentation", kind: "learning", render: "client", label: "Presentation", image: "cover", share: "sharePresentation", updated: "2026-12-14",
    title: "Satellite Digital Engineering: From First Principles to Orbit",
    description: "Satellite Digital Engineering in 49 slides by Sudarshana Karkala: CubeSat mission, orbit, power, testing and launch, with 16 animated 3D scenes.",
  },
  {
    path: "/concept-design", kind: "learning", render: "client", label: "Concept Design", image: "cover", share: "shareConcept", updated: "2026-12-14",
    title: "Concept Design: From an Idea on Earth to a Mission in Space",
    description: "A narrated 3D film by Sudarshana Karkala: how a need on Earth becomes a CubeSat mission, from concept design to orbit, in 49 scenes you can pause and explore.",
  },
  {
    path: `${RESEARCH_HREF}/orientation-energy-autonomy`, kind: "learning", render: "client", label: "Research Study 14: orientation and energy", image: "faceNormals", updated: D,
    title: "Why Spacecraft Orientation Determines Energy | CubeTwin",
    description: "Research Study 14: incidence angle, face geometry and orbit averages. Why a CubeSat's attitude sets its energy budget, from governing equations to verified code.",
  },
  {
    path: "/experiment/eclipse-survival", kind: "learning", render: "client", label: "Experiment: eclipse survival", image: "experiment", updated: D,
    title: "CubeSat Eclipse Survival & Battery Experiment | CubeTwin",
    description: "Will the spacecraft survive its next eclipse, and the next fifty? Compare attitudes and plans from one orbit to 14 days: battery SOC, safe mode and energy.",
  },
  {
    path: RESEARCH_HREF, kind: "research", render: "hydrate", label: "Research", image: "cover", updated: D,
    title: "Spacecraft Engineering & Digital Twin Research | CubeTwin",
    description: "Satellite Digital Twin research in 12 Research Modules and 36 Research Studies: physics-based simulation, computational models and each study's verification status.",
  },
  {
    path: "/quantum", kind: "initiative", render: "hydrate", label: "Quantum Lab", image: "quantum", share: "shareQuantum", images: ["subsystems"], updated: "2026-12-14",
    // The owner's exact title (brief of 14 Dec 2026); longer than the others on purpose.
    title: "CubeTwin Quantum Lab | Quantum Computing for Satellite Engineering | Gamyaa",
    description: "Quantum computing for satellite engineering: ten proposed CubeSat projects on energy, mission planning and security. Research led by Sudarshana Karkala.",
  },
  {
    path: DOCS_PATH, kind: "docs-hub", render: "static", label: "Documentation", image: "subsystems", updated: D,
    title: "CubeSat Digital Twin Documentation | CubeTwin",
    description: "Technical documentation for CubeTwin: CubeSat architecture, subsystems, mathematical models, simulation engine, verification evidence and references.",
  },
  {
    path: `${DOCS_PATH}/cubesat-architecture`, kind: "doc", render: "static", label: "CubeSat architecture", image: "exploded", images: ["subsystems"], updated: D,
    about: "CubeSat architecture",
    title: "3U CubeSat Architecture & Subsystems (CT-REF-3U) | CubeTwin",
    description: "The CT-REF-3U 3U CubeSat: structure, power, avionics, ADCS, communications, thermal and payload subsystems, with each component's interfaces and failure modes.",
  },
  {
    path: `${DOCS_PATH}/orbit-and-eclipse`, kind: "doc", render: "static", label: "Orbit and eclipse", image: "orbit", updated: D,
    about: "Orbital mechanics",
    title: "LEO Orbit, Beta Angle & Eclipse Model | CubeTwin",
    description: "Circular LEO orbits, Sun direction, beta angle and cylindrical Earth shadow: the equations CubeTwin uses for orbital period, eclipse duration and sunlight.",
  },
  {
    path: `${DOCS_PATH}/solar-array`, kind: "doc", render: "static", label: "Solar array", image: "faceNormals", updated: D,
    about: "Spacecraft solar array",
    title: "CubeSat Solar Array Power Model (Cosine Law) | CubeTwin",
    description: "Body-mounted CubeSat solar array power from first principles: incidence angle, the cosine law, cell and conversion efficiency, eclipse and orbit averages.",
  },
  {
    path: `${DOCS_PATH}/battery`, kind: "doc", render: "static", label: "Battery", image: "experiment", updated: D,
    about: "Spacecraft battery",
    title: "CubeSat Battery Model: State of Charge & Health | CubeTwin",
    description: "A CubeSat battery as an energy reservoir: capacity, state of charge, state of health, efficiencies, power limits, curtailed and unmet energy, located events.",
  },
  {
    path: `${DOCS_PATH}/electrical-power-system`, kind: "doc", render: "static", label: "Electrical power system", image: "platform", images: ["experiment"], updated: D,
    about: "Spacecraft electrical power system",
    title: "CubeSat Electrical Power System (EPS) Model | CubeTwin",
    description: "How CubeTwin models a CubeSat electrical power system: bus power balance, mission loads, operating modes, safe-mode hysteresis and the energy ledger.",
  },
  {
    path: `${DOCS_PATH}/attitude-control`, kind: "doc", render: "static", label: "Attitude control (ADCS)", image: "faceNormals", updated: D,
    about: "Attitude determination and control",
    title: "CubeSat ADCS & Attitude Modes Explained | CubeTwin",
    description: "Attitude determination and control on a 3U CubeSat: reaction wheels, magnetorquers, sun sensors and CubeTwin's sun-pointing, nadir, inertial and tumbling modes.",
  },
  {
    path: `${DOCS_PATH}/thermal-control`, kind: "doc", render: "static", label: "Thermal control", image: "thermal", updated: D,
    about: "Spacecraft thermal control",
    title: "CubeSat Thermal Control & One-Node Thermal Model | CubeTwin",
    description: "CubeSat thermal balance from first principles: absorbed sunlight, albedo, Earth infrared, radiation to space and internal heat in a one-node L1 model.",
  },
  {
    path: `${DOCS_PATH}/avionics-and-communications`, kind: "doc", render: "static", label: "Avionics and communications", image: "subsystems", updated: D,
    about: "Spacecraft avionics and communications",
    title: "CubeSat Onboard Computer & UHF Communications | CubeTwin",
    description: "The onboard computer, mode state machine and UHF radio of a 3U CubeSat in CubeTwin: what is modelled today, what is represented in 3D, and what is planned.",
  },
  {
    path: `${DOCS_PATH}/simulation-engine`, kind: "doc", render: "static", label: "Simulation engine", image: "platform", updated: D,
    about: "Physics-based simulation",
    title: "Physics-Based CubeSat Simulation Engine | CubeTwin",
    description: "How CubeTwin couples orbit, Sun, eclipse, attitude, solar, battery, EPS and thermal models: a deterministic hybrid runtime, located events and energy closure.",
  },
  {
    path: `${DOCS_PATH}/fault-scenarios`, kind: "doc", render: "static", label: "Fault scenarios", image: "experiment", updated: D,
    about: "Spacecraft fault scenarios",
    title: "CubeSat Fault Scenarios & Safe Mode | CubeTwin",
    description: "Fault scenarios in CubeTwin: a degraded battery, energy deficits, safe-mode entry and recovery, unmet load, and the catalogued component failure modes.",
  },
  {
    path: `${DOCS_PATH}/verification-and-validation`, kind: "doc", render: "static", label: "Verification and validation", image: "platform", updated: D,
    about: "Digital twin verification and validation",
    title: "Digital Twin Verification & Validation Evidence | CubeTwin",
    description: "How CubeTwin's models are verified: independent fixtures, convergence tests, TypeScript–Python agreement and energy closure, and what validation still needs.",
  },
  {
    path: `${DOCS_PATH}/references`, kind: "doc", render: "static", label: "References", image: "cover", updated: D,
    about: "Scientific references",
    title: "Scientific References for CubeSat Models | CubeTwin",
    description: "The standards and scientific sources behind CubeTwin's models, what each supports and its verification status: NASA standards, CDS, WGS 84, USNO and more.",
  },
  {
    path: "/about", kind: "about", render: "static", label: "About", image: "cover", images: ["portrait", "logo"], updated: "2026-12-14",
    title: "About CubeTwin and Researcher Sudarshana Karkala",
    description: "Sudarshana Karkala, Co-Founder and CTO of Gamyaa Aero Systems, researches Satellite Digital Engineering. Who builds CubeTwin, and how its models are verified.",
  },
  {
    path: "/contact", kind: "contact", render: "static", label: "Contact Us", image: "cover", images: ["portrait"], updated: D,
    title: "Contact Us: Satellite Digital Twin Consultation | CubeTwin",
    description: "Discuss Satellite Digital Twin consultation, CubeSat systems engineering, simulation and research collaboration with researcher Sudarshana Karkala.",
  },
  { path: "/privacy", title: "Privacy and cookies | CubeTwin", description: "CubeTwin privacy and cookies: how optional analytics measures research tool usage, what data it excludes and how to change your consent preference.", label: "Privacy", kind: "about", render: "static", image: "cover", updated: D },
];

/**
 * Every available Research Study has a page. Studies with a hand-written entry above keep it; the
 * others get an entry generated from the registry (title = the study's title, description = its
 * module and research question), so a study that passes the completion gate is published with
 * its own HTML file, head tags and sitemap entry and nothing else to edit.
 */
/** A search description from whole sentences: the longest variant that fits 110–160 characters. */
function studyDescription(l: (typeof AVAILABLE_LESSONS)[number]): string {
  const head = `${studyLabel(l)} (${moduleLabel(l.chapter, true)}, ${chapterOf(l).title}): ${l.question}`;
  const tails = [" Physics-based simulation with the verified CT-REF-3U engine.", " Physics-based simulation of the CT-REF-3U CubeSat.", " Physics-based CubeSat simulation.", ""];
  for (const t of tails) if ((head + t).length <= 160 && (head + t).length >= 110) return head + t;
  const short = `${studyLabel(l)}: ${l.question}`;
  for (const t of tails) if ((short + t).length <= 160 && (short + t).length >= 110) return short + t;
  return short.length <= 160 ? short : `${short.slice(0, 159).replace(/\s+\S*$/, "")}…`;
}

for (const l of AVAILABLE_LESSONS) {
  const path = lessonHref(l);
  if ((ROUTES as RouteMeta[]).some((r) => r.path === path)) continue;
  const short = l.title.length > 44 ? `${l.title.slice(0, 43).replace(/[\s,;:]+\S*$/, "")}…` : l.title;
  (ROUTES as RouteMeta[]).push({
    path, kind: "learning", render: "client", label: `${studyLabel(l)}: ${l.title}`, image: "cover", updated: D,
    title: `${short} | CubeTwin`,
    description: studyDescription(l),
  });
}

/**
 * Permanent (308) redirects from the URLs of the earlier, tutorial-oriented site: /tutorial became
 * /research and /lesson/<slug> became /research/<slug>. vercel.json "redirects" lists exactly these
 * (seo.test checks it); the host keeps the query string and the browser keeps the #stage fragment.
 * The browser entry applies the same table for servers without redirects (the dev server).
 */
export const LEGACY_REDIRECTS: readonly { source: string; destination: string }[] = [
  { source: "/tutorial", destination: RESEARCH_HREF },
  { source: "/lesson", destination: RESEARCH_HREF },
  { source: "/lesson/:slug", destination: `${RESEARCH_HREF}/:slug` },
];

/** Where a legacy pathname now lives (trailing slashes ignored), or null for a current path. */
export function legacyRedirect(pathname: string): string | null {
  const p = pathname.replace(/\/+$/, "") || "/";
  for (const r of LEGACY_REDIRECTS) {
    if (!r.source.includes(":")) { if (p === r.source) return r.destination; continue; }
    const prefix = r.source.slice(0, r.source.indexOf(":"));
    const rest = p.startsWith(prefix) ? p.slice(prefix.length) : "";
    if (rest && !rest.includes("/")) return r.destination.replace(/:[a-z]+$/, rest);
  }
  return null;
}

/** The unknown-path page (served as 404.html with status 404; never indexed). */
export const NOT_FOUND: RouteMeta = {
  path: "/404", kind: "about", render: "static", label: "Page not found", image: "cover", updated: D,
  title: "Page not found | CubeTwin",
  description: "This page does not exist. Continue to the CubeTwin platform, the Keynote or the documentation.",
};

const normalise = (pathname: string) => pathname.replace(/\/+$/, "") || "/";

/** The metadata for a pathname (trailing slashes ignored). Every available lesson has its own entry. */
export function routeMeta(pathname: string): RouteMeta | undefined {
  const p = normalise(pathname);
  return ROUTES.find((r) => r.path === p);
}

export const DOC_ROUTES = ROUTES.filter((r) => r.kind === "doc");

/** Breadcrumb trail for a page: Home › [Documentation ›] page. The home page has none. */
export function breadcrumbs(meta: RouteMeta): { name: string; path: string }[] {
  if (meta.path === "/") return [];
  const trail = [{ name: "Home", path: "/" }];
  if (meta.kind === "doc") trail.push({ name: "Documentation", path: DOCS_PATH });
  trail.push({ name: meta.label, path: meta.path });
  return trail;
}
