import { EVENTS, type EventName } from './events';
import type { AnalyticsClient } from './types';
/** Declarative event delegation, shared by React pages and prerendered HTML. Never reads input values. */
export function observeUI(client: AnalyticsClient, d: Document = document): () => void {
  const cleanups: (() => void)[] = [];
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const w = d.defaultView!;
  let activeFeature = "", endFeature = () => {};
  const listen = (name: string, fn: EventListener, capture = false) => { d.addEventListener(name, fn, capture); cleanups.push(() => d.removeEventListener(name, fn, capture)); };
  const element = (e: Event) => e.target instanceof Element ? e.target : null;
  const emitControl = (el: Element) => {
    const event = el.getAttribute('data-analytics-event') as EventName;
    const feature_name = el.getAttribute('data-analytics-id') ?? '';
    if (EVENTS.includes(event)) {
      client.track(event, { feature_name });
      if (feature_name !== activeFeature && client.getConsent() === "granted") { endFeature(); activeFeature = feature_name; endFeature = client.feature(feature_name); }
    }
  };
  // Decided as the click starts, before the page's own handlers run: one may re-render the clicked control away,
  // and a detached element has no private ancestor left to find.
  let privateClick: Element | null = null;
  listen('click', e => { const target = element(e); privateClick = target?.closest('[data-analytics-private]') ? target : null; }, true);
  listen('click', e => {
    if (client.getConsent() !== 'granted') return;
    const target = element(e); if (!target || target === privateClick || target.closest('[data-analytics-private]')) return;
    const el = target.closest('[data-analytics-id]');
    if (el && !el.matches('input, select, summary') && !el.matches(':disabled')) emitControl(el);
    const link = target.closest<HTMLAnchorElement>('a[href]');
    const cta = target.closest('[data-cta]')?.getAttribute('data-cta');
    if (cta) client.track('cta_click', { cta_id: cta });
    if (link) {
      const u = new URL(link.href, w.location.href);
      if (link.hasAttribute('download') || /\.(pdf|csv|json|zip)$/i.test(u.pathname)) {
        const ext = u.pathname.match(/\.(pdf|csv|json|zip)$/i)?.[1]?.toLowerCase();
        client.track('file_download', { link_url: link.href, file_type: ext });
      } else if (/^https?:$/.test(u.protocol)) client.track(u.origin === w.location.origin ? 'navigation_click' : 'outbound_click', { link_url: link.href });
      // mailto/tel/WhatsApp contents are never copied into events. CTA identifiers suffice.
    }
  });
  const change = (e: Event) => {
    const el = element(e)?.closest('[data-analytics-id]');
    if (!el || el.closest('[data-analytics-private]') || !el.matches('input, select') || client.getConsent() !== 'granted') return;
    const id = el.getAttribute('data-analytics-id')!;
    const key = id; clearTimeout(timers.get(key));
    timers.set(key, setTimeout(() => { timers.delete(key); emitControl(el); }, el.matches('[type=range], [type=number], [type=search]') ? 600 : 0));
  };
  listen('input', change); listen('change', change);
  listen('toggle', e => { const el = element(e); if (el instanceof HTMLDetailsElement && el.open) { const summary = el.querySelector('summary[data-analytics-id]'); if (summary) emitControl(summary); } }, true);
  listen('fullscreenchange', () => client.track(d.fullscreenElement ? 'fullscreen_enter' : 'fullscreen_exit'));
  const seen = new Set<string>();
  const observe = (root: Element) => {
    const list = [...(root.matches('[data-analytics-section], [data-analytics-view]') ? [root] : []), ...root.querySelectorAll('[data-analytics-section], [data-analytics-view]')];
    list.forEach(el => observer?.observe(el));
  };
  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting || client.getConsent() !== 'granted') continue;
      const el = entry.target, id = el.getAttribute('data-analytics-section') ?? el.getAttribute('data-analytics-id') ?? '';
      const event = (el.getAttribute('data-analytics-view') ?? 'section_view') as EventName;
      const key = `${w.location.pathname}:${event}:${id}`;
      if (!seen.has(key) && EVENTS.includes(event)) { seen.add(key); client.track(event, { section_name: id }); }
      observer?.unobserve(el);
    }
  }, { threshold: 0.15 });
  const refresh = () => { if (client.getConsent() === 'granted') observe(d.body); };
  w.addEventListener('cubetwin:consent', refresh); refresh();
  // Inspect new elements only. Character data, transforms, classes and telemetry attributes are ignored.
  const mutation = new MutationObserver(records => {
    if (client.getConsent() !== 'granted') return;
    for (const record of records) for (const node of record.addedNodes) if (node instanceof Element) observe(node);
  });
  mutation.observe(d.body, { childList: true, subtree: true });
  return () => { endFeature(); cleanups.forEach(f => f()); timers.forEach(clearTimeout); mutation.disconnect(); observer?.disconnect(); w.removeEventListener('cubetwin:consent', refresh); };
}
