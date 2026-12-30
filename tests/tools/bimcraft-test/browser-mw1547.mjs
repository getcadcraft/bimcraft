#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/** browser-mw1547.mjs : MW.1547 on the real /lab/bimcraft page: Return and Balance in the Ventilation tab, the two findings of rooms with exhaust
 *  (click selects), the tolerance, L/s and cfm, the CSV. All figures are made up.
 *    node tools/bimcraft-test/make-mw1547.mjs && node tools/bimcraft-test/browser-mw1547.mjs      (as root; one browser at a time) */
import fs from 'node:fs';
import { openLab, REPO } from '../shell-test/lab-page.mjs';
const OUT = REPO + '/tmp/shots/mw1547/';
let pass = 0, fail = 0;
const ok = (c, m, d = '') => { if (c) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 900) + ')' : '')); } };
const lab = await openLab('mw1547');
try {
  const { page } = await lab.page('bimcraft', { layout: 'standard', viewport: { width: 1600, height: 1000 }, prepare: false, init: () => { window.showSaveFilePicker = undefined; } });
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.setInputFiles('[data-file]', OUT + 'mw1547.ifc');
  await page.waitForFunction(() => /Opened .*element/.test([...document.querySelectorAll('[data-status], [role="status"]')].map((e) => e.textContent).join(' ')), null, { timeout: 180000 });
  await page.waitForTimeout(1500);
  const P = '[data-mepcalc] ';
  const click = async (sel, wait = 900) => { await page.evaluate((s) => document.querySelector(s).click(), P + sel); await page.waitForTimeout(wait); };
  const set = (sel, v) => page.evaluate(([s, v]) => { const i = document.querySelector(s); i.value = v; i.dispatchEvent(new Event('change')); }, [P + sel, v]);
  const units = async (u) => { await page.evaluate((u) => { const s = document.querySelector('[data-model-units]'); s.value = u; s.dispatchEvent(new Event('change', { bubbles: true })); }, u); await page.waitForTimeout(1500); };
  const read = () => page.evaluate(() => { const p = document.querySelector('[data-mepcalc]'); const cells = (r) => [...r.children].map((c) => (c.querySelector('input') ? c.querySelector('input').value : c.textContent)); return {
    head: [...p.querySelectorAll('[data-vent-table="rooms"] thead th')].map((x) => x.textContent),
    rooms: [...p.querySelectorAll('[data-vent-table="rooms"] tbody tr')].map(cells), foot: [...p.querySelectorAll('[data-vent-table="rooms"] tfoot tr')].map(cells),
    findings: [...p.querySelectorAll('[data-vent-finding]')].map((x) => x.textContent), designer: p.querySelector('[data-vent-designer]')?.textContent || '' }; });
  const store = () => page.evaluate(() => window.ccProblems.store.list({}).filter((x) => /ventilation/.test(x.id) && !x.accepted).map((x) => x.text));
  const sel = () => page.evaluate(() => document.querySelector('[data-canvas]').viewer.selection.size);
  await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); }); await page.waitForTimeout(2000);
  await units('mm');
  await page.evaluate(() => document.querySelector('#bc-tab-calc')?.click());
  await click('[data-mepc-tab="vent"]');
  ok(await page.evaluate(() => document.querySelector('[data-mepcalc] [data-vent-tolerance]')?.value) === '5', 'the tolerance starts at 5 %');
  await click('[data-mepc-check="vent"]', 2000);
  let p = await read(); console.log('       ', JSON.stringify(p));
  ok(p.head.slice(7, 11).join('|') === 'Supplied|Exhaust|Return|Balance', 'Return and Balance beside Supply and Exhaust', p.head);
  const col = p.rooms.map((r) => [r[7], r[8], r[9], r[10].split(' · ')[0]].join('|'));
  ok(JSON.stringify(col) === JSON.stringify(['50|0|50|even', '30|0|0|pushes out 30 L/s', '0|25|20|draws in 45 L/s', '0|25|0|draws in 25 L/s', '40|25|0|pushes out 15 L/s', '26|25|0|even']), 'supply, exhaust, return and balance of the six rooms', col);
  ok(p.findings.length === 2 && /^⚠ Room 3 \(Toilet A\): return grille.*Returns 20 L\/s: R-A \(Return 20 L\/s\)\./.test(p.findings[0]) && /^⚠ Room 5 \(Toilet C\): more supply than exhaust.*Supply 40 L\/s, return 0 L\/s, exhaust 25 L\/s, surplus 15 L\/s\..*S-C.*E-C/.test(p.findings[1]), 'the two findings with rooms, figures and terminals', p.findings);
  ok(p.designer === 'Designer is responsible for confirming values.', 'the designer sentence is with the findings', p.designer);
  const tot = p.foot.map((r) => [r[0], r[1], r[7], r[8], r[9], r[10]].join('|'));
  ok(JSON.stringify(tot) === JSON.stringify(['Total||146|100|70|draws in 24 L/s', 'Level total|Level 0|80|25|70|draws in 15 L/s', 'Level total|Level 1|66|75|0|draws in 9 L/s']), 'level and building totals of return and balance', tot);
  let st = await store(); ok(st.filter((x) => /return grille|more supply than exhaust/.test(x)).length === 2, 'the shell Problems list holds both findings', st);
  await page.locator('[data-mepcalc] [data-vent-finding]').first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: OUT + '1-findings.png' });
  await page.locator('[data-mepcalc] [data-vent-finding="vent.surplus"] button').click(); await page.waitForTimeout(1500);
  const n2 = await sel();
  await page.locator('[data-mepcalc] [data-vent-finding="vent.return"] button').click(); await page.waitForTimeout(1500);
  const n1 = await sel(); console.log('       selected', n2, n1);
  ok(n2 === 2 && n1 === 1, 'a click on a finding selects its terminals: two for the surplus, the one grille', [n2, n1]);
  await page.screenshot({ path: OUT + '2-selected.png' });
  console.log('\nfeet and inches');
  await units('ftin');
  p = await read(); console.log('       ', JSON.stringify([p.rooms[2], p.findings]));
  ok(p.findings.length === 2 && /Returns 42 cfm: R-A \(Return 42 cfm\)/.test(p.findings[0]) && /surplus 32 cfm/.test(p.findings[1]) && p.rooms[2][10] === 'draws in 95 cfm' && p.designer !== '', 'the findings in cfm', p);
  await page.screenshot({ path: OUT + '3-cfm.png' });
  await units('mm');
  console.log('\nremove the return grille');
  await page.locator('[data-mepcalc] [data-vent-finding="vent.return"] button').click(); await page.waitForTimeout(1500);
  await page.evaluate(() => document.querySelector('[data-edit-menu] [data-act="delete"]').click()); await page.waitForTimeout(1500);
  p = await read(); console.log('       ', JSON.stringify([p.rooms.length, p.rooms[2], p.findings]));
  const removed = p.rooms.length === 6 && p.findings.length === 1 && p.rooms[2][9] === '0' && p.rooms[2][10] === 'draws in 25 L/s';
  ok(removed, 'Delete on the selected grille: draws in 25, no finding', [p.rooms[2], p.findings]);
  if (removed) { await page.evaluate(() => document.querySelector('[data-undo]').click()); await page.waitForTimeout(3000); p = await read(); ok(p.findings.length === 2, 'undo brings the finding back', p.findings); }
  console.log('\ntolerance');
  await set('[data-vent-tolerance]', '70'); await click('[data-mepc-check="vent"]', 2000);
  p = await read(); ok(p.rooms[4][10] === 'even' && p.findings.length === 1, '70 %: 15 of 40 is even, the surplus finding goes', [p.rooms[4], p.findings]);
  await click('[data-mepc-tab="missing"]'); await click('[data-mepc-tab="vent"]');
  await page.evaluate(() => { window.bimcraftMepCalc.state.vent.settings = null; window.bimcraftMepCalc.redraw(); }); await page.waitForTimeout(800);
  ok(await page.evaluate(() => document.querySelector('[data-mepcalc] [data-vent-tolerance]')?.value) === '70', 'the tolerance is kept in the model');
  await set('[data-vent-tolerance]', '5'); await click('[data-mepc-check="vent"]', 2000);
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-mepcalc] [data-vent-csv]').click())]);
  await d.saveAs(OUT + 'vent.csv'); const csv = fs.readFileSync(OUT + 'vent.csv', 'utf8'); console.log(csv.replace(/^/gm, '        '));
  ok(/Exhaust,Return,Balance,/.test(csv) && /pushes out 15 L\/s/.test(csv) && /draws in 45 L\/s/.test(csv), 'the CSV carries Return and Balance', csv.slice(0, 200));
  ok(errs.length === 0, 'no page errors', errs);
} finally { await lab.close?.(); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
