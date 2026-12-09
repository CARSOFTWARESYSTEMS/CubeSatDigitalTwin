import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { analyticsConfig } from '../apps/web/src/analytics/config';
import { EVENTS } from '../packages/analytics/src/events';
import { ROUTES } from '../apps/web/src/seo/routes';
import coverage from '../documentation/analytics/control-coverage.json';
const env = { SITE_URL: 'https://cubetwin.ev.engineer', VITE_CUBETWIN_HOSTED: '1', ANALYTICS_GTM_REVIEWED: '1' };
describe('analytics deployment configuration', () => {
  it('requires an explicit production review and excludes preview, dev and offline builds', () => {
    expect(analyticsConfig(env, true).enabled).toBe(true);
    expect(analyticsConfig({ ...env, ANALYTICS_GTM_REVIEWED: '0' }, true).enabled).toBe(false);
    expect(analyticsConfig({ ...env, VERCEL_ENV: 'preview' }, true).enabled).toBe(false);
    expect(analyticsConfig({ ...env, VITE_CUBETWIN_PACKAGE: '1' }, true).enabled).toBe(false);
    expect(analyticsConfig(env, false).enabled).toBe(false);
  });
  it('uses the verified IDs and rejects invalid configuration', () => {
    expect(analyticsConfig(env, true)).toMatchObject({ containerId: 'GTM-KWCW77PM', measurementId: 'G-11F1WR76KG' });
    expect(() => analyticsConfig({ ...env, NEXT_PUBLIC_GTM_ID: '<script>' }, true)).toThrow();
    expect(() => analyticsConfig({ ...env, GA_MEASUREMENT_ID: 'invented' }, true)).toThrow();
  });
  it('covers every public route and source control definition', () => {
    const c = analyticsConfig(env, true);
    for (const r of ROUTES) expect(c.routes.find(x => x.path === r.path)).toBeDefined();
    expect(new Set(coverage.map(r => r.id)).size).toBe(coverage.length);
    for (const r of coverage) { expect(r.annotated, `${r.file}:${r.line}`).toBe(true); expect(c.values).toContain(r.id); expect(EVENTS).toContain(r.event); }
  });
  it('creates an additive GTM draft with consent checks, an event allowlist and no raw URL variables', () => {
    const draft = JSON.parse(readFileSync('documentation/analytics/gtm-container-draft.json', 'utf8'));
    expect(draft.exportFormatVersion).toBe(2);
    const c = draft.containerVersion;
    expect(c.container.publicId).toBe('GTM-KWCW77PM');
    expect(c.tag).toHaveLength(3); for (const t of c.tag) expect(t.consentSettings.consentStatus).toBe('NEEDED');
    const serialized = JSON.stringify(c); expect(serialized).not.toMatch(/Click Text|Page URL|Form Text|email|phone|user_data/);
    expect(c.variable.find((v: any) => v.name === 'CT - Params').parameter).toContainEqual({ type: 'INTEGER', key: 'dataLayerVersion', value: '1' });
    for (const e of EVENTS) expect(serialized).toContain(e);
  });
});
