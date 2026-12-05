// Head tags for one page, written into its HTML at build time (link previews and crawlers
// do not run JavaScript). Used by the prerender step and, for the root page, by the dev server.
import { analyticsSnippet } from "./analytics.ts";
import { IMAGES } from "./images.ts";
import type { RouteMeta } from "./routes.ts";
import { structuredData, type FaqItem } from "./schema.ts";
import { PERSON, SITE } from "./site.ts";

export interface HeadContext {
  /** Public origin without a trailing slash, e.g. https://cubetwin.ev.engineer. Without it URLs stay relative and no canonical is written. */
  siteUrl?: string;
  /** Inside a downloaded lab package: title and description only (nothing points at a hosted site). */
  inPackage?: boolean;
  /** For pages that must never be indexed (404). */
  noindex?: boolean;
  /** Search-console verification tokens from the environment (home page only). */
  googleVerification?: string;
  bingVerification?: string;
  /** Google Analytics 4 measurement ID from the environment (G-…); no tag when absent. */
  analyticsId?: string;
  faq?: readonly FaqItem[];
}

export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const SEO_START = "<!-- seo:start -->";
export const SEO_END = "<!-- seo:end -->";

const ROBOTS_INDEX = "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1";

export function headTags(meta: RouteMeta, ctx: HeadContext = {}): string {
  const abs = (p: string) => (ctx.siteUrl ? new URL(p, `${ctx.siteUrl}/`).toString() : p);
  const tags = [`<title>${esc(meta.title)}</title>`, `<meta name="description" content="${esc(meta.description)}" />`];
  if (!ctx.inPackage) {
    const og = IMAGES.og;
    const article = meta.kind === "doc";
    tags.push(
      `<meta name="robots" content="${ctx.noindex ? "noindex, follow" : ROBOTS_INDEX}" />`,
      `<meta name="author" content="${esc(PERSON.name)}" />`,
    );
    if (ctx.siteUrl && !ctx.noindex) tags.push(`<link rel="canonical" href="${abs(meta.path)}" />`, `<meta property="og:url" content="${abs(meta.path)}" />`);
    if (meta.path === "/") {
      if (ctx.googleVerification) tags.push(`<meta name="google-site-verification" content="${esc(ctx.googleVerification)}" />`);
      if (ctx.bingVerification) tags.push(`<meta name="msvalidate.01" content="${esc(ctx.bingVerification)}" />`);
    }
    tags.push(
      `<meta property="og:type" content="${article ? "article" : "website"}" />`,
      `<meta property="og:site_name" content="${esc(SITE.name)}" />`,
      `<meta property="og:title" content="${esc(meta.title)}" />`,
      `<meta property="og:description" content="${esc(meta.description)}" />`,
      `<meta property="og:image" content="${abs(og.path)}" />`,
      `<meta property="og:image:type" content="${og.type}" />`,
      `<meta property="og:image:width" content="${og.width}" />`,
      `<meta property="og:image:height" content="${og.height}" />`,
      `<meta property="og:image:alt" content="${esc(og.alt)}" />`,
    );
    if (article) tags.push(`<meta property="article:modified_time" content="${meta.updated}" />`, `<meta property="article:section" content="Documentation" />`);
    tags.push(
      `<meta name="twitter:card" content="summary_large_image" />`,
      `<meta name="twitter:title" content="${esc(meta.title)}" />`,
      `<meta name="twitter:description" content="${esc(meta.description)}" />`,
      `<meta name="twitter:image" content="${abs(og.path)}" />`,
      `<meta name="twitter:image:alt" content="${esc(og.alt)}" />`,
    );
    if (!ctx.noindex) {
      const json = JSON.stringify(structuredData(meta, ctx.siteUrl, { faq: ctx.faq })).replace(/</g, "\\u003c");
      tags.push(`<script type="application/ld+json">${json}</script>`);
    }
    if (ctx.analyticsId) tags.push(analyticsSnippet(ctx.analyticsId, meta.kind));
  }
  return `${SEO_START}\n    ${tags.join("\n    ")}\n    ${SEO_END}`;
}
