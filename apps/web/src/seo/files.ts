// robots.txt, sitemap.xml (with image entries) and llms.txt, generated from the route table
// at build time so they always list exactly the pages that exist.
import { IMAGES, type ImageKey } from "./images.ts";
import { projectPicture, PROJECTS, QUANTUM_PATH, QUESTIONS } from "../quantum/content.ts";
import { DOCS_PATH, ROUTES } from "./routes.ts";
import { RESEARCH_HREF } from "../../../../packages/experience/src/learn/curriculum.ts";
import { COMPANY, DIGITAL_ENGINEERING, PERSON, RESEARCH_LINKS, SITE } from "./site.ts";

/** Search engines: indexing for classic results and Google AI Overviews / AI Mode (Googlebot), Bing and Copilot (Bingbot). */
export const SEARCH_CRAWLERS = ["Googlebot", "Bingbot", "Applebot", "DuckDuckBot"] as const;
/** AI answer engines fetching pages to cite them in answers (not used for model training by their operators). */
export const AI_SEARCH_CRAWLERS = ["OAI-SearchBot", "ChatGPT-User", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User"] as const;
/** Tokens that control use of content for training AI models (Google-Extended also covers Gemini grounding). */
export const AI_TRAINING_CRAWLERS = ["GPTBot", "ClaudeBot", "Google-Extended", "Applebot-Extended", "CCBot"] as const;

export type TrainingPolicy = "allow" | "disallow";

export function robotsTxt(siteUrl: string | undefined, training: TrainingPolicy = "allow"): string {
  const group = (agents: readonly string[], rule: string) => `${agents.map((a) => `User-agent: ${a}`).join("\n")}\n${rule}\n`;
  return [
    "# CubeTwin robots.txt. Every public page may be crawled; the groups are separate so the policy for",
    "# one class of crawler can change without touching the others (docs/seo/AI_SEARCH_OPTIMISATION.md).",
    "",
    "# Search engines",
    group(SEARCH_CRAWLERS, "Allow: /"),
    "# AI search and answer engines (retrieval for cited answers)",
    group(AI_SEARCH_CRAWLERS, "Allow: /"),
    `# AI model training (policy: ${training}; build with SEO_AI_TRAINING=${training === "allow" ? "disallow" : "allow"} to change)`,
    group(AI_TRAINING_CRAWLERS, training === "allow" ? "Allow: /" : "Disallow: /"),
    "# Everyone else",
    group(["*"], "Allow: /"),
    ...(siteUrl ? [`Sitemap: ${siteUrl}/sitemap.xml`, ""] : []),
  ].join("\n");
}

const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export function sitemapXml(siteUrl: string): string {
  const abs = (p: string) => new URL(p, `${siteUrl}/`).toString();
  const urls = ROUTES.map((r) => {
    const keys = [...new Set<ImageKey>([r.image, ...(r.images ?? [])])];
    // The Quantum Lab also lists the picture of each project.
    const files = [...keys.map((k) => IMAGES[k].path as string), ...(r.path === QUANTUM_PATH ? PROJECTS.map((p) => projectPicture(p.id)) : [])];
    const imgs = files.map((f) => `\n    <image:image><image:loc>${xmlEsc(abs(f))}</image:loc></image:image>`).join("");
    return `  <url>\n    <loc>${xmlEsc(abs(r.path))}</loc>\n    <lastmod>${r.updated}</lastmod>${imgs}\n  </url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls.join("\n")}\n</urlset>\n`;
}

/**
 * llms.txt (llmstxt.org proposal): a plain-language map of the site for AI assistants.
 * Optional and not a ranking signal; it only lists pages that exist and links the owner supplied.
 */
export function llmsTxt(siteUrl: string | undefined, facts: { summary: string; keyFacts: readonly string[] }): string {
  const abs = (p: string) => (siteUrl ? new URL(p, `${siteUrl}/`).toString() : p);
  const line = (path: string) => { const r = ROUTES.find((x) => x.path === path)!; return `- [${r.label}](${abs(r.path)}): ${r.description}`; };
  const docs = ROUTES.filter((r) => r.kind === "doc").map((r) => line(r.path));
  return [
    `# ${SITE.name} — CubeSat Digital Twin`,
    "",
    `> ${facts.summary}`,
    "",
    ...facts.keyFacts.map((f) => `- ${f}`),
    "",
    "## Research",
    line(RESEARCH_HREF),
    ...ROUTES.filter((r) => r.path.startsWith(`${RESEARCH_HREF}/`)).map((r) => line(r.path)),
    "",
    "## Quantum Lab (proposed research)",
    line(QUANTUM_PATH),
    ...PROJECTS.map((p) => `- [${p.id}: ${p.title}](${abs(`${QUANTUM_PATH}#${p.id.toLowerCase()}`)}): ${p.problem}`),
    "",
    `## ${DIGITAL_ENGINEERING.term} and the researcher`,
    `- ${DIGITAL_ENGINEERING.term}: ${DIGITAL_ENGINEERING.definition}`,
    `- ${PERSON.name}: ${PERSON.jobTitle} of ${COMPANY.name} (${COMPANY.city}, India). Researcher behind CubeTwin, the CubeTwin Quantum Lab and the ${DIGITAL_ENGINEERING.term} presentation and film.`,
    ...QUESTIONS.map((x) => `- ${x.q} ${x.a}`),
    "",
    "## Interactive tools",
    line("/platform"), line("/hardware"), line("/keynote"), line("/presentation"), line("/concept-design"), line("/experiment/eclipse-survival"),
    "",
    "## Technical documentation",
    line(DOCS_PATH),
    ...docs,
    "",
    "## About",
    line("/about"),
    line("/contact"),
    `- [Researcher profile: ${PERSON.name}](${RESEARCH_LINKS.profile}): ${PERSON.identity} | ${PERSON.designation.join(" | ")}`,
    `- [Space research projects](${RESEARCH_LINKS.spaceProjects}): related research initiatives in satellite engineering, spacecraft systems and Digital Twins`,
    `- [Research and technology partners](${RESEARCH_LINKS.partners}): the EV.ENGINEER™ engineering ecosystem page`,
    "",
    "## Optional",
    `- [Sitemap](${abs("/sitemap.xml")})`,
    "",
  ].join("\n");
}
