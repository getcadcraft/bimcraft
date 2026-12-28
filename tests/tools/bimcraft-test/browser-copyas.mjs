#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-copyas.mjs: Save a copy as (MW.1340) in the real lab page /lab/bimcraft: a small house drawn on the page is saved as
 * JSON-LD, CityJSON and .3dm from the menu command, and each download is read back.
 *
 *   tools/gpu-remote/run.sh --session mw1340 --lab -- tools/bimcraft-test/browser-copyas.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { launch, labCookie, remote, BASE } from '../gpu-remote/browser.mjs';

// gpu-with: tools/gpu-remote
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra !== '' ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); } };
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bim-copyas-'));
const SHOTS = path.join(process.cwd(), 'tmp', 'mw1340-shots'); fs.mkdirSync(SHOTS, { recursive: true });

const browser = await launch({ webgl: true });
console.log(remote ? 'on workstation11a, ' + browser.version() : 'on the server, ' + browser.version());
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
await ctx.addCookies([...labCookie(), { name: 'cc_lang', value: 'en', domain: 'getcadcraft.com', path: '/', secure: true, sameSite: 'Lax' }]);
const page = await ctx.newPage();
page.setDefaultTimeout(45000);
const problems = [];
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
const T = (ms) => page.waitForTimeout(ms);
const saveAs = async (format, shot, tick = []) => {
  await page.selectOption('[data-ifc-pack]', format);   // the Save a copy as list in the File panel
  await page.waitForSelector('[data-copyas-dialog]');
  ok(await page.isChecked(`[data-copyas-format="${format}"]`), 'the dialog opens on ' + format);
  for (const k of tick) await page.check(`[data-copyas-${k}]`);
  if (shot) await page.screenshot({ path: path.join(SHOTS, shot + '.png') });
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('[data-copyas-ok]')]);
  const f = path.join(TMP, format); await dl.saveAs(f);
  await page.waitForFunction((fmt) => window.bimcraftCopyAs?.format === fmt, format);
  const report = await page.evaluate(() => window.bimcraftCopyAs.report);
  const status = await page.evaluate(() => document.querySelector('[data-status], .bc-status')?.textContent.trim() || '');
  return { name: dl.suggestedFilename(), data: fs.readFileSync(f), report, status };
};

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await T(3000);
  await page.click('[data-empty] [data-new]');
  await page.waitForSelector('dialog.bc-new');
  await page.fill('[data-new-name]', 'Copy house'); await page.fill('[data-new-levels]', '2'); await page.fill('[data-new-height]', '3000 mm');
  await page.click('[data-new-ok]');
  await page.waitForSelector('[data-plan-wrap]:not([hidden])');
  await T(1500);
  await page.evaluate(() => document.querySelector('.nh-offer [data-k="no"]')?.click());
  await page.evaluate(async () => {
    const OPS = await import('/assets/apps/bimcraft/dev/model-ops.js');
    const A = window.bimcraftRes.api, L = OPS.snapshotModel(A.ed()).levels[0].guid;
    const seg = (a, b) => ({ a, b });
    await A.commit(OPS.drawWalls({ storey: L, segs: [seg([0, 0], [6000, 0]), seg([6000, 0], [6000, 5000]), seg([6000, 5000], [0, 5000]), seg([0, 5000], [0, 0])], typeKey: 'ext-2x6', height: 2700 }), { label: 'Walls' });
    const w = OPS.snapshotModel(A.ed()).walls[0];
    await A.commit(OPS.placeOpening({ wall: w.guid, typeKey: 'door-single', offset: 400, face: 'left' }), { label: 'Door' });
    await A.commit(OPS.placeFloor({ storey: L, seed: [3000, 2500], mode: 'room', kind: 'concrete' }), { label: 'Floor' });
  });
  await T(3000);
  const nEls = await page.evaluate(() => window.bimcraftModels.list().find((m) => m.active).elements);
  ok(nEls >= 6, 'a house drawn on the page: ' + nEls + ' elements');

  console.log('== JSON-LD');
  const ld = await saveAs('jsonld', 'copyas-dialog-jsonld');
  const doc = JSON.parse(ld.data.toString('utf8'));
  const graph = doc['@graph'];
  const ids = new Set(graph.map((n) => n['@id']));
  const els = graph.filter((n) => [].concat(n['@type']).includes('bot:Element'));
  ok(/\.jsonld$/.test(ld.name) && doc['@context'].bot === 'https://w3id.org/bot#' && els.length === ld.report.elements && els.length >= 6, `${ld.name}: ${els.length} elements, ${graph.length} nodes`);
  const refs = []; const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (v['@id'] && Object.keys(v).length === 1) refs.push(v['@id']); else Object.values(v).forEach(walk); } };
  graph.forEach((n) => Object.entries(n).forEach(([k, v]) => k !== '@id' && walk(v)));
  ok(refs.length > 0 && refs.every((r) => ids.has(r) || /^https?:/.test(r)), `every referenced id is in the file (${refs.length} references)`, refs.filter((r) => !ids.has(r)).slice(0, 4));
  ok(graph.some((n) => [].concat(n['@type']).includes('bot:Storey')) && ld.status.includes('Saved'), 'storeys are there; the status says: ' + ld.status);

  console.log('== CityJSON');
  const cj = await saveAs('cityjson', 'copyas-dialog-cityjson');
  const back = await page.evaluate(async (text) => {
    const R = await import('/assets/apps/bimcraft/dev/cityjson-read.js');
    const d = R.cityjsonParse(text);
    return { version: d.version, types: Object.values(d.CityObjects).map((o) => o.type), ref: d.metadata?.referenceSystem || null, scale: d.transform.scale, n: d.vertices.length };
  }, cj.data.toString('utf8'));
  ok(/\.city\.json$/.test(cj.name) && back.version === '2.0' && back.scale[0] === 0.001 && back.types.includes('Building') && back.types.filter((x) => x === 'BuildingPart').length === 1, `${cj.name}: ${back.types.join(', ')}`, back);
  ok(back.ref === null && /no map position/i.test(cj.status), 'no map position: no reference system, and the status says so: ' + cj.status);

  console.log('== .3dm');
  const tm = await saveAs('3dm', 'copyas-dialog-3dm');
  const m = await page.evaluate(async (b64) => {
    const R = await import('/assets/apps/bimcraft/dev/3dm/read.js');
    const f = R.read3dm(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    return { objects: f.objects.length, layers: f.layers.map((l) => l.name), texts: f.objects.slice(0, 3).map((o) => o.userText.map((t) => t.key)), unread: f.unreadable || 0 };
  }, tm.data.toString('base64'));
  ok(/\.3dm$/.test(tm.name) && m.objects === tm.report.objects && m.objects >= 6 && !m.unread, `${tm.name}: ${m.objects} objects, layers ${m.layers.join(' / ')}`);
  ok(m.texts.every((k) => k.includes('GlobalId') && k.includes('Class')), 'three objects carry user text: ' + JSON.stringify(m.texts[0]));
  ok(problems.length === 0, 'no console errors', problems.slice(0, 5));
  await page.screenshot({ path: path.join(SHOTS, 'copyas-after.png') });
} catch (e) { fail++; console.log('  FAIL ' + (e.stack || e).toString().split('\n').slice(0, 4).join(' | ')); }
finally { await browser.close(); }
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
