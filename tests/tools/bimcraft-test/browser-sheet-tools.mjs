#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. 0.16 MW.1292: the assistant's sheet tools in /lab/bimcraft, called on the page's own tool control (no outside model):
 * paper changed and the views then outside it, a view taken off, a drafting view placed, an unknown schedule key refused, a section through a wall,
 * an enlarged plan of a room; each previewed without a change and undone by one Undo.
 *   tools/gpu-remote/run.sh --session mw1292 --lab -- tools/bimcraft-test/browser-sheet-tools.mjs
 */
import { start } from './mw-bim-harness.mjs';
const T = await start('mwbim1292', 'mw1292');
const { page, ok } = T;
page.setDefaultTimeout(90000);
await T.ctx.addInitScript(() => { performance.setResourceTimingBufferSize?.(20000); try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })); } catch { /* none */ } });
try {
  await T.newPlan();
  await page.waitForTimeout(1500);
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/bimcraft\/[^/]+\/host\.js/.test(n));
    const H = await import(url);
    const c = H.getHost({ app: 'bimcraft' }).control;
    c.configure({ enabled: true, groups: ['read', 'edit'] });
    window.__call = async (n, a) => { const r = await c.call(n, a, { client: { name: 'test' } }); return r.isError ? { isError: true, text: r.content[0].text } : r.structuredContent; };
    window.__tools = () => c.list().map((t) => t.name);
  });
  const call = async (n, a = {}) => { const r = await page.evaluate(([n, a]) => window.__call(n, a), [n, a]); await T.settled(); await page.waitForTimeout(250); return r; };
  const sheets = async () => (await call('sheet_list')).list;
  const sheet = async (id) => (await sheets()).find((s) => s.id === id);
  const undo = async () => { await page.evaluate(() => document.querySelector('[data-undo]').click()); await T.settled(); await page.waitForTimeout(600); };
  const names = await page.evaluate(() => window.__tools());
  ok(['sheet_paper_set', 'sheet_view_remove', 'section_add', 'callout_add', 'sheet_for_elements'].every((n) => names.includes(n)), 'the window offers the new tools', names.filter((n) => /sheet|_add$/.test(n)));

  const level = (await call('model_describe')).levels[0];
  const made = await call('walls_add', { level: level.guid, points: [[0, 0], [6000, 0], [6000, 4000], [0, 4000], [0, 0]], type: 'int-2x4' });
  ok(!made.isError, 'four walls drawn', made);
  const rooms = (await call('rooms_list'));
  const room = rooms.rooms?.[0];
  ok(!!room, 'the model has a room', rooms);
  const plan = (await call('plan_view_set', { level: level.guid, scale: 100 })).view;

  console.log('== paper');
  const sid = (await call('sheet_add', { number: 'A-101', title: 'Plan', paper: 'a3' })).sheet;
  await call('sheet_view_place', { sheet: sid, view: plan, x: 340, y: 230 });
  let pre = await call('sheet_paper_set', { sheet: sid, paper: 'A1', turn: 'landscape', preview: true });
  ok(!pre.isError && (await sheet(sid)).paper === 'a3', 'preview changes nothing', pre);
  let r = await call('sheet_paper_set', { sheet: sid, paper: 'A1', turn: 'landscape' });
  ok(r.paper === 'a1' && Array.isArray(r.outside) && r.outside.length === 0 && (await sheet(sid)).paper === 'a1', 'A1 landscape, nothing outside', r);
  r = await call('sheet_paper_set', { sheet: sid, paper: 'a4' });
  ok(JSON.stringify(r.outside) === JSON.stringify([plan]) && (await sheet(sid)).paper === 'a4', 'back to A4: the plan is named as outside', r);
  await undo();
  ok((await sheet(sid)).paper === 'a1', 'one Undo brings A1 back');

  console.log('== schedules');
  r = await call('sheet_view_place', { sheet: sid, view: 'schedule:nosuchkey' });
  ok(r.isError && /schedule:walls/.test(r.text) && (await sheet(sid)).views.length === 1, 'an unknown schedule key is refused with the list', r);
  r = await call('sheet_view_place', { sheet: sid, view: 'schedule:walls', x: 600, y: 400 });
  ok(!r.isError && (await sheet(sid)).views.includes('schedule:walls'), 'the walls schedule is placed', r);

  console.log('== drafting view');
  await page.evaluate(() => { const b = document.querySelector('[data-pb-newdrafting]'); b?.click(); });
  const dlg = await page.waitForSelector('dialog[open]', { timeout: 15000 }).then(() => true, () => false);
  if (dlg) { const nm = page.locator('dialog[open] input[type="text"]').first(); await nm.fill('Sill detail'); await nm.press('Enter'); await T.settled(); await page.waitForTimeout(800); }
  await page.evaluate(async (levelGuid) => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/bimcraft\/[^/]+\/drafting\.js/.test(n));
    const D = await import(url);
    await window.bimcraftLive.editor.modelChange(D.addDrafting({ kind: 'lines', pts: [[0, 0], [600, 0], [600, 300]], view: 'drafting:drafting-1', level: levelGuid }), { label: 'detail lines' });
  }, level.guid);
  await T.settled();
  pre = await call('sheet_view_place', { sheet: sid, view: 'drafting:Sill detail', x: 150, y: 150, preview: true });
  ok(!pre.isError && (await sheet(sid)).views.length === 2, 'preview of a drafting view places nothing', pre);
  r = await call('sheet_view_place', { sheet: sid, view: 'drafting:Sill detail', x: 150, y: 150 });
  ok(!r.isError && (await sheet(sid)).views.some((v) => v.startsWith('drafting:drafting-')), 'a drafting view is placed', r);
  await undo();
  ok((await sheet(sid)).views.length === 2, 'one Undo takes it off again');
  const dv = await call('sheet_view_place', { sheet: sid, view: 'drafting:Sill detail', x: 150, y: 150 });
  ok(!dv.note, 'the drafting view has its lines on the sheet', dv);
  r = await call('sheet_view_place', { sheet: sid, view: 'view3d:{3D}' });
  ok(r.isError && /3D view/.test(r.text), 'a 3D view is refused with the reason', r);

  console.log('== section and enlarged plan');
  const wall = (await call('lines_describe')).elements.find((e) => e.kind === 'wall');
  const sec = await call('section_add', { element: wall.guid });
  ok(/^section:/.test(sec.view || ''), 'a section through a wall', sec);
  r = await call('sheet_view_place', { sheet: sid, view: sec.view, x: 450, y: 200 });
  ok(!r.isError, 'the section goes on the sheet', r);
  const co = await call('callout_add', { room: room.guid });
  ok(/^callout:/.test(co.view || ''), 'an enlarged plan of the room', co);
  r = await call('sheet_view_place', { sheet: sid, view: co.view, x: 650, y: 200 });
  ok(!r.isError, 'the enlarged plan goes on the sheet', r);
  r = await call('sheet_paper_set', { sheet: sid, paper: 'a1' });
  ok(r.outside.length === 0, 'everything is inside A1', r);
  await page.evaluate((id) => document.querySelector('[data-pb-sheet="' + id + '"] button, [data-pb-sheet="' + id + '"]')?.click(), sid);
  await page.waitForTimeout(3000);
  const drawn = await page.evaluate(() => document.querySelectorAll('dialog.bc-sh-dlg [data-sh-view]').length);
  ok(drawn === 5, 'the sheet editor draws the five views', drawn);
  await T.shot('sheet');
  await page.keyboard.press('Escape');

  console.log('== take a view off');
  const before = (await sheet(sid)).views, count = (await sheets()).length;
  pre = await call('sheet_view_remove', { sheet: sid, view: plan, preview: true });
  ok(!pre.isError && (await sheet(sid)).views.length === before.length, 'preview removes nothing', pre);
  r = await call('sheet_view_remove', { sheet: sid, view: plan });
  ok(!r.isError && !(await sheet(sid)).views.includes(plan) && (await sheets()).length === count, 'the plan is off the sheet, the sheet stays', r);
  r = await call('sheet_view_remove', { sheet: sid, view: plan });
  ok(r.isError && /not on the sheet/.test(r.text), 'a view that is not on the sheet is refused in words', r);
  await undo();
  ok((await sheet(sid)).views.length === before.length, 'one Undo puts it back');
  r = await call('sheet_view_place', { sheet: sid, view: plan });
  ok(!r.isError, 'the plan view itself remained and can be placed', r);
} catch (e) { ok(false, 'the run stopped', e.message); }
await T.finish();
