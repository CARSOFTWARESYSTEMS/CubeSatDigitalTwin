import { useEffect, useRef } from 'react';
import { trackEvent } from './index';
import type { EventName, EventParams } from './index';
/** State transitions only; caller parameters must contain registry identifiers, never results. */
export function useAnalyticsEvent(event: EventName, params: EventParams, active = true) {
  const key = JSON.stringify(params);
  useEffect(() => {
    if (!active) return;
    const send = () => trackEvent(event, JSON.parse(key) as EventParams);
    send(); window.addEventListener('cubetwin:consent', send);
    return () => window.removeEventListener('cubetwin:consent', send);
  }, [event, key, active]);
}
export function useAnalyticsFeature(name: string, active = true) {
  useEffect(() => {
    if (!active) return;
    let close = () => {};
    const start = () => { close(); close = window.__ctAnalytics?.feature(name) ?? (() => {}); };
    start(); window.addEventListener('cubetwin:consent', start);
    return () => { close(); window.removeEventListener('cubetwin:consent', start); };
  }, [name, active]);
}
export function useAnalyticsToggle(on: boolean, enabledEvent: EventName, disabledEvent: EventName) {
  const previous = useRef(on);
  useEffect(() => { if (previous.current !== on) trackEvent(on ? enabledEvent : disabledEvent); previous.current = on; }, [on, enabledEvent, disabledEvent]);
}
export const useAnalytics = () => ({ trackEvent });
