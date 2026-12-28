#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. MW.1486: callouts on sections and elevations, in the real /lab/bimcraft page with the sample house.
 *   tools/gpu-remote/run.sh --session mw1486 --lab --timeout 700 -- tools/bimcraft-test/browser-section-callout.mjs */
// gpu-with: tools/bimcraft-test public_html/assets/apps/bimcraft/dev/samples/sample-house.ifc
import fs from 'node:fs';
import path from 'node:path';
import { start, ROOT } from './mw-bim-harness.mjs';
const T = await start('mwbim1486', 'mw1486', { viewport: { width: 1600, height: 1500 } });
const { page, ok, shot } = T;
page.setDefaultTimeout(30000);
const E = '/assets/apps/bimcraft/dev/';
const D = '[data-sh-dialog]';
const wait = async (ms = 900) => { await T.settled(); await page.waitForTimeout(ms); };
const modelOn = async () => {
  await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
  await page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && s.data && !s.busy && !s.reloading && window.bimcraftViews && window.bimcraftElevEdit; }, null, { timeout: 120000 });
  await page.waitForTimeout(1000);
};
const planLayout = () => page.click('[data-model-layout="plan"]').catch(() => {});
const undo = () => page.evaluate(() => document.querySelector('[data-undo]').click());
const marks = () => page.evaluate(() => (window.bimcraftElevEdit.state.view?.callouts || []).map((c) => ({ id: c.id, label: c.label, sheets: c.sheets, crop: c.crop })));
const openView = async (key) => { await page.evaluate((k) => window.bimcraftElevEdit.open(k), key); await page.waitForSelector('[data-ev-dialog][data-ev-key="' + key + '"] [data-ev-svg]'); await wait(); };
const screen = (x, y) => page.evaluate(([x, y]) => { const s = document.querySelector('[data-ev-svg]'); const r = s.getBoundingClientRect(); if (r.top < 0 || r.bottom > innerHeight) s.scrollIntoView({ block: 'end' }); const p = new DOMPoint(x, -y).matrixTransform(s.getScreenCTM()); return [p.x, p.y]; }, [x, y]);
const drag = async (a, b) => { const p = await screen(...a), q = await screen(...b); await page.mouse.move(...p); await page.mouse.down(); await page.mouse.move(...q, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(300); };
const drawCallout = async (rect, name) => {
  await page.click('[data-ev-tool="callout"]');
  await drag([rect[0], rect[1]], [rect[2], rect[3]]);
  await page.waitForSelector('[data-ev-codlg] [data-ev-coname]');
  await page.fill('[data-ev-coname]', name);
  await page.click('[data-ev-cook]'); await wait(1500);
};
const callouts = () => page.evaluate(() => window.bimcraftViews.state.callouts.map((c) => ({ id: c.id, name: c.name, parent: c.parent, crop: c.crop, scale: c.scale })));
const newSheet = async (number, add) => {
  await page.evaluate(() => window.bimcraftViews.api.openSheet(null)); await page.waitForSelector(D + '[open]');
  await page.fill(D + ' [data-sh-number]', number);
  await page.click(D + ' [data-sh-add="' + add + '"]'); await page.waitForTimeout(1200);
  await page.click(D + ' [data-sh-save]'); await page.waitForSelector(D, { state: 'detached' }); await wait(1200);
};
const sheetId = (n) => page.evaluate((n) => window.bimcraftViews.state.sheets.find((s) => s.number === n)?.id, n);
const exported = (number) => page.evaluate(async ([E, number]) => {
  const A = window.bimcraftRes.api, C = await import(E + 'plan-cad.js'), S = await import(E + 'res-sheets.js');
  const s = window.bimcraftViews.state.sheets.find((x) => x.number === number);
  const made = A.ask('composeOwnSheets', A.ask('sheetInput'), { paper: 'a3', units: A.units() }).find((x) => x.id === s.id);
  const texts = made.items.filter((i) => i.t === 'text').map((i) => i.s);
  const dxf = new TextDecoder().decode(C.cadFile(C.sheetAsCad(made, { units: 'mm' }), 'dxf').bytes);
  const pdf = await A.ask('issueSheetsPdf', [s.id]);
  return { texts, dxf, pdf: new TextDecoder('latin1').decode(pdf.bytes), svg: S.sheetSvg(made), titles: made.views.map((v) => v.title) };
}, [E, number]);
try {
  const ifc = fs.readFileSync(path.join(ROOT, 'public_html/assets/apps/bimcraft/dev/samples/sample-house.ifc'));
  await T.load(ifc, 'sample-house.ifc');
  await modelOn(); await planLayout();
  console.log('== a section through the stair');
  const sec = await page.evaluate(async (E) => {
    const R = await import(E + 'res-sheets.js'), A = window.bimcraftRes.api, data = A.ed() && window.bimcraftPlan.state.data;
    const walls = data.walls.filter((w) => w.a && w.b), xs = walls.flatMap((w) => [w.a[0], w.b[0]]), ys = walls.flatMap((w) => [w.a[1], w.b[1]]);
    const level = data.levels.find((l) => Math.abs(l.elevation) < 1) || data.levels[0];
    const stair = (data.stairs || [])[0], x = stair?.points?.[0]?.[0] ?? stair?.a?.[0] ?? (Math.min(...xs) + Math.max(...xs)) / 2;
    A.commit(R.placeSectionLine({ level: level.guid, a: [x, Math.min(...ys) - 1500], b: [x, Math.max(...ys) + 1500] }), { label: 'Section' });
    await new Promise((r) => setTimeout(r, 1500));
    const w = await import(E + 'model-write.js'), ed = A.ed();
    return R.readSectionLines(new w.ModelWriter(ed.W, ed.api, ed.mid)).slice(-1)[0].guid;
  }, E);
  await wait();
  const key = 'section:' + sec;
  await openView(key);
  console.log('  note: stage ' + JSON.stringify(await page.locator('[data-ev-svg]').boundingBox()));
  const geo = await page.evaluate(() => { const R = window.bimcraftElevEdit.state, b = R.view.bounds, w = R.items.walls; return { b, x1: w.length ? Math.max(...w.map((q) => q.x1)) : b.x1, top: w.length ? Math.max(...w.map((q) => q.y1)) : b.y1 }; });
  const eaves = [geo.x1 - 1200, geo.top - 600, geo.x1 + 500, geo.top + 500].map((v) => Math.round(v / 10) * 10);
  await drawCallout(eaves, 'Eaves');
  let cos = await callouts();
  ok(cos.length === 1 && cos[0].parent === key && [10, 12].includes(cos[0].scale), 'drawn with the Callout tool: on the section, at 1:10 (1" = 1\'-0" in feet)', cos);
  let m = await marks();
  ok(m.length === 1 && m[0].label.join('|') === 'Eaves|–', 'its tag reads the name and a dash', m);
  ok(await page.locator('[data-ev-co-label]').allTextContents().then((l) => l.join('|') === 'Eaves|–'), 'and it is on the screen');
  ok(await page.locator('[data-pb-callout="callout-1"]').count() === 1, 'listed in the view list');
  await shot('1-section-frame');

  console.log('== move and resize by the frame and its grips');
  const before = cos[0].crop;
  await drag([before[0], (before[1] + before[3]) / 2], [before[0] + 200, (before[1] + before[3]) / 2]);
  await wait();
  let now = (await callouts())[0].crop;
  ok(Math.abs(now[0] - before[0] - 200) <= 20 && Math.abs(now[2] - before[2] - 200) <= 20, 'the frame moved', { before, now });
  const sel = await page.evaluate(() => window.bimcraftViewCallouts.state.sel);
  if (sel) { await drag([now[2], now[3]], [now[2] + 200, now[3] + 100]); await wait(); }
  const big = (await callouts())[0].crop;
  ok(sel && big[2] > now[2] + 150 && big[3] > now[3] + 50 && big[0] === now[0], 'resized by a corner grip', { sel, now, big });
  await undo(); await wait(); await undo(); await wait();
  ok(JSON.stringify((await callouts())[0].crop) === JSON.stringify(before), 'two undo steps: back as drawn', await callouts());

  console.log('== the tag opens the callout');
  await openView(key);
  const tag = await page.locator('[data-ev-co-tag="callout-1"]').boundingBox();
  await page.mouse.click(tag.x + tag.width / 2, tag.y + tag.height / 2);
  await page.waitForSelector('[data-ev-dialog][data-ev-key="callout:callout-1"]'); await wait();
  const inside = await page.evaluate(() => { const v = window.bimcraftElevEdit.state.view; return { b: v.bounds, scale: v.scale, lines: v.lines.length, cuts: v.cuts.length, out: v.lines.filter((l) => [0, 2].some((i) => l[i] < v.bounds.x0 - 5 || l[i] > v.bounds.x1 + 5) || [1, 3].some((i) => l[i] < v.bounds.y0 - 5 || l[i] > v.bounds.y1 + 5)).length }; });
  ok([10, 12].includes(inside.scale) && JSON.stringify([inside.b.x0, inside.b.y0, inside.b.x1, inside.b.y1]) === JSON.stringify(before), 'it opens at 1:10 and its bounds are the frame', inside);
  ok(inside.lines + inside.cuts > 0 && inside.out === 0, 'it draws only the framed part', inside);
  await shot('2-callout-view');

  console.log('== drafting and a note in the callout view');
  await page.click('[data-ev-tool="note"]'); const at = await screen((before[0] + before[2]) / 2, (before[1] + before[3]) / 2); await page.mouse.click(...at);
  await page.fill('[data-ev-notetext]', 'Flashing'); await page.click('[data-ev-noteok]'); await wait();
  ok(await page.evaluate(() => window.bimcraftElevEdit.state.notes.some((n) => n.text === 'Flashing' && n.view === 'callout:callout-1')), 'a note belongs to the callout view');

  console.log('== a callout inside the callout');
  const small = [before[0] + 300, before[1] + 200, before[0] + 900, before[1] + 700];
  await drawCallout(small, 'Drip');
  cos = await callouts();
  ok(cos.length === 2 && cos.some((c) => c.name === 'Drip' && c.parent === 'callout:callout-1') && (await marks()).length === 1, 'chained on the callout view', cos);

  console.log('== sheets');
  await newSheet('A-501', 'callout:callout-1');
  await openView(key);
  ok((await marks())[0].label.join('|') === 'Eaves|1 / A-501', 'placed on A-501 as the first view: the tag names it', await marks());
  await page.evaluate((id) => window.bimcraftViews.api.openSheet(id), await sheetId('A-501')); await page.waitForSelector(D + '[open]');
  await page.fill(D + ' [data-sh-number]', 'A-510'); await shot('3-callout-sheet'); await page.click(D + ' [data-sh-save]'); await page.waitForSelector(D, { state: 'detached' }); await wait(1500);
  ok((await marks())[0]?.label.join('|') === 'Eaves|1 / A-510', 'renumbered to A-510: the tag follows', await marks());
  await newSheet('A-600', 'callout:callout-1');
  await openView(key);
  const tg = await page.locator('[data-ev-co-tag="callout-1"]').boundingBox();
  await page.mouse.move(tg.x + tg.width / 2, tg.y + tg.height / 2, { steps: 3 }); await page.waitForTimeout(400);
  const tip = await page.evaluate(() => { const s = document.querySelector('.bc-ev-stage'); return s.title || s.getAttribute('data-bs-original-title') || ''; });
  ok(/A-510/.test(tip) && /A-600/.test(tip), 'on a second sheet: the hover note lists both', tip);
  await newSheet('A-301', 'section:' + sec);
  const ex = await exported('A-301');
  ok(ex.texts.includes('Eaves') && ex.texts.includes('1 / A-510'), 'the section on its sheet carries the frame tag', ex.texts);
  ok(/1 \/ A-510/.test(ex.pdf) && /Eaves/.test(ex.pdf), 'the PDF has the tag text (read back)');
  ok(/1 \/ A-510/.test(ex.dxf) && /Eaves/.test(ex.dxf), 'the DXF has the tag text (read back)');
  ok(/1 \/ A-510/.test(ex.svg), 'the SVG has it');
  const own = await exported('A-510');
  ok(own.titles.includes('Eaves') && own.texts.includes('Flashing') && own.texts.includes('Drip'), 'the callout view on its sheet: titled by name, with its note and the inner frame', { titles: own.titles, texts: own.texts });
  await page.evaluate((id) => window.bimcraftViews.api.openSheet(id), await sheetId('A-301')); await page.waitForSelector(D + '[open]'); await page.waitForTimeout(800); await shot('4-section-sheet'); await page.click(D + ' button[value="cancel"]'); await page.waitForSelector(D, { state: 'detached' });

  console.log('== the switch');
  await openView(key);
  await page.evaluate((k) => window.bimcraftViews.api.openProjected(k), key);
  await page.waitForSelector('[data-pj-dialog] [data-pj-coref]', { state: 'attached' });
  ok(await page.isChecked('[data-pj-coref]'), 'Sheet reference on callouts is on by default');
  await page.setChecked('[data-pj-coref]', false); await page.click('[data-pj-save]'); await wait(1200);
  await openView(key);
  ok((await marks())[0].label.join('|') === 'Eaves', 'switched off: the name alone', await marks());
  await undo(); await wait(1200);
  await openView(key);
  ok((await marks())[0].label.length === 2, 'undone: on again');

  console.log('== the north elevation');
  await openView('elevation:north');
  const g2 = await page.evaluate(() => { const b = window.bimcraftElevEdit.state.view.bounds; return b; });
  const rn = [(g2.x0 + g2.x1) / 2 - 800, g2.y0 + 500, (g2.x0 + g2.x1) / 2 + 800, g2.y0 + 2500].map((v) => Math.round(v / 10) * 10);
  await drawCallout(rn, 'Entry');
  ok((await marks()).some((c) => c.label.join('|') === 'Entry|–'), 'a callout on the north elevation reads its name and a dash', await marks());
  const entry = (await callouts()).find((c) => c.name === 'Entry').id;
  await newSheet('A-700', 'callout:' + entry);
  await openView('elevation:north');
  ok((await marks()).find((c) => c.id === entry)?.label.join('|') === 'Entry|1 / A-700', 'and names its sheet', await marks());
  await shot('5-north');

  console.log('== delete the outer one, one undo');
  await openView(key);
  await page.evaluate(() => window.bimcraftViews.api.askDelete('callout-1'));
  await page.click('[data-co-yes]'); await wait(1500);
  cos = await callouts();
  ok(cos.length === 1 && cos[0].name === 'Entry', 'both go', cos);
  await undo(); await wait(1500);
  cos = await callouts();
  ok(cos.length === 3 && await page.evaluate(() => window.bimcraftViews.state.callouts.length === 3), 'one undo brings both back', cos);
  console.log('== the Delete key on a picked frame');
  await openView('elevation:north');
  const c3 = (await callouts()).find((c) => c.id === entry).crop;
  const lp = await screen(c3[0], (c3[1] + c3[3]) / 2); await page.mouse.click(...lp); await page.waitForTimeout(300);
  await page.keyboard.press('Delete'); await wait(1500);
  ok((await callouts()).length === 2, 'Delete removes the picked frame', await callouts());
  await undo(); await wait(1500);

  console.log('== deleting the section asks, and takes its callouts');
  const gone = await page.evaluate(async ([E, sec]) => {
    const H = await import(E + 'plan-group-hook.js'), R = await import(E + 'res-sheets.js'), A = window.bimcraftRes.api;
    const ask = H.deleteGuard([sec]);
    A.commit(R.removeSectionLines([sec]), { label: 'Section' });
    await new Promise((r) => setTimeout(r, 2000));
    return ask;
  }, [E, sec]);
  await wait();
  ok(gone && /section/i.test(gone.title) && (await callouts()).map((c) => c.name).join() === 'Entry', 'the question, then the section and its two callouts go', { gone, left: await callouts() });
  await undo(); await wait(1500);
  ok((await callouts()).length === 3, 'one undo brings them back', await callouts());

  console.log('== save as IFC, reopen');
  const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 60000 }), page.evaluate(() => document.querySelector('[data-save], [data-model-save], [data-file-save]').click())]);
  const s = await dl.createReadStream(); const chunks = []; for await (const x of s) chunks.push(x);
  const saved = Buffer.concat(chunks);
  await T.load(saved, 'reopened.ifc'); await modelOn(); await planLayout();
  await page.waitForFunction(() => window.bimcraftViews.state.callouts.length === 3, null, { timeout: 60000 }).catch(() => {});
  cos = await callouts();
  ok(cos.length === 3 && cos.filter((c) => c.parent === key).length === 1 && cos.some((c) => c.parent === 'elevation:north'), 'all kept', cos);
  await openView(key);
  ok((await marks())[0]?.label.join('|') === 'Eaves|1 / A-510', 'and the tag still names the sheet', await marks());
  await openView('callout:callout-1');
  ok(await page.evaluate(() => window.bimcraftElevEdit.state.notes.some((n) => n.text === 'Flashing') && [10, 12].includes(window.bimcraftElevEdit.state.view.scale)), 'the callout view and its note too');
  await shot('6-reopened');
} catch (e) { ok(false, 'threw ' + String(e.stack || e.message || e).slice(0, 900)); await shot('x-failed').catch(() => {}); }
await T.finish();
