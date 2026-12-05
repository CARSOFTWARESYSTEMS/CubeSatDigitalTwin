// Search and social metadata for every route of the standalone app: one table used by the
// browser (document titles, main.tsx) and by the build (per-route HTML, sitemap, JSON-LD; vite.config.ts).
// Keep descriptions factual: simulated data, internal maturity M2, no flight or validation claims.
import { BRAND, RESEARCHER } from "./landing/content.ts";

export const SITE_NAME = BRAND;
export const SHORT_NAME = "CubeTwin";
export const THEME_COLOR = "#03060b";

export const OG_IMAGE = {
  path: "/og/cubetwin-og.jpg",
  width: 1200,
  height: 630,
  type: "image/jpeg",
  alt: "CubeSat Digital Twin: the CT-REF-3U reference CubeSat rendered by the CubeTwin engine above Earth, with the line From First Principles to Digital Twins.",
} as const;

export interface RouteMeta {
  /** Path as served; "/" is the landing page. */
  path: string;
  title: string;
  description: string;
  /** Sitemap priority, 0–1. */
  priority: number;
}

export const ROUTES: readonly RouteMeta[] = [
  {
    path: "/",
    title: "CubeSat Digital Twin — From First Principles to Digital Twins",
    description: "CubeSat Digital Twin (CubeTwin) is an interactive spacecraft engineering and research platform to explore, model and simulate CubeSat systems with physics-based, mathematical and data-driven approaches. Educational and research software; simulated data.",
    priority: 1,
  },
  {
    path: "/platform",
    title: "CubeTwin Platform — CT-REF-3U Digital Twin Research Platform",
    description: "Explore the CT-REF-3U reference CubeSat in 3D: assembly, exploded and x-ray views, power flow, face normals, a one-node thermal view and the orbit, all driven by the CubeTwin engine. Simulated data; not flight software.",
    priority: 0.9,
  },
  {
    path: "/keynote",
    title: "CubeTwin Keynote — Can we understand a spacecraft without touching it?",
    description: "A 10-slide interactive keynote on orbit, sunlight, eclipse and the energy balance of a CubeSat, with every number computed live by the CubeTwin engine.",
    priority: 0.8,
  },
  {
    path: "/lesson/orientation-energy-autonomy",
    title: "CubeTwin Lesson — Why does spacecraft orientation determine energy autonomy?",
    description: "Incidence angle, face geometry and orbit averages: why a CubeSat's attitude decides its energy budget, from the first question to equations, code, an experiment and numerical verification.",
    priority: 0.8,
  },
  {
    path: "/experiment/eclipse-survival",
    title: "CubeTwin Experiment — Will the spacecraft survive its next eclipse?",
    description: "Will the spacecraft survive its next eclipse, and the next fifty? Compare attitudes and operating plans from one orbit to 14 days, with battery state of charge, safe mode and an energy ledger from the CubeTwin engine.",
    priority: 0.7,
  },
  {
    path: "/tutorial",
    title: "CubeTwin Tutorial — Spacecraft engineering curriculum",
    description: "The CubeTwin curriculum: 12 chapters and 36 lessons from Digital Twin science and orbital mechanics to power, thermal, attitude and verification, with each lesson's availability stated.",
    priority: 0.6,
  },
];

/** The metadata for a pathname (trailing slashes ignored); lesson paths share the lesson entry. */
export function routeMeta(pathname: string): RouteMeta | undefined {
  const p = pathname.replace(/\/+$/, "") || "/";
  return ROUTES.find((r) => r.path === p) ?? (p.startsWith("/lesson/") ? ROUTES.find((r) => r.path.startsWith("/lesson/")) : undefined);
}

/** JSON-LD for the landing page: the site and the software, with the researcher as author. */
export function structuredData(siteUrl: string | undefined) {
  const abs = (p: string) => (siteUrl ? new URL(p, siteUrl).toString() : p);
  const author = { "@type": "Person", name: RESEARCHER.name, url: RESEARCHER.profileUrl };
  return [
    { "@context": "https://schema.org", "@type": "WebSite", name: SITE_NAME, alternateName: SHORT_NAME, url: abs("/"), inLanguage: "en" },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: SITE_NAME,
      alternateName: SHORT_NAME,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web browser",
      url: abs("/"),
      image: abs(OG_IMAGE.path),
      description: ROUTES[0]!.description,
      isAccessibleForFree: true,
      author,
    },
  ];
}
