#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1269: single elements of a linked model hidden in one view, in the real /lab/bimcraft page.
 *   tools/gpu-remote/run.sh --session mw1269 --lab --timeout 500 -- tools/bimcraft-test/browser-link-hide-elements.mjs */
// gpu-with: tools/bimcraft-test
import { start } from './mw-bim-harness.mjs';
const T = await start('mwbim1269', 'mw1269h');
const { page, ok, shot } = T;
page.setDefaultTimeout(60000);
const E = '/assets/apps/bimcraft/dev/';
const COL = [1500, 1500];
const wait = async (ms = 900) => { await T.settled(); await page.waitForTimeout(ms); };
/** The linked elements cut on the plan shown, and whether one stands at the column's place. */
const shown = () => page.evaluate(([x, y]) => { const els = window.bimcraftLinks.api.elements(); const near = els.filter((e) => { for (let i = 0; i + 1 < e.segs.length; i += 2) if (Math.hypot(e.segs[i] - x, e.segs[i + 1] - y) > 600) return false; return true; }); return { n: els.length, column: near.length }; }, COL);
const count = () => page.evaluate(() => document.querySelector('[data-link-hidden-list]')?.textContent || '');
try {
  await T.newPlan();
  // the file to link: three walls and a column that runs up two floors; then the same file without the column
  const save = () => page.evaluate(() => new TextDecoder().decode(window.bimcraftRes.api.ed().save()));
  await page.evaluate(async (E) => {
    const OPS = await import(E + 'model-ops.js'), A = window.bimcraftRes.api, L = OPS.snapshotModel(A.ed()).levels[0];
    A.commit(OPS.drawWalls({ storey: L.guid, segs: [{ a: [-3000, -2000], b: [3000, -2000] }, { a: [3000, -2000], b: [3000, 3000] }, { a: [3000, 3000], b: [-3000, 3000] }], typeKey: 'ext-2x6', height: 3000 }), { label: 'Walls' });
  }, E);
  await wait();
  const files = { without: await save() };
  await page.evaluate(async ([E, COL]) => {
    const OPS = await import(E + 'model-ops.js'), C = await import(E + 'model-columns.js'), A = window.bimcraftRes.api, L = OPS.snapshotModel(A.ed()).levels[0];
    A.commit(C.placeColumns({ storey: L.guid, points: [COL], width: 400, depth: 400, height: 7000 }), { label: 'Column' });
  }, [E, COL]);
  await wait();
  files.with = await save();
  await T.newPlan();
  await page.evaluate(([text]) => { window.__linkText = text; window.showOpenFilePicker = async () => [{ kind: 'file', name: 'structure.ifc', getFile: async () => new File([window.__linkText], 'structure.ifc', { lastModified: 1000 }) }]; }, [files.with]);
  await page.click('[data-model-layout="plan"]'); await page.waitForTimeout(300);
  await page.click('[data-link-add]');
  await page.waitForFunction(() => window.bimcraftLinks?.state.loaded.size === 1, null, { timeout: 90000 });
  await wait(1500);
  const s0 = await shown();
  ok(s0.n === 4 && s0.column === 1, 'the link is drawn: three walls and a column', s0);
  const printed = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.click('[data-model-print]')]); const s = await d.createReadStream(); const c = []; for await (const x of s) c.push(x); return Buffer.concat(c).toString('latin1'); };
  const pdf0 = await printed();

  console.log('== click the column, hide it');
  await T.planClick(COL[0], COL[1]); await wait();
  ok(await page.isVisible('[data-link-hide-el]'), 'a click on the linked column shows its properties with Hide in this view');
  await shot('1-picked');
  await page.click('[data-link-hide-el]'); await wait(1200);
  const s1 = await shown();
  ok(s1.n === 3 && s1.column === 0, 'gone from this plan', s1);
  ok(/Hidden in this view: 1/.test(await count()), 'the link row says Hidden in this view: 1', await count());
  const pdf1 = await printed();
  ok(pdf1.length < pdf0.length, 'and gone from its PDF (fewer lines)', [pdf0.length, pdf1.length]);
  await shot('2-hidden');

  console.log('== one undo step');
  await page.evaluate(() => window.ccInput.run('edit.undo')); await wait(1500);
  const u = await shown();
  ok(u.column === 1 && (await count()) === '', 'one undo brings it back', u);
  await page.evaluate(() => window.ccInput.run('edit.redo')); await wait(1500);
  ok((await shown()).column === 0, 'redo hides it again');

  console.log('== level 2, a sheet, 3D');
  const sheets = await page.evaluate(([x, y]) => { const A = window.bimcraftRes.api, input = A.ask('sheetInput'); return input.plans.map((p) => { let n = 0; for (const g of p.scene.below) if (g.link) for (let i = 0; i + 1 < g.segs.length; i += 2) if (Math.hypot(g.segs[i] - x, g.segs[i + 1] - y) < 400) n++; return { title: p.title || p.name || '', n }; }); }, COL);
  ok(sheets.length >= 1 && sheets[0].n === 0, 'the level 1 plan drawn for sheets leaves it out', sheets);
  const levels = await page.evaluate(() => window.bimcraftPlan.state.data.levels.map((l) => ({ id: l.id, name: l.name, z: l.elevation })).sort((a, b) => a.z - b.z));
  await page.selectOption('[data-model-level]', String(levels[1].id)); await wait(1500);
  const s2 = await shown();
  ok(s2.column === 1, 'level 2\'s plan still shows it', s2);
  await page.selectOption('[data-model-level]', String(levels[0].id)); await wait(1500);
  ok((await shown()).column === 0, 'back on level 1 it is hidden');
  const three = await page.evaluate(() => { const L = [...window.bimcraftLinks.state.loaded.values()][0], v = document.querySelector('[data-canvas]').viewer; return v.hiddenModels.has(L.ent.mi); });
  ok(!three, '3D keeps the link whole');

  console.log('== reload, the list, Show');
  await page.click('[data-link-load]'); await wait(2500);
  ok((await shown()).column === 0 && /: 1/.test(await count()), 'reloaded: still hidden', await count());
  await page.click('[data-link-hidden-list]'); await page.waitForSelector('[data-link-hidden-items] li');
  const row = await page.textContent('[data-link-hidden-items] li');
  const guid = await page.getAttribute('[data-hidden-guid]', 'data-hidden-guid');
  ok(/column/i.test(row), 'the list names it with its class', row);
  await shot('3-list');
  await page.click('[data-link-hidden-items] [data-link-show]'); await wait(1500);
  ok((await shown()).column === 1 && (await count()) === '', 'Show puts it back');
  await T.planClick(COL[0], COL[1]); await wait();
  await page.click('[data-link-hide-el]'); await wait(1200);
  await page.click('[data-link-showall]'); await wait(1500);
  ok((await shown()).column === 1, 'Show all puts it back');

  console.log('== an elevation that is open');
  const ink = () => page.evaluate(() => [...document.querySelectorAll('[data-ev-svg] .ev-link')].map((n) => n.getAttribute('d') || n.getAttribute('points') || '').join(' ').length);
  await page.evaluate(() => { window.bimcraftRes.api.ask('sheetInput'); window.bimcraftElevEdit.open('elevation:south'); });
  await page.waitForSelector('[data-ev-dialog] [data-ev-svg] .ev-link'); await page.waitForTimeout(1200);
  const e0 = await ink();
  await page.evaluate((g) => window.bimcraftLinks.api.hideAction('link-1', g).click(), guid); await wait(1200);
  await page.evaluate(() => window.bimcraftElevEdit.draw()); await page.waitForTimeout(1200);
  const e1 = await ink();
  ok(e1 > 0 && e1 < e0, 'Hide in this view with an elevation open leaves it out of the elevation', [e0, e1]);
  await page.evaluate(() => window.bimcraftElevEdit.close()); await wait(900);
  ok((await shown()).column === 1, 'and the plan still shows it');

  console.log('== an element that is gone from the reloaded file');
  await T.planClick(COL[0], COL[1]); await wait();
  await page.click('[data-link-hide-el]'); await wait(1200);
  await page.evaluate((t) => { window.__linkText = t; }, files.without);
  await page.click('[data-link-load]');
  const said = await page.waitForFunction(() => /taken off the list: 1/.test(document.body.textContent), null, { timeout: 30000 }).then(() => true, () => false);
  await wait(1500);
  ok(said, 'one status line counts what was dropped');
  ok((await count()) === '' && (await shown()).n === 3, 'it is off the list', await count());
} catch (e) { ok(false, 'threw ' + String(e.stack || e.message || e).slice(0, 600)); }
await T.finish();
