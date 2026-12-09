import { createAnalytics } from '../../../packages/analytics/src/runtime';
import { eligible } from '../../../packages/analytics/src/privacy';
import { observeUI } from '../../../packages/analytics/src/dom';
import type { AnalyticsConfig } from '../../../packages/analytics/src/types';
import { consentUI } from './analytics/consent';
import { checkSession, gateFor, signInSiteFor } from './auth/access';
import { syncAnalyticsIdentity } from './auth/identity';
import './analytics/consent.css';
declare const __CT_ANALYTICS_CONFIG__: AnalyticsConfig;
const config = __CT_ANALYTICS_CONFIG__;
// One bootstrap outside React: survives lazy routes, static HTML and StrictMode, no hydration effects.
if (!window.__ctAnalytics && eligible(config, window)) {
  try {
    window.__ctAnalytics = createAnalytics(config);
    const stop = observeUI(window.__ctAnalytics);
    const remove = consentUI(window.__ctAnalytics);
    // A signed-in visitor's opaque User-ID on pages without the sign-in gate (the gate's own session check sets
    // it on the others). Asked for only once analytics consent is given; never on hosts without sign-in.
    const site = signInSiteFor(window.location.hostname);
    if (site && !gateFor(window.location.hostname, window.location.pathname)) {
      const client = window.__ctAnalytics;
      let asked = false;
      const identify = () => {
        if (asked || client.getConsent() !== 'granted') return;
        asked = true;
        void checkSession(site.host).then(syncAnalyticsIdentity);
      };
      identify();
      window.addEventListener('cubetwin:consent', identify);
    }
    if (import.meta.hot) import.meta.hot.dispose(() => { stop(); remove(); window.__ctAnalytics?.dispose(); delete window.__ctAnalytics; });
  } catch { /* Analytics blocked: the application remains fully usable. */ }
}
