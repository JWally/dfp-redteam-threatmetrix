#!/usr/bin/env node
/** tmx-oracle2.mjs — run the fp-web POST path (OAK-946 postUrl page) which
 *  POSTs the fingerprint to a custom postUrl, then poll session-data until
 *  profile_data lands. Capture TMX sensor JS + full profiles. */
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';

const b = await chromium.launch({ headless: true });
const ctx = await b.newContext({ viewport:{width:1280,height:900}, userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36' });
const page = await ctx.newPage();
mkdirSync('/tmp/opencode/tmx/browser2', {recursive:true});
const log = { req: [], profiles: [], tmxJs: [] };

page.on('request', req => {
  const u = req.url();
  if (/metrix|signifyd|<INGEST_DOMAIN>|[a-z0-9]+\.aa\.online-metrix/i.test(u)) log.req.push([req.method(), req.resourceType(), u.slice(0,170)]);
});
page.on('response', async r => {
  const u = r.url();
  if (/\.js/i.test(u) && /metrix|signifyd|threat/i.test(u)) {
    try { const t = await r.text(); if (t.length > 2000) { const n=(u.split('?')[0].split('/').pop()||'sensor')+'-'+t.length+'.js'; writeFileSync('/tmp/opencode/tmx/browser2/'+n, t); log.tmxJs.push([u.slice(0,90), t.length]); } } catch(_){}
  }
  if (/session-data/.test(u)) {
    try { const t = await r.text(); log.profiles.push({ts: Date.now(), body: t.slice(0,4000)}); } catch(_){}
  }
});

// OAK-946 postUrl page: configurable post URL, posts lite payload there
await page.goto('https://<TEST_HOST>/oak-946', {waitUntil:'load', timeout:60000}).catch(()=>{});
await page.waitForTimeout(4000);
const st = await page.evaluate(()=>({
  url: location.href.slice(0,80),
  inputs: [...document.querySelectorAll('input')].map(i=>({name:i.name||i.type, value:(i.value||'').slice(0,60)})).slice(0,8),
  text: (document.body?.innerText||'').replace(/\n+/g,' · ').slice(0,600),
})).catch(()=>({}));
console.log('page:', JSON.stringify(st,null,1).slice(0,800));
// trigger run
const clicked = await page.evaluate(()=>{ const btn=[...document.querySelectorAll('button')].find(b=>/run|profile|start|submit/i.test(b.textContent||'')); if(btn){btn.click(); return true;} return false; }).catch(()=>false);
console.log('clicked run:', clicked);
// poll longer — wait for profile to land
for (let i=0;i<6;i++) { await page.waitForTimeout(10000); }
console.log('\nprofiles polled:', log.profiles.length);
for (const p of log.profiles.slice(-3)) {
  console.log('\n=== session-data response (ts ' + p.ts + ') ===');
  console.log(p.body.slice(0,2500));
}
console.log('\nTMX/signifyd requests:', log.req.length);
for (const r of log.req.slice(0,12)) console.log(' ', r[0], r[1], r[2]);
console.log('\nTMX JS saved:', log.tmxJs.length);
writeFileSync('/tmp/opencode/tmx/browser2/flow.json', JSON.stringify({req:log.req, profiles:log.profiles, tmxJs:log.tmxJs}, null, 2));
await b.close();
