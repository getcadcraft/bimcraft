#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file: developer test. MW.1790 in /lab/bimcraft: the drawings checked against the model, from the Sheet sets page: a two-floor
 * house with sheets; each rule, the fixes and their undo, Go to, Stop part-way with 40 more sheets, the Problems window and the assistant tools.
 *   timeout 300 node tools/bimcraft-test/browser-sheet-content-check.mjs
 */
import { start } from './mw-bim-harness.mjs';
const T = await start('mwbim1790', 'mw1790');
const { page, ok } = T;
page.setDefaultTimeout(90000);
await T.ctx.addInitScript(() => { performance.setResourceTimingBufferSize?.(20000); try { localStorage.setItem('bimcraft.model.units', 'mm'); localStorage.setItem('bimcraft.settings', JSON.stringify({ assistants: { enabled: true, groups: ['read', 'edit'] } })); } catch { /* none */ } });
const settle = async () => { await T.settled(); await page.waitForTimeout(300); };
const rows = () => page.$$eval('[data-shs-finding]', (l) => l.map((x) => ({ rule: x.dataset.shsFinding, id: x.dataset.shsId, text: x.querySelector('span').textContent })));
const of = async (rule) => (await rows()).filter((r) => r.rule === rule);
const openPage = async () => {
  await page.evaluate(() => document.querySelector('[data-res-sheetsopen]').click());
  await page.waitForSelector('[data-res-sheets-dlg][open]');
  if (!(await page.isVisible('[data-shs]'))) await page.click('[data-res-shsets]');
  await page.waitForSelector('[data-shs-check-run]');
};
const closePage = () => page.evaluate(() => document.querySelector('[data-res-sheets-dlg]').close());
const run = async () => { await page.click('[data-shs-check-run]'); await page.waitForFunction(() => document.querySelector('[data-shs-check-count]') && !document.querySelector('[data-shell-busy]'), null, { timeout: 90000 }); };
const fixOne = async (rule, sel = '') => {
  const n = (await rows()).length;
  await page.click(`[data-shs-finding="${rule}"]${sel} [data-shs-fix]`);
  await page.waitForFunction((n) => document.querySelectorAll('[data-shs-finding]').length < n, n, { timeout: 90000 });
  await settle();
};
const undo = async () => { await page.evaluate(() => document.querySelector('[data-undo]').click()); await settle(); await page.waitForTimeout(500); };
/** A model change made in the page with the build's own modules. */
const change = async (body, arg) => {
  await page.evaluate(async ([body, arg]) => {
    const m = (f) => import('/assets/apps/bimcraft/dev/' + f);
    const A = window.bimcraftRes.api;
    const mk = new Function('return async (m, A, arg) => {' + body + '}')();
    await mk(m, A, arg);
  }, [body, arg]);
  await settle();
};
const W = "const { ModelWriter } = await m('model-write.js'); const O = await m('model-ops.js'), VM = await m('views-model.js'); const ed = () => A.ed(), w = () => new ModelWriter(ed().W, ed().api, ed().mid); const go = async (op) => { await A.commit(op, { label: 'test', verb: 'changed' }); for (let i = 0; i < 600 && (A.S.busy || A.S.reloading || A.S.queue?.length); i++) await new Promise((r) => setTimeout(r, 100)); }; const lv = () => O.snapshotModel(ed()).levels;";

try {
  await T.newPlan();
  await page.waitForTimeout(1500);
  // ---- the house: two floors, three doors and three more in the south and north walls, a section, sheets
  await change(W + `
    const RS = await m('res-sheets.js');
    for (const s of VM.readSheets(w())) await go(VM.deleteSheet(s.id));
    const L = lv();
    for (const l of [L[0], L[1]]) await go(O.drawWalls({ storey: l.guid, segs: [{ a: [0, 0], b: [0, 8000] }, { a: [0, 8000], b: [12000, 8000] }, { a: [12000, 8000], b: [12000, 0] }, { a: [12000, 0], b: [0, 0] }], typeKey: 'ext-2x6' }));
    const walls = O.snapshotModel(ed()).walls.filter((x) => x.storey === L[0].id);
    const south = walls.find((x) => Math.abs(x.a[1]) < 1 && Math.abs(x.b[1]) < 1), north = walls.find((x) => Math.abs(x.a[1] - 8000) < 1 && Math.abs(x.b[1] - 8000) < 1);
    for (const wall of [south, north]) for (let i = 0; i < 3; i++) await go(O.placeOpening({ wall: wall.guid, typeKey: 'door-single', offset: 800 + i * 3600, width: 900 }));
    await go(RS.placeSectionLine({ level: L[0].guid, a: [-1000, 4000], b: [13000, 4000], look: 'left', name: 'A' }));
    await go(VM.saveSheet({ number: 'A-101', title: 'Ground floor', paper: 'a1', views: [{ kind: 'plan', ref: L[0].guid, x: 300, y: 300, ratio: 100 }] }));
    await go(VM.saveSheet({ number: 'A-102', title: 'First floor', paper: 'a1', views: [{ kind: 'plan', ref: L[1].guid, x: 300, y: 300, ratio: 100 }] }));
    // four of the six doors are tagged
    const PA = await m('plan-annos.js'), PM = await m('plan-marks.js');
    const four = O.snapshotModel(ed()).openings.slice(0, 4);
    await go(PA.savePlanAnnos(PM.markAllPlan({ ctx: PA.planContext(w(), L[0].id), storey: L[0].id, view: 'plan:' + L[0].guid, level: L[0].guid, scope: 'selection', selected: new Set(four.map((o) => o.guid)), kinds: ['door'], tags: [] }).specs));
    window.__four = four.map((o) => o.guid);
    // the room upstairs has no number
    const room = O.snapshotModel(ed()).derived.spaces.find((s) => s.storey === L[1].id);
    if (room) await go(O.changeDerived(room.guid, { number: '' }));
  `);

  await openPage();
  ok(await page.$$eval('[data-shs-finding]', (l) => l.length) === 0, 'it does not run by itself');
  await run();
  const first = await rows();
  console.log('    ' + first.map((r) => r.text).join('\n    '));
  ok((await of('mark-unplaced')).length === 1 && /Section A/.test((await of('mark-unplaced'))[0].text), 'mark-unplaced names the section that is on no sheet');
  ok((await of('untagged')).length === 2, 'two untagged doors of six', (await of('untagged')).length);
  ok((await of('room-unnamed')).some((r) => /First|Level 2/.test(r.text)), 'a room with no number upstairs is listed', await of('room-unnamed'));
  await T.shot('1-list');
  // Tag it, Undo
  await fixOne('untagged');
  ok((await of('untagged')).length === 1, 'Tag it: the line goes');
  await closePage(); await undo();
  await openPage();
  ok((await of('untagged')).length === 2 && !(await page.isVisible('[data-shs-check-stale]')), 'Undo brings the line back, the list is current', [(await of('untagged')).length]);
  // Tag all
  await page.click('[data-shs-tagall]'); await page.waitForFunction(() => !document.querySelector('[data-shs-finding="untagged"]'), null, { timeout: 90000 }); await settle();
  ok((await of('untagged')).length === 0, 'Tag all in this view');
  await closePage(); await undo(); await openPage();
  ok((await of('untagged')).length === 2, 'and one Undo brings both back');
  // a deleted tagged door
  await closePage();
  await change(W + 'await go(O.removeElements({ openings: [window.__four[0]] }));');
  await openPage();
  ok(await page.isVisible('[data-shs-check-stale]') && await page.$eval('[data-shs-finding] [data-shs-goto]', (b) => b.disabled), 'after another change the list says the model has changed, its buttons off');
  await run();
  ok((await of('tag-orphan')).length === 1, 'delete a tagged door: a leftover', await of('tag-orphan'));
  await fixOne('tag-orphan');
  ok((await of('tag-orphan')).length === 0, 'Delete the leftover removes it');
  // hide two walls, another view scale
  await closePage();
  await change(W + `const L = lv(), walls = O.snapshotModel(ed()).walls.filter((x) => x.storey === L[0].id && Math.abs(x.a[0] - x.b[0]) < 1); await go(VM.setPlanView(L[0].guid, { hiddenGuids: walls.map((x) => x.guid), scale: 50 }));`);
  await openPage(); await run();
  const note = await of('hidden-one'), sc = await of('scale-differs');
  ok(note.length === 1 && /: 2\./.test(note[0].text), 'two hidden walls: one note', note);
  ok(sc.length === 1 && /1:100/.test(sc[0].text) && /1:50/.test(sc[0].text), 'the placed scale differs', sc);
  await fixOne('scale-differs');
  await fixOne('hidden-one');
  ok((await of('scale-differs')).length === 0 && (await of('hidden-one')).length === 0, 'their fixes remove both lines');
  const kept = await page.evaluate(async () => { const VM = await import('/assets/apps/bimcraft/dev/views-model.js'), { ModelWriter } = await import('/assets/apps/bimcraft/dev/model-write.js'); const e = window.bimcraftRes.api.ed(); return VM.readSheets(new ModelWriter(e.W, e.api, e.mid)).find((s) => s.number === 'A-101').views[0].ratio; });
  ok(kept === 50, 'the placed scale is the view\'s now', kept);
  // Problems window
  const probs = await page.evaluate(() => { window.ccProblems?.open?.(); return new Promise((r) => setTimeout(() => r({ has: !!window.ccProblems, text: document.querySelector('[data-problems-list]')?.textContent || '' }), 800)); });
  ok(probs.has && /Sheet A-101:/.test(probs.text) && /Drawing check/.test(probs.text), 'the findings are in the Problems window, under their own source', probs.text.slice(0, 300));
  await T.shot('2-problems');
  await page.evaluate(() => window.ccProblems.close());
  // Go to
  const before = (await rows()).length;
  await page.click('[data-shs-finding="untagged"] [data-shs-goto]');
  await page.waitForTimeout(1500);
  const gone = await page.evaluate(() => ({ open: !!document.querySelector('[data-res-sheets-dlg][open]'), sel: document.querySelector('[data-canvas]')?.viewer?.selection?.size || 0, level: window.bimcraftPlan?.state?.data?.levels?.findIndex((l) => l.id === window.bimcraftPlan.state.level) }));
  ok(!gone.open && gone.sel >= 1 && gone.level === 0, 'Go to opens the plan of the line and selects the door', gone);
  await T.shot('3-goto');
  await openPage();
  ok((await rows()).length === before, 'the list is kept', [(await rows()).length, before]);
  await page.click('[data-shs-finding="mark-unplaced"] [data-shs-fix]');
  await page.waitForSelector('[data-sh-dialog][open] [data-sh-add^="section:"]');
  ok(true, 'Place the view on a sheet opens the sheet with the view list');
  await page.evaluate(() => document.querySelector('[data-sh-dialog]').close());
  // the assistant's count is the list's
  await page.evaluate(async () => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/bimcraft\/[^/]+\/host\.js/.test(n));
    const H = await import(url);
    const c = H.getHost({ app: 'bimcraft' }).control;
    c.configure({ enabled: true, groups: ['read', 'edit'] });
    window.__call = async (n, a) => { const r = await c.call(n, a, { client: { name: 'test' } }); return r.isError ? { isError: true, text: r.content[0].text } : r.structuredContent; };
  });
  await openPage(); await run();
  const listed = (await rows()).length;
  const told = await page.evaluate(() => window.__call('sheets_content_check', {}));
  ok(!told.isError && told.count === listed && told.findings.every((f) => f.text && f.id), 'sheets_content_check returns the list\'s count, each with its words', [told.count, listed, told.text]);
  const u = told.findings?.find((f) => f.rule === 'untagged');
  await closePage();
  const fixed = await page.evaluate((id) => window.__call('sheets_content_fix', { finding: id }), u?.id);
  await settle();
  const after = await page.evaluate(() => window.__call('sheets_content_check', {}));
  ok(fixed.fixed === u?.id && after.count === listed - 1, 'sheets_content_fix applies one fix', [fixed, after.count]);
  // ---- forty more sheets, Stop at about half
  await change(W + `const L = lv(); await go(O.op((mw) => { for (let i = 0; i < 40; i++) VM.writeSheet(mw, { number: 'B-' + (200 + i), title: 'Copy', paper: 'a1', views: [{ kind: 'plan', ref: L[0].guid, x: 300, y: 300, ratio: 50 }] }); return { id: null, ids: [] }; }));`);
  await openPage();
  await page.evaluate(() => {
    const mo = new MutationObserver(() => {
      const m = /Sheet (\d+) of (\d+)/.exec(document.querySelector('[data-shell-busy-stage]')?.textContent || '');
      if (m && Number(m[1]) >= Number(m[2]) / 2) { const b = document.querySelector('[data-shell-busy-stop]'); if (b && !b.disabled) { window.__stopAt = m[0]; b.click(); mo.disconnect(); } }
    });
    mo.observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  await run();
  const stopped = await page.evaluate(() => ({ line: document.querySelector('[data-shs-check-stopped]')?.textContent || '', at: window.__stopAt, sheets: document.querySelectorAll('[data-shs-check-sheet]').length }));
  const m = /Stopped after (\d+) of (\d+) sheets/.exec(stopped.line);
  ok(!!m && Number(m[1]) >= 18 && Number(m[1]) < Number(m[2]) && stopped.sheets >= 1 && stopped.sheets <= Number(m[1]), 'Stop at half keeps the partial list with the Stopped line', stopped);
  await T.shot('4-stopped');
  await run();
  ok(!(await page.isVisible('[data-shs-check-stopped]')) && await page.$$eval('[data-shs-check-sheet]', (s) => s.length) === 42, 'run again: all 42 sheets');
} catch (e) {
  ok(false, 'crashed: ' + e.message.split('\n').slice(0, 4).join(' / '));
  try { await T.shot('crash'); } catch { /* none */ }
}
await T.finish();
