#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-mw1346.mjs (MW.1346): in the real page, /lab/bimcraft. The test home (sh3d-home-fixture.mjs) opens as a building; the panel
 * counts and selects; a wall moves; a saved view opens; the solids choice still works.
 *   tools/gpu-remote/run.sh --session mw1346 --lab --timeout 600 -- tools/bimcraft-test/browser-mw1346.mjs
 */
import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import { launch, labCookie } from '../gpu-remote/browser.mjs';
import { makeHome } from './sh3d-home-fixture.mjs';

const BASE = 'https://getcadcraft.com';
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1346-'));
const home = path.join(TMP, 'TestHome.sh3d');
fs.writeFileSync(home, makeHome());
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + JSON.stringify(d).slice(0, 900) + ')' : '')); } };

const browser = await launch({});
const problems = [];
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
await ctx.addCookies(labCookie());
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message + ' ' + String(e.stack || '').split('\n').slice(1, 3).join(' | ')));
page.on('response', (r) => { if (r.status() === 404) problems.push('404 ' + r.url()); });
page.on('dialog', (d) => d.accept());
let id = 0;
const rpc = (method, params) => page.evaluate(([m, p, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: m, params: p }, 'my-script'), [method, params, ++id]);
const call = async (name, args) => (await rpc('tools/call', { name, arguments: args })).result;
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return !s || (!s.busy && !s.reloading && !s.queue.length); }, null, { timeout: 60000 }).catch(() => console.log('    (the plan stayed busy)'));
const settled = async () => { await quiet(); await page.waitForTimeout(400); await quiet(); };
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const count = async (k) => (await page.locator('[data-sh3d-count="' + k + '"]').textContent().catch(() => '')) || '';
const walls = async (level) => (await call('walls_list', { level })).structuredContent.walls;
const shot = (n) => page.screenshot({ path: 'tmp/mw1346-' + n + '.png' });

try {
  await page.goto(BASE + '/lab/bimcraft', { waitUntil: 'load', timeout: 90000 });
  await page.evaluate(() => { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })); });
  await page.reload({ waitUntil: 'load', timeout: 90000 }); await page.waitForSelector('[data-empty] [data-new]', { timeout: 60000 });
  fs.mkdirSync('tmp', { recursive: true });
  await page.evaluate(() => setInterval(() => document.querySelector('.tour-toast')?.remove(), 200));   // the first-visit tour offer of a fresh profile covers the corner

  console.log('== open');
  await page.setInputFiles('[data-file]', home);
  await page.waitForSelector('[data-sh3d-panel]', { timeout: 120000 });
  await settled();
  await page.waitForTimeout(1500);
  await shot('opened');
  const box = await page.locator('[data-sh3d-panel]').boundingBox();
  ok(box && box.x > 900 && box.y + box.height > 700, 'the panel sits at the bottom right', box);
  const panel = await page.textContent('[data-sh3d-panel]');
  console.log('    panel: ' + panel.replace(/\s+/g, ' '));
  for (const [k, n] of [['storeys', 2], ['walls', 9], ['curved', 1], ['sloped', 1], ['doors', 3], ['windows', 4], ['rooms', 4], ['furniture', 5], ['lights', 2], ['views', 3]]) ok((await count(k)).endsWith(': ' + n), k + ' ' + n, await count(k));
  ok(!/sh3d\./.test(panel + (await status())), 'no untranslated keys', await status());
  ok(/Opened as a building: 9 walls, 3 doors, 4 windows, 4 rooms/.test(await status()), 'status line', await status());

  console.log('== panel selects');
  await page.click('[data-sh3d-count="furniture"] button');
  await page.waitForTimeout(800);
  const nSel = await page.evaluate(() => window.bimcraftViewerSelection?.() ?? null);
  const selText = await page.evaluate(() => document.body.innerText.match(/\b5 (elements|selected)[^\n]*/i)?.[0] || '');
  ok(!!selText || nSel === 5, 'the furniture row selects 5 elements', selText);
  await shot('selected');
  await page.evaluate(() => document.querySelector('.tour-toast')?.remove());   // the first-visit tour offer of a fresh profile
  await page.click('[data-sh3d-close]');
  await page.click('[data-model-layout="plan"]').catch(() => {});
  await page.waitForTimeout(2500);
  await settled();
  await shot('plan');

  console.log('== move a wall');
  const desc = (await call('model_describe', {})).structuredContent;
  ok(desc.levels.length === 2 && desc.levels.map((l) => l.name).join() === 'Ground,Upper', 'storeys Ground and Upper', desc.levels);
  const L0 = desc.levels[0].guid, before = await walls(L0);
  ok(before.length === 5, '5 walls on the ground floor', before.length);
  const north = before.find((w) => Math.abs(w.a[1]) < 1 && Math.abs(w.b[1]) < 1);
  await call('selection_set', { guids: [north.guid] });
  await page.waitForTimeout(600);
  const moved = await page.evaluate(() => window.bimcraftModify.moveBy([0, 300]));
  await settled();
  const after = (await walls(L0)).find((w) => w.guid === north.guid);
  ok(moved && after && Math.abs(after.a[1] - 300) < 1, 'the north wall moves 300 mm', { moved, a: after?.a, said: await status() });

  console.log('== a saved view');
  await page.click('[data-model-layout="3d"]').catch(() => {});
  await page.evaluate(() => document.querySelector('[data-saved-views]').click());
  await page.waitForSelector('[data-views-panel]', { timeout: 30000 });
  const names = await page.$$eval('[data-view-go]', (b) => b.map((x) => x.textContent));
  ok(names.join() === 'Observer,From the east,From the north' || names.length === 3, 'three saved views', names);
  await page.click('[data-view-go="' + Math.max(0, names.indexOf('From the east')) + '"]');
  await page.waitForTimeout(2000);
  await shot('east');
  await page.click('[data-views-close]');

  console.log('== solids choice');
  await page.setInputFiles('[data-file]', []);
  await page.evaluate(() => { const d = document.querySelector('[data-unsaved-guard]'); d?.remove(); });
  await page.setInputFiles('[data-file]', home);
  // unsaved work after the move: the app asks first
  await page.waitForTimeout(1500);
  if (await page.locator('dialog[open] button[value="discard"]').count()) await page.click('dialog[open] button[value="discard"]');
  await page.waitForSelector('[data-sh3d-solids]', { timeout: 120000 });
  await settled();
  await page.click('[data-sh3d-solids]');
  await page.waitForFunction(() => /Sweet Home 3D home/.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 }).catch(() => {});
  ok(/Sweet Home 3D home: 9 walls, 4 rooms, 14 doors/.test(await status()), 'Open as reference solids reads the older way', await status());
} catch (e) {
  fail++; console.log('  FAIL ' + e.message);
  await shot('error').catch(() => {});
} finally {
  console.log('problems: ' + (problems.length ? problems.slice(0, 8).join('\n  ') : 'none'));
  console.log(`\n${pass} ok, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
}
