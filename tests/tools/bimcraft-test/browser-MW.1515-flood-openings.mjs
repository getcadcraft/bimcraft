#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: tools/bimcraft-test/site-ch-flood tools/civilcraft-test/site-ch
/**
 * browser-MW.1515-flood-openings.mjs — doors and windows near the ground checked against the Swiss flood maps: /lab/bimcraft (the Hazard playback panel) and the CivilCraft row of
 * /lab/civilcraft. The federal services are answered by the browser from site-ch-flood/answers.json (real answers of 2026-12-24), then, with the argument `live`, ONE LIVE run at the end.
 *   tools/gpu-remote/run.sh --session mw1515 --lab --timeout 600 -- tools/bimcraft-test/browser-MW.1515-flood-openings.mjs [live]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';
const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DIR = path.join(REPO, 'tools/bimcraft-test/site-ch-flood');
const SHOTS = path.join(REPO, 'tmp/shots/bimcraft-mw1515'); fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, x) => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (x !== undefined ? ' — ' + JSON.stringify(x)?.slice(0, 600) : '')); } };
const answers = JSON.parse(fs.readFileSync(path.join(DIR, 'answers.json'), 'utf8'));
const browser = await launch({ webgl: true });
const problems = [], asked = [];
let mode = 'fixtures';
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 }, acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { try { localStorage.setItem('cc-autofocus', 'off'); localStorage.setItem('bimcraft.model.units', 'm'); } catch { /* */ } });
const page = await ctx.newPage();
page.on('console', (m) => { if (m.type() === 'error' && mode === 'fixtures' && !(/429/.test(m.text()) && /getcadcraft\.com\/api\//.test(m.location().url))) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
page.on('request', (r) => { if (/geo\.admin\.ch/.test(r.url())) asked.push({ url: r.url(), mode }); });
await page.route(/^https:\/\/(api3|wms)\.geo\.admin\.ch\//, (route) => {
  if (mode === 'live') return route.continue();
  if (mode === 'off') return route.abort('internetdisconnected');
  const u = new URL(route.request().url()), cors = { 'access-control-allow-origin': '*' };
  if (u.hostname === 'wms.geo.admin.ch') return route.fulfill({ status: 200, contentType: 'text/plain', headers: cors, body: answers.maps });
  return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: answers.country });
});

const dismiss = async () => { while (await page.$('[data-autosave-dialog][open] [data-autosave-discard]')) { await page.click('[data-autosave-dialog][open] [data-autosave-discard]').catch(() => {}); await page.waitForTimeout(150); } };
const openModel = async (file) => {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'networkidle' });
  await dismiss();
  await page.setInputFiles('[data-file]', typeof file === 'string' ? path.join(DIR, file) : file);
  await page.waitForFunction(() => /^Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 90000 });
  await dismiss();
  await page.waitForTimeout(500);
  await page.evaluate(() => { const d = document.querySelector('[data-eg47-details]'); d.open = true; d.querySelector('summary').scrollIntoView(); });
  await page.waitForSelector('[data-fo]', { state: 'attached', timeout: 30000 });
};
const rows = () => page.evaluate(() => [...document.querySelectorAll('[data-fo-table] tbody tr')].map((tr) => ({ result: tr.dataset.foRow, cells: [...tr.cells].map((c) => c.textContent) })));
const text = (s) => page.evaluate((q) => document.querySelector(q)?.textContent || '', s);
const run = async () => {
  await page.evaluate(() => document.querySelector('[data-fo-run]').click());
  await page.waitForSelector('[data-fo-table]', { state: 'attached', timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('[data-fo-run]').disabled, null, { timeout: 60000 });
  await page.waitForTimeout(300);
};
const set = (sel, v) => page.evaluate(([s, x]) => { const i = document.querySelector(s); i.value = x; i.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, v]);
const pattern = (list) => list.map((r) => r.result).sort().join();

try {
  console.log('== BimCraft, add-on off');
  await openModel('flood-house.ifc');
  ok(await page.$('[data-fo-off]') !== null && await page.$('[data-fo-run]') === null && asked.length === 0, 'the section says the add-on is off; no Run, nothing sent');
  await page.evaluate(() => document.querySelector('[data-fo-add]').click());
  await page.waitForSelector('[data-fo-run]', { state: 'attached', timeout: 30000 });
  ok(/wms\.geo\.admin\.ch.*api3\.geo\.admin\.ch/.test(await text('[data-fo-hosts]')) && asked.length === 0, 'added: the card names the hosts; still nothing sent', await text('[data-fo-hosts]'));

  console.log('== Run');
  await run();
  let list = await rows();
  ok(asked.length > 0 && asked.length <= 4, 'four requests or fewer: ' + asked.length, asked);
  ok(pattern(list) === 'clear,look,look', 'two look closer, one clear', list);
  ok(/Look closer: 2 · clear: 1 · not known: 0 · above the first 3 m, not judged: 1/.test(await text('[data-fo-sum]')), 'the upper window is skipped and counted: ' + await text('[data-fo-sum]'));
  const by = (re) => list.find((r) => re.test(r.cells.join(' ')));
  ok(by(/Basement.*0\.2 m/)?.result === 'look' && by(/Ground floor.*0\.05 m/)?.result === 'look' && by(/Ground floor.*0\.9 m/)?.result === 'clear', 'basement window 0.2 m and door 0.05 m look closer; 0.9 m clear', list);
  ok(/Surface runoff hazard map/.test(list[0].cells[4]) && /2026|20\d\d-\d\d-\d\d/.test(await text('[data-fo-source]')) && /FOEN/.test(await text('[data-fo-source]')), 'the map in the publisher\'s words, the date and the credit: ' + await text('[data-fo-source]'));
  ok(/not a flood study/.test(await text('[data-fo]')), 'says it is not a flood study');
  await page.evaluate(() => document.querySelector('[data-fo]').scrollIntoView());
  await page.screenshot({ path: path.join(SHOTS, '01-run.png') });
  const n0 = asked.length;
  await set('[data-fo-height]', '1.0');
  list = await rows();
  ok(pattern(list) === 'look,look,look' && asked.length === n0, 'limit 1.0 m: the third flags too, nothing asked again', list);
  await set('[data-fo-only]', 'clear'); ok((await rows()).length === 0, 'filter: clear only is now empty');
  await set('[data-fo-only]', 'all'); await set('[data-fo-sort]', 'sill');
  ok((await rows()).map((r) => parseFloat(r.cells[3])).join() === '0.05,0.2,0.9', 'sorted by sill', await rows());
  await set('[data-fo-class]', '5'); await set('[data-fo-class]', '1');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.evaluate(() => document.querySelector('[data-fo-csv]').click())]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok(/openings-flood\.csv$/.test(dl.suggestedFilename()) && csv.trim().split('\r\n').length === 4 && /Sill above ground/.test(csv) && /FOEN/.test(csv), 'CSV: a head and three rows with source', csv.slice(0, 300));

  console.log('== pick a row');
  await page.evaluate(() => [...document.querySelectorAll('[data-fo-pick]')][0].click());
  await page.waitForTimeout(2500);
  const picked = await page.evaluate(() => ({ pressed: document.querySelector('[data-fo-pick][aria-pressed="true"]') !== null, plan: !!document.querySelector('[data-plan-wrap]:not([hidden])'), sel: window.bimcraftPlan?.state ? window.bimcraftPlan.state.levelId ?? null : null }));
  const sel = await page.evaluate(() => { const b = document.querySelector('[data-props], [data-tab-props], [data-rpanel]'); return (b?.textContent || document.body.innerText).match(/Ground floor|Basement|IfcDoor|IfcWindow|Door|Window/g)?.slice(0, 4) || []; });
  ok(picked.pressed && picked.plan, 'the row is picked and the plan is open', { picked, sel });
  await page.screenshot({ path: path.join(SHOTS, '02-picked.png') });

  console.log('== kept with the project, shown again, marked old');
  const [saved] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]').click())]);
  const bytes = fs.readFileSync(await saved.path());
  ok(bytes.includes('CadCraft_FloodOpenings'), 'the saved file carries the result');
  const before = asked.length;
  await openModel({ name: 'flood-house-screened.ifc', mimeType: 'application/x-step', buffer: bytes });
  await page.waitForSelector('[data-fo-table]', { state: 'attached', timeout: 30000 });
  await page.waitForTimeout(1500);
  ok((await rows()).length === 3 && /Asked on 20\d\d-\d\d-\d\d/.test(await text('[data-fo-source]')) && await page.$('[data-fo-old]') === null && asked.length === before, 'opened again: the list with its date, not old, nothing asked', await text('[data-fo]'));
  const moved = await page.evaluate(async () => {
    const OPS = await import('/assets/apps/bimcraft/dev/model-ops.js'), A = window.bimcraftRes?.api, door = window.bimcraftHazard.openingsMap.screen().rows.find((r) => r.kind === 'door');
    if (!A) return 'no api';
    A.commit(OPS.changeOpening(door.guid, { offset: 3500 }), { label: 'Move', verb: 'Changed' });
    return 'ok';
  });
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.bimcraftHazard.render());
  await page.waitForSelector('[data-fo-old]', { state: 'attached', timeout: 20000 }).catch(() => {});
  ok(moved === 'ok' && /Out of date/.test(await text('[data-fo-old]')), 'the door moved: marked out of date', { moved, old: await text('[data-fo-old]') });
  await page.screenshot({ path: path.join(SHOTS, '03-old.png') });

  console.log('== the same model from another program');
  await openModel('flood-house-other.ifc');
  await run();
  list = await rows();
  ok(pattern(list) === 'clear,look,look' && /not judged: 1/.test(await text('[data-fo-sum]')), 'lists the same four (three judged, one skipped)', list);

  console.log('== outside Switzerland');
  const n1 = asked.length;
  await openModel('flood-house-abroad.ifc');
  await run();
  list = await rows();
  ok(asked.length === n1 && pattern(list) === 'unknown,unknown,unknown' && list.every((r) => /No map there/.test(r.cells[4])), 'no map there, nothing flagged, nothing sent', list);

  console.log('== network cut');
  await openModel('flood-house.ifc');
  mode = 'off';
  await run();
  list = await rows();
  ok(list.length === 3 && pattern(list) === 'unknown,unknown,unknown' && list.every((r) => /Not answered/.test(r.cells[4])), 'rows read "Not answered"', list);
  mode = 'fixtures';
  ok(problems.filter((p) => !/ERR_|Failed to load resource/.test(p)).length === 0, 'BimCraft console clean', problems.slice(0, 5));

  console.log('== CivilCraft: Address to site');
  const before2 = problems.length;
  await page.goto(BASE + '/lab/civilcraft', { waitUntil: 'networkidle' });
  await dismiss();
  await page.waitForFunction(() => window.civilcraft?.project, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.civilcraft.command('eg-site'));
  await page.waitForSelector('#eg-st-lat');
  const n2 = asked.length;
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  await page.evaluate(() => document.querySelector('[data-settings-open]')?.click());
  await page.waitForSelector('[data-addon-toggle="site-ch-flood"]', { state: 'attached', timeout: 30000 });
  await page.evaluate(async () => { const b = document.querySelector('[data-addon-toggle="site-ch-flood"]'); if (!b.checked) b.click(); });
  await page.waitForFunction(() => document.querySelector('[data-addon="site-ch-flood"]')?.dataset.state === 'active', null, { timeout: 20000 });
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  await page.evaluate(() => window.civilcraft.command('eg-site'));
  await page.waitForSelector('[data-eg-st-src="ch-flood"]');
  ok(/wms\.geo\.admin\.ch/.test(await text('[data-eg-st-hosts]')) && asked.length === n2, 'the button and the hosts note; nothing sent yet', await text('[data-eg-st-hosts]'));
  for (const [id, v] of [['lat', 46.901], ['lon', 7.5], ['rad', 100]]) { await page.fill('#eg-st-' + id, String(v)); await page.dispatchEvent('#eg-st-' + id, 'change'); }
  const parcel = { type: 'FeatureCollection', features: [{ type: 'Feature', properties: { parcelnumber: '1' }, geometry: { type: 'Polygon', coordinates: [[[7.4998, 46.9008], [7.5002, 46.9008], [7.5002, 46.9012], [7.4998, 46.9012], [7.4998, 46.9008]]] } }] };
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.evaluate(() => document.querySelector('[data-eg-st-add]').click())]);
  await chooser.setFiles({ name: 'parcel.geojson', mimeType: 'application/geo+json', buffer: Buffer.from(JSON.stringify(parcel)) });
  await page.waitForTimeout(1500);
  const statusSel = '[data-eg-body="cv-eg-site"] p[aria-live]:not([data-eg-st-ground])';
  const status = () => page.evaluate((s) => [...document.querySelectorAll(s)].map((p) => p.textContent).join(' | '), statusSel);
  await page.evaluate(() => document.querySelector('[data-eg-st-src="ch-flood"]').click());
  await page.waitForFunction((s) => /at the point:/.test([...document.querySelectorAll(s)].map((p) => p.textContent).join(' ')), statusSel, { timeout: 60000 }).catch(() => {});
  const st = await status();
  console.log('  status: ' + st);
  ok(/at the point: Surface runoff hazard map/.test(st) && /Parcel corners in a mapped area: 4 of 4/.test(st), 'class at the site point and at the parcel corners', st);
  ok(asked.length - n2 >= 2 && asked.length - n2 <= 6, (asked.length - n2) + ' requests (country, the point and four corners)');
  await page.click('[data-eg-st-run]').catch(() => {});
  await page.waitForTimeout(800);
  const out = await text('[data-eg-st-out]');
  ok(/Flood maps.*At the point: Surface runoff/.test(out), 'the result table has the Flood maps row', out.slice(0, 400));
  await page.screenshot({ path: path.join(SHOTS, '04-civil.png') });
  ok(problems.slice(before2).filter((p) => !/ERR_|Failed to load resource/.test(p)).length === 0, 'CivilCraft console clean', problems.slice(before2, before2 + 5));

  if (process.argv.includes('live')) {
    console.log('== LIVE (one run)');
    mode = 'live';
    await openModel('flood-house.ifc');
    const n3 = asked.length;
    await run();
    list = await rows();
    console.log('  LIVE ' + await text('[data-fo-sum]'));
    for (const r of list) console.log('  LIVE row: ' + r.cells.join(' | '));
    ok(asked.length - n3 >= 1 && asked.length - n3 <= 4 && list.length === 3 && list.every((r) => !/Not answered|No map there/.test(r.cells[4])), 'LIVE: ' + (asked.length - n3) + ' requests, all answered', list);
    await page.screenshot({ path: path.join(SHOTS, '05-live.png') });
  }
} catch (e) {
  ok(false, 'the run finished', String(e?.stack || e));
  await page.screenshot({ path: path.join(SHOTS, 'fail.png') }).catch(() => {});
} finally { await browser.close(); }
console.log(`browser-MW.1515: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
