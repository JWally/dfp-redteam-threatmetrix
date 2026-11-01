#!/usr/bin/env node
/** tmx-diff.mjs — clean-launch real Chrome run of the TMX oracle; capture the
 *  profile_data and compare tells (anomalies/lie_count) vs the headless run. */
import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';

const profile = execSync('mktemp -d /tmp/opencode/tmx/clean-XXXX').toString().trim();
const port = 9290;
execSync(`google-chrome --user-data-dir="${profile}" --no-first-run --no-default-browser-check --disable-blink-features=AutomationControlled --remote-debugging-port=${port} --window-size=1280,900 "https://<TEST_HOST>/oak-946" > /tmp/opencode/tmx/clean-chrome.log 2>&1 &`);
await new Promise(r=>setTimeout(r,12000));

const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
const ctx = b.contexts()[0];
const page = ctx.pages().find(p=>p.url().includes('<TEST_HOST>')) || ctx.pages()[0];
const profiles = [];
page.on('response', async r => {
  if (/session-data/.test(r.url())) {
    try { const t = await r.text(); profiles.push({ts: Date.now(), body: t.slice(0,5000)}); } catch(_){}
  }
});
await page.waitForTimeout(4000);
await page.evaluate(()=>{ const btn=[...document.querySelectorAll('button')].find(b=>/run|profile|start/i.test(b.textContent||'')); if(btn) btn.click(); }).catch(()=>{});
for (let i=0;i<8;i++) await page.waitForTimeout(10000);
console.log('clean-launch profiles:', profiles.length);
if (profiles.length) {
  const last = profiles[profiles.length-1].body;
  writeFileSync('/tmp/opencode/tmx/clean-profile.json', last);
  try {
    const d = JSON.parse(last);
    const p = d.profile_data || {};
    console.log('device_id:', (p.device_id||{}).value);
    console.log('lie_count:', p.lie_count?.value, '| major_lie_count:', p.major_lie_count?.value);
    console.log('anomalies:', JSON.stringify(p.anomalies));
    console.log('private_browsing:', (p.private_browsing_mode||{}).value);
    console.log('true_ip:', (p.ip_address?.true_ip||{}).value, '| dns_ip:', (p.ip_address?.dns_ip||{}).value);
    console.log('browser:', (p.browser_name||{}).value, (p.navigator_os||{}).value);
    console.log('device_first_seen:', JSON.stringify(p.device_first_seen));
  } catch(e){ console.log('parse err', e, last.slice(0,300)); }
}
await b.close();
