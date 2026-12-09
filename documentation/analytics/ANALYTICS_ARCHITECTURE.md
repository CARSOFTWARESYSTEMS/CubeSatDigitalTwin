# Analytics architecture

CubeTwin is a Vite 8 / React 19 application with full-document navigation, lazy interactive pages, two hydrated pages, and prerendered documentation/contact/about HTML. It is served on two hosts, `cubetwin.ev.engineer` and `cubetwin.gamyaa.in`, measured as one platform with one container and property; each page is reported under the host it was visited on (`PLATFORM_ORIGINS`). It has no account database of its own: since 9 December 2026 the interactive pages ask for a Google sign-in through Intern2026's login hosts, reached through same-origin `/api/auth/*` rewrites (documentation/SIGN-IN-AND-DEMO-ACCESS.md). This implementation adds no dependencies, dashboards or changes to physical calculations.

## Components

- `packages/analytics/src/events.ts`, `types.ts`: closed event and parameter vocabularies.
- `privacy.ts`: registry allowlists, URL reduction, consent constants and production eligibility.
- `runtime.ts`: consent-gated GTM lifecycle, page deduplication, active-time estimation, identity clearing, rate limits and teardown.
- `index.ts`: reusable typed methods; safe no-ops when no host client exists. `trackOperation` preserves results, promise identity and thrown errors.
- `react.ts`: state-transition and feature lifetime hooks; `useAnalytics` exposes the shared dispatcher.
- `dom.ts`: one delegated listener set for annotated controls, navigation and downloads; visibility observation for sections, equations and results. It never reads field values, search text, click text or filenames.
- `apps/web/src/analytics/config.ts`: build-time allowlists derived from routes, curriculum, hardware IDs, source annotations and source-owned links. These do not ship the simulation engine in the analytics entry.
- `apps/web/src/analytics-entry.ts`: one independent, deferred module. `prerender.mjs` includes it on every generated HTML page, including 404 and static pages. Static pages do not load React or the 3D engine for analytics.
- `apps/web/src/analytics/consent.ts`: a native accessible consent dialog and persistent Cookie settings button outside the hydrated React root. `/privacy` documents its behavior.

The previous optional direct `gtag.js` snippet was removed; `GA_MEASUREMENT_ID` remains validated, but cannot inject a second collector. The actual measurement ID, `G-11F1WR76KG`, was observed in the supplied public `GTM-KWCW77PM` container on 9 December 2026. It was not invented, and no property was created.

## Data flow

A semantic hook or a `data-analytics-*` control calls the shared client. The client checks environment and consent, strips unapproved keys/values, adds registry page context, clears stale GTM parameter state, and pushes `ct_event` with `ct_event_name`, `ct_params` and `ct_user_id`. A single GTM GA4 Event tag maps this envelope to the requested GA4 event name. Identity updates use `ct_identity` and a no-page-view Google tag update. `apps/web/src/auth/identity.ts` sets the User-ID from the session (an opaque SHA-256-derived id of the sign-in account, never the email) and clears it when signed out: on gated pages from the gate's own session check, elsewhere from one check made after consent. Demo-access events come from `apps/web/src/auth/demoAnalytics.ts`.

GTM loads asynchronously only after consent. Defaults deny all four Consent Mode v2 categories; opting in grants analytics storage only. There is no noscript iframe, because it would bypass the consent mechanism. The application never calls a Google collection endpoint directly.

## Page views and navigation

One service owns page views: initialization after consent, changed pathname via pushState/replaceState, popstate, and persisted pageshow restoration. Query/hash changes are feature state, not page views. Same-path calls and React StrictMode do not produce extra views. Normal links reload the document and start one new service. Old-page engagement uses the stored old metadata before advancing. Legacy redirects are canonicalized; unknown paths become `/404` without their original path segments. Future published routes are included automatically through the existing route registry.

Disable conflicting GA4 automatic page views/history tracking and duplicated Enhanced Measurement collectors before activation, as described in the GTM guide. Source-level deduplication cannot suppress an independently configured remote tag.

## Engagement and performance

Active time accrues only while visible and within 30 seconds of a pointer, scroll, touch or keyboard activity signal. No actual key, pointer coordinate or input text is retained. Summaries occur on visibility loss, navigation and pagehide; there is no periodic heartbeat. Feature durations cover page sections, the last meaningfully used control, selected hardware and mounted 3D views, using the same active clock. Concurrent feature durations overlap and must not be summed into website time. Entry pages and session/visitor acquisition use standard GA4 dimensions rather than a homemade session ID.

Inputs debounce for 600 ms; camera controls sample only at gesture start/end; 3D transforms, frames, physics updates, telemetry and pointer moves emit no events. Duplicate ordinary events within 250 ms are suppressed. A maximum of 120 ordinary events per minute bounds noisy interactions; page and engagement summaries are exempt. This can undercount rapid repeated actions and is documented in reporting. Listeners, history wrappers, observers, timers and feature records have cleanup paths. Analytics errors never block application actions.

## Extending coverage

Add a published route to `seo/routes.ts`. For a new control, use a stable `data-analytics-id` and approved `data-analytics-event`; use `data-analytics-section` for visibility or a semantic hook for successful completion. Add new approved values in build-time configuration. Never pass a form, result, exception or parameter object to an event. Run `node scripts/instrument-analytics.mjs` to audit annotations; `--write` can add missing declarative IDs, which must be reviewed. The coverage test requires source definitions to be annotated.

The package sync helper includes the analytics package so embedded builds resolve their imports. The embedded host does not initialize this client automatically and retains ownership of its consent/tracking configuration. Local Mac/Windows apps and downloaded labs stay excluded by origin/environment checks.
