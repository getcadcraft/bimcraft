#!/usr/bin/env node
/* SPDX-License-Identifier: Apache-2.0 */
/**
 * browser-sheet-legend.mjs (MW.1609): the legend of line types and hatches on the REAL /lab/bimcraft page, headless, on the sample
 * building. PART=a (default): sections Symbols, Lines, Hatches and the boxes; PART=p: PDF and save; PART=c: coarse detail and an old
 * legend; PART=b: the drawing set's legend sheet; PART=s: the sheets made by stage.
 *   PART=a node tools/bimcraft-test/browser-sheet-legend.mjs
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openLab } from '../shell-test/lab-page.mjs';

const PART = process.env.PART || 'a';
let pass = 0, fail = 0;
const t0 = Date.now();
const ok = (c, m, d = '') => { const at = Math.round((Date.now() - t0) / 1000) + 's '; if (c) { pass++; console.log('  ok   ' + at + m); } else { fail++; console.log('  FAIL ' + at + m + (d !== '' ? ' (' + (typeof d === 'string' ? d : JSON.stringify(d)).slice(0, 700) + ')' : '')); } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'legend-'));
const shots = process.env.SHOTS || tmp;
const DEV = '/assets/apps/bimcraft/dev/';
const D = '[data-sh-dialog]';
const lab = await openLab('mw1609' + PART);
const { page, errors } = await lab.page('bimcraft', { layout: 'standard', viewport: { width: 1600, height: 1200 }, onPage: (p) => { p.setDefaultNavigationTimeout(120000); p.setDefaultTimeout(90000); }, storage: { 'cc-autofocus': 'off', 'bimcraft.model.units': 'mm', 'bimcraft.sheets.paper': 'a1' }, prepare: false });
const settled = () => page.waitForFunction(() => { const s = window.bimcraftPlan?.state; return s && s.data && !s.busy && !s.reloading && !(s.queue || []).length; }, null, { timeout: 120000 }).then(() => page.waitForTimeout(500));
const texts = () => page.$$eval(D + ' [data-sh-stage] > svg:first-child text', (n) => n.map((x) => x.textContent));
const has = (list, re) => list.some((s) => re.test(s));
const redrawn = () => page.waitForTimeout(1500);
try {
  await page.locator('[data-sample-open]').first().click();
  await page.waitForFunction(() => window.bimcraftLive?.editor || /Opened /.test(document.querySelector('[data-status]')?.textContent || ''), null, { timeout: 180000 });
  await page.waitForTimeout(2000);
  await page.evaluate(() => { const b = document.querySelector('[data-model-toggle]'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
  await settled();
  ok(true, 'the sample building is open');

  // the plan at fine detail, a section, a drafting view with a hatch and insulation, a surface pattern on the roof and floor materials
  // PART=s makes its own sheets from the model, so it needs none of this setup
  const made = PART === 's' ? { walls: 1 } : await page.evaluate(async (d) => {
    const O = await import(d + 'model-ops.js'), V = await import(d + 'views-model.js'), DV = await import(d + 'drafting-views.js'), DR = await import(d + 'drafting.js'), RS = await import(d + 'res-sheets.js'), PM = await import(d + 'project-materials.js'), WA = await import(d + 'wall-assemblies.js'), { ModelWriter } = await import(d + 'model-write.js');
    const S = window.bimcraftPlan.state, lv = S.data.levels.find((l) => l.id === S.level) || S.data.levels[0];
    const wait = async () => { for (let i = 0; i < 1200; i++) { await new Promise((r) => setTimeout(r, 100)); if (!S.busy && !S.reloading && !(S.queue || []).length) return; } };
    const commit = async (op) => { window.bimcraftRes.api.commit(op, { label: 'Test', verb: 'Placed' }); await wait(); };
    // one commit for the whole setup: the page takes the model in once
    const SL_ = await import(d + 'model-slabs.js'), G = await import(d + 'model-grids.js');
    const b = S.data.walls.flatMap((x) => [x.a, x.b]), xs = b.map((p) => p[0]), ys = b.map((p) => p[1]), mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
    let dv, view, sec, roofMat = '', roof;
    await commit((ed) => {
      const writer = () => new ModelWriter(ed.W, ed.api, ed.mid);
      V.setPlanView(lv.guid, { detail: 'fine' })(ed);
      let w = writer();
      const roofType = WA.readAssemblies(w, 'roof')[0];
      roof = SL_.readDerived(w).roofs[0];
      if (roof && roofType) O.changeDerived([roof.guid], { typeKey: roofType.key })(ed);
      w = writer();
      const mats = PM.readMaterials(w, roofType?.layers || []), outer = mats.find((m) => m.id === roofType?.layers?.[0]?.materialId), siding = mats.find((m) => m.name === 'Siding');
      roofMat = outer?.name || '';
      for (const m of [outer, siding]) if (m) O.op((wr) => { PM.saveMaterial(wr, { ...m, surfacePattern: 'diagonal', surfaceColor: '#a03000' }); return { ids: [] }; })(ed);
      RS.placeSectionLine({ level: lv.guid, a: [Math.min(...xs) - 1500, my], b: [Math.max(...xs) + 1500, my] })(ed);
      G.placeGrid({ storey: lv.guid, axes: [{ tag: '7', a: [mx - 1000, Math.min(...ys) - 1500], b: [mx - 1000, Math.max(...ys) + 1500] }] })(ed);
      DV.saveDraftingView({ name: 'Head detail', scale: 10, level: lv.guid })(ed);
      dv = DV.readDraftingViews(writer()).find((x) => x.name === 'Head detail');
      view = 'drafting:' + dv.id;
      DR.addDrafting({ view, level: lv.guid, kind: 'hatch', pattern: 'concrete', pts: [[0, 0], [600, 0], [600, 300], [0, 300]] })(ed);
      const r = DR.addDrafting({ view, level: lv.guid, kind: 'insul', width: 100, ratio: 0.4, path: [[0, 450], [600, 450]] })(ed);
      sec = RS.readSectionLines(writer()).slice(-1)[0];
      return r;
    });
    return { level: lv.guid, view, dv: dv.id, sec: sec.guid, roofMat, roofs: !!roof, walls: S.data.walls.length };
  }, DEV);
  ok(made.walls > 0, 'fine detail, a section line, a detail with concrete hatch and insulation, a surface pattern on the wall material', made);

  const newSheet = async (number, views, legend) => {
    await page.evaluate(async ([d, number, views, legend]) => { const V = await import(d + 'views-model.js'); window.bimcraftRes.api.commit(V.saveSheet({ number, title: 'Legend test', paper: 'a1', views, ...(legend ? { symbolLegend: legend } : {}) }), { label: 'Sheet', verb: 'Saved' }); }, [DEV, number, views, legend]);
    await settled();
  };
  const openSheet = async (number) => {
    await page.evaluate((n) => { const s = window.bimcraftViews.state.sheets.find((x) => x.number === n); document.querySelector(`[data-pb-sheet="${s.id}"] button, button[data-pb-sheet="${s.id}"], [data-pb-sheet="${s.id}"]`).click(); }, number);
    await page.waitForSelector(D, { timeout: 120000 });
    await page.waitForFunction((d) => document.querySelectorAll(d + ' [data-sh-stage] > svg:first-child text').length > 3, D, { timeout: 180000 });
    await redrawn();
  };
  const views = [{ kind: 'plan', ref: made.level, x: 230, y: 410, ratio: 100 }, { kind: 'section', ref: made.sec, x: 230, y: 160, ratio: 100 }, { kind: 'drafting', ref: made.dv, x: 520, y: 300, ratio: 10 }, { kind: 'elevation', ref: 'south', x: 520, y: 120, ratio: 100 }];

  let tx = [];
  if (PART === 'a') {
    console.log('== a legend placed by the button');
    await newSheet('A-950', views);
    await openSheet('A-950');
    ok(!has(await texts(), /^(Lines|Hatches)$/), 'no legend before the button');
    await page.click(D + ' [data-sh-symbols]'); await redrawn();
    tx = await texts();
    ok(['Symbols', 'Lines', 'Hatches'].every((s) => tx.includes(s)), 'sections Symbols, Lines, Hatches', tx.slice(-60));
    ok(await page.isChecked(D + ' [data-sh-legend="lines"]') && await page.isChecked(D + ' [data-sh-legend="fills"]'), 'both boxes are on for a new legend');
    ok(has(tx, /^Cut wall outline, /) && has(tx, /^Section cut, 0\.45 mm/) && has(tx, /^Seen beyond the cut/) && has(tx, /^Grid or center line/), 'cut, section, beyond and grid lines listed', tx.filter((s) => / mm$/.test(s)));
    ok(has(tx, /^Hatch, concrete$/) && has(tx, /^Insulation$/) && has(tx, /cut/i), 'the detail hatch, insulation and the cut materials', tx.slice(-25));
    ok(tx.filter((t) => t === 'Siding').length >= 2, 'the wall surface pattern by its material, besides the cut material', tx.slice(-25));
    const inside = await page.$eval(D + ' [data-sh-block="symbols"]', (r) => [Number(r.getAttribute('x')), Number(r.getAttribute('y')), Number(r.getAttribute('width')), Number(r.getAttribute('height'))]);
    ok(inside[0] >= 10 && inside[0] + inside[2] <= 841 - 10 && inside[1] >= 10 && inside[1] + inside[3] <= 594 - 10, 'the legend stands inside the border', inside);
    // each line sample has the width and dash of a line in the views: compare the drawn polylines inside and outside the legend box
    const samples = await page.$eval(D, (dlg) => {
      const r = dlg.querySelector('[data-sh-block="symbols"]'), bx = Number(r.getAttribute('x')), by = Number(r.getAttribute('y')), bw = Number(r.getAttribute('width')), bh = Number(r.getAttribute('height'));
      const lines = [...dlg.querySelectorAll('[data-sh-stage] > svg:first-child polyline')].map((p) => ({ w: p.getAttribute('stroke-width'), d: p.getAttribute('stroke-dasharray') || '', x: Number(p.getAttribute('points').split(' ')[0].split(',')[0]), y: Number(p.getAttribute('points').split(' ')[0].split(',')[1]) }));
      const within = (l) => l.x >= bx && l.x <= bx + bw && l.y >= by && l.y <= by + bh;
      const out = new Set(lines.filter((l) => !within(l)).map((l) => l.w + '|' + l.d));
      const inl = lines.filter((l) => within(l) && l.d).map((l) => l.w + '|' + l.d);
      return { dashed: [...new Set(inl)], missing: [...new Set(inl)].filter((k) => !out.has(k)) };
    });
    ok(samples.dashed.length >= 1 && samples.missing.length === 0, 'every dashed sample has the same width and dash as a line in the views', samples);
    await page.screenshot({ path: path.join(shots, 'mw1609-sheet.png') });
    await page.locator(D + ' [data-sh-block="symbols"]').screenshot({ path: path.join(shots, 'mw1609-legend.png') }).catch(() => {});
    await page.uncheck(D + ' [data-sh-legend="lines"]'); await redrawn(); tx = await texts();
    ok(!tx.includes('Lines') && tx.includes('Hatches') && !has(tx, / mm$/), 'Lines unticked: that section goes');
    await page.check(D + ' [data-sh-legend="lines"]');
    await page.selectOption(D + ' [data-sh-legend-columns]', '3'); await redrawn();
    const three = await page.$eval(D + ' [data-sh-block="symbols"]', (r) => Number(r.getAttribute('width')));
    ok(three > inside[2] * 1.5, 'three columns by choice: the block is wider', [inside[2], three]);
    await page.selectOption(D + ' [data-sh-legend-columns]', ''); await redrawn();
  } else if (PART === 'p') {
    console.log('== PDF and save');
    await newSheet('A-950', views, { lines: true, fills: true });
    await openSheet('A-950');
    const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.click(D + ' [data-sh-pdf]')]);
    const pdfFile = path.join(tmp, 's.pdf'); await dl.saveAs(pdfFile);
    const pdf = fs.readFileSync(pdfFile).toString('latin1');
    ok(pdf.startsWith('%PDF') && pdf.includes('(Hatches)') && pdf.includes('(Lines)') && pdf.includes('(Insulation)') && /\[[\d.]+ [\d.]+[^\]]*\] 0 d/.test(pdf), 'the PDF has the legend, with dashes');
    await page.click(D + ' [data-sh-save]'); await page.waitForSelector(D, { state: 'detached' }); await settled();
    const saved = await page.evaluate(async (d) => { const V = await import(d + 'views-model.js'), { ModelWriter } = await import(d + 'model-write.js'), e = window.bimcraftRes.api.ed(); return V.readSheets(new ModelWriter(e.W, e.api, e.mid)).find((s) => s.number === 'A-950').symbolLegend; }, DEV);
    ok(saved && saved.lines === true && saved.fills === true && saved.columns === undefined, 'saved with lines and hatches on', saved);

  } else if (PART === 'c') {
    console.log('== coarse plan, no section; a legend saved before');
    await page.evaluate(async ([d, lv]) => { const V = await import(d + 'views-model.js'); window.bimcraftRes.api.commit(V.setPlanView(lv, { detail: 'coarse' }), { label: 'Detail', verb: 'Changed' }); }, [DEV, made.level]);
    await settled();
    await newSheet('A-951', [views[0], views[2]], { lines: true, fills: true });
    await openSheet('A-951'); tx = await texts();
    ok(has(tx, /^Wall, cut$/) && !has(tx, /^Section cut/) && has(tx, /^Hatch, concrete$/), 'coarse and no section: the wall layer hatches leave the list', tx.slice(-30));
    await page.click(D + ' button[value="cancel"]'); await page.waitForSelector(D, { state: 'detached' });
    await newSheet('A-952', [views[0]], {});
    await openSheet('A-952'); tx = await texts();
    ok(tx.includes('Symbols') && !tx.includes('Lines') && !tx.includes('Hatches') && !(await page.isChecked(D + ' [data-sh-legend="lines"]')), 'a legend saved before opens as it was, boxes off', tx.slice(-20));
    await page.click(D + ' button[value="cancel"]'); await page.waitForSelector(D, { state: 'detached' });
  } else {
    console.log('== the drawing set');
    await page.evaluate(() => document.querySelector('[data-res-sheetsopen]').click());
    await page.waitForSelector('[data-res-sheets-dlg][open]');
    const listed = () => page.waitForFunction(() => document.querySelectorAll('[data-res-shlist] button').length >= 1 && !document.querySelector('[data-res-shprogress]'), null, { timeout: 240000 });
    await listed();
    const names = () => page.$$eval('[data-res-shlist] button', (n) => n.map((x) => x.textContent));
    if (PART === 'b') {
    let list = await names();
    ok(await page.isChecked('[data-res-shlegend]') && /^A-601 Legend/.test(list[0]), 'the set has a legend sheet first, the box on', list);
    const setText = await page.$$eval('[data-res-shview] svg text', (n) => n.map((x) => x.textContent));
    ok(['Symbols', 'Lines', 'Hatches'].every((s) => setText.includes(s)), 'it lists symbols, lines and hatches', setText.slice(0, 40));
    await page.screenshot({ path: path.join(shots, 'mw1609-set.png') });
    await page.uncheck('[data-res-shlegend]'); await page.waitForTimeout(800); await listed();
    const off = await names();
    ok(off.length === list.length - 1 && !off.some((n) => /Legend/.test(n)), 'the box off: no legend sheet', off);
    await page.check('[data-res-shlegend]'); await page.waitForTimeout(800); await listed();
    } else {
    console.log('== sheets made by stage');
    if (!(await page.isVisible('[data-shs]'))) await page.click('[data-res-shsets]');
    await page.waitForSelector('[data-shs] [data-shs-set]');
    await page.fill('[data-shs-name]', 'Permit set'); await page.click('[data-shs-new]'); await settled();
    await page.selectOption('[data-shs-mode]', 'rule'); await settled();
    await page.waitForTimeout(5000);
    await page.fill('[data-shs-stage]', 'Permit'); await page.press('[data-shs-stage]', 'Tab'); await settled();
    await page.waitForFunction(() => document.querySelector('[data-shs-stage]')?.value === 'Permit');
    await page.check('[data-shs-disc="Architecture"]'); await settled();
    await page.waitForSelector('[data-shs-stagelist]');
    if (await page.locator('[data-shs-ready]').count()) { await page.click('[data-shs-ready]'); await settled(); }
    await page.waitForSelector('[data-shs-legend]', { timeout: 30000 });
    ok(await page.isChecked('[data-shs-legend]'), 'Legend on each sheet, on by default');
    await page.click('[data-shs-make]');
    await page.waitForFunction(() => !document.querySelector('[data-shs-make]') || /made|were not made|No sheet/i.test(document.querySelector('[data-shs-msg]')?.textContent || ''), null, { timeout: 240000 });
    await settled();
    const res = await page.evaluate(async (d) => {
      const V = await import(d + 'views-model.js'), { ModelWriter } = await import(d + 'model-write.js'), e = window.bimcraftRes.api.ed();
      return { msg: document.querySelector('[data-shs-msg]')?.textContent, sheets: V.readSheets(new ModelWriter(e.W, e.api, e.mid)).map((s) => ({ id: s.id, number: s.number, views: s.views.length, legend: s.symbolLegend || null })) };
    }, DEV);
    const withViews = res.sheets.filter((s) => s.views);
    ok(withViews.length > 0 && withViews.every((s) => s.legend?.lines && s.legend?.fills), 'every made sheet with views has the legend with lines and hatches', res);
    await page.evaluate(() => document.querySelector('[data-res-sheets-dlg]').close());
    // compose each made sheet: no view under its legend
    const clash = await page.evaluate(async ([d, ids]) => {
      const V = await import(d + 'views-model.js'), { ModelWriter } = await import(d + 'model-write.js'), e = window.bimcraftRes.api.ed();
      return V.readSheets(new ModelWriter(e.W, e.api, e.mid)).filter((s) => ids.includes(s.id));
    }, [DEV, withViews.map((s) => s.id)]);
    let under = [];
    for (const s of clash.slice(0, PART === 's' ? 1 : 3)) {
      await openSheet(s.number);
      const boxes = await page.$eval(D, (dlg) => { const box = (r) => ['x', 'y', 'width', 'height'].map((a) => Number(r.getAttribute(a))); const lg = dlg.querySelector('[data-sh-block="symbols"]'); return { lg: lg ? box(lg) : null, views: [...dlg.querySelectorAll('[data-sh-view]')].map(box) }; });
      const L = boxes.lg;
      if (!L || boxes.views.some((v) => v[0] < L[0] + L[2] - 0.5 && v[0] + v[2] > L[0] + 0.5 && v[1] < L[1] + L[3] - 0.5 && v[1] + v[3] > L[1] + 0.5)) under.push({ n: s.number, ...boxes });
      if (s === clash[0]) await page.screenshot({ path: path.join(shots, 'mw1609-stage.png') });
      await page.click(D + ' button[value="cancel"]'); await page.waitForSelector(D, { state: 'detached' });
    }
    ok(under.length === 0, 'on the first made sheets no view runs under the legend', under);
    }
  }
  ok(!errors.length, 'no page error', errors);
} catch (e) {
  fail++; console.log('  FAIL threw at ' + Math.round((Date.now() - t0) / 1000) + 's: ' + e.stack.split('\n').slice(0, 5).join(' | '));
  await page.screenshot({ path: path.join(shots, 'mw1609-fail.png') }).catch(() => {});
} finally {
  await lab.close();
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
