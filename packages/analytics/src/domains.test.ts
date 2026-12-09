// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://cubetwin.gamyaa.in/"}
// Both CubeTwin hosts are one platform: one container and GA4 property, each page reported under the
// hostname it was visited on (GA4's Hostname dimension), links between the hosts treated as internal.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAnalytics } from './runtime';
import { eligible, safeUrl } from './privacy';
import type { AnalyticsClient, AnalyticsConfig } from './types';

const config: AnalyticsConfig = { enabled: true, containerId: 'GTM-KWCW77PM', measurementId: 'G-11F1WR76KG',
  origin: 'https://cubetwin.ev.engineer', origins: ['https://cubetwin.ev.engineer', 'https://cubetwin.gamyaa.in'],
  routes: [{ path: '/', title: 'Home', category: 'home', section: 'home' }, { path: '/platform', title: 'Platform', category: 'app', section: 'platform' }],
  values: ['home', 'platform'], externalHosts: ['wa.me'] };
let client: AnalyticsClient;
const events = (name?: string) => (window.dataLayer ?? []).filter((x: any) => x?.event === 'ct_event' && (!name || x.ct_event_name === name)) as any[];

beforeEach(() => {
  vi.useFakeTimers(); history.replaceState(null, '', '/platform'); localStorage.clear(); delete window.dataLayer;
  Object.defineProperty(navigator, 'webdriver', { configurable: true, value: false });
  client = createAnalytics(config);
});
afterEach(() => { client.dispose(); vi.useRealTimers(); });

describe('cubetwin.gamyaa.in, the same platform as cubetwin.ev.engineer', () => {
  it('is measured', () => {
    expect(eligible(config, window)).toBe(true);
    expect(eligible({ ...config, origins: ['https://cubetwin.ev.engineer'] }, window)).toBe(false);
  });
  it('reports its pages under its own hostname', () => {
    client.consent('granted');
    expect(events('page_view')[0].ct_params.page_location).toBe('https://cubetwin.gamyaa.in/platform');
    expect(events('page_view')[0].ct_params.page_path).toBe('/platform');
  });
  it('treats links between the two hosts as internal, without queries or credentials', () => {
    expect(safeUrl('https://cubetwin.ev.engineer/platform?token=x#y', config, 'https://cubetwin.gamyaa.in')).toBe('https://cubetwin.ev.engineer/platform');
    expect(safeUrl('/platform?_gl=1*abc', config, 'https://cubetwin.gamyaa.in')).toBe('https://cubetwin.gamyaa.in/platform');
    expect(safeUrl('https://cubetwin.gamyaa.in/unknown', config, 'https://cubetwin.gamyaa.in')).toBe('https://cubetwin.gamyaa.in/404');
  });
});
