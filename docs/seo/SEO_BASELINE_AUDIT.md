# CubeTwin — SEO baseline audit (Phase 0)

Audit date: 5 December 2026. Scope: the repository at commit `ee2c737` and the live site https://cubetwin.ev.engineer/.
Nothing in this phase changed application code.

**How this was checked**

| Source | Method |
| --- | --- |
| Live site | `curl` of every public route, `robots.txt`, `sitemap.xml`, assets and unknown paths (status, content type, headers, HTML) |
| Production-equivalent local build | `SITE_URL=https://cubetwin.ev.engineer VITE_CUBETWIN_HOSTED=1 npm run build` (the Vercel build command). Its `index.html`, `robots.txt` and `sitemap.xml` are identical to the live files apart from asset hashes, so local measurements represent the live site |
| Local hosting | `scripts/serve-dist.mjs` applies `vercel.json` (rewrites, headers, 404s) to the build; it reproduces every live status code listed below |
| Rendering and content | Playwright Chromium: raw HTML word counts vs the rendered DOM, headings, images, links (`evidence/dom-audit-baseline.json`) |
| Performance | `scripts/measure-web-vitals.mjs`, three runs per page and profile, medians (`evidence/web-vitals-baseline.json`). Lab data on an Apple M1, not field data |
| Cross-domain | `curl` of the CubeTwin routes on autonomous.ev.engineer and aerospace.ev.engineer |

"Confirmed" means observed directly with the method above. "Unverified" means it could not be observed from this machine and needs the owner or a production tool.

## 1. Framework and rendering architecture

| Item | Finding |
| --- | --- |
| Framework | Vite 8 + React 19 single-page application (`apps/web`), npm workspaces with `packages/core` (engine), `packages/three` (3D), `packages/experience` (Keynote, lesson, experiment, tutorial) |
| Rendering | **Client-side rendering only.** Every HTML file has `<div id="root"></div>` and an empty body; React renders after the JS bundle runs |
| Routing | Not a client-side router: `main.tsx` picks a page from `window.location.pathname` once. Every navigation is a full page load |
| Per-route HTML | The Vite plugin in `vite.config.ts` copies `index.html` per route and swaps the head tags (title, description, canonical, Open Graph, Twitter). Body content is never pre-rendered |
| Hosting | Vercel static deployment (`vercel.json`), output `apps/web/dist`, `server: Vercel`, HSTS on, HTTP → HTTPS 308 |
| Code splitting | Landing entry 215.5 kB (67.9 kB gzip); three.js chunk 998.5 kB (270.3 kB gzip) loads only with 3D; Keynote 94.5 kB; KaTeX + UI primitives 296.4 kB |

## 2. Routes and public pages

| Route | Live status | Content | In sitemap |
| --- | --- | --- | --- |
| `/` | 200 | Landing page (project, research projects, ecosystem, researcher) | yes |
| `/platform` | 200 | 3D engineering platform (CT-REF-3U) | yes |
| `/keynote` | 200 | 10-slide interactive Keynote | yes |
| `/tutorial` | 200 | Curriculum map: 12 chapters, 36 lessons (1 available) | yes |
| `/lesson/orientation-energy-autonomy` | 200 | Flagship lesson | yes |
| `/experiment/eclipse-survival` | 200 | Flagship experiment | yes |
| `/robots.txt`, `/sitemap.xml`, `/site.webmanifest`, icons, `/og/cubetwin-og.jpg` | 200 | — | — |
| `/llms.txt` | 404 | does not exist | — |

There are no documentation, about or reference pages: the engineering content in `spec/models/*.md` and `documentation/*.md` is not published on the site.

## 3. Confirmed issues

Severity: **H** high (blocks indexing or misattributes content), **M** medium, **L** low.

| # | Sev | Issue | Evidence |
| --- | --- | --- | --- |
| C1 | H | **No crawlable body content.** Raw HTML of all six routes contains 0 words of body text; rendered pages contain 65–1904 words. Crawlers that do not run JavaScript (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, CCBot, most link unfurlers) see only `<title>`, the meta description and (on `/`) JSON-LD | `evidence/dom-audit-baseline.json` (`rawHtmlWords: 0` on every route) |
| C2 | H | **Soft 404s and duplicate content.** `vercel.json` rewrites `/lesson/:slug` and `/experiment/:slug` to `/index.html`. Any slug returns 200 with the *landing page's* head (canonical `/`), and `main.tsx` then renders the orientation lesson for every `/lesson/*` path and the platform for every unknown `/experiment/*` path | live: `/lesson/unknown-slug` → 200, 3966 B (= `/`); `/experiment/unknown` → 200 |
| C3 | H | **Cross-domain duplication of the Keynote and tutorial.** The same CubeTwin Keynote and tutorial are served at `aerospace.ev.engineer/space/cubesat/*` and `autonomous.ev.engineer/space/cubesat/*`, both canonicalised to aerospace.ev.engineer and server-rendered (Next.js), while cubetwin.ev.engineer canonicalises to itself and is client-rendered. Search engines will usually pick the crawlable aerospace.ev.engineer copy as the canonical version | `curl`: canonical of autonomous.ev.engineer/space/cubesat/keynote = `https://aerospace.ev.engineer/space/cubesat/keynote` |
| C4 | M | Unbranded 404: unknown paths return Vercel's plain-text `NOT_FOUND` (79 B), with no links back into the site | live `/does-not-exist` → 404 `text/plain` |
| C5 | M | Homepage title and H1 do not carry "Satellite Engineering"; title is "CubeSat Digital Twin — From First Principles to Digital Twins"; the brand "CubeTwin" is not in the homepage title; `og:site_name` is "CubeSat Digital Twin" | live `<title>` |
| C6 | M | `/platform` has **no `<h1>`**; `/keynote`, `/tutorial` and the lesson have no `<main>` landmark | `dom-audit-baseline.json` |
| C7 | M | Structured data only on `/`: `WebSite` + `SoftwareApplication`. No `WebPage`, `BreadcrumbList`, `Organization`, `ImageObject`, `TechArticle`; the `Person` has no `@id`, `image`, `sameAs` or `knowsAbout`; no stable `@id` links between entities; `SoftwareApplication` has no `screenshot` or `featureList` | live JSON-LD |
| C8 | M | One share image (`/og/cubetwin-og.jpg`) for every route; `og:type` is `website` everywhere; no `robots` meta (so no `max-image-preview:large`) | live head tags |
| C9 | M | Sitemap: 6 URLs, `priority` only, no `lastmod`, no image entries | live `sitemap.xml` |
| C10 | M | `robots.txt` is `User-agent: * / Allow: /` with no distinction between search/answer crawlers and model-training crawlers | live `robots.txt` |
| C11 | M | Mobile LCP above 2.5 s on every client-rendered route (lab, Slow 4G + 4× CPU): platform 3.14 s, Keynote 3.76 s, tutorial 3.12 s, lesson 3.28 s, experiment 2.97 s. Nothing paints until JS has downloaded and run (FCP = LCP) | `evidence/web-vitals-baseline.json` |
| C12 | L | The tutorial (a static list) downloads the Keynote chunk because `TutorialPage` lives in `KeynotePage.tsx` | build output, `main.tsx` |
| C13 | L | Static images, Earth textures and project videos are served with `max-age=0, must-revalidate` (only hashed `/assets/*` are cached); every repeat visit revalidates ~3 MB of textures on desktop | live headers |
| C14 | L | The landing hero poster image has `alt=""` and `aria-hidden`, so the only static picture of the CubeSat on the site is invisible to image search; there are no other static CubeTwin images | DOM audit |
| C15 | L | No `/llms.txt`; no documentation of AI-crawler policy | live 404 |
| C16 | L | No analytics, search-console verification, IndexNow or CTA tracking in the standalone app | `grep` of `apps/web`, `packages/*` |
| C17 | L | `LandingPage.tsx` hard-codes `document.title` instead of reading `seo.ts`, so the two can drift | source |

## 4. What already works (keep)

- Per-route `<title>`, description, canonical, `og:*`, `twitter:card=summary_large_image` in the HTML of all six routes (written at build time from `apps/web/src/seo.ts`).
- Canonical host is enforced: `http://` → `https://` with 308; HSTS (`max-age=63072000`).
- `robots.txt` allows all crawlers and references the sitemap; no `noindex` anywhere.
- Icons and manifest: SVG favicon, 32 px PNG, 180 px Apple touch icon, 512 px icon, `site.webmanifest`.
- Honest, factual descriptions (simulated data, M2 maturity, not flight software) and clear maturity statements in the UI.
- Accessibility basics on the landing page: `lang="en"`, skip link, labelled navigation, `aria-current`, reduced-motion handling, alt text on portrait and project media, external-link hints.
- No layout shift on any page (CLS ≤ 0.028).
- Responsive layouts verified earlier at 1440, 768 and 390 px (`documentation/SITE-UI-AND-SEO.md`).

## 5. Baseline measurements (lab)

Medians of three runs, Playwright Chromium on an Apple M1. Mobile: 412 × 823, DPR 2.625, 150 ms RTT, 1.6 Mbit/s, 4× CPU slowdown. INP is from one scripted interaction per page, so it is a lower bound of real-user INP.

| Route | Mobile LCP | Mobile FCP | Mobile TBT | Mobile INP | CLS | Desktop LCP | Desktop transfer |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | 1868 ms | 1052 ms | 495 ms | 80 ms | 0.000 | 276 ms | 3136 KB |
| `/platform` | 3140 ms | 3140 ms | 536 ms | 160 ms | 0.000 | 692 ms | 3088 KB |
| `/keynote` | 3760 ms | 3216 ms | 848 ms | 48 ms | 0.000 | 872 ms | 3155 KB |
| `/tutorial` | 3116 ms | 3116 ms | 0 ms | 8 ms | 0.000 | 652 ms | 483 KB |
| lesson | 3284 ms | 3284 ms | 991 ms | 64 ms | 0.000 | 696 ms | 3203 KB |
| experiment | 2968 ms | 2968 ms | 490 ms | 16 ms | 0.000 | 612 ms | 3123 KB |

Desktop transfer is dominated by Earth textures (4K day map 1.64 MB, clouds 0.77 MB, night 0.29 MB) and three.js (270 kB gzip). These are needed for the 3D views and are loaded after first paint.

## 6. Other checks

| Check | Result |
| --- | --- |
| Canonical URLs | Correct and absolute on all six routes (`https://cubetwin.ev.engineer/...`) |
| Duplicate titles or descriptions | None among the six routes |
| Open Graph image | 1200 × 630 JPEG, 85 kB, HTTP 200 `image/jpeg` |
| JSON-LD validity | Parses; types and properties are valid schema.org; no ratings, offers or invented claims |
| Mobile viewport | `width=device-width, initial-scale=1` on every page |
| Analytics | None in the standalone app. (AutonomousEV uses Google Analytics on its own domain; it is not loaded here) |
| Fonts | System font stacks only; KaTeX fonts load on demand on math pages. No font-loading delay on the landing page |
| JavaScript before first paint | Landing: 67.9 kB gzip entry; app routes add their lazy chunk before anything renders |
| 3D assets | Procedural geometry (no GLB files); textures only. The hero 3D loads after the poster image is painted |
| Source maps | Built with `sourcemap: true`; the live `.map` request returned HTTP 403 in this check, so maps do not appear to be publicly served. Not an SEO issue; noted for the owner |

## 7. Unverified assumptions

| Item | Why unverified | How to verify |
| --- | --- | --- |
| Field Core Web Vitals (CrUX) | No access to Chrome UX Report or Search Console data for the domain from this machine; the site is new and may not have enough traffic for CrUX | PageSpeed Insights or Search Console "Core Web Vitals" report |
| Current index coverage and which canonical Google chose for the Keynote and tutorial (C3) | No Search Console access | Search Console → URL Inspection for `/keynote` |
| Whether Bing, ChatGPT search, Perplexity or Claude already cite the site | No webmaster-tool or referral data | Bing Webmaster Tools; analytics referrers after §10 of the plan |
| Real-device performance (Safari, mid-range Android) | Only Chromium emulation was available | WebPageTest or real devices |
| Social previews on LinkedIn, X, WhatsApp, Slack | Needs those platforms' fetchers against the deployed site | LinkedIn Post Inspector, X card preview, a WhatsApp message |
| Whether Vercel serves `/platform` without the explicit rewrite | Behaviour inferred from current config; not changed | Not needed: rewrites stay explicit |

## 8. Constraints recorded for the implementation

- Decision D17: no GitHub repository link anywhere in the UI. Structured data and `llms.txt` therefore carry no repository URL either.
- The lab ZIP is local and unreleased; the hosted build hides it. No `Dataset` markup for it until it is published.
- CubeTwin is at internal maturity M2: models are numerically verified, none is physically validated. All new content must keep that statement.
- No analytics IDs or verification tokens exist in the repository; none may be invented.
- AutonomousEV (`/space/cubesat`) is a separate repository and is not changed by this work.
