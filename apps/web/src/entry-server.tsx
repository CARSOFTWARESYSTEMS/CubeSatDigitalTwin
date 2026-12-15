// Build-time renderer (Vite SSR build → dist-ssr, driven by prerender.mjs). It turns the
// information pages into HTML so their content is readable without JavaScript:
//   hydrate: landing page, the Research page and the Quantum Lab (React hydrates them in the browser)
//   static:  documentation, about, contact, privacy, 404 (no app; one inline <head> line picks the host's logo)
//   client:  3D platform, Keynote, research studies, experiment (browser-rendered; a <noscript> summary)
import { renderToString } from "react-dom/server";
import { DocsPage } from "./docs/DocsPage";
import { engineFigures, num } from "./docs/engine";
import { FAQ } from "./docs/faq";
import { APP_SUMMARIES } from "./docs/pages/AppSummaries";
import LandingPage from "./landing/LandingPage";
import { Root } from "./root";
import { WhatsAppFab } from "./contact/WhatsApp";
import TutorialPage from "./TutorialPage";
import QuantumLabPage from "./QuantumLabPage";
import { QUANTUM_PATH, QUESTIONS } from "./quantum/content";
import type { FaqItem } from "./seo/schema";
import { COMPANY, PERSON } from "./seo/site";
import { AVAILABLE_LESSONS, CHAPTERS, LESSONS, lessonBySlug, RESEARCH_HREF } from "../../../packages/experience/src/learn/curriculum";
import { LessonNoscript } from "./docs/pages/AppSummaries";
import { AllBrandsContext } from "../../../packages/experience/src/design/brand";

export { headTags, SEO_END, SEO_START } from "./seo/head";
export { llmsTxt, robotsTxt, sitemapXml } from "./seo/files";
export { headContextFromEnv, indexNowKeyFromEnv, siteUrlFromEnv, trainingPolicyFromEnv } from "./seo/env";
export { NOT_FOUND, ROUTES } from "./seo/routes";
export { IMAGES } from "./seo/images";
export { hostBrandScript } from "../../../packages/experience/src/design/brand";
/** The questions a page shows, published as FAQPage data from the same text. */
export const faqFor = (path: string): readonly FaqItem[] | undefined => (path === "/about" ? FAQ : path === QUANTUM_PATH ? QUESTIONS : undefined);

/** HTML for the #root element of a hydrate or static page. */
export function renderPage(path: string): string {
  if (path === "/") return renderToString(<Root><LandingPage /></Root>);
  if (path === RESEARCH_HREF) return renderToString(<Root><TutorialPage /></Root>);
  if (path === QUANTUM_PATH) return renderToString(<Root><QuantumLabPage /></Root>);
  // Static pages are not wrapped in Root (no React on the client); the floating button is added here.
  // Their menu bar carries every host's logo; hostBrandScript in <head> picks one (design/brand.ts).
  return renderToString(<AllBrandsContext.Provider value={true}><DocsPage path={path} /><WhatsAppFab /></AllBrandsContext.Provider>);
}

/** HTML for the <noscript> summary of a client-rendered page, or null. */
export function renderNoscript(path: string): string | null {
  const Summary = APP_SUMMARIES[path];
  if (Summary) return renderToString(<Summary />);
  // Every other available Research Study: its module and research question, readable without JavaScript.
  const l = path.startsWith(`${RESEARCH_HREF}/`) ? lessonBySlug(path.slice(RESEARCH_HREF.length + 1)) : null;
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
      `Research Framework: ${CHAPTERS.length} Research Modules and ${LESSONS.length} Research Studies; ${AVAILABLE_LESSONS.length} are available (simulation-based), ${LESSONS.length - AVAILABLE_LESSONS.length} are planned and not yet published.`,
      "Beyond the registered L1 engine models, available Research Studies add study-level models (for example battery equivalent circuits, multi-node thermal networks and rigid-body attitude dynamics), each covered by automated tests. Not modelled yet: link budgets and fault injection.",
      "Evidence status: simulation-based and numerically verified; no model is experimentally validated and no physical spacecraft is connected.",
      `Researcher: ${PERSON.name}, ${PERSON.jobTitle} of ${COMPANY.name} (${PERSON.identity} | ${PERSON.designation.join(" | ")}).`,
    ],
  };
}
