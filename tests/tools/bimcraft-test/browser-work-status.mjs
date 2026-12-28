/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-work-status.mjs: MW.1665, Status and cost on the real /lab page: a status file (CSV, then JSON keyed by Tag), the report, the
 * three color modes with the date slider in 3D and on the plan, Update from the file, undo, the earlier colors back, save and reopen.
 * Run as root on the lab server: node tools/bimcraft-test/browser-work-status.mjs [--shots <dir>]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openLab, REPO } from './bk-page.mjs';

const HOUSE = path.join(REPO, 'fixtures/showcase/bimcraft-house.ifc');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bim-wstat-'));
const L = await openLab({ tag: 'bimwstat', viewport: { width: 1600, height: 1100 } });
const { page, ok } = L;
page.setDefaultTimeout(90000);
const step = (m) => console.log('== ' + m + ' (' + Math.round(process.uptime()) + 's)');
const st = () => page.evaluate(() => window.bimcraftWorkStatus.state());
const counts = (s) => Object.fromEntries(s.legend.map((l) => [l.id, l.count]));
const status = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const slide = async (iso) => { await page.evaluate((v) => { const s = document.querySelector('[data-wstat-day]'); s.value = String(Math.round(Date.parse(v + 'T00:00:00Z') / 86400000)); s.dispatchEvent(new Event('input', { bubbles: true })); }, iso); await page.waitForTimeout(250); };
const pick = async (sel, v) => { await page.selectOption(sel, v); await page.waitForTimeout(400); };
/** Is the plan painted with the same colors as the 3D view? */
const planFollows = () => page.evaluate(() => { const lg = window.bimcraftPlan?.view?.lookOf?.(), c = window.bimcraftPicture.viewer().baseColors; return !!lg && !!c && lg.look === 'wstat' && lg.colorOf.size === c.size && [...lg.colorOf].every(([k, x]) => c.get(k) === x); });
const viewColors = () => page.evaluate(() => { const c = window.bimcraftPicture.viewer().baseColors; return c ? JSON.stringify([...c].sort((a, b) => a[0] - b[0])) : 'none'; });
const elements = () => page.evaluate(() => { const e = window.bimcraftRes.api.ed(); return window.bimcraftWorkStatus && e; });
const openPanel = async () => { await page.evaluate(() => { const p = document.querySelector('[data-wstat]'); if (!p || p.hidden) document.querySelector('[data-wstat-open]').click(); }); await page.waitForSelector('[data-wstat]:not([hidden])'); };
const closePanel = async () => { await page.click('[data-wstat-close]'); await page.waitForTimeout(400); };
const open = async (file) => { await page.setInputFiles('[data-file]', file); await L.waitStatus(/^Opened /, 150000); await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b?.getAttribute('aria-pressed') !== 'true') b?.click(); }); await page.waitForFunction(() => window.bimcraftPlan?.state?.data?.walls?.length, null, { timeout: 150000 }); await L.settled(); await page.waitForTimeout(1000); };

try {
  step('open');
  await page.evaluate(() => document.querySelector('.nh-offer [data-k="no"]')?.click());
  await open(HOUSE);
  const model = await page.evaluate(async () => {
    const WS = await import('/assets/apps/bimcraft/dev/work-status.js');
    const e = window.bimcraftRes.api.ed(), k = WS.elementKeys(e);
    const walls = window.bimcraftPlan.state.data.walls.map((w) => ({ guid: w.guid, tag: e.api.GetLine(e.mid, w.id, false).Tag?.value || '' }));
    return { walls, tags: [...k.byTag.keys()].length };
  });
  console.log('  walls ' + model.walls.length + ', tags in the model ' + model.tags);
  const W = model.walls.map((w) => w.guid);
  ok(W.length >= 6, 'the sample house has walls to mark', String(W.length));

  step('the panel, from the menu');
  await page.evaluate(() => { const vf = window.bimcraftWorkStatus; if (!vf) throw new Error('not mounted'); });
  // the view had Color by before the panel: it must come back
  await page.evaluate(() => document.querySelector('[data-rtab="color"], [data-tab="color"]')?.click());
  await page.waitForTimeout(500);
  const colorSel = await page.$('[data-color-field]');
  if (colorSel) { await page.evaluate(() => { const s = document.querySelector('[data-color-field]'); s.value = 'cls'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(500); }
  const before = await viewColors();
  ok(before !== 'none', 'Color by property is on before the panel', before.slice(0, 60));
  // the file picker of the browser, stood in for: the same handle is read again by Update from the file
  const csvText = 'GlobalId;state;cost;start;finish\n' + [
    W[0] + ';done;1.200,50;01.12.2026;05.12.2026', W[1] + ';in progress;800;04.12.2026;12.12.2026', W[2] + ';open;500;15.12.2026;20.12.2026',
    W[3] + ';open;2.000;10.12.2026;19.12.2026', 'gone-1;done;5;01.12.2026;02.12.2026', 'gone-2;open;x;;'].join('\n') + '\n';
  await page.evaluate((text) => { window.__text = text; window.showOpenFilePicker = async () => [{ name: 'work.csv', getFile: async () => new File([window.__text], 'work.csv') }]; }, csvText);
  await openPanel();
  ok(/From a file/.test(await page.textContent('[data-wstat]')), 'the panel is open');

  step('the report');
  await page.click('[data-wstat-open-file]');
  await page.waitForSelector('[data-wstat-dialog]');
  const rep = await page.evaluate(() => { const c = document.querySelector('[data-wstat-counts]'); return { ...c.dataset, unmatched: document.querySelector('[data-wstat-unmatched]')?.getAttribute('data-wstat-unmatched'), text: document.querySelector('[data-wstat-report]').textContent, col: document.querySelector('[data-wstat-col-key]').value, dec: document.querySelector('[data-wstat-decimal]').value, dates: document.querySelector('[data-wstat-dates]').value }; });
  ok(rep.rows === '6' && rep.matched === '4' && rep.changes === '4' && rep.unmatched === '2' && /gone-1/.test(rep.text) && /gone-2/.test(rep.text), 'the report names the two unmatched rows before anything is written', JSON.stringify(rep));
  ok(rep.col === 'GlobalId' && rep.dec === ',' && rep.dates === 'dmy', 'column, decimal mark and date order guessed');
  ok((await page.evaluate(() => window.bimcraftRes.api.ed().changes.length)) === 0, 'nothing written yet');
  await L.shot('1-report');
  await page.click('[data-wstat-bring]');
  await L.waitStatus(/^Brought in 4 elements from work\.csv/);
  await page.waitForTimeout(1500);

  step('status');
  await slide('2026-12-11');
  let s = await st();
  ok(s.mode === 'status' && s.source === 'file' && counts(s).done === 1 && counts(s).started === 2 && counts(s).notstarted === 1, 'on the 11th: one done, two started, one not started', JSON.stringify(s.legend));
  ok(Object.values(s.colors || {}).length === 4 && new Set(Object.values(s.colors)).size === 3, 'three colors');
  ok(await planFollows(), 'the plan has the same colors');
  ok(await page.locator('[data-wstat-row]').count() === 3 && (await page.textContent('[data-wstat-legend]')).includes('Not started'), 'a legend with counts');
  await L.shot('2-status');
  await slide('2026-12-01');
  s = await st(); ok(counts(s).started === 1 && counts(s).notstarted === 3 && s.day === '2026-12-01', 'at the start: three not started, one started', JSON.stringify(s.legend));
  await slide('2026-12-21');
  s = await st(); ok(counts(s).done === 4 && await planFollows(), 'after the last finish all done, the plan too', JSON.stringify(s.legend));
  await page.click('[data-wstat-row="done"] button'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => window.bimcraftPicture.viewer().vis.isolated?.size === 4), 'a click on a legend row isolates it');
  await page.click('[data-wstat-row="done"] button'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => !window.bimcraftPicture.viewer().vis.isolated), 'a second click shows all again');
  await slide('2026-11-30');
  await page.click('[data-wstat-play]'); await page.waitForTimeout(1500);
  const played = (await st()).day;
  await page.evaluate(() => { const b = document.querySelector('[data-wstat-play]'); if (b.getAttribute('aria-pressed') === 'true') b.click(); });
  ok(played > '2026-12-02', 'Play moves the date', played);

  step('cost');
  await pick('[data-wstat-mode]', 'cost');
  await slide('2026-12-05');
  s = await st(); const t1 = s.total;
  await slide('2026-12-21');
  s = await st();
  ok(t1 > 1200 && Math.abs(s.total - 4500.5) < 1e-6 && s.costAll === 4500.5 && s.total > t1, 'the running total grows with the slider', t1 + ' -> ' + s.total);
  ok(s.legend.filter((l) => l.id.startsWith('cost')).length === 6 && s.legend.some((l) => l.id === 'grey' && l.count > 0), 'six ranges and the rest greyed', JSON.stringify(s.legend));
  ok(await planFollows(), 'the plan follows the cost colors');
  await page.fill('[data-wstat-max]', '1000'); await page.dispatchEvent('[data-wstat-max]', 'change'); await page.waitForTimeout(300);
  ok((await page.textContent('[data-wstat-legend]')).includes('1,000'), 'a typed high end is used');
  await L.shot('3-cost');
  await page.fill('[data-wstat-max]', ''); await page.dispatchEvent('[data-wstat-max]', 'change');

  step('dates');
  await pick('[data-wstat-mode]', 'dates');
  s = await st();
  ok(s.legend.filter((l) => l.id.startsWith('date')).reduce((n, l) => n + l.count, 0) === 4, 'every element with a date is colored early to late', JSON.stringify(s.legend));
  await L.shot('4-dates');
  await pick('[data-wstat-mode]', 'status');

  step('undo once, redo');
  await page.evaluate(() => window.bimcraftRes.api.ed() && document.querySelector('[data-model-undo], [data-undo]')?.click());
  await page.waitForTimeout(2500);
  let n = await page.evaluate(async () => (await import('/assets/apps/bimcraft/dev/work-status-agents.js')).workStatusTools({ ed: () => window.bimcraftRes.api.ed() }).find((x) => x.name === 'work_status_color').run({}).from_file);
  if (n !== 0) { await page.keyboard.press('Control+z'); await page.waitForTimeout(2500); n = await page.evaluate(async () => (await import('/assets/apps/bimcraft/dev/work-status.js')).readWorkStatus(new (await import('/assets/apps/bimcraft/dev/model-write.js')).ModelWriter(window.bimcraftRes.api.ed().W, window.bimcraftRes.api.ed().api, window.bimcraftRes.api.ed().mid)).length); }
  ok(n === 0, 'one undo and the values are gone', String(n));
  await page.keyboard.press('Control+y'); await page.waitForTimeout(2500);
  await openPanel(); await pick('[data-wstat-source]', 'file');
  s = await st(); ok(s.elements === 4 && s.on, 'redo brings them back', JSON.stringify([s.elements, s.on]));

  step('update from the file');
  await page.evaluate(([a, b, c]) => { window.__text = window.__text.replace(a + ';done;1.200,50;01.12.2026;05.12.2026', a + ';done;1.500;01.12.2026;07.12.2026').replace(b + ';in progress', b + ';done').replace(c + ';open;500', c + ';open;650'); }, [W[0], W[1], W[2]]);
  await page.click('[data-wstat-update]');
  await L.waitStatus(/^Updated 3 elements from work\.csv/);
  await page.waitForTimeout(1500);
  ok(await page.locator('[data-wstat-dialog]').count() === 0, 'nothing is asked');
  ok(/2 rows match no element/.test(await status()), 'the status line still names the unmatched rows', await status());
  await pick('[data-wstat-mode]', 'cost'); await slide('2026-12-21');
  s = await st(); ok(s.costAll === 1500 + 800 + 650 + 2000, 'the three rows changed', String(s.costAll));
  await pick('[data-wstat-mode]', 'status');

  step('off gives the earlier colors back');
  await closePanel();
  ok(await viewColors() === before, 'Color by is back exactly', (await viewColors()).slice(0, 80));
  ok(await page.evaluate(() => { const lg = window.bimcraftPlan.view.lookOf?.(); return !lg || lg.look !== 'wstat'; }), 'the plan is back too');
  await page.evaluate(() => document.querySelector('[data-color-off]')?.click()); await page.waitForTimeout(400);

  step('with the 4D schedule on');
  await page.evaluate(() => window.bimcraftFourD.open('plan.csv', 'Task,Start,Finish,Field,Value\n' + 'Walls,2026-12-01,2026-12-06,Class,IfcWall\nSlabs,2026-12-10,2026-12-14,Class,IfcSlab\n'));
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.bimcraftFourD.day(Math.round(Date.parse('2026-12-03T00:00:00Z') / 86400000)));
  const fdBefore = [await viewColors(), await page.evaluate(() => window.bimcraftPicture.viewer().vis.isolated?.size || 0)];
  await openPanel(); await pick('[data-wstat-source]', 'file'); await slide('2026-12-12');
  s = await st();
  ok(s.on && await page.evaluate(() => !window.bimcraftPicture.viewer().vis.isolated), 'the panel colors over 4D, nothing see-through', JSON.stringify(s.legend));
  await pick('[data-wstat-mode]', 'dates');
  s = await st(); ok(s.legend.some((l) => l.id === 'late' && l.count > 0), 'late against the plan in the warning color', JSON.stringify(s.legend));
  await closePanel();
  const fdAfter = [await viewColors(), await page.evaluate(() => window.bimcraftPicture.viewer().vis.isolated?.size || 0)];
  ok(JSON.stringify(fdAfter) === JSON.stringify(fdBefore), 'off: the 4D day is painted as it was', JSON.stringify([fdBefore[1], fdAfter[1]]));

  step("the model's own values");
  await openPanel(); await pick('[data-wstat-source]', 'model'); await pick('[data-wstat-mode]', 'status'); await slide('2026-12-08');
  s = await st(); ok(s.source === 'model' && counts(s).done > 0 && counts(s).notstarted > 0, 'status from the 4D schedule at the slider day', JSON.stringify(s.legend));
  await page.evaluate((g) => window.bimcraftSite.mark('started', '2026-12-07', [window.bimcraftPlan.state.data.walls.find((w) => w.guid === g).id]), W[0]);
  await page.waitForTimeout(1800);
  s = await st(); ok(s.on && counts(s).started === 1, 'a Site progress mark wins over the schedule', JSON.stringify([s.on, s.legend]));
  await page.evaluate(async () => { const C = await import('/assets/apps/bimcraft/dev/cost5d.js'); window.bimcraftRes.api.ed().modelChange(C.setCostSettings({ rows: [{ id: 'walls', match: ['wall', 'brick', 'concrete', 'stud'], classes: ['IFCWALL', 'IFCWALLSTANDARDCASE'], unit: 'm2', mat: 10, lab: 5 }] })); });
  await closePanel(); await openPanel(); await pick('[data-wstat-mode]', 'cost');
  s = await st(); ok(s.costAll > 0, "cost from the model's own price table", String(s.costAll));
  await pick('[data-wstat-mode]', 'status');
  await closePanel();
  await page.evaluate(() => document.querySelector('[data-4d-clear]')?.click()); await page.waitForTimeout(500);

  step('a JSON file keyed by Tag');
  await page.evaluate(() => { delete window.showOpenFilePicker; window.showOpenFilePicker = undefined; });
  const tagged = model.walls.filter((w) => w.tag);
  let json = null;
  if (tagged.length >= 2) json = { [tagged[0].tag]: { status: 'done', cost: 10 }, [tagged[1].tag]: { status: 'parked', cost: 20 } };
  else {   // the sample house has no Mark on its walls: give two of them one, as the Properties panel does
    await page.evaluate(([a, b]) => { const e = window.bimcraftRes.api.ed(), ids = window.bimcraftPlan.state.data.walls; for (const [g, m] of [[a, 'WALL-A'], [b, 'WALL-B']]) e.setAttribute(ids.find((w) => w.guid === g).id, 'Tag', m); }, [W[4], W[5]]);
    json = { 'WALL-A': { status: 'done', cost: 10 }, 'WALL-B': { status: 'parked', cost: 20 } };
  }
  const jf = path.join(TMP, 'other.json'); fs.writeFileSync(jf, JSON.stringify(json));
  await openPanel();
  await page.setInputFiles('[data-wstat-input]', jf);
  await page.waitForSelector('[data-wstat-dialog]');
  ok((await page.inputValue('[data-wstat-col-key]')) === 'id' && /parked/.test(await page.textContent('[data-wstat-unknown]')), 'JSON: the id is the key; the unknown word is named');
  await page.locator('[data-wstat-word]').nth(1).selectOption('started');
  ok(await page.locator('[data-wstat-unknown]').count() === 0, 'the word mapped');
  ok((await page.getAttribute('[data-wstat-counts]', 'data-matched')) === '2', 'both matched by Tag', await page.textContent('[data-wstat-report]'));
  await page.click('[data-wstat-bring]');
  await L.waitStatus(/^Brought in 2 elements from other\.json/);
  await page.waitForTimeout(1500);

  step('save and open again');
  const saved = path.join(TMP, 'saved.ifc');
  const b64 = await page.evaluate(() => { const b = window.bimcraftRes.api.ed().save(); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); });
  fs.writeFileSync(saved, Buffer.from(b64, 'base64'));
  await closePanel();
  await page.reload({ waitUntil: 'networkidle' });
  await page.evaluate(() => document.querySelector('.nh-offer [data-k="no"]')?.click());
  await open(saved);
  await openPanel();
  s = await st();
  ok(s.source === 'file' && s.elements === 6, 'reopened: the values are there', JSON.stringify([s.source, s.elements]));
  ok(/other\.json, read /.test(await page.textContent('[data-wstat-info]')) && await page.locator('[data-wstat-update]').count() === 1, 'and the file and mapping: Update from the file is offered');
  await page.evaluate(() => { window.showOpenFilePicker = undefined; });   // the browser's own picker cannot be driven: the file input's chooser stands for it
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-wstat-update]')]);
  await chooser.setFiles(jf);
  await page.waitForTimeout(1200);
  ok(await page.locator('[data-wstat-dialog]').count() === 0 && /nothing changed|Updated/.test(await status()), 'after a reload the file is chosen again and nothing else is asked', await status());
  await L.shot('5-reopened');
  await closePanel();
  await page.keyboard.press('Control+k');   // the command box finds it by its name
  await page.keyboard.type('Status and', { delay: 40 });
  await page.waitForTimeout(2000);
  const named = await page.getByText('Status and cost…').first().isVisible();
  ok(named, 'the command is found by its name');
} catch (e) {
  ok(false, 'the run stopped', String(e.message).slice(0, 600));
  await L.shot('stopped');
}
const code = L.done();
await L.close();
fs.rmSync(TMP, { recursive: true, force: true });
process.exit(code);
