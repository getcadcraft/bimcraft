#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1269: single elements of a linked model hidden in one view, in the real /lab/bimcraft page.
 *   tools/gpu-remote/run.sh --session mw1269 --lab --timeout 500 -- tools/bimcraft-test/browser-link-hide-elements.mjs */
// gpu-with: tools/bimcraft-test
import { start } from './mw-bim-harness.mjs';
const T = await start('mwbim1269', 'mw1269doc');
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
  const dxf = async () => { await page.click('[data-model-cad]'); await page.waitForSelector('dialog[open] select, dialog[open] button'); const dl = page.waitForEvent('download', { timeout: 30000 });
    const info = await page.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].pop(); const s = d.querySelector('select'); if (s) { const o = [...s.options].find((x) => /dxf/i.test(x.value)); if (o) { s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); } } const r = d.querySelector('input[type=radio][value*=dxf]'); if (r) r.click(); const b = d.querySelector('[data-cad-ok]') || [...d.querySelectorAll('button')].find((x) => /export|save|ok|download/i.test(x.textContent)); const t = d.textContent.slice(0, 200); b?.click(); return t; });
    const d = await dl; const s = await d.createReadStream(); const c = []; for await (const x of s) c.push(x); const body = Buffer.concat(c).toString('latin1'); return { name: d.suggestedFilename(), link: (body.match(/LINK-STRUCTURE[^\r\n]*/g) || []).length, col: (body.match(/LINK-STRUCTURE-COL[^\r\n]*/g) || []).length }; };
  const d0 = await dxf();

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

  const d1 = await dxf();
  ok(d0.col > 0 && d1.col === 0 && d1.link > 0, 'DXF leaves the hidden column out', [d0, d1]);
  const guid = await page.evaluate(() => 'plan:' + window.bimcraftPlan.state.data.levels.map((l) => l).sort((a, b) => a.elevation - b.elevation)[0].guid);
  for (const mode of ['dependent', 'linked', 'own']) {
    await page.click('[data-model-level]').catch(() => {});
    await page.keyboard.press('Escape');
    const has = await page.evaluate((k) => { const b = document.querySelector('[data-pb-dup="' + k + '"]'); if (!b) return false; b.click(); return true; }, guid);
    if (!has) { ok(false, 'no duplicate button', guid); break; }
    await page.waitForSelector('[data-dup-dialog]');
    if (!(await page.$('[data-dup-mode="' + mode + '"]'))) { console.log('  no mode ' + mode); await page.keyboard.press('Escape'); continue; }
    await page.check('[data-dup-mode="' + mode + '"]'); await page.click('[data-dup-ok]'); await wait(2500);
    const s = await shown();
    console.log('  RESULT duplicate ' + mode + ': column shown=' + s.column + ' elements=' + s.n + ' count="' + (await count()) + '" bar=' + await page.evaluate(() => window.bimcraftViews.api.viewKey()));
    await shot('dup-' + mode);
    await page.evaluate(() => window.bimcraftViews.api.backToParent()); await wait(1500);
  }
} catch (e) { ok(false, 'threw ' + String(e.stack || e.message || e).slice(0, 600)); }
await T.finish();
