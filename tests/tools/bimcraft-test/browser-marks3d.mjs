#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1398: marks in saved 3D views, in the real /lab/bimcraft page.
 *   flock -w 1500 /var/lock/cmp-browser.lock tools/gpu-remote/run.sh --session mw1398 --lab --timeout 600 -- tools/bimcraft-test/browser-marks3d.mjs   (shots in tmp/shots/mw-bim-1209/) */
import { start } from './mw-bim-harness.mjs';
const T = await start('mwbim1398', 'mw1398', {});
const { page, ok, shot } = T;
page.setDefaultTimeout(60000); page.setDefaultNavigationTimeout(90000);
const wait = (ms = 600) => page.waitForTimeout(ms);
const M = () => page.evaluate(() => window.bimcraftMarks3d.marks());
const stored = () => page.evaluate(() => window.bimcraftMarks3d.stored());
const seen = () => page.evaluate(() => window.bimcraftMarks3d.seen());
const view = () => page.evaluate(() => window.bimcraftMarks3d.view());
const statusText = () => page.evaluate(() => document.querySelector('[data-status]')?.textContent || '');
const press = (sel) => page.evaluate((s) => document.querySelector(s)?.click(), sel).then(() => wait(400));
const labels = () => page.evaluate(() => [...document.querySelectorAll('[data-m3d]')].filter((n) => n.offsetParent).length);
const undo = async () => { await page.evaluate(() => document.querySelector('[data-canvas]').focus?.()); await page.keyboard.press('Control+z'); await wait(1500); };
const redo = async () => { await page.keyboard.press('Control+y'); await wait(1500); };
const turn = async (dx, dy) => {
  const r = await page.evaluate(() => { const b = document.querySelector('[data-canvas]').getBoundingClientRect(); return { x: b.left + b.width * 0.12, y: b.top + b.height * 0.8 }; });
  await page.mouse.move(r.x, r.y); await page.mouse.down(); await page.mouse.move(r.x + dx, r.y + dy, { steps: 8 }); await page.mouse.up(); await wait(1200);
};
const follows = async () => { const s = new Map((await seen()).map((e) => [e.guid, e])); const m = await M(); return m.length > 0 && m.every((x) => { const e = s.get(x.el); return e && Math.abs(x.x - e.x - x.offset[0]) < 1.5 && Math.abs(x.y - e.y + x.offset[1]) < 1.5; }); };
const openViews = async () => { if (!(await page.isVisible('[data-views-panel]'))) await press('[data-saved-views]'); await page.waitForSelector('[data-views-panel]'); };
const closeViews = () => press('[data-views-close]');

try {
  await T.newPlan();
  await page.evaluate(() => { const pv = window.bimcraftPlan.view; pv.scale *= 0.5; pv.render(); });
  await T.tool('wall');
  for (const [x, y] of [[0, 0], [7000, 0], [7000, 4500], [0, 4500], [0, 0]]) { await T.planClick(x, y); await T.settled(); }
  await page.keyboard.press('Escape'); await wait(150);
  await T.tool('door');
  for (const [x, y] of [[1200, 0], [3400, 0], [5600, 0]]) { await T.planClick(x, y); await T.settled(); }
  await page.keyboard.press('Escape'); await wait(150);
  await T.tool('select');
  await press('[data-model-toggle]');
  await page.evaluate(() => document.querySelector('[data-canvas]').viewer.view('iso')); await wait(1500);
  console.log('== the default 3D view is not saved');
  ok(!(await page.isVisible('[data-m3d-bar]')), 'no mark bar over an unsaved view');
  await page.evaluate(() => window.ccInput.run('annot.taglike')); await wait(1200);
  ok(await page.isVisible('[data-m3d-ask]'), 'the Tag like command asks for a saved view', await statusText());
  await press('[data-m3d-ask-cancel]');
  await page.evaluate(() => window.ccInput.run('annot.tagmark')); await wait(1200);
  ok(await page.isVisible('[data-m3d-ask]'), 'the Mark command asks for a saved view', await statusText());
  ok((await page.getAttribute('[data-model-toggle]', 'aria-pressed')) !== 'true', 'the plan did not open');
  await shot('01-ask');
  await press('[data-m3d-ask-save]'); await wait(1500);
  const first = await view();
  ok(!!first && await page.isVisible('[data-m3d-bar]') && (await page.getAttribute('[data-m3d-mark]', 'aria-pressed')) === 'true', 'Save this view: bar shown, Mark armed', first);

  console.log('== mark a door, turn, drag');
  let S = await seen();
  const doors = S.filter((e) => e.of === 'door');
  ok(doors.length === 3, 'three doors seen', S.map((e) => e.of).join());
  let p = null, door = null;
  for (const d of doors) { p = await T.spotOf(d.key); if (p) { door = d; break; } }
  ok(!!p, 'a door can be clicked');
  await page.mouse.click(p.x, p.y); await wait(1500);
  let m = await M();
  ok(m.length === 1 && m[0].el === door.guid && /^D/.test(m[0].text) && m[0].shape === 'circle' && (await labels()) === 1, 'its number appears on it (' + (m[0]?.text) + ')', JSON.stringify(m));
  await shot('02-marked');
  await press('[data-m3d-mark]');
  const x0 = m[0].x;
  await turn(160, 20);
  m = await M();
  ok(Math.abs(m[0].x - x0) > 3 && await follows(), 'turned: the mark follows the door', [x0, m[0].x]);
  const box = await page.locator('[data-m3d]').first().boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.move(box.x + 90, box.y - 70, { steps: 6 }); await page.mouse.up(); await wait(1500);
  m = await M();
  ok(Math.hypot(...m[0].offset) > 60 && m[0].offset[1] > 0 && (await page.locator('[data-m3d-leader]').count()) === 1, 'dragged away: a leader runs to the door', JSON.stringify(m[0]));
  ok(await page.isVisible('[data-m3d-props]') && await page.isVisible('[data-m3d-pshape]') && await page.isVisible('[data-m3d-pleader]'), 'Properties shows shape and leader');
  await shot('03-dragged');
  await page.selectOption('[data-m3d-pshape]', 'hex'); await wait(1500);
  ok((await M())[0].shape === 'hex', 'shape changed from Properties');
  const off = (await stored())[0].offset.join();
  await undo(); ok((await stored())[0].shape === 'circle' && (await stored())[0].offset.join() === off, 'Undo takes the shape back only');
  await undo(); ok((await stored())[0].offset.join() === '0,0', 'Undo takes the drag back');
  await undo(); ok((await stored()).length === 0, 'Undo takes the mark back');
  await redo(); await redo(); await redo();
  ok((await stored())[0]?.shape === 'hex', 'Redo brings all three back', JSON.stringify(await stored()));

  console.log('== Tag like this one, Tag all untagged');
  await page.locator('[data-m3d]').first().click(); await wait(400);
  await press('[data-m3d-like]');
  ok((await page.textContent('[data-m3d-info]')).includes('2') && (await page.locator('.bc-m3d.new').count()) === 2, 'preview of the two other doors', await page.textContent('[data-m3d-info]'));
  await shot('04-like-preview');
  await press('[data-m3d-like-ok]'); await wait(1500);
  m = await M();
  ok(m.length === 3 && m.every((x) => x.of === 'door' && x.shape === 'hex' && x.offset.join() === off), 'the other doors have marks of the same shape and place', JSON.stringify(m.map((x) => [x.text, x.shape, x.offset])));
  await press('[data-m3d-all]');
  for (const k of ['door', 'window']) await press('[data-m3d-all-' + k + ']');
  await press('[data-m3d-all-ok]'); await wait(1500);
  m = await M();
  const walls = m.filter((x) => x.of === 'wall');
  ok(walls.length >= 3 && walls.every((x) => x.text && x.shape === 'box'), 'wall type marks appear (' + walls.map((x) => x.text).join(' | ') + ')', JSON.stringify(m.map((x) => x.of)));
  const total = m.length;
  await shot('05-all');
  ok(await page.evaluate(() => { const b = document.querySelector('[data-m3d-bar]').getBoundingClientRect(), t = document.querySelector('[data-toolbar]').getBoundingClientRect(); return b.top >= t.bottom - 1; }), 'the bar lies under the toolbar, not over it');
  await undo(); ok((await M()).length === 3, 'one Undo takes the wall marks away'); await redo(); ok((await M()).length === total, 'Redo');

  console.log('== hide the doors, show them');
  for (let k = 0; k < 4; k++) { await page.evaluate(() => document.querySelectorAll('li[data-node][aria-expanded="false"] > .bc-tree-row > .bc-tree-twisty').forEach((b) => b.click())); await wait(500); }
  const doorBox = () => page.evaluate(() => { const li = [...document.querySelectorAll('li[data-node]')].find((x) => /^(Ifc)?Doors?$/i.test(x.querySelector(':scope > .bc-tree-row .bc-tree-label')?.textContent.trim() || '')); const c = li?.querySelector(':scope > .bc-tree-row input[type="checkbox"]'); if (!c) return null; c.click(); return c.getAttribute('aria-label'); });
  const hid = await doorBox();
  if (!hid) console.log('   tree rows: ' + await page.evaluate(() => [...document.querySelectorAll('.bc-tree-label')].map((x) => x.textContent).slice(0, 30).join(' | ')));
  await wait(1500);
  ok(!!hid && (await M()).every((x) => x.of !== 'door') && (await M()).length === total - 3, 'the doors hidden (' + hid + '): their marks go', JSON.stringify((await M()).map((x) => x.of)));
  await shot('06-hidden');
  await doorBox(); await wait(1500);
  ok((await M()).length === total, 'shown again: the marks are back');

  console.log('== Delete, another view, rename, reload');
  await page.locator('[data-m3d]').first().click(); await wait(400);
  await page.keyboard.press('Delete'); await wait(1500);
  ok((await stored()).length === total - 1, 'Delete removes the picked mark', (await stored()).length);
  await undo(); ok((await stored()).length === total, 'Undo brings it back');
  await turn(-260, 30);
  await openViews(); await press('[data-view-save]'); await wait(1500);
  const second = await view();
  ok(second !== first && (await M()).length === 0, 'another saved view has no marks', [first, second]);
  await press('[data-view-go="0"]'); await wait(2500);
  ok((await view()) === first && (await M()).length === total, 'back to the first: the marks are there', (await M()).length);
  await press('[data-view-row="0"] button[aria-label="Rename"]');
  await page.fill('[data-view-row="0"] input', 'Front corner'); await page.keyboard.press('Enter'); await wait(1500);
  ok((await view()) === 'Front corner' && (await stored()).length === total, 'renamed: the marks stay with the view', [await view(), (await stored()).length]);
  await press('[data-view-delete="1"]'); await wait(800);
  await closeViews();
  await shot('07-renamed');
  const before = JSON.stringify((await stored()).map((x) => [x.el, x.offset, x.shape, x.leader]).sort());
  const dl = page.waitForEvent('download', { timeout: 60000 });
  await press('[data-save]');
  const ifc = 'tmp/mw1398-saved.ifc'; await (await dl).saveAs(ifc);
  await page.goto('https://getcadcraft.com/lab/bimcraft', { waitUntil: 'load' });
  await page.waitForSelector('[data-file]', { state: 'attached' });
  await page.setInputFiles('[data-file]', ifc);
  await page.waitForFunction(() => !!window.bimcraftLive?.editor, null, { timeout: 90000 }); await wait(2000);
  await press('[data-rcpt-close]');
  ok(!(await page.isVisible('[data-m3d-bar]')), 'reopened: no bar before a view is chosen');
  await openViews(); await press('[data-view-go="0"]'); await wait(2500);
  ok((await view()) === 'Front corner' && JSON.stringify((await stored()).map((x) => [x.el, x.offset, x.shape, x.leader]).sort()) === before && (await M()).length === total, 'save, reload: the marks are still there', [(await M()).length, total]);
  await closeViews();
  await shot('08-reopened');
  await openViews(); await press('[data-view-delete="0"]'); await wait(1500);
  ok(!(await page.isVisible('[data-m3d-bar]')) && (await labels()) === 0, 'view deleted: no bar, no marks');
  console.log('   status: ' + await statusText());
} catch (e) {
  ok(false, 'the run stopped: ' + e.message.slice(0, 600));
  await shot('99-stopped').catch(() => {});
}
await T.finish();
