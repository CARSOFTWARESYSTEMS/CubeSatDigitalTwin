// Build-time only: registry values are distilled into a small allowlist, never shipped as engine data.
import { ROUTES } from '../seo/routes';
import { SITE_LINKS } from '../../../../packages/experience/src/design/nav';
import { LESSONS } from '../../../../packages/experience/src/learn/curriculum';
import hardware from '../../../../spec/hardware/ct-ref-3u.hardware.json';
import coverage from '../../../../documentation/analytics/control-coverage.json';
import type { AnalyticsConfig } from '../../../../packages/analytics/src/types';
import { SIGN_IN_SITES } from '../auth/access';

/** Both CubeTwin hosts: one deployment, one platform, one GA4 property; reported under their own hostnames. */
export const PLATFORM_ORIGINS = SIGN_IN_SITES.map(s => `https://${s.host}`);

export const SEMANTIC_VALUES = ['cubetwin', 'home', 'platform', 'hardware', 'battery', 'keynote', 'research', 'documentation', 'about', 'contact', 'error', 'privacy',
  'spacecraft', 'orbit', 'attitude', 'battery-twin', 'eclipse-survival', 'mission-l1', 'coupled-thermal', 'attitude-dynamics', 'reference-cell',
  'completed', 'cancelled', 'failed', 'runtime_error', 'unhandled_rejection', 'simulation_failed', 'lesson_failed',
  'csv', 'json', 'zip', 'pdf', 'rotation', 'zoom', 'pan', 'playback', 'results', 'equation', 'chart', 'specifications', 'telemetry',
  'nominal', 'degraded-battery', 'nadir-science', 'reduced-load', 'discharge', 'charge', 'rest', 'pulse', 'orbit-load',
  'Hardware', 'Internal construction', 'Schematic', 'Mathematics', 'Behaviour', 'Firmware', 'Faults', 'Source', 'Verification', 'Overview', 'Specifications', 'Physics', 'Interfaces', 'Telemetry', 'Fidelity', 'References',
  ...Array.from({ length: 10 }, (_, i) => `keynote-chapter-${i + 1}`),
  'hero_platform', 'hero_keynote', 'hero_presentation', 'hero_concept_design', 'researcher_whatsapp', 'researcher_contact_page', 'fab_whatsapp',
  // Demo access (apps/web/src/auth/demoAnalytics.ts): the access status and the sign-in provider. Never an email or a URL.
  'signed_out', 'demo_required', 'granted', 'google'];
export function analyticsConfig(env: Record<string, string | undefined>, production: boolean, ctas: string[] = [], hosts: string[] = []): AnalyticsConfig {
  const containerId = env.NEXT_PUBLIC_GTM_ID?.trim() || 'GTM-KWCW77PM';
  if (!/^GTM-[A-Z0-9]+$/.test(containerId)) throw new Error('Invalid NEXT_PUBLIC_GTM_ID');
  const measurementId = env.GA_MEASUREMENT_ID?.trim() || 'G-11F1WR76KG'; // Observed in the supplied published container, 2026-12-09.
  if (!/^G-[A-Z0-9]{4,16}$/.test(measurementId)) throw new Error('Invalid GA_MEASUREMENT_ID');
  const raw = env.SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
  let origin = ''; try { origin = new URL(raw).origin; } catch {}
  const routes: AnalyticsConfig["routes"] = ROUTES.map(r => ({ path: r.path, title: r.title, category: r.kind, section: r.path === '/' ? 'home' : r.path.startsWith('/docs') ? 'documentation' : r.path.startsWith('/experiment') ? 'eclipse-survival' : r.path.startsWith('/subsystems') ? 'battery' : r.path.split('/')[1]!, module: LESSONS.find(l => r.path === `/research/${l.slug}`)?.id }));
  routes.push({ path: '/404', title: 'Page not found', category: 'error', section: 'error', module: undefined });
  return {
    enabled: production && env.VITE_CUBETWIN_HOSTED === '1' && env.VITE_CUBETWIN_PACKAGE !== '1'
      && (!env.VERCEL_ENV || env.VERCEL_ENV === 'production') && env.ANALYTICS_GTM_REVIEWED === '1',
    containerId, measurementId, origin, routes,
    origins: [...new Set([...(origin ? [origin] : []), ...PLATFORM_ORIGINS])],
    values: [...new Set([...SEMANTIC_VALUES, ...coverage.map(c => c.id), ...SITE_LINKS.map(l => l.cta), ...ctas, ...LESSONS.map(l => l.id),
      ...hardware.records.flatMap(r => [r.id, r.subsystem ?? '']), ...routes.map(r => r.section)])],
    externalHosts: [...new Set([...hosts, 'google.com', 'www.google.com', 'bing.com', 'www.bing.com', 'duckduckgo.com', 'chatgpt.com', 'perplexity.ai', 'gemini.google.com', 'claude.ai', 't.co', 'linkedin.com', 'www.linkedin.com', 'github.com', 'wa.me'])],
  };
}
