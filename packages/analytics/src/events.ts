/** Event names are a closed vocabulary. No dynamic names or engine payloads. */
export const EVENTS = [
  "page_view", "page_engagement", "page_exit", "scroll_depth", "feature_open", "feature_use", "feature_close",
  "cta_click", "navigation_click", "tab_select", "section_view", "search", "filter_apply", "view_mode_change",
  "fullscreen_enter", "fullscreen_exit", "file_download", "outbound_click", "login", "sign_up", "logout", "share", "app_error",
  "digital_twin_open", "simulation_start", "simulation_pause", "simulation_resume", "simulation_complete", "simulation_reset", "simulation_error",
  "experiment_open", "experiment_start", "experiment_complete", "experiment_result_view", "experiment_export", "parameter_change", "fault_scenario_select",
  "research_topic_view", "equation_view", "model_3d_open", "model_3d_interact", "model_3d_rotate", "model_3d_zoom",
  "component_select", "subsystem_select", "subcomponent_select", "component_inspect", "exploded_view_enable", "exploded_view_disable",
  "cutaway_view_enable", "cutaway_view_disable", "hotspot_select", "technical_spec_view", "animation_play", "animation_pause", "animation_complete",
  "telemetry_view", "chart_interact", "study_complete",
  // Sign-in and the WhatsApp demo-access request (apps/web/src/auth). No event says a request was sent: Click-to-Chat reports nothing back.
  "demo_login_started", "demo_login_success", "demo_access_modal_viewed", "demo_whatsapp_clicked", "demo_website_returned", "demo_access_granted",
] as const;
export type EventName = typeof EVENTS[number];
export const PARAMS = ["feature_name", "project_name", "platform_name", "module_name", "experiment_name", "simulation_type", "scenario_name",
  "component_name", "subsystem_name", "model_name", "interaction_type", "completion_status", "error_code", "file_type", "cta_id",
  "section_name", "duration_seconds", "percent_scrolled", "link_url", "access_status", "authentication_provider"] as const;
