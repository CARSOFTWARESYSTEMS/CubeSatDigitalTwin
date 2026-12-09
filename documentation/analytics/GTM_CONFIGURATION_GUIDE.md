# GTM and GA4 configuration

Status: repository implementation and additive draft prepared; no remote workspace imported or published. Production collection is disabled unless `ANALYTICS_GTM_REVIEWED=1` is explicitly set for a production hosted build.

## Existing configuration reviewed

On 9 December 2026 the public container `GTM-KWCW77PM` declared destination **G-11F1WR76KG**. Its published resource includes a Google tag, automatic history page views, scroll, outbound clicks, downloads, forms, video and site-search measurement. It also contains enabled automatic user-provided-data settings for email, phone and address. This is evidence of configuration, not evidence that any particular personal information has been collected. Google Signals was disabled in the observed regional settings. Existing conversion rules name purchase, qualify_lead and close_convert_lead; CubeTwin does not emit these.

The public compiled resource does not expose the editable workspace, tag names, account permissions, unpublished changes, retention or reports. Export and back up the current editable container before changing it. Do not replace the existing container wholesale or disturb other websites using the same container/property.

## Review and merge

1. Open the existing container, export its current version, and create a separate workspace. Compare existing tags and triggers with `gtm-container-draft.json`.
2. Import the draft with **Merge**, using new names/renaming conflicts. Never choose Overwrite. The JSON is structurally checked locally; successful import in the authenticated GTM UI remains unverified. If the UI needs account metadata, recreate its three tags/two triggers/variables using the descriptions below, preserving the existing container ID.
3. Exclude the CubeTwin production hostname from the existing all-pages Google tag and any overlapping GA4 event tags. The draft Google tag is sequenced before the first `ct_event`, once per load, with `send_page_view=false`. This prevents initialization before sanitized context exists.
4. In the existing GA4 web stream/Google tag settings, disable automatic page views/history page views and Enhanced Measurement for scroll, outbound clicks, file downloads, site search, forms and video when overlapping this implementation. **send_page_view=false alone does not disable enhanced history page views.** If the stream is shared, evaluate the effect on the other sites before changing stream-wide settings; do not silently break their reporting.
5. Disable user-provided data collection, automatic email/phone/address detection, enhanced conversions, advertising personalization and Google Signals for this implementation. Do not map User Data, form variables, Click Text, raw Page URL, raw Referrer or search terms.
6. Confirm every analytics tag requires `analytics_storage` in addition to built-in checks, and that no Custom HTML/other tag bypasses consent. The application owns consent defaults and updates; remove conflicting consent defaults for this host.
7. Review Preview/Tag Assistant and GA4 DebugView with a test visit before publishing. Confirm one Google tag setup, one page_view per intended navigation, sanitized payloads and immediate opt-out. Publish only the reviewed workspace; then enable the build gate and deploy through the normal release process.

## Draft contents

- **CT - Google tag (manual views)**: Google tag destination G-11F1WR76KG; once per load as setup for the event tag. Automatic view and advertising settings are false; page_location/title/referrer and User-ID come from sanitized data-layer variables.
- **CT - GA4 approved events**: GA4 Event tag, destination G-11F1WR76KG, event name from ct_event_name, explicit parameter mappings, no ecommerce or user-provided data. Trigger only ct_event with ct_consent=granted, hostname cubetwin.ev.engineer and a closed event-name regex.
- **CT - Google identity update (no view)**: ct_identity updates user_id including null without a page view. This is an extension seam; no login flow currently exists.
- All variables use native Data Layer Variables. The application clears ct_params to null before each envelope, preventing version-2 nested-variable values from carrying over. No Custom JavaScript variables, Custom HTML or unsafe-eval requirement are introduced by the draft.
- Source context includes constant project/platform names; the draft omits these redundant constants from GA4 mappings. Other mappings plus User-ID total at most 25 populated parameters. The exact list is in the draft and event catalog. Never register User-ID as a custom dimension.

## Build variables

Set in the production build environment (an example also lives in apps/web/.env.example):

```dotenv
NEXT_PUBLIC_GTM_ID=GTM-KWCW77PM
GA_MEASUREMENT_ID=G-11F1WR76KG
SITE_URL=https://cubetwin.ev.engineer
VITE_CUBETWIN_HOSTED=1
ANALYTICS_GTM_REVIEWED=1
```

The requested NEXT_PUBLIC_GTM_ID name is deliberately supported through Vite's explicit build configuration; this repository is not Next.js. No Next.js dependency is appropriate. Dev builds, Vercel previews, loopback/private hostnames, non-HTTPS origins, package builds and navigator.webdriver traffic are disabled. A different public hostname requires updating SITE_URL and the GTM hostname filter. No query parameter or localStorage debug flag can turn on production collection.

## CSP and vendor configuration

The repository currently sets no Content-Security-Policy header. The loader copies an existing script nonce. If the deployment adds CSP, review Google's current CSP guidance and permit the intended GTM/GA endpoints without enabling broad unsafe-inline policies. Source scripts/styles are external modules. Test custom consent restrictions and blockers rather than weakening policy to hide failures.

## Manual production acceptance (not yet verified)

Use GTM Preview/Tag Assistant to inspect default denied consent before loader/network traffic; grant analytics only; verify one loader, initialization before events, sanitized page fields, no duplicate auto events, tab/back/forward behavior, identity null on logout in a future auth adapter, and withdrawal with no later collection. Inspect GA4 DebugView and Realtime for receipt in **the existing destination**, then remove debug flags and test artifacts. Re-test external referrals and acquisition: query attribution is intentionally discarded unless an explicit approved campaign vocabulary is added in future.

References: [Google consent setup](https://developers.google.com/tag-platform/security/guides/consent), [manual page views and Enhanced Measurement](https://developers.google.com/analytics/devguides/collection/ga4/views), [GTM CSP guidance](https://developers.google.com/tag-platform/security/guides/csp).
