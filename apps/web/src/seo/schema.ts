// JSON-LD (schema.org) for every page, as one @graph with stable @id identifiers:
//   <origin>/#website  <origin>/#organization  <origin>/#researcher  <origin>/#software
//   <page>#webpage  <page>#breadcrumb  <page>#article  <page>#resource  <page>#faq  <origin>/#image-<key>
// Every value matches visible content. Deliberately absent: ratings, reviews, offers/prices,
// certifications, repository links (decision D17), Dataset (the lab package is unreleased),
// VideoObject (no CubeTwin video exists) and ScholarlyArticle (no publication exists).
import { IMAGES, type ImageKey } from "./images.ts";
import { breadcrumbs, ROUTES, type RouteMeta } from "./routes.ts";
import { CONTENT_REVIEWED, ORGANIZATION, PERSON, PRIMARY_KEYWORDS, RESEARCH_LINKS, SITE } from "./site.ts";
import { AVAILABLE_LESSONS, CHAPTERS, LESSONS, lessonBySlug, RESEARCH_HREF } from "../../../../packages/experience/src/learn/curriculum.ts";

export interface FaqItem { q: string; a: string }

/** Features that exist today (README "Pages of the standalone app"); shown on /about and the landing page. */
export const FEATURES: readonly string[] = [
  "3D model of the CT-REF-3U reference 3U CubeSat: assembled, exploded, x-ray and guided-assembly views",
  "Power-flow, face-normal (cos θ) and one-node thermal overlays driven by the engine",
  "Orbit view with sunlight and eclipse computed by a cylindrical-shadow model",
  "Reference scenarios and five attitude modes: sun-face, sun-edge, nadir, inertial, tumbling",
  "Eclipse-survival experiment from one orbit to 14 days with CSV and JSON export",
  "Ten-chapter interactive Keynote with values computed live by the engine",
  `Research Framework: ${CHAPTERS.length} Research Modules and ${LESSONS.length} Research Studies, ${AVAILABLE_LESSONS.length} available, each simulation-based with its verification status`,
  "Research Study: why spacecraft orientation determines energy autonomy",
  "Numerically verified L1 models with credibility cards (verification G2; not physically validated)",
];

type Node = Record<string, unknown>;

export function structuredData(meta: RouteMeta, origin: string | undefined, extras: { faq?: readonly FaqItem[] } = {}): Node {
  const o = origin ?? "";
  const abs = (p: string) => (origin ? new URL(p, `${origin}/`).toString() : p);
  const url = abs(meta.path);
  const ref = (id: string) => ({ "@id": id });
  const ids = {
    website: `${o}/#website`, org: `${o}/#organization`, person: `${o}/#researcher`, software: `${o}/#software`,
    webpage: `${url}#webpage`, breadcrumb: `${url}#breadcrumb`, image: (k: ImageKey) => `${o}/#image-${k}`,
  };

  const image = (k: ImageKey): Node => {
    const im = IMAGES[k];
    return {
      "@type": "ImageObject", "@id": ids.image(k), url: abs(im.path), contentUrl: abs(im.path), width: im.width, height: im.height,
      encodingFormat: im.type, caption: im.caption, description: im.alt,
      ...(k === "portrait" ? {} : { creator: ref(ids.person), creditText: "CubeTwin" + (/Earth imagery/.test(im.caption) ? " (Earth imagery: NASA)" : "") }),
    };
  };
  const usedImages = new Set<ImageKey>(["cover", "logo", "platform", "exploded", "subsystems", "portrait", meta.image, ...(meta.images ?? [])]);

  const website: Node = {
    "@type": "WebSite", "@id": ids.website, url: abs("/"), name: SITE.name, alternateName: [...SITE.alternateNames],
    description: ROUTES[0]!.description, inLanguage: SITE.language, publisher: ref(ids.org), creator: ref(ids.person),
  };
  const organization: Node = {
    "@type": "Organization", "@id": ids.org, name: ORGANIZATION.name, url: ORGANIZATION.url,
  };
  const person: Node = {
    "@type": "Person", "@id": ids.person, name: PERSON.name, url: PERSON.profileUrl, sameAs: [PERSON.profileUrl],
    image: ref(ids.image("portrait")), affiliation: ref(ids.org),
    knowsAbout: ["Satellite and space systems", "Digital twins", "Cybersecurity"],
    description: `${PERSON.identity} | ${PERSON.designation.join(" | ")}. Researcher behind CubeTwin.`,
  };
  const software: Node = {
    "@type": "WebApplication", "@id": ids.software, name: SITE.name, alternateName: "CubeSat Digital Twin", url: abs("/"),
    applicationCategory: "EducationalApplication", applicationSubCategory: "Spacecraft engineering research and physics-based simulation",
    operatingSystem: "Any (web browser)", keywords: PRIMARY_KEYWORDS.join(", "),
    browserRequirements: "Requires JavaScript. 3D views require WebGL; the Keynote, Research Studies and experiment fall back to schematics without WebGL.",
    description: ROUTES[0]!.description, inLanguage: SITE.language, isAccessibleForFree: true,
    image: [ref(ids.image("cover")), ref(ids.image("logo"))], screenshot: [ref(ids.image("platform")), ref(ids.image("exploded")), ref(ids.image("subsystems"))],
    featureList: [...FEATURES], author: ref(ids.person), creator: ref(ids.person), publisher: ref(ids.org),
  };

  const trail = breadcrumbs(meta);
  const pageType = meta.kind === "about" ? "AboutPage" : meta.kind === "contact" ? "ContactPage" : meta.kind === "docs-hub" || meta.kind === "research" ? "CollectionPage" : "WebPage";
  const webpage: Node = {
    "@type": pageType, "@id": ids.webpage, url, name: meta.title, description: meta.description, inLanguage: SITE.language,
    isPartOf: ref(ids.website), about: ref(ids.software), primaryImageOfPage: ref(ids.image(meta.image)), image: ref(ids.image(meta.image)),
    dateModified: meta.updated, ...(trail.length ? { breadcrumb: ref(ids.breadcrumb) } : {}),
    ...(meta.kind === "home" ? { mainEntity: ref(ids.software) } : {}),
    ...(meta.kind === "about" ? { mainEntity: ref(ids.software), author: ref(ids.person) } : {}),
  };

  const graph: Node[] = [website, organization, person, software, webpage];
  if (trail.length) {
    graph.push({
      "@type": "BreadcrumbList", "@id": ids.breadcrumb,
      itemListElement: trail.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: abs(c.path) })),
    });
  }
  if (meta.kind === "doc") {
    graph.push({
      "@type": "TechArticle", "@id": `${url}#article`, headline: meta.title.replace(/ \| CubeTwin$/, ""), description: meta.description,
      image: [ref(ids.image(meta.image))], author: ref(ids.person), publisher: ref(ids.org), datePublished: CONTENT_REVIEWED, dateModified: meta.updated,
      mainEntityOfPage: ref(ids.webpage), isPartOf: ref(ids.website), about: { "@type": "Thing", name: meta.about ?? meta.label },
      inLanguage: SITE.language, isAccessibleForFree: true, articleSection: "Documentation",
    });
  }
  if (meta.kind === "docs-hub") {
    const docs = ROUTES.filter((r) => r.kind === "doc");
    webpage.mainEntity = {
      "@type": "ItemList", itemListElement: docs.map((d, i) => ({ "@type": "ListItem", position: i + 1, name: d.label, url: abs(d.path) })),
    };
  }
  if (meta.kind === "research") {
    // The Research Framework lists the published studies (planned ones are named on the page but not linked).
    webpage.keywords = PRIMARY_KEYWORDS.join(", ");
    webpage.mainEntity = {
      "@type": "ItemList", name: "Available Research Studies", numberOfItems: AVAILABLE_LESSONS.length,
      itemListElement: AVAILABLE_LESSONS.map((l, i) => ({ "@type": "ListItem", position: i + 1, name: l.title, url: abs(`${RESEARCH_HREF}/${l.slug}`) })),
    };
  }
  const study = meta.path.startsWith(`${RESEARCH_HREF}/`) ? lessonBySlug(meta.path.slice(RESEARCH_HREF.length + 1)) : null;
  if (study) {
    // A Research Study: a simulation-based technical article (not a ScholarlyArticle: nothing is peer-reviewed or published).
    const module = CHAPTERS.find((c) => c.n === study.chapter)!;
    graph.push({
      "@type": "TechArticle", "@id": `${url}#article`, headline: meta.title.replace(/ \| CubeTwin$/, ""), description: meta.description,
      image: [ref(ids.image(meta.image))], author: ref(ids.person), publisher: ref(ids.org), datePublished: CONTENT_REVIEWED, dateModified: meta.updated,
      mainEntityOfPage: ref(ids.webpage), isPartOf: { "@type": "CollectionPage", name: "CubeTwin Research Framework", url: abs(RESEARCH_HREF) }, about: { "@type": "Thing", name: module.title },
      articleSection: `Research Module ${String(module.n).padStart(2, "0")}: ${module.title}`, genre: "Simulation-based research study",
      abstract: study.question, keywords: PRIMARY_KEYWORDS.join(", "), inLanguage: SITE.language, isAccessibleForFree: true,
    });
  } else if (meta.kind === "learning") {
    const type = meta.path === "/keynote" || meta.path === "/presentation" || meta.path === "/concept-design" ? "Presentation" : "Interactive simulation";
    graph.push({
      "@type": "LearningResource", "@id": `${url}#resource`, name: meta.title.replace(/ \| CubeTwin$/, ""), description: meta.description, url,
      learningResourceType: type, inLanguage: SITE.language, isAccessibleForFree: true, image: ref(ids.image(meta.image)),
      author: ref(ids.person), publisher: ref(ids.org), mainEntityOfPage: ref(ids.webpage), isPartOf: ref(ids.website),
    });
  }
  if (extras.faq?.length) {
    graph.push({
      "@type": "FAQPage", "@id": `${url}#faq`, isPartOf: ref(ids.webpage),
      mainEntity: extras.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    });
  }
  for (const k of usedImages) graph.push(image(k));
  return { "@context": "https://schema.org", "@graph": graph };
}

/** The researcher's links, for pages and llms.txt. */
export const RESEARCHER_LINKS = RESEARCH_LINKS;
