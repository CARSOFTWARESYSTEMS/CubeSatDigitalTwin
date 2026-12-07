# Site-wide UI review and SEO (5 Dec 2026)

Owner requests (5 Dec 2026): "UI is not nice … Please review UI in all the screens" (pointing at the lesson's stage 8), then "Please add SEO for this Project, with CubeTwin Image". Reviewed at 1440 × 900, 768 × 1024 and 390 × 844 (Chromium, dev server): landing, platform, Keynote, tutorial, lesson and experiment.

## Defects found and fixed

| Page | Defect | Cause | Fix |
| --- | --- | --- | --- |
| Lesson, tablet and phone | Page laid out at ~920 px and scrolled sideways on a 390 px phone; text cut off | One-column grid `1fr` grew to the widest code line | `minmax(0, 1fr)` (and in `.ctk-two`) |
| Lesson, phone | Display equations cut off | KaTeX blocks had no overflow handling | Equations scroll inside their own box; slightly smaller on phones |
| Lesson (experiment inside) | Battery capacity, Thermal state and Reproduce cards had no inner padding | `.ctk-lesson-text section` also matched the experiment's own sections | Stage rules now apply to `.ctk-lesson-text > section` only |
| Lesson, experiment, Keynote slide 8 | KPI numbers rendered at 12 px in grey (smaller than their units); the temperature card's ENGINE badge spilled out | `.ctk-kpis span:first-child` also matched the number inside each value | Label rule scoped to the card's own first span; values 18 px; temperature markup uses the same structure as other values |
| Lesson, experiment, Keynote slide 9 | Checkboxes drawn as bordered cards; verification rows lost their PASS / name / Δ columns | Checkbox labels and verification rows shared the class `ctk-check` | Checkbox labels renamed `ctk-toggle`; verification rows keep `ctk-check` (scripts select `.ctk-check.pass`) |
| Lesson, experiment | Comparison table hid its last columns behind a scroll | `white-space: nowrap` on every cell | Headers and attitude names may wrap |
| Lesson | Concept cards and KPI cards left a single card on the last row | Column minimums | 250 px / 196 px minimums (2 × 2 and 3 × 3 in the lesson column) |
| Lesson stage 8 | Plain bullets, a run-on references line, a teal pill and an empty end of page | — | Research questions as Q1–Q3 cards (stated needs: L3 J2 regression, L2 cell temperature coefficient), a Continue row (full experiment, lab package where offered, Keynote, all lessons), numbered references; last stage has no closing rule |
| Lesson, desktop | Dense experiment squeezed into the narrower column | 1.05 : 1 split | 0.88 : 1.12 split; paragraph measure 70ch; numbered stage badges |
| Experiment, wide screens | Content hugged the left with ~380 px empty on the right | Fixed max-width without centring | Header and body share one centred 1200 px column |
| Keynote, phone | Exit and full-screen buttons off-screen in the scrolling toolbar; scale note under the navigation; slide content ran under the navigation | — | Exit pinned first, fade at the toolbar's end, Presenter hidden on phones, navigation backdrop, note above the navigation |
| Platform, phone | Links pushed to the right; instrument panel covered most of the spacecraft | A later `.toplinks { margin-left: auto }` overrode the phone rule | Rule order fixed; smaller panel on phones |
| Landing, tablet | Ninth partner alone with a half-width rule | Odd count in two columns | An odd last organisation spans the row |
| Landing, phone | Six foundation words wrapped unevenly | Flex wrap | 3 × 2 grid |

Verified after the fixes: no horizontal overflow at the three sizes on any page; no console errors; e2e 20/20 and trace 12/12 against a production build; TypeScript 157 passed (1 opt-in skip); the lab package's offline check passes on all six routes.

## SEO

- Per-route title and description (`apps/web/src/seo.ts`), used for document titles and for build-time head tags.
- Open Graph and Twitter `summary_large_image` with `assets/og/cubetwin-og.jpg`: the CT-REF-3U render from the landing hero with the title "CubeSat Digital Twin" and "From First Principles to Digital Twins."; the image credits "Earth imagery: NASA".
- Icons: `favicon.svg` (3U CubeSat glyph), 32 px PNG, Apple touch icon, 512 px icon, `site.webmanifest`.
- JSON-LD on `/`: `WebSite` and `SoftwareApplication` (educational, web browser, free), author Sudarshana Karkala with the profile URL. No repository URL (D17), no ratings, offers or claims beyond the page.
- Per-route HTML files so link previews show the right title for `/platform`, `/keynote`, the lesson, the experiment and `/tutorial`; `vercel.json` rewrites to them.

*Update, 7 Dec 2026:* the SEO code now lives in `apps/web/src/seo/` (routes, head, JSON-LD, sitemap, robots and llms.txt) and covers every route; `/tutorial` and `/lesson/*` became `/research` and `/research/*` with permanent redirects ([D24](10-RISKS-AND-DECISIONS.md)). The list above records the original release.
- `robots.txt` (allow all) and `sitemap.xml` (six URLs). Absolute URLs come from `SITE_URL` or Vercel's `VERCEL_PROJECT_PRODUCTION_URL`; checked with a stand-in domain.

## Not done

- The AutonomousEV copy of `packages/experience` (under `/space/cubesat`) does not have these fixes until it is synced (`npm run sync:autonomousev`), built and pushed there.
- Real social previews (LinkedIn, X, WhatsApp) can only be checked once the site is deployed.
- Native Safari and real phones were not tested; phone results come from Chromium viewport emulation.
