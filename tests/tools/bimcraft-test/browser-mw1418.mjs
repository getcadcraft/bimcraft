#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: tmp/shots/mw1418/mw1418.ifc
/** browser-mw1418.mjs : MW.1418 on the real /lab/bimcraft page: Give to rooms (one undo), Save list and Read list, a refused file, uses with no rate
 *  and rows of zeros, Missing inputs, Properties. Every rate below is a round made-up number, not from any code or standard.
 *    node tools/bimcraft-test/make-mw1418.mjs && tools/gpu-remote/run.sh --session mw1418 --lab --timeout 600 -- tools/bimcraft-test/browser-mw1418.mjs */
import fs from 'node:fs';
import { openLab, REPO } from '../shell-test/lab-page.mjs';
const OUT = REPO + '/tmp/shots/mw1418/';
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) + ')' : '')); } };
const lab = await openLab('mw1418');
try {
  const { page } = await lab.page('bimcraft', { layout: 'standard', viewport: { width: 1600, height: 1000 }, prepare: false, init: () => { window.showSaveFilePicker = undefined; } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.setInputFiles('[data-file]', OUT + 'mw1418.ifc');
  await page.waitForFunction(() => /Opened .*element/.test([...document.querySelectorAll('[data-status], [role="status"]')].map((e) => e.textContent).join(' ')), null, { timeout: 180000 });
  await page.waitForTimeout(2000);
  const P = '[data-mepcalc] ';
  const click = async (sel, wait = 900) => { await page.evaluate((s) => document.querySelector(s).click(), P + sel); await page.waitForTimeout(wait); };
  const set = (sel, v) => page.evaluate(([s, v]) => { const i = document.querySelector(s); i.value = v; i.dispatchEvent(new Event('change')); }, [P + sel, v]);
  const rooms = () => page.evaluate(() => [...document.querySelectorAll('[data-mepcalc] [data-vent-table="rooms"] tbody tr')].map((r) => { const c = [...r.children]; return { name: c[0].textContent, level: c[1].textContent, use: c[2].textContent, need: c[6].textContent, result: c[12].textContent, gap: r.dataset.ventGap || '' }; }));
  const said = () => page.evaluate(() => document.querySelector('[data-mepcalc] [data-mepc-say]')?.textContent || '');
  const table = () => page.evaluate(() => [...document.querySelectorAll('[data-mepcalc] [data-vent-rates] tbody tr')].map((r) => [r.children[0].textContent, ...[...r.querySelectorAll('input')].map((i) => i.value)].join('|')));
  await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); }); await page.waitForTimeout(2000);
  await page.evaluate(() => { const s = document.querySelector('[data-model-units]'); s.value = 'mm'; s.dispatchEvent(new Event('change', { bubbles: true })); }); await page.waitForTimeout(800);
  await page.evaluate(() => document.querySelector('#bc-tab-calc')?.click());
  await click('[data-mepc-tab="vent"]');
  await click('[data-mepc-check="vent"]', 1500);
  let r = await rooms(); console.log('       start', JSON.stringify(r));
  ok(r.length === 6 && new Set(r.map((x) => x.level)).size === 2 && r.every((x) => x.use === 'All rooms' && !x.gap), 'six rooms on two levels', r);

  console.log('\n1. Classroom row, Give to rooms, one undo');
  const addRow = async (name) => { await page.evaluate((n) => { document.querySelector('[data-mepcalc] [data-vent-newuse]').value = n; }, name); await click('[data-vent-add]'); };
  await addRow('Classroom');
  await set('[data-vent-rate="Classroom.perPersonLps"]', '10'); await set('[data-vent-rate="Classroom.perM2Lps"]', '1'); await set('[data-vent-rate="Classroom.areaPerPersonM2"]', '5');
  const dens = await page.evaluate(() => document.querySelector('[data-mepcalc] [data-vent-density="Classroom"]')?.textContent);
  ok(dens === '= 20 people per 100 m²', 'people per 100 m² beside area per person', dens);
  const tick = async (use, level, names, shot) => {
    await click(`[data-vent-give="${use}"]`, 800);
    const dlg = page.locator('[data-vent-give-dialog]');
    await dlg.locator('[data-vent-give-level]').selectOption({ index: level });
    const shown = await dlg.locator('[data-vent-give-room]:visible').evaluateAll((x) => x.map((e) => e.dataset.ventGiveRoom));
    for (const n of names) await dlg.locator(`[data-vent-give-room="${n}"]:visible input`).check();
    const text = await dlg.innerText();
    if (shot) await page.screenshot({ path: OUT + shot });
    await dlg.locator('[data-vent-ok]').click(); await page.waitForTimeout(2500);
    return { shown, text };
  };
  const g = await tick('Classroom', 1, ['Room 1', 'Room 2', 'Room 3'], '1-dialog.png');
  ok(g.shown.join() === 'Room 1,Room 2,Room 3' && /load takedown/.test(g.text) && /3 rooms ticked/.test(g.text) && !/plural/.test(g.text), 'filter level: three rooms; the dialog says the load takedown reads the use', g);
  r = await rooms(); console.log('       ', JSON.stringify(r), await said());
  ok(r.filter((x) => x.use === 'Classroom').map((x) => x.name).join() === 'Room 1,Room 2,Room 3', 'the three rooms show Use Classroom', r);
  ok(await said() === '3 rooms now have the use Classroom.', 'the status says how many', await said());
  const area = await page.evaluate(() => Number(document.querySelector('[data-mepcalc] [data-vent-table="rooms"] tbody tr td:nth-child(4)').textContent));
  ok(Math.abs(Number(r[0].need) - (area / 5 * 10 + area * 1)) < 0.5, 'and the Classroom rates (made up: 10 a person, 1 a m², 5 m² a person)', [area, r[0].need]);
  await page.screenshot({ path: OUT + '1-given.png' });
  await page.evaluate(() => { document.activeElement?.blur(); document.querySelector('[data-undo]').click(); }); await page.waitForTimeout(3000);
  r = await rooms();
  ok(r.length === 6 && r.every((x) => x.use === 'All rooms'), 'one undo takes the use off all three', r);
  await tick('Classroom', 1, ['Room 1', 'Room 2', 'Room 3']);

  console.log('\n2. Save list, change it, Read list');
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-mepcalc] [data-vent-list-save]').click())]);
  await d.saveAs(OUT + 'rates.csv'); const csv = fs.readFileSync(OUT + 'rates.csv', 'utf8'); console.log(csv.replace(/^/gm, '        '));
  ok(/Air per person \(L\/s\)/.test(csv) && /Area per person \(m²\)/.test(csv) && /^Classroom,people,0,10,1,5$/m.test(csv) && /^all,ach,0\.5,/m.test(csv), 'CSV with the rows and units', csv);
  const read = async (text) => { await page.setInputFiles(P + '[data-vent-list-file]', { name: 'rates.csv', mimeType: 'text/csv', buffer: Buffer.from(text) }); await page.waitForTimeout(900); };
  await read(csv.replace('Classroom,people,0,10,1,5', 'Classroom,people,0,12,1,5') + 'Office,people,0,4,1,10\n');
  const counts = await page.locator('[data-vent-read-counts]').textContent();
  ok(/^1 changed, 1 added\./.test(counts), 'the confirm says 1 changed, 1 added', counts);
  await page.locator('[data-vent-read-dialog] [data-vent-ok]').click(); await page.waitForTimeout(900);
  let tb = await table();
  ok(tb.some((x) => x.startsWith('Classroom|12|1|5')) && tb.some((x) => x.startsWith('Office|4|1|10')), 'the table shows both', tb);
  await page.screenshot({ path: OUT + '2-read.png' });

  console.log('\n3. a broken third line');
  await read(csv.split('\n').slice(0, 2).join('\n') + '\nLab,people,0,ten,0,0\nStore,people,0,1,0,0\n');
  const msg = await said();
  ok(/nothing changed\. Line 3: /.test(msg) && /ten/.test(msg) && JSON.stringify(await table()) === JSON.stringify(tb) && !(await page.locator('[data-vent-read-dialog]').count()), 'refused naming line 3, nothing changes', msg);

  console.log('\n4. a use with no row, and a row of zeros');
  await addRow('Lab');
  await tick('Lab', 2, ['Room 4']);
  await click('[data-vent-del="Lab"]');
  await click('[data-mepc-check="vent"]', 1500);
  r = await rooms(); console.log('       ', JSON.stringify(r));
  let x = r.find((q) => q.name === 'Room 4');
  ok(x.gap === 'norow' && x.use === 'Lab: no rate for this use' && x.need !== '0', 'result row says no rate for this use', x);
  await tick('Office', 2, ['Room 5']);
  for (const k of ['perPersonLps', 'perM2Lps', 'areaPerPersonM2']) await set(`[data-vent-rate="Office.${k}"]`, '0');
  await click('[data-mepc-check="vent"]', 1500);
  r = await rooms(); x = r.find((q) => q.name === 'Room 5');
  ok(x.gap === 'norate' && x.use === 'Office' && x.result === 'No rate typed', 'a room of the all-zero Office row is marked', x);
  await page.screenshot({ path: OUT + '4-marked.png' });
  await click('[data-mepc-tab="missing"]'); await click('[data-miss-find]', 4000);
  const miss = () => page.evaluate(() => [...document.querySelectorAll('[data-mepcalc] [data-miss-row]')].map((e) => [...e.children].map((c) => c.textContent).join('|')));
  let m = await miss(); console.log('       ', JSON.stringify(m));
  ok(m.some((q) => /^Room 4 .*\|No rate for this use\|/.test(q)) && m.some((q) => /^Room 5 .*\|No rate typed\|/.test(q)), 'Missing inputs lists both', m);
  await page.screenshot({ path: OUT + '4-missing.png' });

  console.log('\n5. Properties of a ticked room, and the file');
  // the room is picked on the plan, as a person does it: Room 1 of Level 0, one of the ticked three
  const at = await page.evaluate(() => { const e = [...document.querySelectorAll('svg text, svg tspan')].find((x) => x.textContent.trim() === 'Room 1' && x.getBoundingClientRect().width > 0); if (!e) return null; const b = e.getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; });
  console.log('       plan label at', JSON.stringify(at));
  await page.mouse.click(...(at || [432, 830])); await page.waitForTimeout(1500);
  await page.evaluate(() => [...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.trim() === 'Properties')?.click()); await page.waitForTimeout(1500);
  const use = await page.evaluate(() => [...document.querySelectorAll('[data-mp-ruse]')].map((i) => i.value));
  await page.screenshot({ path: OUT + '5-props.png' });
  ok(use.includes('Classroom'), 'Properties of a ticked room show the use', use);
  const [f] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save]').click())]);
  await f.saveAs(OUT + 'saved.ifc');
  ok(fs.statSync(OUT + 'saved.ifc').size > 1000, 'the model saves');
  ok(errs.length === 0, 'no page errors', errs);
} finally { await lab.close?.(); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
