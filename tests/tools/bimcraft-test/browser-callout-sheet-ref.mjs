#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1269: a callout's tag on the plan names the sheet its larger view is on, in the real /lab/bimcraft page.
 *   tools/gpu-remote/run.sh --session mw1269 --lab --timeout 500 -- tools/bimcraft-test/browser-callout-sheet-ref.mjs */
// gpu-with: tools/bimcraft-test
import { start } from './mw-bim-harness.mjs';
const T = await start('mwbim1269', 'mw1269');
const { page, ok, shot } = T;
page.setDefaultTimeout(60000);
const E = '/assets/apps/bimcraft/dev/';
const tags = () => page.evaluate(() => (window.bimcraftPlan.view.scene.rooms || []).filter((r) => r.callout).map((r) => r.label));
const sheet = (id, number, on) => page.evaluate(async ([E, id, number, on]) => { const V = await import(E + 'views-model.js'), A = window.bimcraftRes.api; A.commit(V.saveSheet({ id, number, title: number, paper: 'a3', views: on ? [{ kind: 'callout', ref: 'callout-1', x: 40, y: 40 }] : [] }), { label: 'Sheet' }); }, [E, id, number, on]);
const after = async () => { await T.settled(); await page.waitForTimeout(700); };
const is = async (want, m) => { await after(); const got = await tags(); ok(JSON.stringify(got) === JSON.stringify([want]), m, got); };
try {
  await T.newPlan();
  const level = await page.evaluate(async (E) => {
    const OPS = await import(E + 'model-ops.js'), V = await import(E + 'views-model.js'), A = window.bimcraftRes.api, L = OPS.snapshotModel(A.ed()).levels[0];
    A.commit(OPS.drawWalls({ storey: L.guid, segs: [{ a: [-3000, -2000], b: [3000, -2000] }], typeKey: 'ext-2x6', height: 3000 }), { label: 'Wall' });
    A.commit(V.saveCallout({ name: 'Kitchen', parent: 'plan:' + L.guid, crop: [-2500, -2500, 0, 0], scale: 20 }), { label: 'Callout' });
    return L.guid;
  }, E);
  await page.click('[data-model-layout="plan"]');
  await is(['Kitchen', '–'], 'on no sheet: the tag reads Kitchen and –');
  await sheet('sheet-1', 'A-501', true);
  await is(['Kitchen', '1 / A-501'], 'placed on A-501: the tag names it');
  await shot('1-tag');
  await sheet('sheet-1', 'A-510', true);
  await is(['Kitchen', '1 / A-510'], 'renumbered to A-510: the tag follows');
  await sheet('sheet-1', 'A-510', false);
  await is(['Kitchen', '–'], 'taken off the sheet: –');
  await sheet('sheet-1', 'A-900', true);
  await sheet('sheet-2', 'A-502', true);
  await is(['Kitchen', '1 / A-502'], 'on two sheets: the first by sheet number');
  const at = await page.evaluate(() => (window.bimcraftPlan.view.scene.rooms || []).find((r) => r.callout).at);
  const [px, py] = await T.at(at[0], at[1]);
  await page.mouse.move(px, py, { steps: 3 }); await page.waitForTimeout(400);
  const tip = await page.evaluate(() => window.bimcraftPlan.view.canvas.title);
  ok(/A-502/.test(tip) && /A-900/.test(tip), 'the tag\'s tooltip names both sheets', tip);
  await page.mouse.move(px - 250, py + 200, { steps: 3 }); await page.waitForTimeout(300);
  ok((await page.evaluate(() => window.bimcraftPlan.view.canvas.title)) === '', 'no tooltip away from the tag');

  console.log('== print, sheets, DXF');
  const set = await page.evaluate(async (E) => {
    const PC = await import(E + 'plan-cad.js'), A = window.bimcraftRes.api, input = A.ask('sheetInput');
    const dxf = new TextDecoder().decode(PC.cadFile(PC.setCad(input, { units: 'mm' }), 'dxf').bytes);
    const pdf = await A.ask('issueSheetsPdf', ['sheet-2']);
    return { plan: (input.plans[0]?.scene?.rooms || []).filter((r) => r.callout).map((r) => r.label), dxf: /1 \/ A-502/.test(dxf), pdf: pdf?.bytes ? new TextDecoder('latin1').decode(pdf.bytes).length : 0 };
  }, E);
  ok(JSON.stringify(set.plan) === '[["Kitchen","1 / A-502"]]', 'the plan drawn for sheets carries the reference', set.plan);
  ok(set.dxf, 'the DXF of the set has the reference');
  const printed = async () => { const [d] = await Promise.all([page.waitForEvent('download'), page.click('[data-model-print]')]); const s = await d.createReadStream(); const c = []; for await (const x of s) c.push(x); return Buffer.concat(c).toString('latin1'); };
  ok(/1 \/ A-502/.test(await printed()), 'the printed plan PDF has the reference');

  console.log('== the switch: view settings');
  const range = async (on) => {
    await page.click('[data-pb-range="' + level + '"]'); await page.waitForSelector('[data-pv-dialog] [data-pv-sheetref]', { state: 'attached' });
    const was = await page.isChecked('[data-pv-sheetref]');
    await page.setChecked('[data-pv-sheetref]', on); await page.click('[data-pv-ok]');
    return was;
  };
  await page.evaluate(() => document.querySelector('[data-pb-range]')?.scrollIntoView());
  ok(await range(false) === true, 'Sheet reference on callouts is on by default');
  await is(['Kitchen'], 'switched off: the tag is the name alone');
  ok(!/1 \/ A-502/.test(await printed()), 'and the print too');
  await shot('2-off');
  ok(await range(true) === false, 'the dialog reads it back as off');
  await is(['Kitchen', '1 / A-502'], 'switched on again');

  console.log('== a view template carries it');
  await page.evaluate(async ([E, level]) => { const V = await import(E + 'views-model.js'), A = window.bimcraftRes.api; A.commit(V.saveTemplate({ name: 'Quiet', cut: 1200, bottom: 0, depth: 50, noSheetRef: true }), { label: 'Template' }); A.commit(V.setPlanView(level, { template: 'Quiet' }), { label: 'View' }); }, [E, level]);
  await is(['Kitchen'], 'a plan under a template with it off shows the name alone');
  await page.click('[data-pb-range="' + level + '"]'); await page.waitForSelector('[data-pv-dialog] [data-pv-sheetref]', { state: 'attached' });
  ok(!(await page.isChecked('[data-pv-sheetref]')) && (await page.isDisabled('[data-pv-sheetref]')), 'its settings show the template\'s choice, locked');
  await page.keyboard.press('Escape');
} catch (e) { ok(false, 'threw ' + String(e.stack || e.message || e).slice(0, 600)); }
await T.finish();
