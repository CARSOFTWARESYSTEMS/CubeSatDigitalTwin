# Analytics event catalog

65 allowed names; 59 currently instrumented and 6 reserved for absent workflows or separate contracts. No names are generated from data. All events pass through the ct_event envelope to the single GA4 Event tag. Reserved support is not a claim that these features exist.

| Event | Status | Meaning / source |
|---|---|---|
| `page_view` | Instrumented | The centralized page controller; after consent, path navigation or restored page. |
| `page_engagement` | Instrumented | Incremental visible, non-idle time at visibility loss/navigation/pagehide. |
| `page_exit` | Instrumented | Best-effort pagehide; not a guaranteed browser-close or session-end signal. |
| `scroll_depth` | Instrumented | Once per page visit for 25/50/75/90/100 percent thresholds. |
| `feature_open` | Instrumented | Page/view/component lifetime or a meaningfully used annotated control. |
| `feature_use` | Instrumented | Annotated button/control activation. |
| `feature_close` | Instrumented | Summarized active feature duration; intervals can overlap. |
| `cta_click` | Instrumented | Approved source-owned data-cta identifiers, including contact initiation. |
| `navigation_click` | Instrumented | Internal links; sanitized destination. |
| `tab_select` | Instrumented | Annotated tab or inspector tab selection. |
| `section_view` | Instrumented | Important sections or Keynote chapters; bounded source identifiers. |
| `search` | Instrumented | Debounced hardware search usage, with no search term or text length. |
| `filter_apply` | Reserved; not emitted | No distinct filter UI beyond annotated parameter/view controls; available for future filters. |
| `view_mode_change` | Instrumented | Annotated view controls and X-ray transition. |
| `fullscreen_enter` | Instrumented | Actual native fullscreen entry or fallback pinned entry. |
| `fullscreen_exit` | Instrumented | Actual native fullscreen exit or fallback pinned exit. |
| `file_download` | Instrumented | Linked asset click or CSV/JSON blob export initiation; not successful saving. |
| `outbound_click` | Instrumented | HTTP(S) external links; approved origins only, no external paths. |
| `login` | Reserved; not emitted | Sign-in exists (Google through the Intern2026 login hosts) and is measured by demo_login_started/demo_login_success. |
| `sign_up` | Reserved; not emitted | No registration system: accounts are Google accounts, access is granted in Intern2026. |
| `logout` | Instrumented | "Use another account" on the sign-in gate (signs out of this host and returns to the page). |
| `share` | Reserved; not emitted | No native share workflow. |
| `app_error` | Instrumented | Fixed error code from runtime/rejection/error-boundary, never error messages. |
| `digital_twin_open` | Instrumented | Platform or battery page opened. |
| `simulation_start` | Instrumented | Uncached mission/attitude/coupled worker or battery computation initiated. |
| `simulation_pause` | Instrumented | Shared timeline playback paused (simulation_type=playback). |
| `simulation_resume` | Instrumented | Shared timeline playback started/resumed; not a fresh computation. |
| `simulation_complete` | Instrumented | Computation completed; duration is elapsed compute time. |
| `simulation_reset` | Instrumented | Shared timeline returned to its start; no re-computation implied. |
| `simulation_error` | Instrumented | Computation failed; fixed simulation_failed code. |
| `experiment_open` | Instrumented | Flagship experiment page opened. |
| `experiment_start` | Instrumented | Flagship/battery run request, including initial/default calculations. |
| `experiment_complete` | Instrumented | Flagship/battery result produced; not a flight/safety claim or automatically a key event. |
| `experiment_result_view` | Instrumented | Chart enters view; no result values. |
| `experiment_export` | Instrumented | CSV/JSON export initiated, type and experiment only. |
| `parameter_change` | Instrumented | Debounced named control definition; parameter values deliberately excluded. |
| `fault_scenario_select` | Instrumented | Spacecraft scenario selector; no confidential run configuration. |
| `research_topic_view` | Instrumented | Published study page opened. |
| `equation_view` | Instrumented | Display equation becomes visible; no formula/input serialization. |
| `model_3d_open` | Instrumented | Interactive 3D controls mounted (spacecraft, orbit or attitude). |
| `model_3d_interact` | Instrumented | Completed non-rotation/zoom gesture. |
| `model_3d_rotate` | Instrumented | Completed camera rotation gesture; no coordinates. |
| `model_3d_zoom` | Instrumented | Completed camera zoom gesture; no coordinates. |
| `component_select` | Instrumented | Source registry assembly/component selected in lab, explorer or battery twin. |
| `subsystem_select` | Instrumented | Source registry subsystem selected. |
| `subcomponent_select` | Instrumented | Source registry minor part selected. |
| `component_inspect` | Instrumented | Selected hardware inspector opened; component identity only. |
| `exploded_view_enable` | Instrumented | Exploded mode crosses from zero to nonzero. |
| `exploded_view_disable` | Instrumented | Exploded mode returns to zero. |
| `cutaway_view_enable` | Instrumented | Hardware internal cutaway enabled. |
| `cutaway_view_disable` | Instrumented | Hardware internal cutaway disabled. |
| `hotspot_select` | Reserved; not emitted | Selection is represented by component/subcomponent events; no separate hotspot product. |
| `technical_spec_view` | Instrumented | Inspector Specifications tab visible. |
| `animation_play` | Instrumented | Hardware replay/spin or Keynote autoplay enabled. |
| `animation_pause` | Instrumented | Hardware replay/spin or Keynote autoplay stopped. |
| `animation_complete` | Reserved; not emitted | No one-shot animation completion contract; playback loops are not experiments. |
| `telemetry_view` | Instrumented | Inspector Telemetry tab visible. |
| `chart_interact` | Instrumented | Deliberate chart click; not pointer-hover samples. |
| `study_complete` | Instrumented | Explicit enabled Mark study complete control after the existing knowledge check. |
| `demo_login_started` | Instrumented | Login on the sign-in gate of an interactive page; access_status=signed_out. |
| `demo_login_success` | Instrumented | That Login came back signed in (first session answer on the page it left from); access_status demo_required or granted. |
| `demo_access_modal_viewed` | Instrumented | The Request Demo Access dialog opened offering the request (by itself once per page per tab, or from the card). |
| `demo_whatsapp_clicked` | Instrumented | Request Demo Access via WhatsApp (or Open WhatsApp again). Opening WhatsApp, not sending: no event claims a message was sent. |
| `demo_website_returned` | Instrumented | Back on the page after WhatsApp opened (tab visible/focused again, back/forward cache, or a reload). |
| `demo_access_granted` | Instrumented | Access found for a page this browser had requested within 30 days; once. |

## Context and parameters

Every envelope contains registry page_location/path/title/category/section, module, constant project/platform names, a sanitized previous page/referrer, auth_state and a separate nullable ct_user_id. Events may add feature_name, experiment_name, simulation_type, scenario_name, component_name, subsystem_name, model_name, interaction_type, completion_status, error_code, file_type, cta_id, section_name, duration_seconds, percent_scrolled or sanitized link_url. Demo-access events add access_status (signed_out, demo_required, granted), authentication_provider (google) and platform_name, set to the page's section (platform, hardware, battery, keynote, research, eclipse-survival). String values outside the build allowlist and all undeclared fields are dropped. page_location carries the host the page was visited on (cubetwin.ev.engineer or cubetwin.gamyaa.in).

The GTM draft maps 27 page/context/event fields plus User-ID. The constant project name remains local; platform_name is mapped because demo-access events give it the page's section. No individual IDs, result numbers, user inputs, filenames, DOM text or error strings are registered as dimensions. See GA4_REPORTING_GUIDE.md for the smaller recommended custom-definition set.

`feature_name` on generic controls identifies a source widget definition, contextualized by page/module. It is not a unique DOM instance ID. `duration_seconds` is interpreted by event type, not summed across event types. Data-layer ct_params is cleared before each event to avoid stale optional fields in GTM. Default simulation runs and user-triggered recomputation both count as computation; only explicit study completion is presently recommended as a key event.
