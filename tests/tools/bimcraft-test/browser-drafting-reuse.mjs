#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
// gpu-with: tools/bimcraft-test/bk-page.mjs
/**
 * browser-drafting-reuse.mjs — MW.1290: a detail brought in from a file remembers its source, on the real /lab/bimcraft page.
 *   Project A: two drafting views, Eave and Sill, saved as A.ifc. Project B: Insert views from a file (both), the source line,
 *   the picture on hover and focus, Check against a file (same), Eave on a sheet. A: Eave's line moved, Sill deleted, saved.
 *   B: check (changed in the file / no longer in the file), Update, one Undo, Redo, a change here (changed here, asked twice),
 *   save and open again.
 *   tools/gpu-remote/run.sh --session <name> --lab -- tools/bimcraft-test/browser-drafting-reuse.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openLab } from './bk-page.mjs';
import * as gpu from '../gpu-remote/browser.mjs';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'bc-reuse-'));
process.env.BK_WAIT ||= 'load';
const L = await openLab({ tag: 'bimdvreuse', units: 'mm', viewport: { width: 1600, height: 1100 }, url: '/lab/bimcraft?space=paper&workspace=standard', launcher: process.argv.includes('--here') ? null : gpu });
const { page, ok, tool, mouseClick, settled, shot, inPage } = L;
const step = (s) => console.log('== ' + s);
const wait = (ms) => page.waitForTimeout(ms);
const click = (sel) => page.evaluate((s) => document.querySelector(s).click(), sel);
const status = () => page.textContent('[data-status]');
const openGroups = () => inPage(() => { for (const d of document.querySelectorAll('[data-pb-tree] details')) d.open = true; });
const low = (x0, y0, x1, y1) => page.evaluate(([x0, y0, x1, y1]) => { const pv = window.bimcraftPlan.view, r = pv.canvas.getBoundingClientRect(); pv.scale = Math.min(r.width / (x1 - x0), r.height / 4 / (y1 - y0)) * 0.7; pv.cx = (x0 + x1) / 2; pv.cy = (y0 + y1) / 2 + r.height * 0.28 / pv.scale; pv.userMoved = true; pv.render(); }, [x0, y0, x1, y1]);
const lines = () => inPage(() => (window.bimcraftPlan.view.scene.drafting || []).map((d) => (d.lines || []).flat().map((p) => p.map(Math.round).join(' ')).join(';')).join('|'));
const save = async (as) => { const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), click('[data-save]')]); const p = path.join(TMP, as); await dl.saveAs(p); return p; };
const open = async (p) => {
  await page.reload({ waitUntil: 'load' }); await wait(2500);
  await page.setInputFiles('[data-file]', p);
  await L.waitStatus(/^Opened /, 120000);
  if (!(await inPage(() => !!window.bimcraftPlan?.state?.on))) await click('[data-model-toggle]');
  await page.waitForFunction(() => window.bimcraftPlan?.state?.on, null, { timeout: 60000 });
  await settled(); await wait(900); await openGroups();
};
const openView = async (id) => { await openGroups(); await click(`[data-pb-drafting="${id}"]`); await page.waitForFunction((i) => window.bimcraftPlan.state.callout === i, id, { timeout: 30000 }); await settled(); await wait(900); };
const newView = async (name) => {
  await openGroups(); await click('[data-pb-newdrafting]');
  await page.waitForSelector('[data-dv-dialog]');
  await page.fill('[data-dv-name]', name);
  await page.fill('[data-dv-scale]', '1:5');
  await page.click('[data-dv-make]');
  await wait(900); await settled();
};
const line = async (a, b) => { await tool('dline'); await wait(250); for (const p of [a, b]) { await mouseClick(p[0], p[1]); await wait(200); } await page.keyboard.press('Escape'); await tool('select'); await wait(400); await settled(); };
const choose = async (button, file) => { await openGroups(); const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 30000 }), click(button)]); await fc.setFiles(file); };
const check = async (file) => { await choose('[data-pb-dvcheck]', file); await page.waitForSelector('[data-dv-checkdialog]', { timeout: 60000 }); await wait(500); return inPage(() => [...document.querySelectorAll('[data-dv-result] [data-dv-state]')].map((e) => e.textContent).join(' | ')); };
const closeCheck = async () => { await page.click('[data-dv-checkdialog] .dlg-foot-cc button[value="cancel"]'); await wait(500); await settled(); };
const sources = () => inPage(() => [...document.querySelectorAll('[data-pb-dvsrc]')].map((e) => e.textContent).join(' | '));

try {
  step('1 project A: Eave and Sill');
  await L.newBuilding({ name: 'A', levels: 1, height: '3000 mm' });
  await openGroups();
  const empty = await save('empty.ifc');
  await newView('Eave');
  await low(-100, -100, 900, 400);
  await line([0, 0], [600, 0]);
  await line([0, 0], [0, 300]);
  await click('[data-dv-back]'); await wait(900); await settled();
  await newView('Sill');
  await low(-100, -100, 900, 400);
  await line([0, 100], [500, 100]);
  ok((await lines()).split('|').length === 1, 'Sill holds its line', await lines());
  const a1 = await save('A.ifc');

  step('2 project B: insert from the file');
  await open(empty);   // project B: the same empty building, saved before anything was drawn (New building after a reload is slow on the shared lab)
  await choose('[data-pb-dvinsert]', a1);
  await page.waitForSelector('[data-dv-insertdialog]', { timeout: 60000 });
  await page.click('[data-dv-insertok]'); await wait(1200); await settled(); await openGroups();
  const today = await inPage(() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); });
  const src = await sources();
  ok(src === `from A.ifc, brought in ${today} | from A.ifc, brought in ${today}`, 'each view says where it came from', src);

  step('3 the picture');
  // a project opened from a file may show the browser folded away: open what holds the row, and say what hid it
  console.log('       row: ' + await inPage(() => { const hid = []; for (let e = document.querySelector('[data-pb-drafting="drafting-1"]'); e; e = e.parentElement) { if (e.tagName === 'DETAILS' && !e.open) { e.open = true; hid.push('details ' + (e.dataset.pbGroup || e.className)); } if (e.classList.contains('af-collapsed')) { e.classList.remove('af-collapsed'); hid.push('unfolded the section'); } const c = getComputedStyle(e); if (c.display === 'none' || c.visibility === 'hidden' || e.hidden) hid.push(e.tagName + '.' + e.className + ' ' + [...e.attributes].map((x) => x.name).join(',')); } return hid.join(' < ') || 'shown'; }));
  await wait(400);
  await page.hover('[data-pb-drafting="drafting-1"]'); await wait(900);
  const pic = () => inPage(() => { const i = document.querySelector('[data-dv-preview] img'); return i ? { w: i.naturalWidth, box: i.getBoundingClientRect().width, svg: decodeURIComponent(i.src.split(',')[1]) } : null; });
  let p = await pic();
  ok(p && p.w > 0 && p.box > 100 && (p.svg.match(/<polyline/g) || []).length === 2, 'on hover: a small picture with the two lines of Eave', p ? p.w + ' ' + (p.svg.match(/<polyline/g) || []).length : 'no picture');
  await shot('r1-hover');
  await page.mouse.move(900, 600); await wait(300);
  ok(!(await inPage(() => !!document.querySelector('[data-dv-preview]'))), 'the picture goes when the pointer leaves');
  await page.focus('[data-pb-drafting="drafting-2"]'); await wait(900);
  p = await pic();
  ok(p && (p.svg.match(/<polyline/g) || []).length === 1, 'on keyboard focus: the picture of Sill', p ? String((p.svg.match(/<polyline/g) || []).length) : 'no picture');
  await page.keyboard.press('Escape'); await wait(200);
  ok(!(await inPage(() => !!document.querySelector('[data-dv-preview]'))), 'Escape puts it away');

  step('4 nothing changed; Eave on a sheet');
  let res = await check(a1);
  ok(res === 'Eave: the same | Sill: the same', 'nothing changed: the same', res);
  ok(!(await inPage(() => !!document.querySelector('[data-dv-update], [data-dv-updateall]'))), 'nothing to update');
  await closeCheck();
  await openGroups(); await click('[data-pb-newsheet]');
  await page.waitForSelector('[data-sh-dialog]');
  await click('[data-sh-add="drafting:drafting-1"]'); await wait(900);
  console.log('       sheet buttons: ' + await inPage(() => [...document.querySelectorAll('[data-sh-dialog] button')].map((b) => Object.keys(b.dataset).join('.') + '=' + b.textContent.trim()).filter((x) => !x.startsWith('shAdd')).join(' ').slice(0, 400)));
  if (await page.$('[data-sh-save]')) await click('[data-sh-save]');
  await wait(1200); await settled();
  if (await page.$('[data-sh-dialog]')) { await page.keyboard.press('Escape'); await wait(500); }
  const sheet = async () => {
    await openGroups(); await inPage(() => [...document.querySelectorAll('[data-pb-sheet]')].at(-1).click());   // the new building has a sheet of its own: ours is the last
    await page.waitForSelector('[data-sh-dialog] svg'); await wait(900);
    const r = await inPage(() => { const s = document.querySelector('[data-sh-dialog] svg'); const t = [...s.querySelectorAll('text')].find((x) => x.textContent.includes('Eave')); return { texts: [...s.querySelectorAll('text')].map((x) => x.textContent).join(' / ').slice(0, 300), title: t ? [Number(t.getAttribute('x')), Number(t.getAttribute('y'))] : null, lines: [...s.querySelectorAll('polyline')].map((x) => x.getAttribute('points')).join('|') }; });
    await shot('r-sheet');
    await page.keyboard.press('Escape'); await wait(700); await settled();
    return r;
  };
  const sheet1 = await sheet();
  ok(!!sheet1.title, 'the sheet holds Eave', sheet1.texts);

  step('5 A changes: a line of Eave moved, Sill deleted');
  const bFile = await save('B.ifc');
  await open(a1);
  await openView('drafting-1');
  await low(-100, -100, 900, 400);
  await tool('select'); await mouseClick(300, 0); await wait(600);
  await page.keyboard.press('Delete'); await wait(1200); await settled();
  await line([0, 80], [600, 80]);
  await click('[data-dv-back]'); await wait(900); await settled(); await openGroups();
  await click('[data-pb-dvedit="drafting-2"]'); await page.waitForSelector('[data-dv-delete]');
  await page.click('[data-dv-delete]'); await page.waitForSelector('[data-dv-deleteok]');
  await page.click('[data-dv-deleteok]'); await wait(1200); await settled();
  fs.mkdirSync(path.join(TMP, 'two'));   // the same file name, the newer file
  const a2 = await save(path.join('two', 'A.ifc'));

  step('6 B: check, update, undo');
  await open(bFile);
  ok((await sources()).split(' | ').length === 2, 'B opened again: the sources are kept', await sources());
  await openView('drafting-1');
  const old = await lines();
  res = await check(a2);
  ok(res === 'Eave: changed in the file | Sill: no longer in the file', 'the check says what changed', res);
  ok(await inPage(() => !!document.querySelector('[data-dv-updateall]') && document.querySelectorAll('[data-dv-update]').length === 1), 'Update on Eave only, and Update all');
  ok(await inPage(() => /A\.ifc/.test(document.querySelector('[data-dv-checkdialog] h2').textContent) && /A\.ifc · same 2/.test(document.querySelector('[data-dv-earlier]')?.textContent || '')), 'the file name, and the earlier check');
  await shot('r2-check');
  await click('[data-dv-update="drafting-1"]'); await wait(1200); await settled();
  ok((await inPage(() => document.querySelector('[data-dv-result="drafting-1"] [data-dv-state]').textContent)) === 'Eave: updated', 'Eave: updated');
  await closeCheck();
  const now = await lines();
  ok(now !== old && /0 80;600 80/.test(now) && !/600 0/.test(now), 'the view shows the new line', old + ' → ' + now);
  await shot('r3-updated');
  const sheet2 = await sheet();
  ok(!!sheet2.title && sheet2.lines !== sheet1.lines, 'the sheet still holds Eave, with the new drawing', JSON.stringify([sheet1.title, sheet2.title]));
  console.log('       title on the sheet before ' + JSON.stringify(sheet1.title) + ', after ' + JSON.stringify(sheet2.title));
  await openView('drafting-1');
  await click('[data-undo]'); await wait(1500); await settled();
  ok((await lines()) === old, 'one Undo puts the old one back', await lines());
  await page.keyboard.press('Control+y'); await wait(1500); await settled();
  ok((await lines()) === now, 'Redo brings the new one again');

  step('7 a change here');
  res = await check(a2);
  ok(res === 'Eave: the same | Sill: no longer in the file', 'after the update: the same', res);
  await closeCheck();
  await low(-100, -100, 900, 400);
  await line([100, 200], [500, 200]);
  res = await check(a2);
  ok(res === 'Eave: changed here | Sill: no longer in the file', 'a line added here: changed here', res);
  ok(!(await inPage(() => !!document.querySelector('[data-dv-updateall]'))), 'Update all leaves a view changed here alone');
  await click('[data-dv-update="drafting-1"]'); await wait(900);
  ok((await inPage(() => document.querySelector('[data-dv-update="drafting-1"]')?.textContent)) === 'Replace my changes' && /100 200;500 200/.test(await lines()), 'asked a second time, nothing changed yet', await lines());
  await shot('r4-second-yes');
  await click('[data-dv-update="drafting-1"]'); await wait(1200); await settled();
  ok((await lines()) === now, 'second yes: the file\'s drawing', await lines());
  await closeCheck();

  step('8 save B and open again');
  const b2 = await save('B2.ifc');
  await open(b2);
  ok((await sources()).split(' | ').length === 2, 'sources kept', await sources());
  res = await check(a2);
  const earlier = await inPage(() => document.querySelectorAll('[data-dv-earlier] li').length);
  ok(res === 'Eave: the same | Sill: no longer in the file' && earlier === 4, 'the list of checks is kept', res + ' | ' + earlier);
  await inPage(() => { document.querySelector('[data-dv-earlier]').open = true; });
  await shot('r5-reopened');
  await closeCheck();
} catch (e) {
  ok(false, 'ran to the end', e.stack || e); await shot('r-error');
  console.log('       status: ' + await status() + ' | dialogs: ' + await inPage(() => [...document.querySelectorAll('dialog[open]')].map((d) => d.textContent.slice(0, 200)).join(' || ')) + ' | ' + L.problems.slice(0, 5).join(' | '));
}
L.problems.splice(0, L.problems.length, ...L.problems.filter((p) => !/status of 429 .*\/api\/v1\/hardware/.test(p)));
const code = L.done();
await L.close();
fs.rmSync(TMP, { recursive: true, force: true });
process.exit(code);
