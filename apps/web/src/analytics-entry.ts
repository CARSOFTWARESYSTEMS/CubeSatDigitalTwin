import { createAnalytics } from '../../../packages/analytics/src/runtime';
import { eligible } from '../../../packages/analytics/src/privacy';
import { observeUI } from '../../../packages/analytics/src/dom';
import type { AnalyticsConfig } from '../../../packages/analytics/src/types';
import { consentUI } from './analytics/consent';
import './analytics/consent.css';
declare const __CT_ANALYTICS_CONFIG__: AnalyticsConfig;
const config = __CT_ANALYTICS_CONFIG__;
// One bootstrap outside React: survives lazy routes, static HTML and StrictMode, no hydration effects.
if (!window.__ctAnalytics && eligible(config, window)) {
  try {
    window.__ctAnalytics = createAnalytics(config);
    const stop = observeUI(window.__ctAnalytics);
    const remove = consentUI(window.__ctAnalytics);
    if (import.meta.hot) import.meta.hot.dispose(() => { stop(); remove(); window.__ctAnalytics?.dispose(); delete window.__ctAnalytics; });
  } catch { /* Analytics blocked: the application remains fully usable. */ }
}
