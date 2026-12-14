// Search metadata, structured data and prerendered content: checked without a browser.
// The served build is checked by scripts/seo-check.mjs.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { engineFigures } from "../docs/engine";
import { CONTACT_COMPANY } from "../contact/contact";
import { FAQ } from "../docs/faq";
import { faqFor, llmsFacts, renderNoscript, renderPage } from "../entry-server";
import { projectPicture, PROJECTS, QUESTIONS } from "../quantum/content";
import { SPEAKER } from "../../../../packages/experience/src/presentation/slides";
import { headContextFromEnv, siteUrlFromEnv } from "./env";
import { AI_SEARCH_CRAWLERS, AI_TRAINING_CRAWLERS, llmsTxt, robotsTxt, SEARCH_CRAWLERS, sitemapXml } from "./files";
import { headTags } from "./head";
import { IMAGES } from "./images";
import { LEGACY_REDIRECTS, NOT_FOUND, ROUTES } from "./routes";
import { structuredData, SUBJECT_PAGES } from "./schema";
import { COMPANY, DIGITAL_ENGINEERING, PERSON, RESEARCH_LINKS } from "./site";

const ORIGIN = "https://cubetwin.ev.engineer";
const root = fileURLToPath(new URL("../../../../", import.meta.url));
const vercel = JSON.parse(readFileSync(`${root}vercel.json`, "utf8")) as { rewrites: { source: string; destination: string }[] };
const PATHS = new Set(ROUTES.map((r) => r.path));

/** Width and height from a PNG or WebP header. */
function imageSize(file: string): [number, number] {
  const b = readFileSync(file);
  if (b.toString("ascii", 1, 4) === "PNG") return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    const chunk = b.toString("ascii", 12, 16);
    if (chunk === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (chunk === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (chunk === "VP8L") { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
  }
  if (b.readUInt16BE(0) === 0xffd8) {
    // JPEG: the first start-of-frame segment holds height and width.
    for (let i = 2; i < b.length; i += 2 + b.readUInt16BE(i + 2)) if (b[i] === 0xff && b[i + 1]! >= 0xc0 && b[i + 1]! <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
  }
  throw new Error(`Unrecognised image ${file}`);
}

describe("route metadata", () => {
  it("has unique paths, titles and descriptions", () => {
    for (const key of ["path", "title", "description"] as const) expect(new Set(ROUTES.map((r) => r[key])).size).toBe(ROUTES.length);
  });
  it("keeps titles and descriptions within search-result lengths", () => {
    for (const r of ROUTES) {
      // The Quantum Lab carries the owner's exact title (brief of 14 Dec 2026), which is longer.
      if (r.path === "/quantum") expect(r.title).toBe("CubeTwin Quantum Lab | Quantum Computing for Satellite Engineering | Gamyaa");
      else expect(r.title.length, r.title).toBeLessThanOrEqual(62);
      expect(r.description.length, r.path).toBeGreaterThanOrEqual(110);
      expect(r.description.length, r.path).toBeLessThanOrEqual(165);
    }
  });
  it("uses the research-positioned homepage title and description (brief of 7 Dec 2026)", () => {
    expect(ROUTES[0]!.title).toBe("CubeTwin | CubeSat Digital Twin Research & Engineering");
    expect(ROUTES[0]!.description).toBe("CubeSat Digital Twin research: physics-based spacecraft simulation, satellite systems engineering and computational models of a reference 3U CubeSat, in 3D.");
  });
  it("redirects every legacy tutorial and lesson address permanently to its research equivalent", () => {
    const redirects = (vercel as unknown as { redirects: { source: string; destination: string; permanent: boolean }[] }).redirects;
    expect(redirects.map(({ source, destination }) => ({ source, destination }))).toEqual(LEGACY_REDIRECTS.map(({ source, destination }) => ({ source, destination })));
    for (const r of redirects) expect(r.permanent, r.source).toBe(true);
    for (const r of ROUTES) expect(r.path.startsWith("/tutorial") || r.path.startsWith("/lesson"), r.path).toBe(false);
  });
  it("is served by a vercel.json rewrite for every route but the root", () => {
    const match = (src: string, path: string) => new RegExp(`^${src.replace(/:[a-z]+/gi, "[^/]+")}$`).test(path);
    for (const r of ROUTES.filter((x) => x.path !== "/")) expect(vercel.rewrites.some((w) => match(w.source, r.path)), r.path).toBe(true);
  });
  it("has no wildcard rewrite to the root page (soft 404s)", () => {
    expect(vercel.rewrites.filter((w) => w.destination === "/index.html")).toEqual([]);
  });
});

describe("prerendered pages", () => {
  const rendered = ROUTES.filter((r) => r.render !== "client").map((r) => [r.path, renderPage(r.path)] as const);
  it("render one h1 and real text for every hydrate and static page", () => {
    for (const [path, html] of rendered) {
      expect(html.match(/<h1[\s>]/g)?.length, path).toBe(1);
      const words = html.replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
      expect(words, path).toBeGreaterThan(path === "/research" ? 300 : 400);
      expect(html, path).not.toMatch(/\bNaN\b|undefined|\[object Object\]/);
    }
  });
  it("show the EV.ENGINEER™ logo top left by default (decision D25), so static pages without JavaScript do too", () => {
    for (const [path, html] of rendered) {
      const brand = html.match(/<a class="ct-nav-brand[^"]*"[^>]*>[\s\S]*?<\/a>/)?.[0] ?? "";
      expect(brand, path).toContain(`class="ct-nav-brand evengineer"`);
      expect(brand, path).toContain("EV.ENGINEER<sup>™</sup>");
      expect(brand, path).toContain("CubeTwin");
    }
  });
  it("carries the requested homepage h1 and preserves the tagline and both CTAs", () => {
    const home = rendered.find(([p]) => p === "/")![1];
    expect(home.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)![1]!.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ")).toBe("CubeSat Digital Twin & Satellite Engineering Platform");
    expect(home).toContain("From First Principles to Digital Twins.");
    expect(home).toMatch(/href="\/platform"[^>]*>Explore Platform/);
    expect(home).toMatch(/href="\/keynote"[^>]*>Keynote/);
  });
  it("gives every client-rendered page a noscript summary with an h1", () => {
    for (const r of ROUTES.filter((x) => x.render === "client")) expect(renderNoscript(r.path), r.path).toMatch(/<h1[\s>]/);
  });
  it("links only to pages that exist", () => {
    const allowed = new Set([...PATHS, "/404"]);
    for (const [path, html] of [...rendered, ...ROUTES.filter((r) => r.render === "client").map((r) => [r.path, renderNoscript(r.path)!] as const)]) {
      for (const [, href] of html.matchAll(/href="(\/[^"#]*)(?:#[^"]*)?"/g)) {
        const p = href!.replace(/\/+$/, "") || "/";
        expect(allowed.has(p) || /\.(webp|png|jpg|svg|webmanifest)$/.test(p), `${path} → ${href}`).toBe(true);
      }
    }
  });
  it("uses alt text on every image, and intrinsic sizes on every new image (no layout shift)", () => {
    for (const [path, html] of rendered) for (const img of html.match(/<img [^>]*>/g) ?? []) {
      expect(img, path).toMatch(/ alt="[^"]+"| alt=""[^>]*aria-hidden/);
      // Landing project cards predate this work; their frames reserve space with aspect-ratio.
      if (!img.includes("/landing/projects/")) expect(img, path).toMatch(/ width="\d+"/);
    }
  });
  it("links no repository (decision D17), except Qiskit Aer's own page in the Quantum Lab", () => {
    for (const [path, html] of rendered) expect(path === "/quantum" ? html.replace("https://github.com/Qiskit/qiskit-aer", "") : html, path).not.toMatch(/github\.com/i);
  });
});

describe("structured data", () => {
  const graphs = ROUTES.map((r) => [r, structuredData(r, ORIGIN, { faq: faqFor(r.path) })] as const);
  it("is valid JSON whose @id references all resolve within the page", () => {
    for (const [r, data] of graphs) {
      const json = JSON.parse(JSON.stringify(data)) as { "@graph": Record<string, unknown>[] };
      const ids = new Set(json["@graph"].map((n) => n["@id"]));
      const refs = [...JSON.stringify(json).matchAll(/\{"@id":"([^"]+)"\}/g)].map((m) => m[1]);
      for (const id of refs) expect(ids.has(id), `${r.path}: ${id}`).toBe(true);
    }
  });
  it("describes each page with stable identifiers and absolute URLs", () => {
    for (const [r, data] of graphs) {
      const g = data["@graph"] as Record<string, unknown>[];
      const page = g.find((n) => n["@id"] === `${new URL(r.path, ORIGIN)}#webpage`);
      expect(page, r.path).toBeTruthy();
      expect(page!.url).toBe(new URL(r.path, ORIGIN).toString());
      for (const fixed of ["website", "organization", "researcher", "software"]) expect(g.some((n) => n["@id"] === `${ORIGIN}/#${fixed}`), fixed).toBe(true);
      for (const im of g.filter((n) => n["@type"] === "ImageObject")) expect(String(im.contentUrl)).toMatch(/^https:\/\/cubetwin\.ev\.engineer\//);
    }
  });
  it("adds TechArticle and BreadcrumbList to documentation and FAQPage only to /about and /quantum", () => {
    for (const [r, data] of graphs) {
      const types = (data["@graph"] as Record<string, unknown>[]).map((n) => n["@type"]);
      expect(types.includes("TechArticle"), r.path).toBe(r.kind === "doc" || r.path.startsWith("/research/"));
      expect(types.includes("BreadcrumbList"), r.path).toBe(r.path !== "/");
      expect(types.includes("FAQPage"), r.path).toBe(r.path === "/about" || r.path === "/quantum");
    }
  });
  const text = (html: string) => html.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, "").replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
  it("publishes the same questions and answers that /about and /quantum show", () => {
    for (const [path, list] of [["/about", FAQ], ["/quantum", QUESTIONS]] as const) {
      const shown = text(renderPage(path));
      for (const f of list) { expect(shown, path).toContain(f.q); expect(shown, path).toContain(f.a); }
    }
  });
  it("names the researcher with the role and company that the Presentation and the contact page show", () => {
    expect(PERSON.name).toBe(SPEAKER.name);
    expect(PERSON.jobTitle.replace(" & ", ", ")).toBe(SPEAKER.role);
    expect(COMPANY.name).toBe(SPEAKER.organisation);
    expect(COMPANY.name).toBe(CONTACT_COMPANY.name);
    expect(COMPANY.url).toBe(`${CONTACT_COMPANY.siteUrl}/`);
    for (const [r, data] of graphs) {
      const person = (data["@graph"] as Record<string, unknown>[]).find((n) => n["@type"] === "Person")!;
      expect(person, r.path).toMatchObject({ name: "Sudarshana Karkala", jobTitle: PERSON.jobTitle, worksFor: { "@id": `${ORIGIN}/#company` } });
    }
  });
  it("connects the Quantum Lab and Satellite Digital Engineering with the researcher, on the page and in the data", () => {
    const q = graphs.find(([r]) => r.path === "/quantum")![1]["@graph"] as Record<string, any>[];
    expect(q.find((n) => n["@type"] === "ResearchProject")!.member.member["@id"]).toBe(`${ORIGIN}/#researcher`);
    expect(q.find((n) => n["@id"] === `${ORIGIN}/quantum#projects`)!.itemListElement).toHaveLength(PROJECTS.length);
    for (const path of SUBJECT_PAGES) {
      const r = ROUTES.find((x) => x.path === path)!, shown = text(r.render === "client" ? renderNoscript(path)! : renderPage(path));
      expect(shown, path).toContain(DIGITAL_ENGINEERING.definition);
      expect(shown, path).toContain(PERSON.name);
      expect(r.description, path).toContain(PERSON.name);
    }
  });
  it("makes no claims the site cannot support", () => {
    const all = JSON.stringify(graphs.map(([, d]) => d));
    for (const banned of ["aggregateRating", "review", "offers", "price", "codeRepository", "github", "award", "hasCredential", "VideoObject", "Dataset", "ScholarlyArticle"]) expect(all, banned).not.toContain(`"${banned}`);
    expect(all).not.toMatch(/operational digital twin/i);
  });
});

describe("head tags", () => {
  const ctx = headContextFromEnv({ SITE_URL: ORIGIN });
  it("writes canonical, robots, Open Graph and Twitter tags", () => {
    const html = headTags(ROUTES[1]!, ctx);
    expect(html).toContain(`<link rel="canonical" href="${ORIGIN}/platform" />`);
    expect(html).toContain("max-image-preview:large");
    expect(html).toContain(`<meta property="og:image" content="${ORIGIN}${IMAGES.og.path}" />`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).not.toContain("noindex");
  });
  it("gives the pages people share their own preview picture, small enough for chat apps", () => {
    for (const path of ["/keynote", "/presentation", "/concept-design", "/quantum"]) {
      const r = ROUTES.find((x) => x.path === path)!, im = IMAGES[r.share!];
      expect(headTags(r, ctx), path).toContain(`<meta property="og:image" content="${ORIGIN}${im.path}" />`);
      expect([im.width, im.height, im.type], path).toEqual([1200, 630, "image/jpeg"]);
      expect(readFileSync(`${root}assets${im.path}`).length, path).toBeLessThan(300_000);
    }
  });
  it("marks the 404 page noindex without canonical or structured data", () => {
    const html = headTags(NOT_FOUND, { ...ctx, noindex: true });
    expect(html).toContain('content="noindex, follow"');
    expect(html).not.toContain("canonical");
    expect(html).not.toContain("ld+json");
  });
  it("adds verification tags only on the home page and only when configured", () => {
    const c = headContextFromEnv({ SITE_URL: ORIGIN, GOOGLE_SITE_VERIFICATION: "abcDEF123_-xyz", BING_SITE_VERIFICATION: "0123456789ABCDEF" });
    expect(headTags(ROUTES[0]!, c)).toContain('<meta name="google-site-verification" content="abcDEF123_-xyz" />');
    expect(headTags(ROUTES[0]!, c)).toContain('<meta name="msvalidate.01" content="0123456789ABCDEF" />');
    expect(headTags(ROUTES[1]!, c)).not.toMatch(/site-verification|msvalidate/);
    expect(headTags(ROUTES[0]!, ctx)).not.toMatch(/site-verification|msvalidate/);
  });
  it("never injects legacy direct GA tags, even when a measurement ID is configured", () => {
    const html = headTags(ROUTES[0]!, headContextFromEnv({ SITE_URL: ORIGIN, GA_MEASUREMENT_ID: "G-TEST12345" }));
    expect(html).not.toMatch(/googletagmanager|gtag\(/);
    expect(() => headContextFromEnv({ GA_MEASUREMENT_ID: "UA-1234-1" })).toThrow();
  });
  it("keeps lab packages free of hosted-site tags", () => {
    const html = headTags(ROUTES[1]!, headContextFromEnv({ VITE_CUBETWIN_PACKAGE: "1", SITE_URL: ORIGIN }));
    expect(html).not.toMatch(/canonical|og:|twitter:|ld\+json|robots/);
    expect(siteUrlFromEnv({ VITE_CUBETWIN_PACKAGE: "1", SITE_URL: ORIGIN })).toBeUndefined();
  });
});

describe("robots.txt, sitemap.xml and llms.txt", () => {
  it("lists search, AI-search and AI-training crawlers in separate groups and the sitemap", () => {
    const txt = robotsTxt(ORIGIN);
    for (const a of [...SEARCH_CRAWLERS, ...AI_SEARCH_CRAWLERS, ...AI_TRAINING_CRAWLERS]) expect(txt).toContain(`User-agent: ${a}\n`);
    expect(txt).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
    expect(txt).not.toContain("Disallow");
    const strict = robotsTxt(ORIGIN, "disallow");
    expect(strict.split("# AI model training")[1]!.split("# Everyone else")[0]).toContain("Disallow: /");
    expect(strict.split("# AI search")[1]!.split("# AI model training")[0]).not.toContain("Disallow");
  });
  it("lists every page once with lastmod and absolute image URLs, and nothing private", () => {
    const xml = sitemapXml(ORIGIN);
    for (const r of ROUTES) expect(xml.split(`<loc>${new URL(r.path, ORIGIN)}</loc>`).length - 1, r.path).toBe(1);
    expect(xml.match(/<url>/g)?.length).toBe(ROUTES.length);
    expect(xml.match(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/g)?.length).toBe(ROUTES.length);
    for (const [, loc] of xml.matchAll(/<image:loc>([^<]+)<\/image:loc>/g)) expect(loc).toMatch(/^https:\/\/cubetwin\.ev\.engineer\/(images|landing)\//);
    for (const p of PROJECTS) expect(xml).toContain(`${ORIGIN}${projectPicture(p.id)}`);
    expect(xml).not.toMatch(/\/assets\/|\/downloads\/|\.zip|\.map<|\/api\/|404/);
  });
  it("links only existing pages and the owner's verified links from llms.txt", () => {
    const txt = llmsTxt(ORIGIN, llmsFacts());
    const owner = new Set<string>(Object.values(RESEARCH_LINKS));
    for (const [, url] of txt.matchAll(/\]\((https?:[^)]+)\)/g)) {
      const u = new URL(url!);
      expect(u.origin === ORIGIN ? PATHS.has(u.pathname) || u.pathname === "/sitemap.xml" : owner.has(url!), url).toBe(true);
    }
    expect(txt).not.toMatch(/github/i);
    for (const p of PROJECTS) expect(txt).toContain(`${p.id}: ${p.title}`);
    expect(txt).toContain(DIGITAL_ENGINEERING.definition);
    expect(txt).toContain("Sudarshana Karkala: Co-Founder & CTO of Gamyaa Aero Systems Private Limited");
  });
});

describe("images", () => {
  it("exist with the declared sizes", () => {
    for (const [key, im] of Object.entries(IMAGES)) expect(imageSize(`${root}assets${im.path}`), key).toEqual([im.width, im.height]);
  });
  it("use the requested search image file names", () => {
    const paths = Object.values(IMAGES).map((i) => i.path);
    for (const f of ["cubetwin-cubesat-digital-twin.webp", "cubetwin-satellite-subsystems.webp", "cubetwin-exploded-view.webp", "cubetwin-engineering-platform.webp", "cubetwin-og-image.png", "cubetwin-logo.png"]) expect(paths).toContain(`/images/seo/${f}`);
  });
});

describe("engine figures quoted in the documentation", () => {
  it("match the reference mission's derived values (05-REFERENCE-MISSION)", () => {
    const f = engineFigures();
    expect(f.periodMin).toBeCloseTo(94.62, 2);
    expect(f.eclipseMinBeta0).toBeCloseTo(35.75, 2);
    expect(f.criticalBetaDeg).toBeCloseTo(68.02, 2);
    expect(f.faceNormalW).toBeCloseTo(6.17, 2);
    expect(Math.abs(f.scenarios[0]!.residualWh)).toBeLessThan(1e-9);
  });
});
