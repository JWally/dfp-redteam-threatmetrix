#!/usr/bin/env node
/** tmx-wire.mjs — capture the TMX wire payloads (what actually ships):
 *  the h.online-metrix.net document beacon, the w2txo5aa image cookie-setter,
 *  and any XHR POSTs carrying profile data. Own-stack, read-only. */
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';

const b = await chromium.launch({ headless: true });
const ctx = await b.newContext({ viewport:{width:1280,height:900}, userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36' });
const page = await ctx.newPage();
mkdirSync('/tmp/opencode/tmx/wire', {recursive:true});
const log = { wire: [], cookies: [] };

page.on('request', req => {
  const u = req.url();
  if (/online-metrix|metrix\.net|\.aa\./.test(u)) {
    log.wire.push({ method: req.method(), u: u.slice(0,240), pd: (req.postData()||'').slice(0,1500), hdrs: Object.entries(req.headers()).filter(([k])=>k==='accept'||k==='x-online'||k==='content-type'||k==='cookie').slice(0,5) });
  }
});
page.on('response', async r => {
  const u = r.url();
  if (/online-metrix|_.*\.aa\./.test(u)) {
    try { const b = await r.body(); log.wire.push({ RESP: true, status: r.status(), u: u.slice(0,200), len: b.length, head: b.subarray(0,80).toString('latin1') }); } catch(_){}
  }
});
await page.goto('https://<TEST_HOST>/oak-946', {waitUntil:'load', timeout:60000}).catch(()=>{});
await page.waitForTimeout(3000);
await page.evaluate(()=>{ const btn=[...document.querySelectorAll('button')].find(b=>/run|profile|start/i.test(b.textContent||'')); if(btn) btn.click(); }).catch(()=>{});
await page.waitForTimeout(20000);
const cookies = await ctx.cookies();
log.cookies = cookies.filter(c=>/tmx|online|metrix|dp|signifyd|xpx/i.test(c.name)).map(c=>({name:c.name, value:(c.value||'').slice(0,120), domain:c.domain}));
console.log('TMX wire events:', log.wire.length);
for (const w of log.wire.slice(0,12)) {
  if (w.RESP) console.log('\n RESP', w.status, w.u, w.len+'B', 'head:', w.head.slice(0,60));
  else console.log('\n', w.method, w.u, w.pd ? ('\n   pd: '+w.pd) : '');
}
console.log('\nTMX cookies:', JSON.stringify(log.cookies, null, 1));
writeFileSync('/tmp/opencode/tmx/wire/capture.json', JSON.stringify(log, null, 2));
await b.close();
