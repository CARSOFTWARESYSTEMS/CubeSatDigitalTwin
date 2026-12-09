// Isolated active-instrumentation comparison. Vendor script is stubbed, so this measures our code only.
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
const base = process.argv[2] ?? 'http://localhost:4182';
const origin = 'https://cubetwin.ev.engineer';
const b = await chromium.launch({ args: ['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist'] });
const samples = [];
try {
  for (let round = 0; round < 3; round++) for (const consent of (round % 2 ? ['granted','denied'] : ['denied','granted'])) {
    const c = await b.newContext({ viewport: { width:1440, height:900 } });
    await c.addInitScript(consent => { Object.defineProperty(navigator,'webdriver',{get:()=>false}); localStorage.setItem('cubetwin.analytics-consent.v1',JSON.stringify({value:consent,at:Date.now()})); },consent);
    await c.route('**/*', async route => {
      const u=new URL(route.request().url());
      if(u.hostname==='www.googletagmanager.com') return route.fulfill({status:200,contentType:'text/javascript',body:''});
      if(u.origin!==origin) return route.abort();
      try { const response=await route.fetch({url:base+u.pathname+u.search}); await route.fulfill({response}); } catch { await route.abort(); }
    });
    const p=await c.newPage(); await p.goto(origin+'/platform'); await p.locator('canvas').waitFor(); await p.waitForTimeout(3000);
    const result=await p.evaluate(async()=>{
      const t0=performance.now(),times=[];let last=t0;
      await new Promise(resolve=>{const step=now=>{times.push(now-last);last=now;if(now-t0<4000)requestAnimationFrame(step);else resolve();};requestAnimationFrame(step);});
      times.sort((a,b)=>a-b);
      const nav=performance.getEntriesByType('navigation')[0];
      return { fps:times.length/((last-t0)/1000),p95FrameMs:times[Math.floor(times.length*.95)],domContentLoadedMs:nav.domContentLoadedEventEnd,events:window.dataLayer.filter(e=>e?.event==='ct_event').length };
    });
    samples.push({round,consent,...result}); await c.close();
  }
} finally { await b.close(); }
const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
const summary=Object.fromEntries(['denied','granted'].map(consent=>{const a=samples.filter(s=>s.consent===consent);return [consent,{medianFps:median(a.map(s=>s.fps)),medianP95FrameMs:median(a.map(s=>s.p95FrameMs)),medianDomContentLoadedMs:median(a.map(s=>s.domContentLoadedMs))}];}));
writeFileSync('documentation/analytics/evidence/performance-consent.json',JSON.stringify({scope:'Local Chromium on Apple M1; 3 samples each, alternating; GTM stubbed; not a real-vendor overhead guarantee',samples,summary},null,2)+'\n');
console.log(summary);
