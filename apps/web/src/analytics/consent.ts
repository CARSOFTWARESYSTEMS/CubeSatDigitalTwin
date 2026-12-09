import type { AnalyticsClient } from '../../../../packages/analytics/src/types';
/** Small native UI shared by static and hydrated routes; lives outside React's root. */
export function consentUI(client: AnalyticsClient): () => void {
  const host = document.createElement('div'); host.className = 'ct-consent'; host.dataset.analyticsPrivate = '';
  const settings = document.createElement('button'); settings.type = 'button'; settings.className = 'ct-consent-settings'; settings.textContent = 'Cookie settings';
  const dialog = document.createElement('dialog'); dialog.setAttribute('aria-labelledby', 'ct-consent-title');
  dialog.innerHTML = '<h2 id="ct-consent-title">Optional analytics</h2><p>Allow Google Analytics to measure page visits and use of CubeTwin’s research tools? We exclude form text and simulation inputs and results. Advertising storage and personalization stay off.</p><p>Your choice lasts up to six months. You can change it here at any time.</p><p><a href="/privacy">Privacy and cookies</a></p>';
  const actions = document.createElement('div'); actions.className = 'ct-consent-actions';
  const deny = document.createElement('button'); deny.type = 'button'; deny.textContent = 'Decline analytics';
  const allow = document.createElement('button'); allow.type = 'button'; allow.textContent = 'Allow analytics';
  const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Close';
  actions.append(deny, allow, close); dialog.append(actions); host.append(settings, dialog); document.body.append(host);
  const show = () => { if (!dialog.open) dialog.showModal(); };
  settings.onclick = show;
  deny.onclick = () => { dialog.close(); client.consent('denied'); };
  allow.onclick = () => { dialog.close(); client.consent('granted'); };
  close.onclick = () => dialog.close();
  if (client.getConsent() === 'unknown') show();
  return () => host.remove();
}
