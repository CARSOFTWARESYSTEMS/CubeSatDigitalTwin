// JSON-LD (schema.org) for every page, as one @graph with stable @id identifiers:
//   <origin>/#website  <origin>/#organization  <origin>/#company  <origin>/#researcher  <origin>/#software
//   <origin>/#satellite-digital-engineering (the subject, where the page is about it)  <origin>/quantum#lab
//   <page>#webpage  <page>#breadcrumb  <page>#article  <page>#resource  <page>#faq  <origin>/#image-<key>
// Every value matches visible content. Deliberately absent: ratings, reviews, offers/prices,
// certifications, repository links (decision D17), Dataset (the lab package is unreleased),
// VideoObject (no CubeTwin video exists) and ScholarlyArticle (no publication exists).
import { IMAGES, type ImageKey } from "./images.ts";
import { breadcrumbs, ROUTES, type RouteMeta } from "./routes.ts";
import { COMPANY, CONTENT_REVIEWED, DIGITAL_ENGINEERING, ORGANIZATION, PERSON, PRIMARY_KEYWORDS, RESEARCH_LINKS, SITE } from "./site.ts";
import { projectPicture, PROJECTS, QUANTUM_KEYWORDS } from "../quantum/content.ts";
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

/** The pages whose subject is Satellite Digital Engineering; each one shows the definition. */
export const SUBJECT_PAGES: ReadonlySet<string> = new Set(["/about", "/quantum", "/presentation", "/concept-design"]);

export function structuredData(meta: RouteMeta, origin: string | undefined, extras: { faq?: readonly FaqItem[] } = {}): Node {
  const o = origin ?? "";
  const abs = (p: string) => (origin ? new URL(p, `${origin}/`).toString() : p);
  const url = abs(meta.path);
  const ref = (id: string) => ({ "@id": id });
  const ids = {
    website: `${o}/#website`, org: `${o}/#organization`, company: `${o}/#company`, person: `${o}/#researcher`, subject: `${o}/#satellite-digital-engineering`, software: `${o}/#software`,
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
    image: ref(ids.image("portrait")), jobTitle: PERSON.jobTitle, worksFor: ref(ids.company), affiliation: ref(ids.org),
    knowsAbout: [...PERSON.knowsAbout],
    description: `${PERSON.identity} | ${PERSON.designation.join(" | ")}. ${PERSON.jobTitle} of ${COMPANY.name} and researcher behind CubeTwin and the CubeTwin Quantum Lab.`,
  };
  const company: Node = {
    "@type": "Organization", "@id": ids.company, name: COMPANY.name, alternateName: [...COMPANY.alternateNames], url: COMPANY.url,
    address: { "@type": "PostalAddress", addressLocality: COMPANY.city, addressCountry: COMPANY.country },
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

  const graph: Node[] = [website, organization, company, person, software, webpage];
  // Pages that explain Satellite Digital Engineering itself say so: the term, its definition (visible on the page) and who wrote it.
  if (SUBJECT_PAGES.has(meta.path)) {
    graph.push({ "@type": "DefinedTerm", "@id": ids.subject, name: DIGITAL_ENGINEERING.term, description: DIGITAL_ENGINEERING.definition, url: abs("/about#satellite-digital-engineering") });
    webpage.about = [ref(ids.software), ref(ids.subject)];
    webpage.author = ref(ids.person);
  }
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
  if (meta.kind === "initiative") {
    // The Quantum Lab: a proposal. The projects are listed as what they are, proposed research with no result.
    webpage.keywords = QUANTUM_KEYWORDS.join(", ");
    webpage.author = ref(ids.person);
    webpage.mainEntity = ref(`${url}#lab`);
    graph.push({
      "@type": "ResearchProject", "@id": `${url}#lab`, name: "CubeTwin Quantum Lab", url, description: meta.description, image: ref(ids.image(meta.image)),
      parentOrganization: ref(ids.company), member: { "@type": "OrganizationRole", roleName: "Research lead", member: ref(ids.person) },
      knowsAbout: [...QUANTUM_KEYWORDS, DIGITAL_ENGINEERING.term],
    }, {
      "@type": "ItemList", "@id": `${url}#projects`, name: "Proposed research projects", numberOfItems: PROJECTS.length,
      itemListElement: PROJECTS.map((p, i) => ({
        "@type": "ListItem", position: i + 1,
        item: { "@type": "CreativeWork", name: `${p.id}: ${p.title}`, description: `${p.problem} Proposed approach: ${p.approach}`, url: `${url}#${p.id.toLowerCase()}`, image: abs(projectPicture(p.id)), creativeWorkStatus: "Proposed", author: ref(ids.person) },
      })),
    });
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
