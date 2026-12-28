#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** ids-tutorial-shots.mjs — the step pictures of the tutorial bimcraft/write-an-ids (/lab/bimcraft, PRO-cad1). PNGs land in tmp/mw1472-shots/.
 *   tools/gpu-remote/run.sh --session mw1472doc --lab --timeout 600 -- tools/bimcraft-test/ids-tutorial-shots.mjs */
// gpu-with: fixtures/showcase
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as gpu from '../gpu-remote/browser.mjs';

const REPO = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../..');
const SHOTS = path.join(REPO, 'tmp/mw1472-shots');
fs.mkdirSync(SHOTS, { recursive: true });
const DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1472-'));

// the showcase house, with a fire rating on its seven doors (30 on four, 45 on three)
let ifc = fs.readFileSync(path.join(REPO, 'fixtures/showcase/bimcraft-house.ifc'), 'utf8');
const doors = [...ifc.matchAll(/^#(\d+)=\s*IFCDOOR\(/gm)].map((m) => m[1]);
let n = 900000; const add = [];
doors.forEach((d, i) => {
  const g = (k) => '0MW1472' + k + 'AAAAAAAAAAAA' + String(i).padStart(2, '0');
  add.push(`#${++n}=IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL('${i < 4 ? '30' : '45'}'),$);`, `#${n + 1}=IFCPROPERTYSET('${g(1)}',$,'Pset_DoorCommon',$,(#${n}));`, `#${n + 2}=IFCRELDEFINESBYPROPERTIES('${g(2)}',$,$,$,(#${d}),#${n + 1});`);
  n += 2;
});
ifc = ifc.replace(/ENDSEC;\s*END-ISO-10303-21;/, add.join('\n') + '\nENDSEC;\nEND-ISO-10303-21;');
const MODEL = path.join(DIR, 'house.ifc');
fs.writeFileSync(MODEL, ifc);

const browser = await gpu.launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies(gpu.labCookie());
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const noCard = () => page.evaluate(() => { for (const e of document.querySelectorAll('body *')) { if (!/^New to BimCraft\?/.test(e.textContent || '')) continue; let c = e; while (c.parentElement && c.parentElement !== document.body && getComputedStyle(c).position !== 'fixed') c = c.parentElement; if (getComputedStyle(c).position === 'fixed') c.style.display = 'none'; } });
const shot = async (name) => { await noCard(); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); console.log('shot ' + name); };
const clear = () => page.evaluate(() => document.querySelectorAll('[data-hw-ring]').forEach((e) => e.remove()));
async function ring(loc, step, pad = 4) {
  const r = await loc.first().boundingBox();
  if (!r) { console.log('no box for step ' + step); return; }
  await page.evaluate(({ r, step, pad }) => {
    const mk = (css, text) => { const d = document.createElement('div'); d.setAttribute('data-hw-ring', ''); d.style.cssText = css; d.textContent = text || ''; document.body.appendChild(d); };
    mk(`position:fixed;z-index:2147483647;pointer-events:none;border:3px solid #e8590c;border-radius:6px;box-shadow:0 0 0 2px #fff;left:${r.x - pad}px;top:${r.y - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px;box-sizing:border-box`);
    mk(`position:fixed;z-index:2147483647;pointer-events:none;width:34px;height:34px;border-radius:50%;background:#e8590c;color:#fff;border:3px solid #fff;font:700 20px/28px Arial;text-align:center;left:${Math.max(4, r.x + r.width + 34 > innerWidth ? r.x - pad - 26 : r.x + r.width + pad - 8)}px;top:${Math.max(4, r.y - pad - 17)}px`, String(step));
  }, { r, step, pad });
}
const q = (sel) => page.locator('[data-ied] ' + sel);
const wait = (ms) => page.waitForTimeout(ms);
const counts = () => q('[data-ied-counts]').textContent();
try {
  await page.goto(gpu.BASE + '/lab/bimcraft?workspace=pro-cad1&shot=1', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.bimcraftIds, null, { timeout: 60000 });
  await page.setInputFiles('[data-file]', MODEL);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await page.getByText('No thanks', { exact: true }).click({ timeout: 15000 }).then(() => console.log('tour card closed'), () => console.log('no tour card'));
  await wait(2500);
  await shot('0-open');
  // the tutorial's route: the Model tab on the left, Check against an IDS, New IDS
  await page.getByRole('tab', { name: 'Model', exact: true }).first().click({ timeout: 5000 }).catch((e) => console.log('ROUTE no Model tab'));
  await wait(800);
  const sum = page.locator('[data-ids-details] > summary');
  console.log('ROUTE summary-visible=' + await sum.isVisible());
  if (await sum.isVisible()) { await sum.click(); await wait(500); await sum.scrollIntoViewIfNeeded(); }
  console.log('ROUTE new-button-visible=' + await page.locator('[data-ids-new]').isVisible());
  if (await page.locator('[data-ids-new]').isVisible()) { await page.locator('[data-ids-new]').scrollIntoViewIfNeeded(); await ring(page.locator('[data-ids-new]'), 1); }
  await shot('0-route'); await clear();
  await page.keyboard.press('Escape');
  await page.evaluate(() => document.querySelector('[data-ids-new]').click());
  await wait(800);
  await q('[data-ied-info="title"]').fill('Door requirements');
  await q('[data-ied-spec-add]').click();
  await q('[data-ied-spec-f="name"]').fill('Doors have a fire rating');
  await q('[data-ied-in="applicability.0.name"]').fill('IFCDOOR');
  await q('[data-ied-addkind="requirements"]').selectOption('property');
  await q('[data-ied-list="requirements"] [data-ied-addline]').click();
  await q('[data-ied-in="requirements.0.propertySet"]').fill('Pset_DoorCommon');
  await q('[data-ied-in="requirements.0.baseName"]').fill('FireRating');
  await q('[data-ied-kind="requirements.0.value"]').selectOption('list');
  await q('[data-ied-in="requirements.0.value"]').fill('30\n60');
  await wait(2500);
  console.log('counts: ' + await counts());
  await page.locator('.bc-ied-main').evaluate((e) => { e.scrollTop = 0; });
  await ring(q('[data-ied-spec-f="name"]'), 2);
  await ring(q('[data-ied-in="applicability.0.name"]'), 3);
  await shot('1-which');
  await clear();
  await q('[data-ied-in="requirements.0.value"]').evaluate((e) => e.scrollIntoView({ block: 'end' }));
  await wait(400);
  await ring(q('[data-ied-val="requirements.0.value"]'), 4);
  await ring(q('[data-ied-item="0"]'), 5);
  await shot('2-must');
  await clear();
  await page.evaluate(() => window.ccProblems.open({}));
  await wait(1000);
  await q('[data-ied-small]').click();
  await page.locator('#ccp-panel').getByText(/needs property/).first().click();
  await wait(3500);
  await ring(page.locator('#ccp-panel').getByText(/needs property/), 6);
  await shot('3-failing');
} catch (e) { console.log('FAIL ' + String(e.stack || e).slice(0, 900)); await shot('crash'); process.exitCode = 1; }
await browser.close();
fs.rmSync(DIR, { recursive: true, force: true });
