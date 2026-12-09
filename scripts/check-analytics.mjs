// All traffic is intercepted: production-origin requests (both CubeTwin hosts) use a LOCAL build; Google,
// WhatsApp and the sign-in API are stubbed.
// No test events reach GA4. Requires the reviewed-test build described in ANALYTICS_TEST_REPORT.md.
import { chromium, firefox, webkit, devices } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const base = process.argv[2] ?? 'http://localhost:4182';
// Both CubeTwin hosts are one platform: one container and property, each reported under its own hostname.
const origins = ['https://cubetwin.ev.engineer', 'https://cubetwin.gamyaa.in'];
const origin = origins[0];
// The interactive pages sit behind sign-in on both hosts. /api/auth/* is simulated here (never the real login
// hosts): a signed-in member by default, so the existing journeys open the pages as before.
const TEST_USER = { id: 'test-account-0001', name: 'Test Visitor', email: 'visitor@example.com' };
const sessionBody = (kind, host) => kind === 'anonymous' ? { authenticated: false }
  : { authenticated: true, user: TEST_USER, roles: kind === 'member' ? ['Viewer'] : [], approved: kind === 'member' || kind === 'approved-elsewhere', domain: host };
const paths = [...readFileSync('apps/web/dist/sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => new URL(m[1]).pathname);
const report = { consoleErrors: [], scope: 'Local build; GTM stubbed; no production GA4 receipt verified', routes: [], browsers: [], checks: [] };
const ev = (page, name) => page.evaluate(name => (window.dataLayer ?? []).filter(e => e?.event === 'ct_event' && (!name || e.ct_event_name === name)), name);
async function context(browser, consent, options = {}, session = 'member') {
  const ctx = await browser.newContext(options);
  ctx.session = session;
  await ctx.addInitScript(({ consent }) => {
    // Test harness only: exercise eligibility on a locally intercepted HTTPS origin.
    Object.defineProperty(navigator, 'webdriver', { get: () => false });
    // Only in a real page, and only once: a new tab starts as about:blank with its opener's storage, and writing the
    // preference there would make the opener reload (the cross-tab consent sync), which no real tab does.
    const key = 'cubetwin.analytics-consent.v1';
    if (consent !== null && location.protocol === 'https:' && !localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify({ value: consent, at: Date.now() }));
  }, { consent });
  await ctx.route('**/*', async route => {
    const u = new URL(route.request().url());
    if (u.hostname === 'www.googletagmanager.com') return route.fulfill({ status: 200, contentType: 'text/javascript', body: 'window.__gtmStubLoads=(window.__gtmStubLoads||0)+1;' });
    if (u.hostname === 'wa.me' || u.hostname === 'api.whatsapp.com') return route.fulfill({ status: 200, contentType: 'text/html', body: '<!doctype html><title>WhatsApp (test stub)</title><p>WhatsApp test stub</p>' });
    if (!origins.includes(u.origin)) return route.abort();
    if (u.pathname === '/api/auth/session') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'cache-control': 'no-store' }, body: JSON.stringify(sessionBody(ctx.session, u.hostname)) });
    // Not a 302: Playwright doesn't intercept the request a fulfilled redirect leads to, so it would reach the live site.
    if (u.pathname === '/api/auth/login') return route.fulfill({ status: 200, contentType: 'text/html', body: `<!doctype html><script>location.replace(${JSON.stringify(u.searchParams.get('return') ?? '/')})</script>` });
    // Without the original Host header: Firefox keeps it, and the local server only answers for its own name.
    const { host: _host, ...headers } = route.request().headers();
    try { const response = await route.fetch({ url: base + u.pathname + u.search, headers }); await route.fulfill({ response }); } catch { await route.abort().catch(() => {}); } // A closing tab may have answered it already.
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

  // Sign-in and demo access on the second domain. Every data-layer entry is recorded across page loads, so the
  // event sent just before the Login navigation counts too, and none may carry the email, the URL or the message.
  const demoCtx = await context(browser, 'granted', { viewport: { width: 1440, height: 900 } }, 'anonymous');
  const recorded = [];
  await demoCtx.exposeBinding('__ctRecord', (_, entry) => { recorded.push(entry); });
  await demoCtx.addInitScript(() => {
    const layer = window.dataLayer = window.dataLayer ?? [];
    const push = layer.push.bind(layer);
    layer.push = (...items) => { for (const item of items) { try { window.__ctRecord(JSON.stringify(item)); } catch {} } return push(...items); };
  });
  const demo = await demoCtx.newPage(); demo.on('pageerror', error => report.consoleErrors.push(error.message));
  const gamyaa = origins[1], asked = `${gamyaa}/platform?view=orbit#top`;
  const demoNames = () => recorded.map(r => JSON.parse(r)).filter(e => e?.event === 'ct_event' && e.ct_event_name.startsWith('demo_')).map(e => e.ct_event_name);
  await demo.goto(asked);
  const login = demo.getByRole('link', { name: 'Login', exact: true }); await login.waitFor();
  demoCtx.session = 'no-role';
  await login.click();
  const dialog = demo.locator('dialog.ct-demo-dialog[open]'); await dialog.waitFor();
  assert(await dialog.getByText('Authentication successful').isVisible());
  assert(await dialog.getByText(asked, { exact: true }).isVisible());
  assert(await dialog.getByText('visitor@example.com', { exact: true }).isVisible());
  assert.equal(await demo.evaluate(() => document.activeElement?.classList.contains('ct-demo-panel')), true);
  await demo.screenshot({ path: 'documentation/analytics/evidence/demo-dialog-chrome-desktop.png' });
  const [whatsApp] = await Promise.all([demoCtx.waitForEvent('page'), dialog.getByRole('button', { name: 'Request Demo Access via WhatsApp' }).click()]);
  await whatsApp.waitForLoadState();
  const message = new URL(whatsApp.url()).searchParams.get('text') ?? '';
  assert(whatsApp.url().startsWith('https://wa.me/919108206147?text='));
  assert(message.includes(`URL: ${asked}`) && message.includes('Registered Email: visitor@example.com'));
  await whatsApp.close(); await demo.bringToFront();
  // Headless browsers don't always move focus between tabs: make the leave and return explicit if needed.
  await demo.waitForFunction(() => window.dataLayer.some(e => e?.ct_event_name === 'demo_website_returned'), null, { timeout: 2000 })
    .catch(() => demo.evaluate(() => { window.dispatchEvent(new Event('blur')); window.dispatchEvent(new Event('focus')); }));
  await demo.waitForFunction(() => window.dataLayer.some(e => e?.ct_event_name === 'demo_website_returned'));
  // Still in the dialog, with the neutral text: coming back says nothing about a message being sent.
  await dialog.getByText('If you have sent your WhatsApp request, our team will review it.', { exact: true }).waitFor();
  assert(await dialog.getByRole('button', { name: 'Continue to Website' }).isVisible());
  // Continue to Website opens the platform (D32): the request is for a demo, not a gate. No approval yet.
  await dialog.getByRole('button', { name: 'Continue to Website' }).click();
  await demo.getByRole('button', { name: 'Toggle x-ray', exact: true }).waitFor();
  assert.equal(await demo.locator('dialog.ct-demo-dialog[open]').count(), 0);
  assert.equal(await demo.locator('.ct-demo-greeting').count(), 0);
  // An Admin's approval later is still greeted once, in the browser that asked.
  demoCtx.session = 'member';
  await demo.reload();
  await demo.locator('.ct-demo-greeting').waitFor();
  assert.deepEqual(demoNames(), ['demo_login_started', 'demo_login_success', 'demo_access_modal_viewed', 'demo_whatsapp_clicked', 'demo_website_returned', 'demo_access_granted']);
  const all = recorded.join('\n');
  for (const leak of ['visitor@example.com', 'test-account-0001', 'wa.me', 'Hello Team', 'view=orbit', '#top']) assert(!all.includes(leak), leak);
  const events = recorded.map(r => JSON.parse(r)).filter(e => e?.event === 'ct_event');
  assert(events.every(e => !e.ct_params.page_location || e.ct_params.page_location.startsWith(gamyaa)), 'page_location on the second domain');
  const userId = events.map(e => e.ct_user_id).find(Boolean);
  assert.match(userId, /^[a-f0-9]{32}$/);
  assert.equal(events.find(e => e.ct_event_name === 'demo_access_granted').ct_params.auth_state, 'authenticated');
  // The same person on the other domain: same opaque User-ID, reported under that hostname.
  await demo.goto(origin + '/research'); await demo.waitForFunction(() => window.dataLayer.some(e => e?.event === 'ct_identity'));
  const identity = await demo.evaluate(() => window.dataLayer.find(e => e?.event === 'ct_identity').ct_user_id);
  assert.equal(identity, userId);
  assert.equal((await ev(demo, 'page_view'))[0].ct_params.page_location, origin + '/research');
  report.checks.push('Second domain: page_location under its own hostname', 'Login → back → Authentication successful dialog', 'WhatsApp in a new tab with email and URL', 'Return re-reads access; Continue to Website opens the platform; approval greeted once', 'Six demo events, no email/URL/message in any data-layer entry', 'Opaque 32-hex User-ID, the same on both domains');
  await demoCtx.close();
  // Phones often reload the tab while the visitor is in WhatsApp: the dialog comes back with Continue to Website.
  const phoneCtx = await context(browser, 'granted', { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true }, 'no-role');
  const phone = await phoneCtx.newPage(); phone.on('pageerror', error => report.consoleErrors.push(error.message));
  await phone.goto(origin + '/platform');
  const phoneDialog = phone.locator('dialog.ct-demo-dialog[open]'); await phoneDialog.waitFor();
  const [phoneWhatsApp] = await Promise.all([phoneCtx.waitForEvent('page'), phoneDialog.getByRole('button', { name: 'Request Demo Access via WhatsApp' }).click()]);
  await phoneWhatsApp.close();
  await phone.reload();
  await phoneDialog.getByText('If you have sent your WhatsApp request, our team will review it.', { exact: true }).waitFor();
  await phoneDialog.getByRole('button', { name: 'Continue to Website' }).click();
  await phone.getByRole('button', { name: 'Toggle x-ray', exact: true }).waitFor();
  await phone.reload();
  await phone.getByRole('button', { name: 'Toggle x-ray', exact: true }).waitFor();
  assert.equal(await phone.locator('dialog.ct-demo-dialog[open]').count(), 0);
  report.checks.push('Phone: a reload while in WhatsApp reopens the dialog; Continue to Website opens the platform and it stays open');
  await phoneCtx.close();
  // An email an Admin approved anywhere in Intern2026 (D33): straight to the platform, no WhatsApp request.
  const knownCtx = await context(browser, 'granted', { viewport: { width: 1440, height: 900 } }, 'approved-elsewhere');
  const known = await knownCtx.newPage(); known.on('pageerror', error => report.consoleErrors.push(error.message));
  await known.goto(origins[1] + '/platform');
  await known.getByRole('button', { name: 'Toggle x-ray', exact: true }).waitFor();
  assert.equal(await known.locator('dialog.ct-demo-dialog[open]').count(), 0);
  assert.equal((await ev(known)).filter(e => e.ct_event_name.startsWith('demo_')).length, 0);
  report.checks.push('Approved elsewhere in Intern2026: the platform opens with no WhatsApp request');
  await knownCtx.close();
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
    c.session = 'no-role';
    await p.goto(origin + '/platform');
    const sheet = p.locator('dialog.ct-demo-dialog[open]'); await sheet.waitFor();
    assert(await sheet.getByRole('button', { name: 'Request Demo Access via WhatsApp' }).isVisible());
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true);
    const box = await sheet.locator('.ct-demo-panel').boundingBox(); const viewport = p.viewportSize();
    if (viewport.width <= 560) assert(Math.abs(box.y + box.height - viewport.height) <= 1, 'bottom sheet on phones');
    await p.screenshot({ path: `documentation/analytics/evidence/demo-dialog-${name.split(' ')[0].toLowerCase()}.png` });
    const opened = c.waitForEvent('page', { timeout: 5000 }).catch(() => null);
    await sheet.getByRole('button', { name: 'Request Demo Access via WhatsApp' }).click();
    const tab = await opened; if (tab) await tab.waitForLoadState();
    assert((tab ?? p).url().startsWith('https://wa.me/919108206147?text='), 'WhatsApp opened');
    report.browsers.push({ browser: name, version: b.version(), checks: 'Static consent UI; persisted consent; hydrated research page; Request Demo Access dialog (bottom sheet on phones) and WhatsApp; no horizontal overflow' }); await c.close();
  } finally { await b.close(); }
}
assert.deepEqual(report.consoleErrors, []);
writeFileSync('documentation/analytics/evidence/browser-checks.json', JSON.stringify(report, null, 2) + '\n');
console.log(`${report.routes.length} routes; ${report.checks.length} journey/control checks; ${report.browsers.length} additional browser profiles passed. No production analytics requests sent.`);
