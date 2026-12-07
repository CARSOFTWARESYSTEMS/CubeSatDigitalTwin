// Optional Google Analytics 4, written into each page's HTML only when the build has a
// measurement ID (GA_MEASUREMENT_ID). No ID is stored in the repository.
//
// - One gtag config per page load. Every route is a full page load (no client-side router),
//   so there are no SPA route-change page views to deduplicate. A window flag guards against
//   a second copy of the snippet.
// - Consent Mode v2: advertising storage denied everywhere; analytics storage denied by default in
//   the EEA, the UK and Switzerland (no consent banner exists yet), granted elsewhere.
// - content_group: home, platform, learning, documentation, about (organic and docs engagement reports).
// - cta_click: clicks on elements with data-cta="…" (Platform and Keynote CTAs, docs experiment links).
// - ai_referral: once per page view when the visitor arrives from an AI assistant (referrer or utm_source).
import type { PageKind } from "./routes.ts";

export const GA_ID_PATTERN = /^G-[A-Z0-9]{4,16}$/;

const CONTENT_GROUP: Record<PageKind, string> = {
  home: "home", app: "platform", learning: "research", research: "research", "docs-hub": "documentation", doc: "documentation", about: "about", contact: "contact",
};

/** Hostname or utm_source fragments of AI assistants and answer engines. */
export const AI_REFERRERS: readonly [string, string][] = [
  ["chatgpt", "chatgpt\\.com|chat\\.openai\\.com|openai"],
  ["perplexity", "perplexity"],
  ["gemini", "gemini\\.google|bard\\.google"],
  ["copilot", "copilot\\.microsoft|copilot\\.cloud\\.microsoft"],
  ["claude", "claude\\.ai|anthropic"],
  ["deepseek", "deepseek"],
  ["meta-ai", "meta\\.ai"],
  ["you", "you\\.com"],
];

const CONSENT_DENIED_REGIONS = ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "GB", "CH"];

export function analyticsSnippet(id: string, kind: PageKind): string {
  if (!GA_ID_PATTERN.test(id)) throw new Error(`GA_MEASUREMENT_ID "${id}" is not a GA4 measurement ID (G-…).`);
  const ai = JSON.stringify(AI_REFERRERS);
  const js = `(function(){if(window.__cubetwinGa)return;window.__cubetwinGa=1;window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}window.gtag=gtag;` +
    `gtag("consent","default",{ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied",analytics_storage:"denied",region:${JSON.stringify(CONSENT_DENIED_REGIONS)}});` +
    `gtag("consent","default",{ad_storage:"denied",ad_user_data:"denied",ad_personalization:"denied",analytics_storage:"granted"});` +
    `var src="",q=new URLSearchParams(location.search),probe=(document.referrer||"")+" "+(q.get("utm_source")||"");` +
    `${ai}.some(function(p){if(new RegExp(p[1],"i").test(probe)){src=p[0];return true;}return false;});` +
    // config sends the page's single page_view.
    `gtag("js",new Date());gtag("config","${id}",{content_group:"${CONTENT_GROUP[kind]}"});` +
    `if(src)gtag("event","ai_referral",{ai_platform:src});` +
    `document.addEventListener("click",function(e){var t=e.target&&e.target.closest?e.target.closest("[data-cta]"):null;if(t)gtag("event","cta_click",{cta_id:t.getAttribute("data-cta"),link_url:t.href||""});},true);})();`;
  return `<script async src="https://www.googletagmanager.com/gtag/js?id=${id}"></script>\n    <script>${js}</script>`;
}
