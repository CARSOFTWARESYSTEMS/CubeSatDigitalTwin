// All traffic is intercepted: production-origin requests use a LOCAL build; Google is stubbed.
// No test events reach GA4. Requires the reviewed-test build described in ANALYTICS_TEST_REPORT.md.
import { chromium, firefox, webkit, devices } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const base = process.argv[2] ?? 'http://localhost:4182';
const origin = 'https://cubetwin.ev.engineer';
const paths = [...readFileSync('apps/web/dist/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname);
const report = { consoleErrors: [], scope: 'Local build; GTM stubbed; no production GA4 receipt verified', routes: [], browsers: [], checks: [] };
const ev = (page, name) => page.evaluate(name => (window.dataLayer ?? []).filter(e => e?.event === 'ct_event' && (!name || e.ct_event_name === name)), name);
async function context(browser, consent, options = {}) {
  const ctx = await browser.newContext(options);
  await ctx.addInitScript(({ consent }) => {
    // Test harness only: exercise eligibility on a locally intercepted HTTPS origin.
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    if (consent !== null) localStorage.setItem('cubetwin.analytics-consent.v1', JSON.stringify({ value: consent, at: Date.now() }));
  }, { consent });
  await ctx.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.hostname === 'www.googletagmanager.com') return route.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.__gtmStubLoads=(window.__gtmStubLoads||0)+1;' });
    if (u.origin !== origin) return route.abort();
    try { const response = await route.fetch({ url: base + u.pathname + u.search }); await route.fulfill({ response }); } catch { await route.abort(); }
  });
  return ctx;
}
const browser = await chromium.launch();
try {
  const ctx = await context(browser, null); const page = await ctx.newPage();
  await page.goto(origin + '/?email=person@example.com#private');
  await page.getByRole('button', { name: 'Allow analytics', exact: true }).waitFor();
  assert.equal((await ev(page)).length, 0); assert.equal(await page.locator('#cubetwin-gtm').count(), 0);
  await page.getByRole('button', { name: 'Decline analytics', exact: true }).click(); assert.equal((await ev(page)).length, 0);
  await page.getByRole('button', { name: 'Cookie settings' }).click(); await page.getByRole('button', { name: 'Allow analytics', exact: true }).click();
  await page.waitForFunction(() => window.__gtmStubLoads === 1); assert.equal((await ev(page, 'page_view')).length, 1);
  await page.evaluate(() => { window.__ctAnalytics.consent('granted'); window.__ctAnalytics.page(); }); assert.equal((await ev(page, 'page_view')).length, 1);
  assert(!JSON.stringify(await ev(page)).includes('person@example.com'));
  await page.getByRole('link', { name: 'Explore Platform', exact: true }).click(); await page.waitForFunction(() => window.__ctAnalytics?.getConsent() === 'granted');
  assert.equal((await ev(page, 'page_view')).length, 1);
  await page.goBack(); await page.waitForFunction(() => window.__ctAnalytics?.getConsent() === 'granted'); assert.equal((await ev(page, 'page_view')).length, 1);
  await page.goForward(); await page.waitForFunction(() => window.__ctAnalytics?.getConsent() === 'granted'); assert.equal((await ev(page, 'page_view')).length, 1);
  await page.evaluate(() => { history.pushState(null, '', '/research/orientation-energy-autonomy?token=secret'); });
  await page.waitForFunction(() => window.dataLayer.filter(e => e?.ct_event_name === 'page_view').length === 2);
  await page.evaluate(() => { history.replaceState(null, '', '/research/orientation-energy-autonomy?email=private#derive'); });
  assert.equal((await ev(page, 'page_view')).length, 2);
  await page.getByRole('button', { name: 'Cookie settings' }).click(); await page.getByRole('button', { name: 'Decline analytics', exact: true }).click();
  await page.waitForLoadState('load'); await page.waitForFunction(() => window.__ctAnalytics?.getConsent() === 'denied');
  assert.equal(await page.locator('#cubetwin-gtm').count(), 0); assert.equal((await ev(page)).length, 0);
  report.checks.push('Initial denial/no loader', 'Decline/allow/withdraw and reload', 'One loader and page view', 'Full navigation/back/forward', 'History API path/query/hash dedup', 'Query/fragment PII excluded');
  await ctx.close();
  const routesCtx = await context(browser, 'granted'); const routePage = await routesCtx.newPage();
  routePage.on('pageerror', error => report.consoleErrors.push(error.message));
  for (const path of [...paths, '/unknown-private@example.com']) {
    await routePage.goto(origin + path, { waitUntil: 'load' });
    await routePage.waitForFunction(() => window.dataLayer?.some(e => e?.ct_event_name === 'page_view'));
    const views = await ev(routePage, 'page_view'); assert.equal(views.length, 1, path);
    assert.equal(views[0].ct_params.page_path, path.includes('@') ? '/404' : path, path);
    assert.equal(await routePage.locator('#cubetwin-gtm').count(), 1);
    report.routes.push({ path: path.includes('@') ? '/404' : path, pageViews: 1 });
  }
  await routePage.goto(origin + '/platform'); await routePage.getByRole('button', { name: 'Toggle x-ray', exact: true }).click();
  assert((await ev(routePage, 'view_mode_change')).length > 0);
  await routePage.goto(origin + '/hardware#battery');
  await routePage.waitForFunction(() => window.dataLayer?.some(e => e?.ct_event_name === 'component_inspect' && e.ct_params.component_name === 'battery'));
  const search = routePage.getByPlaceholder('Search 500+ parts, e.g. MPPT, U801, thermistor');
  await search.fill('private@example.com'); await routePage.waitForFunction(() => window.dataLayer.some(e => e?.ct_event_name === 'search'));
  assert(!JSON.stringify(await ev(routePage)).includes('private@example.com'));
  await routePage.goto(origin + '/subsystems/battery');
  await routePage.waitForFunction(() => window.dataLayer?.some(e => e?.ct_event_name === 'experiment_complete'));
  await routePage.getByRole('button', { name: 'Export CSV', exact: true }).click(); assert((await ev(routePage, 'experiment_export')).length > 0);
  await routePage.goto(origin + '/experiment/eclipse-survival');
  await routePage.waitForFunction(() => window.dataLayer?.some(e => e?.ct_event_name === 'experiment_complete'));
  report.checks.push('Platform view mode', 'Hardware deep-link inspection', 'Search without text', 'Battery simulation and CSV export', 'Flagship experiment completion');
  await routesCtx.close();
} finally { await browser.close(); }
writeFileSync('documentation/analytics/evidence/browser-checks.json', JSON.stringify(report, null, 2) + '\n');
for (const [name, engine, device] of [['Safari iPhone', webkit, devices['iPhone 13']], ['Firefox desktop', firefox, { viewport: { width: 1440, height: 900 } }], ['Chrome Android', chromium, devices['Pixel 7']]]) {
  const b = await engine.launch();
  try {
    const c = await context(b, null, device); const p = await c.newPage(); await p.goto(origin + '/docs');
    await p.getByRole('button', { name: 'Allow analytics', exact: true }).waitFor();
    await p.screenshot({ path: `documentation/analytics/evidence/consent-${name.split(' ')[0].toLowerCase()}.png` });
    await p.getByRole('button', { name: 'Allow analytics', exact: true }).click(); await p.waitForFunction(() => window.__gtmStubLoads === 1);
    assert.equal((await ev(p, 'page_view')).length, 1); assert.equal(await p.locator('dialog').evaluate(e => e.open), false);
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    await p.goto(origin + '/research'); await p.waitForFunction(() => window.dataLayer?.some(e => e?.ct_event_name === 'page_view'));
    assert.equal((await ev(p, 'page_view')).length, 1);
    report.browsers.push({ browser: name, version: b.version(), checks: 'Static consent UI; persisted consent; hydrated research page; no horizontal overflow' }); await c.close();
  } finally { await b.close(); }
}
assert.deepEqual(report.consoleErrors, []);
writeFileSync('documentation/analytics/evidence/browser-checks.json', JSON.stringify(report, null, 2) + '\n');
console.log(`${report.routes.length} routes; ${report.checks.length} journey/control checks; ${report.browsers.length} additional browser profiles passed. No production analytics requests sent.`);
