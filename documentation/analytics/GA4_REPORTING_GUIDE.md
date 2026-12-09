# GA4 reporting guide

Use the existing GA4 property receiving G-11F1WR76KG for both CubeTwin domains, `cubetwin.ev.engineer` and `cubetwin.gamyaa.in`: one platform, one property. No dashboard, property or user category has been created. Reports below are setup instructions; actual production receipt and report configuration remain unverified.

## Both domains

Every report combines the two domains by default. For a per-domain view add the standard **Hostname** dimension (or a comparison "Hostname exactly matches cubetwin.gamyaa.in"); the application reports each page under the host it was visited on. Page path stays the same on both, so per-page reports need no mapping. Cross-domain continuity relies on the GA4 domain list and unwanted-referral list (GTM_CONFIGURATION_GUIDE.md, step 7) and, for signed-in visitors, on User-ID.

## Definitions to register

Prefer standard GA4 fields for users, new/returning visitors, sessions, engagement, landing pages, page location/title, source/medium/channel, device, browser, OS and approximate geography. Do not create substitutes or fingerprint users.

Start with event-scoped custom dimensions: **page_category, module_name, feature_name, experiment_name, simulation_type, component_name, interaction_type, completion_status, error_code**. Add **page_section, section_name, subsystem_name, model_name, cta_id, file_type, auth_state** only when the corresponding report is used. For demo access add **access_status**, **platform_name** and, if useful, **authentication_provider**. These values are finite source registries. auth_state is "authenticated" for events sent while a signed-in visitor's User-ID is set, "anonymous" otherwise (the page_view of a gated page is sent before the session answers, so it may still read anonymous). Turn on **User-ID** in the reporting identity (Admin → Reporting identity → Blended) to count signed-in people once across devices and domains. Do not register user_id, raw URLs, file names, inputs or numeric run IDs.

Register **duration_seconds** as an event-scoped custom metric with seconds as its unit. Use it only with the relevant event filter: page_engagement is an incremental active-time summary, feature_close is one feature interval, simulation_complete is wall-clock compute duration. They measure different things. **percent_scrolled** may be a custom dimension for bucket counts (25, 50, 75, 90, 100); it is not a sum metric. Do not sum overlapping feature intervals into session duration. GA4's own engagement metric has different semantics from the custom 30-second activity cutoff.

## Reports and explorations

| View | Setup |
|---|---|
| Website overview | Standard Acquisition and Engagement reports: active/new/returning users, sessions, engaged sessions, views, engagement, channels, countries/cities and devices |
| Pages | Pages and screens with Page path/title; Landing page report for entry; Path Exploration for navigation and last observed page; page_exit is best-effort, never a guaranteed tab-close counter |
| Features | Free-form exploration: rows feature_name, columns page path/module_name, values event count and total users; filter feature_use/feature_open/feature_close. Join the source inventory conceptually to identify features with zero recorded usage; GA4 does not list never-used features automatically |
| Research | module_name plus research_topic_view, study_complete and page_engagement; compare studies by users and active time. Page section/section_name separates stages and chapters |
| Hardware | component_name/subsystem_name and component_select/subcomponent_select/component_inspect/technical_spec_view/telemetry_view; avoid registering each component as its own event |
| Simulation | simulation_type and start/complete/error events; compute runs exclude cache hits. Completion/start ratios are approximate because deduplication, consent changes, navigation and rate limits can drop observations |
| Experiments | experiment_name plus start/complete/result_view/export. Default auto-runs are included in execution counts; compare with user control activity before interpreting intent or conversion |
| Users | User Explorer uses GA's pseudonymous IDs and the opaque User-ID after consent. No names or personal lookup. Compare auth_state authenticated vs anonymous; new vs returning is GA4's own dimension |
| Demo access | Funnel: demo_login_started → demo_login_success (access_status demo_required) → demo_access_modal_viewed → demo_whatsapp_clicked → demo_website_returned → demo_access_granted, broken down by platform_name and Hostname. demo_login_success with access_status granted is a member signing in. There is no "sent" step: WhatsApp reports nothing back |

## Funnels and key events

- Research: home page_view → research page_view → research_topic_view → digital_twin_open → feature_use → study_complete or an inspected experiment result.
- Engineering: digital_twin_open → component_inspect → parameter_change → simulation_complete → experiment_result_view → experiment_export. Order is exploratory: auto-runs and visitors entering deep links can skip steps.
- Business: project discovery → Keynote page_view/section_view → contact CTA. There is no enquiry submission endpoint, so **do not label a contact click as a successful enquiry**.
- Acquisition: visit → CTA → demo_login_started → demo_login_success → platform usage → returning visitor.
- Demo access: as in the table above. demo_access_granted is the closest observable outcome of a request (it fires once when a browser that opened a request later finds access); a candidate key event once the owner agrees.

Use open Funnel Exploration to understand entry at intermediate steps; use closed funnels only for defined tasks. For abandonment, report the users with an observed start but no observed completion in the chosen window, with the measurement caveats. Do not treat a browser closing or a blocked script as a confirmed failure.

The strongest currently supported research key event is **study_complete**, emitted only by the explicit enabled completion control. Do not make every click, page view or automatically completed default simulation a key event. Decide whether report-export initiation is an approved research outcome before marking experiment_export. Do not change unrelated existing property key events without review.

## Retention and access

Before activation, record the property owner and reporting viewers, enforce least-privilege access, and confirm a suitable event-level retention period (start with two months unless an approved research need calls for longer). Retention, deletion-request handling, internal-traffic filters and report sharing require owner configuration; their current settings were not inspectable from the public container. Do not claim they are already configured.
