#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/* i18n-ignore-file — developer test. 0.16 MW.1649: Sheet for the selection in /lab/bimcraft: the sample house gets a stair with a railing,
 * both are selected, right-click > Sheet for the selection, the sheet is checked (views, only the chosen drawn, dimensions, parts list),
 * the stair is moved, the level plan has no new marker, PDF, undo, and a wall with windows.
 *   node tools/bimcraft-test/browser-element-sheet.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { start, ROOT } from './mw-bim-harness.mjs';
const T = await start('mwbim1649', 'mw1649', { viewport: { width: 1600, height: 950 } });
const { page, ok } = T;
page.setDefaultTimeout(60000);
await T.ctx.addInitScript(() => { performance.setResourceTimingBufferSize?.(20000); try { localStorage.setItem('bimcraft.model.units', 'mm'); } catch { /* another origin */ } });
const HOUSE = fs.readFileSync(path.join(ROOT, 'public_html/assets/apps/bimcraft/dev/samples/sample-house.ifc'));
const mod = (name) => page.evaluate(async (n) => { const u = performance.getEntriesByType('resource').map((e) => e.name).find((x) => new RegExp('/bimcraft/[^/]+/' + n.replace('.', '\\.') + '(\\?|$)').test(x)); window.__m ||= {}; window.__m[n] = await import(u); return !!u; }, name);
const planOn = () => page.evaluate(() => { if (!window.bimcraftPlan?.state?.on) document.querySelector('[data-model-toggle]')?.click(); });
const settle = async () => { await T.settled(); await page.waitForTimeout(500); };
try {
  await T.load(HOUSE, 'sample-house.ifc');
  await planOn();
  await page.waitForFunction(() => window.bimcraftPlan?.state?.data && window.bimcraftPlan.view, null, { timeout: 60000 });
  await settle();
  for (const f of ['res-stair.js', 'res-railing.js', 'views-model.js', 'view-copies.js', 'res-sheets.js', 'element-sheet.js', 'model-write.js', 'model-levels.js', 'model-ops.js']) await mod(f);
  // a stair and its railing in the sample house
  await page.evaluate(async () => {
    const m = window.__m, ed = window.bimcraftLive.editor, lv = m['model-levels.js'].readLevels(new m['model-write.js'].ModelWriter(ed.W, ed.api, ed.mid)).find((l) => l.elevation > -1);
    await window.bimcraftLive.editor.modelChange(m['res-stair.js'].placeStair({ level: lv.guid, start: [1500, 1500], kind: 'straight' }), { label: 'stair' });
    await window.bimcraftLive.editor.modelChange(m['res-railing.js'].placeRailing({ level: lv.guid, points: [[1500, 2200], [5000, 2200]] }), { label: 'railing' });
    window.__lv = lv;
  });
  await page.evaluate(async () => { await window.bimcraftLive.editor; });
  await page.waitForTimeout(500);
  // reload the page's model the way the app does after a change
  const saved = await page.evaluate(() => Array.from(window.bimcraftLive.editor.save()));
  await T.load(Uint8Array.from(saved), 'house-stair.ifc');
  await planOn();
  await page.waitForFunction(() => window.bimcraftPlan?.state?.data && window.bimcraftPlan.view, null, { timeout: 60000 });
  await settle();
  for (const f of ['res-stair.js', 'views-model.js', 'view-copies.js', 'res-sheets.js', 'element-sheet.js', 'model-write.js', 'model-levels.js', 'projected-views.js']) await mod(f);
  const ids = await page.evaluate(() => {
    const m = window.__m, ed = window.bimcraftLive.editor, api = ed.api, W = ed.W;
    const w = new m['model-write.js'].ModelWriter(W, api, ed.mid);
    const of = (t) => { const v = api.GetLineIDsWithType(ed.mid, W[t]); const out = []; for (let i = 0; i < v.size(); i++) out.push(v.get(i)); return out; };
    const stair = of('IFCSTAIR'), rails = of('IFCRAILING'), walls = of('IFCWALL').concat(of('IFCWALLSTANDARDCASE'));
    return { stair: stair.map((i) => w.guidOf(i)), rail: rails.slice(-1).map((i) => w.guidOf(i)), sid: stair, rid: rails.slice(-1), walls };
  });
  ok(ids.stair.length === 1 && ids.rail.length === 1, 'the house has a stair and a railing', ids);
  const select = (idList) => page.evaluate((list) => { const v = window.bimcraftLive.viewer, base = v.model?.keyBase || window.bimcraftLive.keyBase || 0; v.select(list.map((i) => i + base)); return [...v.selection]; }, idList);
  const sel = await select([...ids.sid, ...ids.rid]);
  ok(sel.length === 2, 'both selected', sel);
  const sheets = () => page.evaluate(() => { const m = window.__m, ed = window.bimcraftLive.editor, w = new m['model-write.js'].ModelWriter(ed.W, ed.api, ed.mid); return { sheets: m['views-model.js'].readSheets(w), lines: m['res-sheets.js'].readSectionLines(w), copies: m['view-copies.js'].readCopies(w) }; });
  const before = await sheets();
  const marksNow = () => page.evaluate(() => (window.bimcraftPlan.view.scene?.symbols || []).filter((s) => s.legend === 'section' || s.legend === 'elevation').length + (window.bimcraftPlan.view.scene?.heads || []).length);
  const marksBefore = await marksNow();
  // right-click on the plan > Sheet for the selection
  const box = await page.evaluate(() => { const r = window.bimcraftPlan.view.canvas.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await page.evaluate(() => document.querySelector('[data-mtool="select"]')?.click());
  await select([...ids.sid, ...ids.rid]);
  const [px, py] = await T.at(3000, 2200);
  await page.mouse.click(px, py, { button: 'right' });
  await page.waitForTimeout(500);
  const item = page.getByRole('menuitem', { name: /Sheet for the selection/ }).first();
  const seen = await item.isVisible().catch(() => false);
  ok(seen, 'the right-click menu has Sheet for the selection', await page.evaluate(() => [...document.querySelectorAll('[role="menuitem"]')].slice(0, 12).map((e) => e.textContent.trim())));
  await T.shot('menu');
  if (seen) await item.click(); else await page.evaluate(() => document.querySelector('[data-es-open]').click());
  await page.waitForSelector('dialog[data-es-dialog]');
  await T.shot('dialog');
  ok(await page.locator('[data-es-part]').count() === 6 && await page.locator('[data-es-part]:checked').count() === 6, 'six parts, all on');
  const title = await page.inputValue('[data-es-title]');
  ok(/Stair/.test(title) && /Railing/.test(title), 'the title comes from the selection', title);
  await page.click('[data-es-make]');
  await settle();
  await page.waitForSelector('dialog[open] [data-sh-title]', { timeout: 60000 });
  await page.waitForTimeout(2000);
  await T.shot('sheet');
  const after = await sheets();
  const sh = after.sheets.find((s) => !before.sheets.some((b) => b.id === s.id));
  ok(sh && sh.views.length === 6, 'a new sheet with six views', sh?.views.map((v) => v.kind + ':' + v.ref + ' 1:' + v.ratio));
  const svg = await page.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].pop(); const s = [...d.querySelectorAll('svg')].sort((a, b) => b.innerHTML.length - a.innerHTML.length)[0]; return s ? { text: [...s.querySelectorAll('text')].map((t) => t.textContent), n: s.querySelectorAll('*').length, html: s.outerHTML.length } : null; });
  ok(!!svg && svg.text.some((t) => /Front elevation/.test(t)) && svg.text.some((t) => /Side elevation/.test(t)) && svg.text.some((t) => /^Section/.test(t)) && svg.text.some((t) => /Angled view/.test(t)) && svg.text.some((t) => /Plan:/.test(t)), 'the five view titles are on the sheet', svg?.text.slice(0, 80));
  ok(!!svg && svg.text.some((t) => t === 'Stair' || /Stair/.test(t)) && svg.text.some((t) => /Railing/.test(t)) && svg.text.includes('Total'), 'the parts list names stair and railing with a total');
  console.log('  texts:', JSON.stringify(svg?.text));
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  // level plan: no new section marker
  const marks = await marksNow();
  ok(after.lines.filter((l) => l.hidden).length === 3 && marks === marksBefore, 'no new section marker in the level plan', { marks, marksBefore });
  // undo once
  await page.evaluate(() => document.querySelector('[data-undo]').click());
  await settle();
  const undone = await sheets();
  ok(undone.sheets.length === before.sheets.length && undone.lines.length === before.lines.length && undone.copies.length === before.copies.length, 'one Undo takes the sheet, its views and lines', { s: undone.sheets.length, l: undone.lines.length, c: undone.copies.length });

  console.log('== made again, then the stair moved 500 mm, PDF, a wall with windows, save and reopen');
  await select([...ids.sid, ...ids.rid]);
  await page.evaluate(() => document.querySelector('[data-es-open]').click());
  await page.click('[data-es-make]');
  await settle();
  await page.waitForSelector('dialog[open] [data-sh-title]');
  await page.waitForTimeout(1500);
  const texts = () => page.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].pop(); const s = [...d.querySelectorAll('svg')].sort((a, b) => b.innerHTML.length - a.innerHTML.length)[0]; return { text: [...s.querySelectorAll('text')].map((t) => t.textContent), paths: s.innerHTML }; });
  const t1 = await texts();
  ok(!t1.text.some((x) => /Room \d/.test(x)), 'no room of the house is drawn in any view', t1.text.filter((x) => /Room/.test(x)));
  await T.shot('sheet-again');
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  const made = await sheets(), sheet2 = made.sheets.find((s) => !before.sheets.some((b) => b.id === s.id));
  const x0 = await page.evaluate((id) => { const ed = window.bimcraftLive.editor, api = ed.api, g = (i) => api.GetLine(ed.mid, i, false); const pt = g(g(g(g(id).ObjectPlacement.value).RelativePlacement.value).Location.value); return Number(pt.Coordinates[0].value ?? pt.Coordinates[0]); }, ids.sid[0]);
  await page.evaluate(async (list) => {
    const m = window.__m;
    for (const n of ['model-ops.js', 'res-stair.js']) { const u = performance.getEntriesByType('resource').map((e) => e.name).find((x) => new RegExp('/bimcraft/[^/]+/' + n.replace('.', '\\.') + '(\\?|$)').test(x)); if (u) m[n] ||= await import(u); }
    const ed = window.bimcraftLive.editor;
    await ed.modelChange((e) => new m['model-write.js'].ModelWriter(e.W, e.api, e.mid).run((w) => {
      for (const id of list) {
        const l = w.api.GetLine(w.mid, id, false), pl = w.api.GetLine(w.mid, l.ObjectPlacement.value, false), rel = w.api.GetLine(w.mid, pl.RelativePlacement.value, false), pt = w.api.GetLine(w.mid, rel.Location.value, false);
        const c = pt.Coordinates.map((v) => Number(v.value ?? v));
        const np = w.make('IFCCARTESIANPOINT', [c[0] + 500 / w.unitMm, c[1], c[2] ?? 0].map((v) => w.api.CreateIfcType(w.mid, w.W.IFCLENGTHMEASURE, v)));
        const t = w.touch(rel.expressID); t.Location = w.H(np); w.write(t);
      }
      return { id: list[0], ids: list };
    }), { label: 'move' });
  }, [...ids.sid]).catch((e) => console.log('  move not done:', e.message.split('\n')[0]));
  await settle();
  const xOf = () => page.evaluate((id) => { const ed = window.bimcraftLive.editor, api = ed.api, g = (i) => api.GetLine(ed.mid, i, false); const pt = g(g(g(g(id).ObjectPlacement.value).RelativePlacement.value).Location.value); return Number(pt.Coordinates[0].value ?? pt.Coordinates[0]); }, ids.sid[0]);
  const movedTo = await xOf();
  ok(Math.abs(movedTo - x0) > 0.4, 'the stair was moved', { x0, movedTo });
  const bytes = await page.evaluate(() => Array.from(window.bimcraftLive.editor.save()));
  await T.load(Uint8Array.from(bytes), 'house-sheet.ifc');
  await planOn();
  await page.waitForFunction(() => window.bimcraftPlan?.state?.data && window.bimcraftPlan.view);
  await settle();
  await page.evaluate(() => document.querySelector('[data-pb-sheet] button, [data-pb-sheet]') && null);
  const openSheet = async (id) => { await page.evaluate((i) => (document.querySelector('[data-pb-sheet="' + i + '"] button') || document.querySelector('[data-pb-sheet="' + i + '"]'))?.click(), id); await page.waitForSelector('dialog[open] [data-sh-title]'); await page.waitForTimeout(1500); };
  await openSheet(sheet2.id);
  const t2 = await texts();
  await T.shot('sheet-reopened');
  ok(t2.text.includes('Parts list') && t2.text.some((x) => /Angled view/.test(x)) && t2.text.filter((x) => /elevation/i.test(x)).length === 2, 'saved and reopened: the sheet is the same', t2.text.slice(0, 40));
  const pdf = page.locator('dialog[open] [data-sh-pdf], dialog[open] button:has-text("PDF")').first();
  if (await pdf.count()) {
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).catch(() => null), pdf.click()]);
    const file = dl ? await dl.path() : null, buf = file ? fs.readFileSync(file) : null;
    ok(!!buf && buf.subarray(0, 4).toString() === '%PDF' && !buf.includes('/Subtype /Image'), 'the PDF has the views as lines, no pictures', buf?.length);
    if (buf) fs.writeFileSync(path.join(ROOT, 'tmp/shots/mw-bim-1209/mw1649.pdf'), buf);
  } else ok(false, 'no PDF button in the sheet dialog');
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));

  console.log('== the angled view\'s angles, and the assistant tool');
  await openSheet(sheet2.id);
  const axI = sheet2.views.findIndex((v) => /^axon:/.test(v.ref));
  const svgBefore = (await texts()).paths;
  const spot = await page.locator('dialog[open] [data-sh-view="' + axI + '"]').boundingBox();
  await page.mouse.click(spot.x + spot.width / 2, spot.y + spot.height / 2);
  const down = page.locator('dialog[open] [data-sh-axon-down]');
  ok(await down.isVisible().catch(() => false), 'the angled view has its two angles');
  if (await down.isVisible().catch(() => false)) {
    await down.fill('60'); await down.press('Enter'); await settle(); await page.waitForTimeout(800);
    ok((await texts()).paths !== svgBefore && await page.locator('dialog[open] [data-sh-axon-down]').inputValue() === '60', 'typing 60 redraws the view');
    await T.shot('angle');
  }
  await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach((d) => d.close()));
  const tool = await page.evaluate(async (guids) => {
    const url = performance.getEntriesByType('resource').map((e) => e.name).find((n) => /\/bimcraft\/[^/]+\/host\.js/.test(n));
    const c = (await import(url)).getHost({ app: 'bimcraft' }).control;
    c.configure({ enabled: true, groups: ['read', 'edit'] });
    const n0 = 0;
    const r = await c.call('sheet_for_elements', { ids: guids, paper: 'a3', parts: ['plan', 'front', 'parts'] }, { client: { name: 'test' } });
    return r.isError ? { error: r.content[0].text } : r.structuredContent;
  }, [...ids.stair, ...ids.rail]);
  await settle();
  ok(!tool.error && tool.views?.length === 3, 'sheet_for_elements makes a sheet with the parts asked for', tool);

  console.log('== a wall with windows');
  const wall = await page.evaluate(() => {
    const d = window.bimcraftPlan.state.data, count = (w) => d.openings.filter((o) => o.wall === w.id && o.kind === 'window').length;
    const w = d.walls.find((x) => count(x) === 2) || d.walls.slice().sort((a, b) => count(b) - count(a))[0];
    return { id: w.id, windows: count(w), doors: d.openings.filter((o) => o.wall === w.id && o.kind !== 'window').length };
  });
  await select([wall.id]);
  await page.evaluate(() => document.querySelector('[data-es-open]').click());
  await page.click('[data-es-make]');
  await settle();
  await page.waitForSelector('dialog[open] [data-sh-title]');
  await page.waitForTimeout(1500);
  const t3 = await texts();
  await T.shot('wall');
  console.log('  wall', JSON.stringify(wall), JSON.stringify(t3.text));
  ok(t3.text.includes('Window') && t3.text.includes('Wall') && t3.text.at(-2) !== undefined && t3.text.includes(String(1 + wall.windows + wall.doors)), 'the parts list has the wall and its windows (and doors)');
} catch (e) { ok(false, 'run stopped: ' + e.message.split('\n')[0]); await T.shot('error').catch(() => {}); }
await T.finish();
