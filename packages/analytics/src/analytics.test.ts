// @vitest-environment jsdom
// @vitest-environment-options {"url":"https://cubetwin.ev.engineer/"}
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAnalytics } from './runtime';
import { eligible, sanitize, safeUrl, CONSENT_KEY, CONSENT_MAX_AGE } from './privacy';
import { observeUI } from './dom';
import { trackOperation } from './index';
import type { AnalyticsClient, AnalyticsConfig, EventParams } from './types';
const config: AnalyticsConfig = { enabled: true, containerId: 'GTM-KWCW77PM', measurementId: 'G-11F1WR76KG', origin: 'https://cubetwin.ev.engineer', origins: ['https://cubetwin.ev.engineer', 'https://cubetwin.gamyaa.in'],
  routes: [{ path: '/', title: 'Home', category: 'home', section: 'home' }, { path: '/platform', title: 'Platform', category: 'app', section: 'platform' }, { path: '/research/example', title: 'Study', category: 'research', section: 'research' }],
  values: ['home', 'platform', 'research', 'battery', 'chart', 'csv', 'completed', 'simulation_failed', 'runtime_error'], externalHosts: ['wa.me', 'github.com'] };
let client: AnalyticsClient;
const events = (name?: string) => (window.dataLayer ?? []).filter((x: any) => x?.event === 'ct_event' && (!name || x.ct_event_name === name)) as any[];
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-09T00:00:00Z')); history.replaceState(null, '', '/'); localStorage.clear(); document.head.innerHTML = ''; document.body.innerHTML = ''; delete window.dataLayer; Object.defineProperty(document, 'hidden', { configurable: true, value: false }); client = createAnalytics(config); window.__ctAnalytics = client; });
afterEach(() => { client.dispose(); delete window.__ctAnalytics; vi.useRealTimers(); });
describe('consent and initialization', () => {
  it('queues denial before any loader, no events before consent and no replay of denied actions', () => {
    client.track('feature_use', { feature_name: 'battery' }); client.page();
    expect(events()).toHaveLength(0); expect(document.querySelectorAll('#cubetwin-gtm')).toHaveLength(0);
    expect(Array.from(window.dataLayer![0] as any)).toEqual(['consent', 'default', expect.objectContaining({ analytics_storage: 'denied', ad_storage: 'denied' })]);
    client.consent('denied'); expect(events()).toHaveLength(0);
    client.consent('granted'); expect(events('page_view')).toHaveLength(1); expect(events('feature_use')).toHaveLength(0);
  });
  it('loads once across repeated consent and page calls', () => {
    client.consent('granted'); client.consent('granted'); client.page(); client.page();
    expect(document.querySelectorAll('#cubetwin-gtm')).toHaveLength(1); expect(events('page_view')).toHaveLength(1);
    expect(document.querySelector<HTMLScriptElement>('#cubetwin-gtm')!.async).toBe(true);
  });
  it('reuses valid consent, ignores expired, future or malformed preferences', () => {
    client.dispose(); localStorage.setItem(CONSENT_KEY, JSON.stringify({ value: 'granted', at: Date.now() - CONSENT_MAX_AGE - 1 }));
    client = createAnalytics(config); expect(client.getConsent()).toBe('unknown'); client.dispose();
    localStorage.setItem(CONSENT_KEY, '{bad'); client = createAnalytics(config); expect(client.getConsent()).toBe('unknown'); client.dispose();
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ value: 'granted', at: Date.now() }));
    client = createAnalytics(config); expect(client.getConsent()).toBe('granted'); expect(events('page_view')).toHaveLength(1);
  });
  it('withdraws, clears the ID and suppresses subsequent events', () => {
    client.consent('granted'); client.setUserId('0123456789abcdef0123456789abcdef');
    // jsdom intentionally does not implement reload; inspect the immediate disable path.
    client.consent('denied'); const count = events().length; client.track('feature_use');
    expect((window as any)['ga-disable-G-11F1WR76KG']).toBe(true); expect(events()).toHaveLength(count);
    expect(JSON.parse(localStorage.getItem(CONSENT_KEY)!).value).toBe('denied');
  });
  it('continues working if storage or a vendor dataLayer throws', () => {
    const storage = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw Error('blocked'); });
    window.dataLayer = []; window.dataLayer.push = () => { throw Error('vendor'); };
    expect(() => client.consent('granted')).not.toThrow(); expect(() => client.track('feature_use')).not.toThrow(); storage.mockRestore();
  });
});
describe('navigation and engagement', () => {
  it('handles path navigation once, ignores query/hash changes, follows back/forward events', async () => {
    client.consent('granted'); history.pushState(null, '', '/platform?email=private@example.com#secret'); await Promise.resolve();
    client.page(); history.replaceState(null, '', '/platform?ws=hardware#battery'); await Promise.resolve();
    window.dispatchEvent(new PopStateEvent('popstate')); expect(events('page_view')).toHaveLength(2);
    history.replaceState(null, '', '/'); window.dispatchEvent(new PopStateEvent('popstate')); await Promise.resolve();
    expect(events('page_view')).toHaveLength(3); expect(events('page_view')[2].ct_params.page_referrer).toBe(config.origin + '/platform');
    expect(JSON.stringify(window.dataLayer)).not.toMatch(/private@example|secret|ws=hardware/);
  });
  it('records unknown routes as 404 and maps legacy routes without leaking path segments', async () => {
    client.consent('granted'); history.pushState(null, '', '/research/private@example.com'); await Promise.resolve();
    expect(events('page_view').at(-1).ct_params.page_path).toBe('/404');
    history.pushState(null, '', '/lesson/example'); await Promise.resolve(); expect(events('page_view').at(-1).ct_params.page_path).toBe('/research/example');
  });
  it('attributes old-page engagement correctly and excludes idle and hidden time', async () => {
    client.consent('granted'); vi.advanceTimersByTime(60_000);
    history.pushState(null, '', '/platform'); await Promise.resolve();
    expect(events('page_engagement')[0].ct_params).toMatchObject({ page_path: '/', duration_seconds: 30 });
    vi.advanceTimersByTime(5000); Object.defineProperty(document, 'hidden', { configurable: true, value: true }); document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(60_000); Object.defineProperty(document, 'hidden', { configurable: true, value: false }); document.dispatchEvent(new Event('visibilitychange'));
    vi.advanceTimersByTime(2000); window.dispatchEvent(new Event('pagehide'));
    const times = events('page_engagement').filter(e => e.ct_params.page_path === '/platform').map(e => e.ct_params.duration_seconds);
    expect(times).toEqual([5, 2]); window.dispatchEvent(new Event('pagehide')); expect(events('page_exit')).toHaveLength(1);
  });
  it('summarizes feature engagement and releases observers/history wrappers on disposal', () => {
    client.consent('granted'); const close = client.feature('battery'); vi.advanceTimersByTime(4000); close(); close();
    expect(events('feature_close').filter(e => e.ct_params.feature_name === 'battery')).toHaveLength(1);
    expect(events('feature_close').at(-1).ct_params.duration_seconds).toBe(4);
    client.dispose(); const count = events().length; client.page(); window.dispatchEvent(new Event('popstate')); expect(events()).toHaveLength(count);
  });
});
describe('privacy and identity', () => {
  it('drops unapproved keys, arbitrary identifiers, results, search terms and nonfinite numbers', () => {
    expect(sanitize({ feature_name: 'private@example.com', error_code: 'token-secret', duration_seconds: Infinity, result: { secret: 5 }, email: 'private@example.com', search_term: 'my research' } as EventParams, config)).toEqual({});
    expect(sanitize({ component_name: 'battery', duration_seconds: 2.221, percent_scrolled: 90 }, config)).toEqual({ component_name: 'battery', duration_seconds: 2.22, percent_scrolled: 90 });
  });
  it('sanitizes credentials, queries, fragments, external paths and unknown hosts', () => {
    expect(safeUrl('/platform?token=secret#credentials', config)).toBe(config.origin + '/platform');
    expect(safeUrl('https://wa.me/919999999999?text=secret', config)).toBe('https://wa.me/');
    for (const u of ['mailto:private@example.com', 'https://user:pass@github.com/', 'https://private.example/secret', 'javascript:alert(1)']) expect(safeUrl(u, config)).toBe('');
  });
  it('accepts opaque IDs only, clears identity immediately and never persists it', () => {
    client.consent('granted'); client.setUserId('private@example.com'); client.track('feature_use'); expect(events().at(-1).ct_user_id).toBeNull();
    client.setUserId('0123456789abcdef0123456789abcdef'); vi.advanceTimersByTime(300); client.track('feature_use'); expect(events().at(-1).ct_params.auth_state).toBe('authenticated');
    client.setUserId(null); vi.advanceTimersByTime(300); client.track('feature_use'); expect(events().at(-1).ct_user_id).toBeNull();
    expect(JSON.stringify(localStorage)).not.toContain('0123456789abcdef');
  });
  it('excludes dev builds, wrong origins and automated traffic', () => {
    expect(eligible({ ...config, enabled: false }, window)).toBe(false); expect(eligible({ ...config, origin: 'https://other.example', origins: ['https://other.example'] }, window)).toBe(false);
    Object.defineProperty(navigator, 'webdriver', { configurable: true, value: true }); expect(eligible(config, window)).toBe(false);
    Object.defineProperty(navigator, 'webdriver', { configurable: true, value: false });
  });
});
describe('events and controls', () => {
  it('deduplicates handlers and bounds bursts without blocking page views', () => {
    client.consent('granted'); for (let i = 0; i < 1000; i++) client.track('feature_use', { feature_name: 'battery' }); expect(events('feature_use')).toHaveLength(1);
    for (let i = 0; i < 200; i++) { vi.advanceTimersByTime(251); client.track('feature_use'); }
    expect(events('feature_use').length).toBeLessThanOrEqual(120);
  });
  it('debounces input without copying its value and ignores private controls', () => {
    client.consent('granted'); const stop = observeUI(client);
    document.body.innerHTML = '<input data-analytics-id="battery" data-analytics-event="parameter_change" type="number"><div data-analytics-private><button data-analytics-id="battery" data-analytics-event="feature_use">Secret</button></div>';
    const input = document.querySelector('input')!; for (let i = 0; i < 10; i++) { input.value = String(i); input.dispatchEvent(new Event('input', { bubbles: true })); }
    vi.advanceTimersByTime(600); expect(events('parameter_change')).toHaveLength(1); expect(events('parameter_change')[0].ct_params).not.toHaveProperty('value');
    document.querySelector('button')!.click(); expect(events('feature_use')).toHaveLength(0); stop();
  });
  it('ignores a private control that its own click removes', () => {
    // As a React re-render does: the page's handler runs before the document's and detaches the clicked button.
    client.consent('granted'); const stop = observeUI(client);
    document.body.innerHTML = '<dialog open data-analytics-private><div id="panel"><button data-analytics-id="demo-dialog-whatsapp" data-analytics-event="demo_whatsapp_clicked">Request</button></div></dialog><button data-analytics-id="battery" data-analytics-event="feature_use">Open</button>';
    const panel = document.getElementById('panel')!;
    panel.addEventListener('click', () => { panel.innerHTML = '<p>Sent?</p>'; });
    document.querySelector<HTMLButtonElement>('#panel button')!.click();
    expect(events('demo_whatsapp_clicked')).toHaveLength(0);
    document.querySelector<HTMLButtonElement>('button[data-analytics-id="battery"]')!.click();
    expect(events('feature_use')).toHaveLength(1);
    stop();
  });
  it('preserves operation result/promise identity, records success/failure, never forwards error messages', async () => {
    client.consent('granted'); const promise = Promise.resolve({ secretResult: 5 }); expect(trackOperation(() => promise, 'battery')).toBe(promise); await promise; await Promise.resolve();
    expect(events('simulation_complete')).toHaveLength(1);
    expect(() => trackOperation(() => { throw new Error('private@example.com'); }, 'battery')).toThrow();
    expect(events('simulation_error')).toHaveLength(1); expect(JSON.stringify(window.dataLayer)).not.toMatch(/secretResult|private@example/);
  });
});
