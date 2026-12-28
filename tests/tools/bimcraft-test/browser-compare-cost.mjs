#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * tools/bimcraft-test/browser-compare-cost.mjs — changed quantities and costs in Compare versions, with the workbook and the PDF (MW.1619), in the real lab
 * page /lab/bimcraft: the sample house in a project folder (the browser's private file system), a price table of three lines, a saved revision, then one wall
 * 2 m longer, a door deleted and a window added.
 *   node tools/bimcraft-test/browser-compare-cost.mjs [--shots <dir>]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launch, labCookie, BASE } from '../gpu-remote/browser.mjs';

const si = process.argv.indexOf('--shots');
const SHOTS = si >= 0 ? process.argv[si + 1] : null;
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
let pass = 0, fail = 0;
const ok = (c, m, extra = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (extra !== '' ? ' — ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 600) : '')); } };
const P = '[data-vault-panel]';
const HOUSE = fs.readFileSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public_html/assets/apps/bimcraft/dev/samples/sample-house.ifc'), 'utf8');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'mw1619-'));

const browser = await launch({ webgl: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', acceptDownloads: true });
await ctx.addCookies(labCookie());
await ctx.addInitScript(() => { localStorage.setItem('cadcraft.vault.who', JSON.stringify({ user: 'Ana', machine: 'WS1' })); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })); });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
const problems = [];
page.on('console', (m) => { if (m.type() === 'error' && !/status of 429/.test(m.text())) problems.push('console: ' + m.text()); });
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const T = (ms = 300) => page.waitForTimeout(ms);
const shot = async (name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png') }); };
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const waitStatus = async (re, timeout = 60000) => { try { await page.waitForFunction((s) => new RegExp(s).test(document.querySelector('[data-status]')?.textContent || ''), re.source, { timeout }); } catch (e) { throw new Error('status never matched ' + re.source + ', it says: ' + (await status())); } };
const openPanel = async () => { await page.locator('[data-vault-open]').first().evaluate((b) => b.click()); await page.locator(P).waitFor(); await T(500); };
const closePanel = async () => { await page.keyboard.press('Escape'); await page.locator(P).waitFor({ state: 'hidden' }); await T(800); };
const row = (file) => page.locator(P + ' .cc-vault-row', { hasText: file });
const act = async (file, name, note = null) => {
  await row(file).locator('[data-vault-act="' + name + '"]').click();
  if (note !== null) { const f = page.locator(P + ' [data-vault-prompt] input').first(); await f.fill(note); await f.press('Enter'); }
  await T(1200);
};
const section = async (sel) => {
  await page.evaluate(() => { const h = document.querySelector('[data-models-sec] > h2'); if (h?.getAttribute('data-af') === 'closed') h.click(); });
  await T(300);
  await page.locator(sel).evaluate((d) => { d.open = false; }); await T(100); await page.locator(sel).evaluate((d) => { d.open = true; }); await T(1200);
};
let id = 0;
const call = async (name, args = {}) => {
  const r = await page.evaluate(([n, a, i]) => window.bimcraftControl.handle({ jsonrpc: '2.0', id: i, method: 'tools/call', params: { name: n, arguments: a } }, 'my-script'), [name, args, ++id]);
  const res = r.result;
  if (!res || res.isError) throw new Error(name + ': ' + (res?.content?.[0]?.text || JSON.stringify(r.error)).slice(0, 400));
  await T(1500);
  return res.structuredContent;
};
const quiet = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return !s || (!s.busy && !s.reloading && !s.queue?.length); }, null, { timeout: 90000 });
const download = async (sel) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.click(sel)]); const f = path.join(TMP, dl.suggestedFilename()); await dl.saveAs(f); return { name: dl.suggestedFilename(), file: f, bytes: fs.readFileSync(f) }; };
const compare = async (older) => {
  await section('[data-compare-details]');
  await page.selectOption('[data-cmp-old]', older);
  await page.selectOption('[data-cmp-new]', '0');
  await page.click('[data-cmp-run]');
  await waitStatus(/^Compared:/);
  await page.locator('[data-cmpc="ready"]').waitFor({ timeout: 90000 });
  return page.evaluate(() => window.bimcraftCompare.numbers());
};
/** The cells of one sheet of a workbook: [[text or number]] with the formulas kept beside them. */
const sheet = (file, i) => {
  const xml = execFileSync('unzip', ['-p', file, 'xl/worksheets/sheet' + i + '.xml'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const cells = new Map();
  for (const m of xml.matchAll(/<c r="([A-Z]+)(\d+)"[^>]*?(?:\/>|>(.*?)<\/c>)/g)) {
    const body = m[3] || '', f = /<f>(.*?)<\/f>/.exec(body)?.[1], t = /<t[^>]*>(.*?)<\/t>/s.exec(body)?.[1], v = /<v>(.*?)<\/v>/.exec(body)?.[1];
    cells.set(m[1] + m[2], { f: f?.replace(/&apos;|&#39;/g, "'"), v: t !== undefined ? t : v !== undefined ? Number(v) : undefined });
  }
  return { xml, cells };
};
const columns = (s) => [...s.cells.keys()].filter((k) => /[A-Z]+2$/.test(k)).map((k) => ({ col: k.slice(0, -1), head: s.cells.get(k).v }));

try {
  await page.goto(BASE + '/lab/bimcraft?space=paper', { waitUntil: 'load', timeout: 90000 });
  await T(4000);
  await page.evaluate(async (house) => {
    const { browserFs } = await import('/assets/apps/bimcraft/dev/vault/vault-fs.js');
    const { initVault } = await import('/assets/apps/bimcraft/dev/vault/vault.js');
    const root = await navigator.storage.getDirectory();
    await root.removeEntry('Job1619', { recursive: true }).catch(() => {});
    const dir = await root.getDirectoryHandle('Job1619', { create: true });
    window.showDirectoryPicker = async () => dir;
    const fsx = browserFs(dir);
    await fsx.write('House.ifc', new TextEncoder().encode(house));
    const v = (await initVault(fsx, { name: 'Job' }, { user: 'Ana', machine: 'WS1' })).vault;
    await v.add('House.ifc');
  }, HOUSE);
  // the Documents panel needs a model open to be offered
  await page.setInputFiles('[data-file]', { name: 'loose.ifc', mimeType: 'application/x-step', buffer: Buffer.from(HOUSE) });
  await waitStatus(/^Opened /);
  await openPanel();
  await page.locator(P + ' [data-vault-pick]').click();
  await row('House.ifc').waitFor();
  await row('House.ifc').locator('[data-vault-act="open"]').click();
  await page.locator(P).waitFor({ state: 'hidden' });
  await T(3000);
  await openPanel(); await act('House.ifc', 'checkout'); await closePanel();

  console.log('== the price table and the walls the revision keeps');
  const md = await call('model_describe');
  const level = md.levels[0];
  await call('cost5d_prices_set', { currency: 'EUR', rows: [
    { id: 'walls', match: ['siding', 'brick', 'concrete masonry'], classes: ['IFCWALL', 'IFCWALLSTANDARDCASE'], unit: 'm2', mat: 50, lab: 0, waste: 0 },
    { id: 'floors', match: ['concrete'], classes: ['IFCSLAB'], unit: 'm3', mat: 200, lab: 0, waste: 0 },
    { id: 'doors', match: ['door'], classes: ['IFCDOOR'], unit: 'item', mat: 300, lab: 0, waste: 0 },
  ] });
  // a free wall 4 m long away from the house, and the one it will be extended to, 6 m from its start
  const free = (await call('walls_add', { level: level.guid, points: [[-30000, 0], [-26000, 0]] })).walls[0];
  await quiet();
  const target = (await call('walls_add', { level: level.guid, points: [[-24000, -2000], [-24000, 2000]] })).walls[0];
  await quiet();
  const wallBefore = (await call('walls_list', { level: level.guid })).walls.find((w) => w.guid === free);
  await openPanel(); await act('House.ifc', 'checkin', 'prices and two walls');
  await page.waitForFunction(() => /A\.2/.test(document.querySelector('[data-vault-panel]')?.textContent || ''), null, { timeout: 30000 }).catch(() => {});
  const rowText = await row('House.ifc').innerText();
  ok(/A\.[2-9]/.test(rowText), 'checked in as a new revision', rowText);
  await closePanel();
  await openPanel(); await act('House.ifc', 'checkout'); await closePanel();

  console.log('== one wall longer, a door deleted, a window added');
  await call('walls_trim_extend', { wall: free, to: target, end: 'b' }); await quiet();
  const wallNow = (await call('walls_list', { level: level.guid })).walls.find((w) => w.guid === free);
  const longer = (wallNow.length - wallBefore.length) / 1000;
  ok(Math.abs(longer - 2) < 0.2, 'the wall is about 2 m longer: ' + longer.toFixed(3) + ' m');
  const walls = (await call('walls_list', { level: level.guid })).walls;
  const door = walls.flatMap((w) => w.openings).find((o) => o.kind === 'door');
  await call('elements_delete', { guids: [door.guid] }); await quiet();
  const win = (await call('opening_add', { wall: free, kind: 'window', offset: 1000 })).window; await quiet();

  console.log('== compare with the revision');
  const d = await compare('r:A.2');
  const e = (g) => d.elements.find((x) => x.guid === g);
  const w = e(free);
  const height = wallNow.height / 1000;
  console.log('   wall area ' + w.q.area.before + ' → ' + w.q.area.now + ' (diff ' + w.q.area.diff + '), length diff ' + longer + ', height ' + height + ', window ' + JSON.stringify(e(win).q.area));
  // the window in the longer wall takes its own face out of the wall's net area
  const winArea = e(win).q.area.now ?? 0;
  ok(w.state === 'changed' && Math.abs(w.q.area.diff - (longer * height - winArea)) < 0.05, 'the wall row: area before and now, the difference is the added length × height less the window (by hand ' + (longer * height - winArea).toFixed(3) + ')', w.q.area);
  ok(Math.abs(w.cost.diff - w.q.area.diff * 50) < 0.05, 'its cost difference is the area difference × 50', w.cost);
  const dr = e(door.guid);
  ok(dr?.state === 'removed' && dr.q.count.diff === -1 && dr.cost.diff === -300, 'the door: -1 and -300', dr && [dr.q.count, dr.cost]);
  ok(e(win)?.state === 'added' && e(win).q.count.diff === 1 && e(win).cost.now === null && d.unpriced.some((u) => u.guid === win), 'the window: +1 and not priced', e(win)?.cost);
  const sum = (list) => Math.round(list.reduce((s, x) => s + (x.cost?.diff || 0), 0) * 100) / 100;
  ok(sum(d.elements) === d.totals.cost.diff && sum(d.groups) === d.totals.cost.diff && sum(d.lines) === d.totals.cost.diff, 'the total difference equals the sum of the rows: ' + d.totals.cost.diff, [sum(d.elements), sum(d.groups), sum(d.lines)]);
  const panel = await page.locator('[data-cmpc]').innerText();
  ok(/Total cost: EUR [\d,.]+ before, EUR [\d,.]+ now, difference [+-]?EUR|Total cost: EUR [\d,.]+ before, EUR [\d,.]+ now, difference EUR [+-]?[\d,.]+/.test(panel) && /price table of/.test(panel), 'the panel has the total line and names the price table', panel.slice(0, 300));
  ok(await page.locator('[data-cmpc-group]').count() === d.groups.length, 'one row per type: ' + d.groups.length);
  ok(await page.locator('[data-cmp="added"]').count() === 1 && await page.locator('[data-cmp="removed"]').count() === 1, 'the lists are still there');
  const g = page.locator('[data-cmpc-group="IFCWINDOW"][data-cmpc-type="' + e(win).type.replace(/"/g, '\\"') + '"] button').first();
  await g.click(); await T(800);
  const sel = await page.evaluate(() => [...document.querySelector('[data-canvas]').viewer.selection].length);
  ok(sel > 0 && await page.locator('[data-cmpc-element="' + win + '"]').count() === 1, 'clicking a type opens its elements and selects them (' + sel + ')');
  await page.locator('[data-cmpc-table]').scrollIntoViewIfNeeded();
  await shot('mw1619-01-panel');

  console.log('   added / removed: ' + d.elements.filter((x) => x.state === 'added' || x.state === 'removed').map((x) => x.state + ' ' + x.cls + ' ' + x.name).join('; '));
  console.log('   width: ' + JSON.stringify(await page.evaluate(() => { const w = document.querySelector('.bc-cmpc-wrap'); return [w.clientWidth, w.scrollWidth]; })));
  await page.locator('[data-cmpc]').screenshot({ path: path.join(SHOTS || TMP, 'mw1619-00-table.png') });
  console.log('== the workbook');
  const x = await download('[data-cmpc-xlsx]');
  const wb = execFileSync('unzip', ['-p', x.file, 'xl/workbook.xml'], { encoding: 'utf8' });
  const names = [...wb.matchAll(/<sheet name="([^"]+)"/g)].map((m) => m[1]);
  ok(names.join() === 'Summary,By type,Elements,Costs,Not priced', 'five sheets: ' + names.join(', ') + ' (' + x.name + ')');
  for (const n of [2, 3, 4]) {
    const s = sheet(x.file, n);
    let wrong = 0, formulas = 0;
    for (const [ref, c] of s.cells) {
      const m = /^SUM\(([A-Z]+)(\d+):[A-Z]+(\d+)\)$/.exec(c.f || '');
      if (!m) continue;
      formulas++;
      let t = 0; for (let r = Number(m[2]); r <= Number(m[3]); r++) { const v = s.cells.get(m[1] + r)?.v; if (typeof v === 'number') t += v; }
      if (Math.abs(t - c.v) > 0.005) wrong++;
    }
    ok(formulas > 0 && !wrong && /state="frozen"/.test(s.xml) && /<autoFilter/.test(s.xml), names[n - 1] + ': ' + formulas + ' totals add up; frozen header, filter');
    const col = columns(s).find((c) => c.head === 'Cost (EUR) · Difference')?.col;
    ok(col && Math.abs(s.cells.get(col + '1').v - d.totals.cost.diff) < 0.005, names[n - 1] + ': cost difference as in the panel', col && s.cells.get(col + '1'));
  }
  const styles = execFileSync('unzip', ['-p', x.file, 'xl/styles.xml'], { encoding: 'utf8' });
  ok(/EUR /.test(styles), 'money cells carry the currency');
  const sm = sheet(x.file, 1), text = [...sm.cells.values()].map((c) => c.v).join(' | ');
  ok(/Saved revision A\.2/.test(text) && /price table/.test(text) && /identity/.test(text), 'Summary names both versions, the price table and the notes', text.slice(0, 400));

  console.log('== the PDF');
  const pdf = await download('[data-cmpc-pdf]');
  let words = '';
  try { words = execFileSync('pdftotext', ['-layout', pdf.file, '-'], { encoding: 'utf8' }); } catch { words = pdf.bytes.toString('latin1'); }
  ok(pdf.bytes.subarray(0, 4).toString() === '%PDF' && /Changed quantities and costs/.test(words) && /Saved revision A\.2/.test(words) && /By type/.test(words) && /Not priced/.test(words), 'the PDF opens with the summary and the tables (' + pdf.name + ')', words.slice(0, 300));
  if (SHOTS) { try { execFileSync('pdftoppm', ['-r', '60', '-png', pdf.file, path.join(SHOTS, 'mw1619-pdf')]); } catch {} fs.copyFileSync(x.file, path.join(SHOTS, x.name)); fs.copyFileSync(pdf.file, path.join(SHOTS, pdf.name)); }

  console.log('== the assistant tool');
  const t = await call('compare_quantities', { against: 'A.2' });
  ok(t.priced && t.totals.cost.diff === d.totals.cost.diff && t.elements.some((x) => x.guid === free) && t.older.name === 'Saved revision A.2', 'compare_quantities gives the same figures', t.totals);

  console.log('== two open models');
  await page.click('[data-cmp-clear]');
  await page.evaluate(async (house) => { await window.bimcraftModels.add(new File([house], 'house-original.ifc')); window.bimcraftModels.setActive(0); }, HOUSE);
  await T(4000);
  const mi = await page.evaluate(() => window.bimcraftModels.list().map((m) => m.mi));
  const two = await compare(String(mi[1]));
  ok(two.priced && two.totals.added > 0 && await page.locator('[data-cmpc-table]').count() === 1 && two.elements.some((x) => x.guid === free && x.state === 'added'), 'two open models: the same table, priced from the newer one', [two.totals.added, two.totals.removed]);

  console.log('== no price table');
  await page.click('[data-cmp-clear]');
  await call('cost5d_prices_set', { remove: ['walls', 'floors', 'doors'] }); await quiet();
  const q = await compare('r:A.2');
  const none = await page.locator('[data-cmpc]').innerText();
  ok(!q.priced && q.totals.cost === null && /No costs, quantities only/.test(none) && await page.locator('[data-cmpc-total]').count() === 0 && await page.locator('[data-cmpc-metric="cost"]').count() === 0, 'quantities only, with the words', none.slice(0, 300));
  await shot('mw1619-02-noprices');
} catch (err) {
  ok(false, 'ran to the end', String(err.stack || err).split('\n').slice(0, 5).join(' | '));
  await shot('mw1619-stopped');
}
ok(!problems.length, 'no console errors', problems.slice(0, 5).join(' | '));
console.log('\n' + pass + ' passed, ' + fail + ' failed');
await browser.close();
fs.rmSync(TMP, { recursive: true, force: true });
process.exit(fail ? 1 : 0);
