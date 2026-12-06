// Build-time renderer (Vite SSR build → dist-ssr, driven by prerender.mjs). It turns the
// information pages into HTML so their content is readable without JavaScript:
//   hydrate: landing page and tutorial (React hydrates them in the browser)
//   static:  documentation, about, 404 (no JavaScript at all)
//   client:  3D platform, Keynote, lesson, experiment (browser-rendered; a <noscript> summary)
import { renderToString } from "react-dom/server";
import { DocsPage } from "./docs/DocsPage";
import { engineFigures, num } from "./docs/engine";
import { FAQ } from "./docs/faq";
import { APP_SUMMARIES } from "./docs/pages/AppSummaries";
import LandingPage from "./landing/LandingPage";
import { Root } from "./root";
import TutorialPage from "./TutorialPage";
import { lessonBySlug } from "../../../packages/experience/src/learn/curriculum";
import { LessonNoscript } from "./docs/pages/AppSummaries";

export { headTags, SEO_END, SEO_START } from "./seo/head";
export { llmsTxt, robotsTxt, sitemapXml } from "./seo/files";
export { headContextFromEnv, indexNowKeyFromEnv, siteUrlFromEnv, trainingPolicyFromEnv } from "./seo/env";
export { NOT_FOUND, ROUTES } from "./seo/routes";
export { IMAGES } from "./seo/images";
export { FAQ };

/** HTML for the #root element of a hydrate or static page. */
export function renderPage(path: string): string {
  if (path === "/") return renderToString(<Root><LandingPage /></Root>);
  if (path === "/tutorial") return renderToString(<Root><TutorialPage /></Root>);
  return renderToString(<DocsPage path={path} />);
}

/** HTML for the <noscript> summary of a client-rendered page, or null. */
export function renderNoscript(path: string): string | null {
  const Summary = APP_SUMMARIES[path];
  if (Summary) return renderToString(<Summary />);
  // Every other available lesson: its place in the curriculum and its question, readable without JavaScript.
  const l = path.startsWith("/lesson/") ? lessonBySlug(path.slice(8)) : null;
  return l ? renderToString(<LessonNoscript slug={l.slug} />) : null;
}

/** Summary and key facts for llms.txt, with the figures computed by the engine. */
export function llmsFacts() {
  const f = engineFigures();
  return {
    summary: "CubeTwin (CubeSat Digital Twin) is an interactive spacecraft engineering and research platform to explore, model and simulate a 3U CubeSat with physics-based, mathematical and data-driven approaches. Educational and research software: all data are simulated, it is not flight software, and its models are numerically verified but not physically validated (internal maturity M2, integrated simulation).",
    keyFacts: [
      `Reference spacecraft: CT-REF-3U, a fictional 3U CubeSat (100 × 100 × 340.5 mm) with ${f.componentCount} components in ${f.subsystemCount} subsystems.`,
      `Reference orbit: circular, ${num(f.altitudeKm, 0)} km, ${f.inclinationDeg}° inclination; period ${num(f.periodMin, 2)} min; eclipse ${num(f.eclipseMinBeta0, 2)} min per orbit at β = 0°.`,
      `Engine: ${f.modelCount} L1 models (orbit, Sun, eclipse, attitude, solar array, battery, EPS, one-node thermal, hybrid runtime), each with a written specification, implemented in TypeScript and Python, verified with independent fixtures.`,
      "Not modelled yet: link budget, attitude dynamics, battery voltage, multi-node thermal, fault injection (planned releases R2–R5).",
      "Researcher: Sudarshana Karkala (EV.ENGINEER™ | Satellite & Space Systems | Digital Twins | Cybersecurity).",
    ],
  };
}
