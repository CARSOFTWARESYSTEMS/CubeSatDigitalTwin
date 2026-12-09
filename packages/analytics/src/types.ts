import type { EventName } from "./events";
export interface EventParams {
  feature_name?: string; project_name?: string; platform_name?: string; module_name?: string; experiment_name?: string;
  simulation_type?: string; scenario_name?: string; component_name?: string; subsystem_name?: string; model_name?: string;
  interaction_type?: string; completion_status?: string; error_code?: string; file_type?: string; cta_id?: string;
  section_name?: string; duration_seconds?: number; percent_scrolled?: number; link_url?: string;
  /** Demo access: signed_out, demo_required or granted. */ access_status?: string;
  /** The sign-in provider ("google"); never an account. */ authentication_provider?: string;
}
export interface PageInfo { path: string; title: string; category: string; section: string; module?: string }
export interface AnalyticsConfig {
  enabled: boolean; containerId: string; measurementId: string;
  /** The canonical origin (SITE_URL). */ origin: string;
  /** Every origin of the one CubeTwin platform (cubetwin.ev.engineer, cubetwin.gamyaa.in): measured alike, each under its own hostname. */
  origins: string[];
  routes: PageInfo[]; values: string[]; externalHosts: string[];
}
export type Consent = "granted" | "denied" | "unknown";
export interface AnalyticsClient {
  track(event: EventName, params?: EventParams): void;
  page(): void;
  consent(value: Exclude<Consent, "unknown">): void;
  getConsent(): Consent;
  setUserId(id: string | null): void;
  feature(name: string): () => void;
  dispose(): void;
}
declare global {
  interface Window { dataLayer?: unknown[]; __ctAnalytics?: AnalyticsClient; }
}
